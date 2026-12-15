/** Angular imports */
import {
    afterEveryRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    input,
    model,
    output,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
    EnvironmentService,
    FilestackUploadService,
    MediaLibraryService,
    ProcessedUpload,
    SuggestNameResponse,
    SuggestNameSource,
    UploadTransferHandler,
} from '@core';
import {
    catchError,
    concatMap,
    debounceTime,
    EMPTY,
    map,
    Observable,
    of,
    Subject,
    Subscription,
    switchMap,
    takeUntil,
    tap,
    toArray,
} from 'rxjs';

/** Component imports */
import {
    DuplicateResult,
    RenamedFileEvent,
    sanitizeStem,
    UploadConfig,
    Uploader,
    UploadFile,
} from '@ntv360/component-pantry';

/** Local imports */
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
import {
    BACKGROUND_UPLOADER_LABELS,
    getUploaderConfig,
    UPLOADER_CLOSE_CONFIRM_COPY,
    UPLOADER_CONFIRM_NAME_LIMIT,
} from '@shared/constants';
import {
    UploaderCancelledBatch,
    UploaderCloseConfirmCopy,
    UploaderCloseConfirmMode,
} from '@shared/interfaces';
import { getMediaType, normalizeFileType, withLoading } from '@shared/utils';

/**
 * A name already claimed outside the uploader — typically a blob a caller is holding for a
 * later, deferred upload.
 *
 * @remarks
 * The `suggest-name` endpoints only know rows that are already persisted, so a name held
 * locally is invisible to them. Feeding it back in is what keeps two held blobs from
 * landing under the same name.
 */
export interface ReservedUploadName {
    /** The claimed name, with or without its extension. */
    name: string;
    /** Mime type the name is claimed under — collisions are scoped by type. */
    mimeType: string;
    /**
     * The claimed name with its extension (`micah_15.mp4`), when the caller knows it.
     *
     * @remarks
     * Fed to the pantry as an existing-library name, which is the only way a *manual*
     * rename onto a held blob gets rejected — the selection-time check never sees a name
     * typed after the files were picked.
     */
    fileName?: string;
}

/**
 * A wrapper component that integrates the `@ntv360/component-pantry` UI uploader
 * with the application's `FilestackUploadService`.
 *
 * This component acts as the bridge between the UI presentation and the cloud upload infrastructure.
 * Key responsibilities include:
 * - Managing transient file selection state and the uploader modal visibility.
 * - Preventing file name collisions by generating valid, auto-incrementing suffix names (e.g., `filename(1)`) for duplicate uploads.
 * - Delegating the physical file upload stream to Filestack and feeding percentage updates back to the UI.
 * - Safely handling mid-flight upload cancellations.
 * - Emitting an `onUploadSuccess` event per successfully uploaded file, allowing the parent coordinator to batch saves.
 */
@Component({
    selector: 'app-uploader',
    imports: [ConfirmationModalComponent, Uploader],
    templateUrl: './uploader.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './uploader.component.scss',
})
export class UploaderComponent {
    /** Services in managing upload into filestack */
    private filestackService = inject(FilestackUploadService);

    /** Service for managing medias/content data and API operations. Used to check for existing media files in the database */
    private mediaLibraryService = inject(MediaLibraryService);

    /** Cleans up in-flight duplicate checks when the component is destroyed */
    private destroyRef = inject(DestroyRef);

    /** Runtime environment configuration */
    private env = inject(EnvironmentService);

    /** Default upload configuration computed from runtime environment */
    protected defaultUploadConfig = getUploaderConfig(this.env);

    /** Image extensions offered when {@link restrictToImages} is set — no GIF/WebP */
    protected readonly IMAGE_ONLY_TYPES: string[] = ['png', 'jpg', 'jpeg'];

    /** Image extensions offered otherwise — the pantry's own full default set */
    protected readonly IMAGE_TYPES: string[] = ['png', 'jpg', 'jpeg', 'webp', 'gif'];

    /** Uploader component reference */
    private uploaderComponent = viewChild<Uploader>('uploader');

    /**
     * Emits the latest selection from the pantry uploader. Pantry fires `filesSelected`
     * once per file as a multi-file drop is processed, not once for the whole batch —
     * debounced + switchMap'd so a burst of N file additions runs one full duplicate
     * check against the settled batch, instead of one (increasingly expensive, and
     * mutually racy) check per intermediate partial state.
     */
    private filesSelected$ = new Subject<UploadFile[]>();

    /**
     * Immediately cancels an in-flight duplicate check; the debounce on {@link filesSelected$}
     * means a superseding emission doesn't switchMap-cancel it fast enough for a close
     * action, which needs the in-flight request stopped right away.
     */
    private cancelDuplicateCheck$ = new Subject<void>();

    /** Active rename-recheck subscription; cancelled if the same file is renamed again */
    private renameCheckSub?: Subscription;

    /** Required: Controls the visibility of the uploader */
    public showUploader = model.required<boolean>();

    /** Optional: Configuration for the uploader. Defaults to the runtime config from EnvironmentService */
    public uploadConfig = input<UploadConfig>();

    /** Optional: Part of the uploader configuration. Controls the maximum number of files to upload. Defaults to `20` */
    public maxFilesToUpload = input<number>(20);

    /** Optional: Disables pantry uploader card/panel animations. Defaults to `true` for smoother large-batch handling. */
    public disableAnimations = input<boolean>(true);

    /** Optional: Video codecs rejected before files enter the pantry uploader queue. */
    public blacklistedVideoCodecs = input<string[]>(['VP9']);

    /** Optional: Audio codecs rejected before files enter the pantry uploader queue. */
    public blacklistedAudioCodecs = input<string[]>(['Opus']);

    /** Optional: Controls video preview playback behavior. Defaults to autoplaying on hover. */
    public videoPreviewMode = input<'click' | 'hover'>('hover');

    /**
     * Optional: Rejects video files at selection time, dropping them from the pantry's own
     * queue. For upload spots that only ever hold a still image — a channel/content thumbnail —
     * rather than a general media dropzone. Also narrows the picker itself (see
     * {@link IMAGE_ONLY_TYPES}/{@link IMAGE_TYPES}) so videos/documents aren't offered at all,
     * and GIF/WebP aren't offered alongside PNG/JPG/JPEG.
     */
    public restrictToImages = input<boolean>(false);

    /**
     * Optional: Whether document files (PDF/DOC/CSV/etc.) are offered in the picker. Defaults to
     * `false`, matching the pantry uploader's own default. Forced `false` regardless of this
     * input when {@link restrictToImages} is set.
     */
    public acceptDocuments = input<boolean>(false);

    /**
     * Optional: Shows the pantry's "Specific Folder" tab. Its body is whatever the caller projects
     * into the uploader with the `uploaderSpecificFolder` attribute — this component only passes
     * it through, so it knows nothing about what a folder is.
     */
    public showSpecificFolderTab = input<boolean>(false);

    /** Default optimize toggle for newly selected video files */
    public defaultOptimizeVideo = input<boolean>(false);

    /** Whether the minimize button shows; it sends a running upload to the background */
    public showMinimizeButton = input<boolean>(false);

    /**
     * Background uploader rules: minimize, close and Cancel work in every step, only closing
     * asks (and only when files would be lost), and a finished upload stays in place with Upload
     * More and Done instead of a result modal. The parent keeps the component alive while
     * minimized, so reopening shows the same step.
     */
    public backgroundMode = input<boolean>(false);

    /** Hides the uploader without destroying it, while it sits minimized in the corner card */
    public minimized = input<boolean>(false);

    /** Bumped by the parent to run the close rules from outside, e.g. the corner card's close */
    public closeRequest = input<number>(0);

    /** Whether the parent is still uploading files the pantry no longer tracks, e.g. a retry */
    public externallyUploading = input<boolean>(false);

    /** Optional dealer scope for duplicate checks against the media library */
    public dealerId = input<string | null>(null);

    /**
     * Which backend resolves duplicate names. Channel Library content lives in its own
     * table, so it must be checked against `/api/channel-library/suggest-name` rather
     * than the media library's endpoint.
     */
    public suggestNameSource = input<SuggestNameSource>('media-library');

    /**
     * When `true`, confirming the upload hands the selected files back to the parent
     * (as local blobs via {@link filesDeferred}) instead of uploading them to Filestack.
     * Lets a caller defer the physical upload until a later submit.
     */
    public deferUpload = input<boolean>(false);

    /**
     * Runs the transfer outside this component when set, so it outlives the modal — closing the
     * modal then leaves the upload running in the background. The modal mirrors its progress.
     */
    public uploadHandler = input<UploadTransferHandler | null>(null);

    /**
     * Names already claimed by the caller, treated exactly like a database hit.
     *
     * @remarks
     * Only relevant alongside {@link deferUpload}: blobs handed back to a parent are not in
     * the database yet, so `suggest-name` cannot flag a second pick of the same name. Passing
     * the held names here restores that check.
     */
    public reservedNames = input<ReservedUploadName[]>([]);

    /**
     * Whether a folder is currently picked in the caller's Specific Folder tab content. Ignored
     * on every other tab. When `false` on that tab, confirming the upload is blocked and
     * {@link uploadBlocked} fires instead — a caller that requires a folder pick (rather than
     * letting an upload fall through to some default destination) sets this from its own
     * folder-selection state.
     */
    public specificFolderSelected = input<boolean>(true);

    /**
     * Whether the Specific Folder tab is active with no folder picked — the same condition
     * {@link onUploadFiles} blocks on, exposed so the confirm button can be styled to match
     * instead of looking clickable right up until that block fires.
     */
    protected isFolderPickRequired = computed<boolean>(
        () =>
            this.uploaderComponent()?.activeTab() === 'specific-folder' &&
            !this.specificFolderSelected(),
    );

    /** Collision keys for {@link reservedNames}, merged into every duplicate check as pre-claimed names. */
    private reservedKeys = computed(
        () =>
            new Set(
                this.reservedNames().map((reserved) =>
                    this.getClaimKey(
                        this.getComparableStem(reserved.name, this.getExtension(reserved.fileName)),
                        this.getExtension(reserved.fileName),
                    ),
                ),
            ),
    );

    /**
     * Full file names (`stem.ext`) already claimed — the caller's reserved blobs plus every
     * name this session confirmed taken in the database.
     *
     * @remarks
     * The pantry runs its own collision check when a name is typed in the rename panel, and
     * this input is all it knows beyond the current batch. Without it a user can rename
     * straight back onto a held blob's name and the pantry clears the duplicate flag.
     */
    protected existingLibraryNames = computed<Set<string>>(
        () =>
            new Set([
                ...this.reservedNames()
                    .map((reserved) => reserved.fileName?.trim().toLowerCase())
                    .filter((fileName): fileName is string => !!fileName),
                ...this.dbFoundFileNames(),
            ]),
    );

    /** Holds the duplicate selected files based on filenames. Used by the uploader component */
    protected duplicateFiles = signal<DuplicateResult[]>([]);

    /** Allows us temporarily disable the  uploader component while checking for duplicate files */
    protected isCheckingDuplicates = signal<boolean>(false);

    /**
     * Full file names (`stem.ext`, lowercase) confirmed taken in the database this session.
     *
     * @remarks
     * Updated once per settled check pass (not per file) — {@link existingLibraryNames} is
     * bound straight through to the pantry as an input, and the pantry runs its own naive,
     * non-batch-aware collision guess reactively whenever that input changes. Flushing it
     * mid-pass, once per file, gave that naive guess several chances to re-fire and stomp
     * an already-correct, already-published suggestion for a different file back down to
     * an identical, non-incrementing one.
     */
    private dbFoundFileNames = signal<ReadonlySet<string>>(new Set());

    /** Holds the current batch's resolved duplicate results, keyed by file id */
    private resolvedDuplicates = new Map<string, DuplicateResult>();

    /**
     * The final resolved claim key (stem + extension) for each already-checked file, keyed
     * by file id.
     *
     * @remarks
     * Persists across selection events within the same open session — a file only needs
     * checking once, its resolution is stable (later files avoid its claimed name, never
     * the reverse) — so re-verifying the whole batch against the backend on every
     * subsequent selection is unnecessary. This is also how a sibling file with the same
     * name, checked moments later (a separate `filesSelected` event, or the same file
     * re-added after upload), sees this file's outcome.
     */
    private claimedStems = new Map<string, string>();

    /**
     * Files whose auto-suggested name was accepted via the pantry's Accept / Accept all, keyed by
     * file id, valued with the name the suggestion was made from (e.g. `image` for `image_3`).
     * Removing a sibling re-resolves these from that name so they renumber to the lowest free
     * suffix; a manual rename drops the file from here and its typed name is left alone.
     */
    private acceptedSuggestions = new Map<string, string>();

    /** Name each pending suggestion in {@link resolvedDuplicates} was resolved from, keyed by file id */
    private suggestionSources = new Map<string, string>();

    /**
     * File ids published to the pantry as duplicates at least once this session.
     *
     * @remarks
     * The pantry leaves a file untouched when the results array doesn't mention it, and
     * ignores an empty array outright, so a resolved file has to be retracted explicitly —
     * dropping it from the array silently keeps the flag it was last given.
     */
    private publishedDuplicateIds = new Set<string>();

    /** Tracks video files that already received the initial optimize default */
    private videoDefaultsApplied = new Set<string>();

    /** File ids seen in the pantry's list on the last pass, used to detect removals */
    private knownFileIds = new Set<string>();

    /** File ids submitted in the in-flight upload, watched to detect when the batch settles */
    private activeBatchIds = signal<string[]>([]);

    /** Result modal shown in place of the pantry's built-in success screen once a batch settles */
    protected uploadResultModal = signal<{
        type: 'success' | 'error';
        title: string;
        message: string;
        confirmText: string;
    } | null>(null);

    /** Which close confirmation is shown, or `null` when none */
    protected closeConfirmMode = signal<UploaderCloseConfirmMode | null>(null);

    /** Whether the background uploader's batch has finished, so its result shows in place */
    protected batchSettled = signal<boolean>(false);

    /** Last {@link closeRequest} value acted on; `null` until the first, which closes nothing */
    private handledCloseRequest: number | null = null;

    /** Copy for the open close confirmation, or `null` when hidden */
    protected closeConfirmCopy = computed<UploaderCloseConfirmCopy | null>(() => {
        const mode = this.closeConfirmMode();
        if (!mode) return null;

        const copy = UPLOADER_CLOSE_CONFIRM_COPY[mode];
        if (mode === 'discard-selected') return this.buildDiscardSelectedCopy();
        if (mode === 'discard-uploads') return this.buildDiscardUploadsCopy(copy);
        if (mode !== 'cancel-upload') return copy;

        const message = this.buildUnfinishedUploadsMessage();
        return message ? { ...copy, message } : copy;
    });

    /** Full names of the files the open close confirmation lists, when any of them is truncated */
    private closeConfirmTooltip = computed<string>(() => {
        const mode = this.closeConfirmMode();
        if (!mode) return '';

        const files =
            mode === 'discard-selected'
                ? this.pendingFiles()
                : this.activeBatchFiles().filter(
                      (f) => f.status === 'pending' || f.status === 'uploading',
                  );
        const isTruncated = files.some((f) => f.currentName.length > UPLOADER_CONFIRM_NAME_LIMIT);
        return isTruncated ? files.map((f) => this.toFileName(f)).join('\n') : '';
    });

    /** Emits when the uploader modal is closed */
    public closeUploader = output<void>();

    /** Emits everytime a successful upload happened */
    public onUploadSuccess = output<{
        file: UploadFile & {
            url: string;
            s3Url?: string;
            uuid?: string;
            optimizeVideo?: boolean;
            /** Raw Filestack file handle, used to derive conversion metadata + poll progress */
            handle?: string;
        };
        /** Conversion-related content-record fields, from `FilestackUploadService.processUploadedFile` */
        media: ProcessedUpload;
        cb: (fileId: string, url: string) => void;
    }>();

    /**
     * Emits live upload progress so a parent can surface it (e.g. a background toast)
     * after the modal is closed. Fired continuously while a file uploads.
     */
    public uploadProgress = output<{ fileId: string; fileName: string; percent: number }>();

    /** Emits the files (with their blobs) as soon as an upload starts */
    public uploadStarted = output<UploadFile[]>();

    /** Emits the id of a file whose upload failed */
    public uploadError = output<{ fileId: string; error: string }>();

    /** Emits when an in-flight upload is cancelled */
    public uploadCancelled = output<void>();

    /**
     * Emits the selected files (carrying their local blobs) when {@link deferUpload}
     * is on, instead of uploading them. The parent is then responsible for the upload.
     */
    public filesDeferred = output<UploadFile[]>();

    /** Background mode: the user minimized the uploader */
    public minimizeRequested = output<void>();

    /** Background mode: names of the picked files that haven't been uploaded yet */
    public selectionChange = output<string[]>();

    /** Background mode: an upload was discarded after some of its files finished */
    public cancelledWithKept = output<UploaderCancelledBatch>();

    /** Background mode: Upload More was clicked on a finished upload */
    public uploadMore = output<void>();

    /** Background mode: files added after a finished upload cleared its uploaded files */
    public batchCleared = output<void>();

    /**
     * Emitted instead of starting the upload when the pantry's Specific Folder tab is active but
     * {@link specificFolderSelected} is `false` — nothing is uploaded, and no file leaves the
     * queue, so the caller can prompt for a folder and let the user retry.
     */
    public uploadBlocked = output<void>();

    /** Small status text with a spinner at the bottom left of the footer; empty hides it. */
    public footerStatus = input<string>('');

    /** Whether the footer status shows its spinner, for work running now. */
    public footerStatusLoading = input<boolean>(false);

    /** Message of the success pop-up once a batch is uploaded. */
    public successMessage = input<string>('Your content has been uploaded successfully.');

    /** Step names of the flow the uploader opens; when set, a stepper shows in the header. */
    public wizardSteps = input<readonly string[]>([]);

    /** Zero-based index of the uploader's step in {@link wizardSteps}. */
    public wizardStep = input<number>(0);

    /** Replaces the header title; empty keeps the pantry's own. */
    public headerTitle = input<string>('');

    /** Replaces the header subtitle; empty keeps the pantry's own. */
    public headerSubtitle = input<string>('');

    /** Replaces the primary button label once it can be clicked; empty keeps the pantry's own. */
    public primaryLabel = input<string>('');

    /** Host element, used to reach into the pantry uploader's DOM */
    private hostRef: ElementRef<HTMLElement> = inject(ElementRef);

    constructor() {
        this.destroyRef.onDestroy(() => {
            this.renameCheckSub?.unsubscribe();
        });
        afterEveryRender(() => {
            this.forceEnableCloseButton();
            this.syncMinimizeButton();
            this.syncFooterStatus();
            this.syncWizardHeader();
            this.syncPrimaryLabel();
            if (this.backgroundMode()) this.syncBackgroundFooter();
            this.syncCloseConfirmTooltip();
        });

        effect(() => {
            const request = this.closeRequest();
            const isFirst = this.handledCloseRequest === null;
            if (request === this.handledCloseRequest) return;
            this.handledCloseRequest = request;
            if (!isFirst) untracked(() => this.requestClose());
        });

        effect(() => {
            const files = this.uploaderComponent()?.selectedFiles();
            if (!files || !this.backgroundMode()) return;
            const names = files
                .filter((f) => f.status !== 'uploaded' && f.status !== 'error')
                .map((f) => this.toFileName(f));
            untracked(() => this.selectionChange.emit(names));
        });

        // Debounce bursts of filesSelected emissions (one per file during a multi-file
        // drop) into a single check against the settled batch; switchMap cancels any
        // still-in-flight check from a now-superseded selection.
        this.filesSelected$
            .pipe(
                debounceTime(200),
                switchMap((files) => this.checkFilesForDuplicates(files)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe();

        // The pantry's own "Accept"/"Accept all" buttons rename a file locally without
        // emitting any event this wrapper can observe (unlike a manual rename, which fires
        // `fileRenamed`) — so `resolvedDuplicates` would otherwise keep a stale "still needs
        // rename" flag for it, which gets republished (and shows as a self-referential
        // suggestion) the next time any sibling file triggers a fresh publish. Reconciling
        // against the pantry's own live selection is the only way to notice the accept happened.
        // Same blind spot for the pantry's remove action: `removeFile` drops the file from
        // `selectedFiles` without emitting `filesSelected`, so removals are detected here too.
        effect(() => {
            const files = this.uploaderComponent()?.selectedFiles();
            if (!files) return;
            untracked(() => {
                this.reconcileAcceptedDuplicates(files);
                this.releaseRemovedFiles(files);
            });
        });

        effect(() => {
            const uploader = this.uploaderComponent();
            if (!uploader) return;
            untracked(() => this.ignoreValidationBannerForUploadButton(uploader));
        });

        effect(() => {
            const batchIds = this.activeBatchIds();
            const files = this.uploaderComponent()?.selectedFiles();
            if (!files || batchIds.length === 0) return;
            untracked(() => this.settleUploadBatch(batchIds, files));
        });
    }

    /**
     * Replaces the pantry's built-in success screen with a confirmation modal.
     *
     * Once every file in the batch is `uploaded` (DB save confirmed) or `error`, the uploader is
     * closed and a success or error modal is shown instead.
     *
     * @param batchIds - Ids of the files submitted in the current upload.
     * @param files - The pantry's live selection.
     */
    private settleUploadBatch(batchIds: string[], files: UploadFile[]): void {
        const batch = files.filter((f) => batchIds.includes(f.id));
        const isSettled =
            batch.length > 0 && batch.every((f) => f.status === 'uploaded' || f.status === 'error');
        if (!isSettled) return;

        if (this.backgroundMode()) {
            this.batchSettled.set(true);
            return;
        }

        const failed = batch.filter((f) => f.status === 'error');
        this.onUploaderClose();

        if (failed.length === 0) {
            this.uploadResultModal.set({
                type: 'success',
                title: 'Success!',
                message: this.successMessage(),
                confirmText: 'Continue',
            });
            return;
        }

        const failedNames = failed
            .map((f) => (f.extension ? `${f.currentName}.${f.extension}` : f.currentName))
            .join(', ');
        this.uploadResultModal.set({
            type: 'error',
            title: 'Upload Failed',
            message:
                failed.length === batch.length
                    ? `Your content could not be uploaded: ${failedNames}. Please try again.`
                    : `${failed.length} of ${batch.length} files could not be uploaded: ${failedNames}. Please try again.`,
            confirmText: 'Close',
        });
    }

    /** Dismisses the upload result modal. */
    protected closeUploadResultModal(): void {
        this.uploadResultModal.set(null);
    }

    /** Closes the uploader, confirming first when files are selected or uploading */
    protected requestClose(): void {
        const uploader = this.uploaderComponent();

        if (this.backgroundMode()) {
            this.requestBackgroundClose();
            return;
        }

        if (uploader?.isUploading()) {
            this.closeConfirmMode.set('cancel-upload');
            return;
        }

        if (uploader?.hasFiles()) {
            this.closeConfirmMode.set('discard');
            return;
        }

        this.onUploaderClose();
    }

    /**
     * Describes the batch files still pending or uploading, naming the first two.
     *
     * @returns The message, or an empty string when no file is unfinished.
     */
    private buildUnfinishedUploadsMessage(): string {
        const batchIds = new Set(this.activeBatchIds());
        const names = (this.uploaderComponent()?.selectedFiles() ?? [])
            .filter(
                (f) => batchIds.has(f.id) && (f.status === 'pending' || f.status === 'uploading'),
            )
            .map((f) => this.toDisplayName(f));

        const count = names.length;
        if (count === 0) return '';

        const remaining = count - 2;
        const listed =
            count === 1
                ? names[0]
                : remaining > 0
                  ? `${names[0]}, ${names[1]} and ${remaining} more`
                  : `${names[0]} and ${names[1]}`;
        const subject = count === 1 ? '1 file is' : `${count} files are`;
        const pronoun = count === 1 ? "it'll" : "they'll";

        return `${subject} still uploading: ${listed}. If you close now, ${pronoun} be discarded.`;
    }

    /** Closes the uploader on confirm, cancelling the upload unless minimizing */
    protected onConfirmClose(): void {
        const mode = this.closeConfirmMode();
        this.closeConfirmMode.set(null);
        if (mode === 'discard-uploads') {
            this.discardUnfinishedUploads();
            return;
        }
        if (mode === 'cancel-upload') this.uploaderComponent()?.cancelUpload();
        this.onUploaderClose();
    }

    /**
     * Background close rules: ask only when closing would throw files away — picked files not
     * uploaded yet, or an upload still running. Empty and finished uploaders close straight away.
     */
    private requestBackgroundClose(): void {
        if (this.isBackgroundUploading()) {
            this.closeConfirmMode.set('discard-uploads');
            return;
        }
        if (!this.batchSettled() && this.pendingFiles().length) {
            this.closeConfirmMode.set('discard-selected');
            return;
        }
        this.onUploaderClose();
    }

    /** Stops the files still uploading, keeps the finished ones, and closes the uploader */
    private discardUnfinishedUploads(): void {
        const batch = this.activeBatchFiles();
        const kept = batch.filter((f) => f.status === 'uploaded').length;
        const uploader = this.uploaderComponent();
        if (uploader?.isUploading()) uploader.cancelUpload();
        else this.onCancelUpload();
        if (kept) this.cancelledWithKept.emit({ kept, total: batch.length });
        this.onUploaderClose();
    }

    /** Drops the finished batch's uploaded files so newly added files start a fresh batch */
    private clearSettledBatch(): void {
        const uploader = this.uploaderComponent();
        uploader?.selectedFiles.update((files) => files.filter((f) => f.status !== 'uploaded'));
        uploader?.uploadComplete.set(false);
        this.batchSettled.set(false);
        this.activeBatchIds.set([]);
        this.batchCleared.emit();
    }

    /**
     * Whether files are still uploading, by the pantry or by the parent after a retry.
     *
     * @returns True while any upload of this session runs.
     */
    private isBackgroundUploading(): boolean {
        return !!this.uploaderComponent()?.isUploading() || this.externallyUploading();
    }

    /**
     * Picked files not uploaded yet.
     *
     * @returns Files whose upload hasn't finished or failed.
     */
    private pendingFiles(): UploadFile[] {
        return (this.uploaderComponent()?.selectedFiles() ?? []).filter(
            (f) => f.status !== 'uploaded' && f.status !== 'error',
        );
    }

    /**
     * Files of the running upload.
     *
     * @returns The batch's files from the pantry's live selection.
     */
    private activeBatchFiles(): UploadFile[] {
        const batchIds = new Set(this.activeBatchIds());
        return (this.uploaderComponent()?.selectedFiles() ?? []).filter((f) => batchIds.has(f.id));
    }

    /**
     * Copy for discarding picked files, naming them.
     *
     * @returns The copy with counts, names and singular/plural labels.
     */
    private buildDiscardSelectedCopy(): UploaderCloseConfirmCopy {
        const names = this.pendingFiles().map((f) => this.toDisplayName(f));
        const count = names.length;
        const isOne = count === 1;
        const noun = isOne ? 'File' : 'Files';
        return {
            title: `Discard Selected ${noun}?`,
            message:
                `${count} ${isOne ? 'file is' : 'files are'} selected but ` +
                `${isOne ? "hasn't" : "haven't"} been uploaded: ${this.listNames(names)}. ` +
                `If you close the uploader, you'll need to select ${isOne ? 'it' : 'them'} again.`,
            confirmText: `Discard ${noun}`,
            cancelText: `Keep ${noun}`,
        };
    }

    /**
     * Copy for discarding a running upload, naming the unfinished files and the ones that stay.
     *
     * @param copy - The base copy.
     * @returns The copy with counts, names and singular/plural labels.
     */
    private buildDiscardUploadsCopy(copy: UploaderCloseConfirmCopy): UploaderCloseConfirmCopy {
        const batch = this.activeBatchFiles();
        const open = batch.filter((f) => f.status === 'pending' || f.status === 'uploading');
        const done = batch.filter((f) => f.status === 'uploaded').length;
        const count = open.length;
        if (!count) return copy;

        const isOne = count === 1;
        const noun = isOne ? 'Upload' : 'Uploads';
        const lead = done
            ? `${count} of ${batch.length} files`
            : `${count} ${isOne ? 'file' : 'files'}`;
        const tail = done
            ? ` The ${done} that finished ${done === 1 ? 'stays' : 'stay'} in your library.`
            : ' Nothing has been added to your library yet.';
        return {
            title: `Discard Unfinished ${noun}?`,
            message:
                `${lead} ${isOne ? 'is' : 'are'} still uploading: ` +
                `${this.listNames(open.map((f) => this.toDisplayName(f)))}.${tail}`,
            confirmText: `Discard ${noun}`,
            cancelText: copy.cancelText,
        };
    }

    /**
     * Lists up to three names, then "and N more".
     *
     * @param names - File names.
     * @returns The names joined for a sentence.
     */
    private listNames(names: string[]): string {
        if (names.length <= 1) return names[0] ?? '';
        if (names.length <= 3) return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
        return `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`;
    }

    /**
     * A file's full name.
     *
     * @param file - The picked file.
     * @returns `name.ext`, or the name alone when it has no extension.
     */
    private toFileName(file: UploadFile): string {
        return file.extension ? `${file.currentName}.${file.extension}` : file.currentName;
    }

    /**
     * A file's name for confirmation copy, its base name truncated so long names don't overflow.
     *
     * @param file - The picked file.
     * @returns `name….ext` when the base name is too long, else the full name.
     */
    private toDisplayName(file: UploadFile): string {
        const name = file.currentName;
        const base =
            name.length > UPLOADER_CONFIRM_NAME_LIMIT
                ? `${name.slice(0, UPLOADER_CONFIRM_NAME_LIMIT)}…`
                : name;
        return file.extension ? `${base}.${file.extension}` : base;
    }

    /** Shows the stepper under the header title and swaps the subtitle when asked to. */
    private syncWizardHeader(): void {
        const host = this.hostRef.nativeElement;
        const header = host.querySelector<HTMLElement>('.uploader__header');
        if (!header) return;

        const title = this.headerTitle();
        const titleEl = header.querySelector<HTMLElement>('.uploader__title');
        if (title && titleEl && titleEl.textContent !== title) titleEl.textContent = title;

        const subtitle = this.headerSubtitle();
        const subtitleEl = header.querySelector<HTMLElement>('.uploader__subtitle');
        if (subtitle && subtitleEl && subtitleEl.textContent !== subtitle) {
            subtitleEl.textContent = subtitle;
        }

        const steps = this.wizardSteps();
        let stepper = host.querySelector<HTMLElement>('.uploader__wizard');
        if (!steps.length) {
            stepper?.remove();
            return;
        }
        const key = `${steps.join('|')}#${this.wizardStep()}`;
        if (stepper?.dataset['key'] === key) return;
        stepper?.remove();
        stepper = this.buildStepper(steps, this.wizardStep());
        stepper.dataset['key'] = key;
        header.after(stepper);
    }

    /**
     * Builds the stepper row shown under the header.
     *
     * @param steps - Step names.
     * @param current - Zero-based index of the current step.
     * @returns The stepper element.
     */
    private buildStepper(steps: readonly string[], current: number): HTMLElement {
        const list = document.createElement('ol');
        list.className = 'wizard-stepper uploader__wizard';
        list.setAttribute('data-testid', 'uploader-wizard-stepper');
        steps.forEach((name, index) => {
            const node = document.createElement('li');
            node.className = 'wizard-stepper__node';
            if (index === 0) node.classList.add('wizard-stepper__node--first');
            if (index < current) node.classList.add('wizard-stepper__node--done');
            if (index === current) node.classList.add('wizard-stepper__node--current');
            if (index > 0) {
                const line = document.createElement('span');
                line.className = 'wizard-stepper__line';
                node.append(line);
            }
            const step = document.createElement('span');
            step.className = 'wizard-stepper__step';
            const dot = document.createElement('span');
            dot.className = 'wizard-stepper__dot';
            if (index <= current) dot.classList.add('wizard-stepper__dot--active');
            dot.textContent = index < current ? '✓' : String(index + 1);
            const label = document.createElement('span');
            label.className = 'wizard-stepper__label';
            label.textContent = name;
            step.append(dot, label);
            node.append(step);
            list.append(node);
        });
        return list;
    }

    /** Relabels the primary footer button once files are ready to go. */
    private syncPrimaryLabel(): void {
        const label = this.primaryLabel();
        if (!label) return;
        const buttons = this.hostRef.nativeElement.querySelectorAll<HTMLButtonElement>(
            '.uploader__footer ntv-button > button',
        );
        const primary = buttons[1];
        if (primary && !primary.disabled) this.setButtonText(primary, label);
    }

    /** Shows, updates or removes the status text at the left of the pantry footer. */
    private syncFooterStatus(): void {
        const footer = this.hostRef.nativeElement.querySelector<HTMLElement>('.uploader__footer');
        if (!footer) return;

        const text = this.footerStatus();
        let status = footer.querySelector<HTMLElement>(':scope > .uploader__status');
        if (!text) {
            status?.remove();
            return;
        }
        if (!status) {
            status = document.createElement('span');
            status.className = 'uploader__status';
            status.setAttribute('data-testid', 'uploader-footer-status');
            const spinner = document.createElement('img');
            spinner.src = 'assets/icons/loading-spinner.svg';
            spinner.alt = '';
            spinner.className = 'uploader__status-spinner';
            const label = document.createElement('span');
            label.className = 'uploader__status-text';
            status.append(spinner, label);
            footer.prepend(status);
        }
        status.classList.toggle('uploader__status--idle', !this.footerStatusLoading());
        const label = status.querySelector<HTMLElement>('.uploader__status-text');
        if (label && label.textContent !== text) label.textContent = text;
    }

    /**
     * Background mode: keeps the footer buttons working in every step and routes their clicks.
     *
     * @remarks
     * The pantry disables its Cancel until an upload starts and turns the primary into a loading
     * button during one; both are re-enabled here, and clicks are caught before the pantry's
     * button swallows them.
     */
    private syncBackgroundFooter(): void {
        const buttons = this.hostRef.nativeElement.querySelectorAll<HTMLButtonElement>(
            '.uploader__footer ntv-button > button',
        );
        const [cancel, primary] = [buttons[0], buttons[1]];
        if (!cancel || !primary) return;

        if (cancel.disabled) cancel.disabled = false;
        cancel.classList.remove('btn--disabled');
        this.setButtonText(
            cancel,
            this.batchSettled()
                ? BACKGROUND_UPLOADER_LABELS.uploadMore
                : BACKGROUND_UPLOADER_LABELS.cancel,
        );
        if (primary.disabled && this.isPrimaryOverridden()) primary.disabled = false;

        if (cancel.dataset['backgroundFooter'] !== 'true') {
            cancel.dataset['backgroundFooter'] = 'true';
            cancel.addEventListener('click', (event) => this.onBackgroundCancel(event), true);
        }
        if (primary.dataset['backgroundFooter'] !== 'true') {
            primary.dataset['backgroundFooter'] = 'true';
            primary.addEventListener('click', (event) => this.onBackgroundPrimary(event), true);
        }
    }

    /**
     * Whether the primary button runs our action instead of the pantry's upload.
     *
     * @returns True mid-upload or after the upload finished.
     */
    private isPrimaryOverridden(): boolean {
        return !!this.uploaderComponent()?.isUploading() || this.batchSettled();
    }

    /**
     * Footer Cancel: Upload More once finished; otherwise the same rules as the close button.
     *
     * @param event - The click.
     */
    private onBackgroundCancel(event: MouseEvent): void {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (this.batchSettled() && !this.externallyUploading()) this.uploadMore.emit();
        else this.requestClose();
    }

    /**
     * Footer primary: Continue in Background mid-upload, Done once finished; otherwise the
     * pantry's own Upload.
     *
     * @param event - The click.
     */
    private onBackgroundPrimary(event: MouseEvent): void {
        if (!this.isPrimaryOverridden()) return;
        event.preventDefault();
        event.stopImmediatePropagation();

        if (this.batchSettled()) this.requestClose();
        else this.minimizeRequested.emit();
    }

    /**
     * Replaces a pantry button's static label text.
     *
     * @param button - The native button.
     * @param text - The new label.
     */
    private setButtonText(button: HTMLButtonElement, text: string): void {
        const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT, {
            acceptNode: (node) =>
                node.nodeValue?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP,
        });
        const label = walker.nextNode();
        if (label && label.nodeValue?.trim() !== text) label.nodeValue = text;
    }

    /** Disables minimize unless uploading and routes its clicks to our confirmation */
    private syncMinimizeButton(): void {
        const button =
            this.hostRef.nativeElement.querySelector<HTMLButtonElement>('.uploader__minimize-btn');
        if (!button) return;

        const disabled = !this.backgroundMode() && !this.uploaderComponent()?.isUploading();
        if (button.disabled !== disabled) button.disabled = disabled;

        if (button.dataset['customMinimize'] === 'true') return;
        button.dataset['customMinimize'] = 'true';
        button.addEventListener(
            'click',
            (event: MouseEvent) => {
                event.preventDefault();
                event.stopImmediatePropagation();
                if (this.backgroundMode()) this.minimizeRequested.emit();
                else if (this.uploaderComponent()?.isUploading())
                    this.closeConfirmMode.set('minimize');
            },
            true,
        );
    }

    /** Shows the full file names as the close confirmation message's tooltip when truncated */
    private syncCloseConfirmTooltip(): void {
        const message = this.hostRef.nativeElement.querySelector<HTMLElement>(
            '.uploader__close-confirm .modal__confirmation-message',
        );
        if (!message) return;

        const tooltip = this.closeConfirmTooltip();
        if (tooltip) message.title = tooltip;
        else message.removeAttribute('title');
    }

    /** Keeps the close (X) enabled mid-upload and routes its clicks through {@link requestClose} */
    private forceEnableCloseButton(): void {
        const button =
            this.hostRef.nativeElement.querySelector<HTMLButtonElement>('.uploader__close-btn');
        if (!button) return;

        if (button.disabled) button.disabled = false;

        if (button.dataset['forceClose'] === 'true') return;
        button.dataset['forceClose'] = 'true';
        button.addEventListener(
            'click',
            (event: MouseEvent) => {
                event.preventDefault();
                event.stopImmediatePropagation();
                this.requestClose();
            },
            true,
        );
    }

    /** Pantry uploader instances whose `uploadButtonDisabled` has already been replaced */
    private patchedUploaders = new WeakSet<Uploader>();

    /**
     * Keeps the pantry's validation error banner from locking the Upload button.
     * We override the component pantry's version for disabling the upload button via
     * the `uploadButtonDisabled` computed property. Since showing the banner makes the upload button
     * stay disabled.
     *
     * @param uploader - The pantry uploader instance to patch.
     */
    private ignoreValidationBannerForUploadButton(uploader: Uploader): void {
        if (this.patchedUploaders.has(uploader)) return;
        this.patchedUploaders.add(uploader);

        const uploadButtonDisabled = computed(() => {
            if (this.backgroundMode() && (uploader.isUploading() || this.batchSettled()))
                return false;
            return (
                uploader.selectedForUpload().length === 0 ||
                uploader.isUploading() ||
                uploader.isCheckingDuplicates() ||
                uploader.hasSelectedBlockedFiles() ||
                uploader.hasSelectedDuplicates() ||
                uploader.noProviderConfigured()
            );
        });
        Object.defineProperty(uploader, 'uploadButtonDisabled', {
            value: uploadButtonDisabled,
            configurable: true,
        });

        const pantryLabel = uploader.footerActionLabel;
        const footerActionLabel = computed<string>(() => {
            if (!this.backgroundMode()) return pantryLabel();
            if (uploader.isUploading()) return BACKGROUND_UPLOADER_LABELS.continue;
            if (this.batchSettled()) return BACKGROUND_UPLOADER_LABELS.done;
            return pantryLabel();
        });
        Object.defineProperty(uploader, 'footerActionLabel', {
            value: footerActionLabel,
            configurable: true,
        });
    }

    /** Holds the funciton reference to be called to cancel ongoing upload */
    private cancelUpload?: () => void;

    /**
     * Handles the closure of the uploader modal by resetting all transient state.
     * * This method performs the following cleanup:
     * 1. Closes the UI overlay.
     * 2. Clears the list of identified duplicate files.
     * 3. Resets collision tracking (Sets and Maps) to ensure a fresh state for the next session.
     * 4. Notifies the parent component that the uploader has been dismissed.
     */
    protected onUploaderClose(): void {
        // Stops any in-flight duplicate check immediately — filesSelected$ is debounced,
        // so a superseding emission wouldn't switchMap-cancel it fast enough here.
        this.cancelDuplicateCheck$.next();
        this.renameCheckSub?.unsubscribe();
        this.showUploader.set(false);
        this.duplicateFiles.set([]);
        this.isCheckingDuplicates.set(false);
        this.dbFoundFileNames.set(new Set());
        this.resolvedDuplicates.clear();
        this.claimedStems.clear();
        this.publishedDuplicateIds.clear();
        this.videoDefaultsApplied.clear();
        this.knownFileIds.clear();
        this.acceptedSuggestions.clear();
        this.suggestionSources.clear();
        this.activeBatchIds.set([]);
        this.batchSettled.set(false);
        this.closeUploader.emit();
    }

    /**
     * Handles newly selected files (from selection or drag and drop). Video-optimize
     * defaults are applied immediately; the duplicate check itself is pushed through
     * {@link filesSelected$} (debounced) since the pantry fires this once per file during
     * a multi-file drop, not once for the whole batch.
     *
     * @param selection - The newly selected files to evaluate for duplicates.
     */
    protected onFilesSelected(selection: UploadFile[]): void {
        if (this.backgroundMode() && this.batchSettled() && !this.externallyUploading())
            this.clearSettledBatch();

        const files = this.restrictToImages() ? this.dropVideos(selection) : selection;

        const newVideoFileIds = files.filter((f) => getMediaType(f) === 'video').map((f) => f.id);
        this.applyVideoOptimizationDefaults(newVideoFileIds);

        // Pantry auto-generates its own naive local suggestion (e.g. "_1") for any newly
        // flagged duplicate the instant it's selected, purely from `existingLibraryNames`
        // — well before our real, backend-driven suggestion is ready. Its suggestion panel
        // falls back to this field whenever our `duplicateFiles` has no match yet for that
        // file, so clearing our own signal isn't enough; clear the field on the file
        // objects themselves so nothing confusing renders during the check. (Blocked/
        // invalid-name files are left alone — their `suggestedRename` is a sanitized name,
        // not a duplicate-numbering guess, and isn't part of this race.)
        const pendingDuplicateIds = new Set(
            files.filter((f) => f.status !== 'uploaded' && f.status !== 'blocked').map((f) => f.id),
        );
        this.uploaderComponent()?.selectedFiles.update((current) =>
            current.map((f) =>
                pendingDuplicateIds.has(f.id) && f.suggestedRename
                    ? { ...f, suggestedRename: undefined }
                    : f,
            ),
        );

        this.filesSelected$.next(files);
    }

    /**
     * @private
     * Drops video files from a fresh selection, for {@link restrictToImages} — including from
     * the pantry's own `selectedFiles` queue, so a rejected file never appears in the panel.
     *
     * @param selection - The files this selection/drop event carried.
     * @returns The selection with any video files removed.
     */
    private dropVideos(selection: UploadFile[]): UploadFile[] {
        const images = selection.filter((f) => getMediaType(f) !== 'video');
        if (images.length === selection.length) return images;

        this.uploaderComponent()?.selectedFiles.update((current) =>
            current.filter((f) => getMediaType(f) !== 'video'),
        );
        return images;
    }

    /**
     * Asks the backend `suggest-name` endpoint for a non-conflicting name per pending
     * file. A file is flagged as a duplicate only when the resolved name differs from
     * the name we sent — meaning the name already exists (in the library, or claimed by
     * a sibling elsewhere in this same batch). Renames are re-validated separately via
     * {@link onFileRenamed}.
     *
     * @param files - The full current selection (from a settled {@link filesSelected$} emission).
     */
    private checkFilesForDuplicates(files: UploadFile[]): Observable<unknown> {
        // Already-uploaded files stay in the pantry uploader's selection list (only their
        // status flips to 'uploaded'), so they keep showing up here on every subsequent
        // selection within the same open session. Exclude them so a completed file can't
        // resurface as a stale duplicate suggestion.
        const pendingFiles = files.filter((f) => f.status !== 'uploaded');

        if (pendingFiles.length === 0) {
            this.duplicateFiles.set([]);
            this.resolvedDuplicates.clear();
            this.claimedStems.clear();
            this.publishedDuplicateIds.clear();
            this.videoDefaultsApplied.clear();
            this.acceptedSuggestions.clear();
            return EMPTY;
        }

        // Drop tracking for files no longer selected (removed since the last pass).
        const pendingIds = new Set(pendingFiles.map((f) => f.id));
        for (const id of [...this.claimedStems.keys()]) {
            if (pendingIds.has(id)) continue;
            this.claimedStems.delete(id);
            this.resolvedDuplicates.delete(id);
            this.acceptedSuggestions.delete(id);
        }

        // Only check files not already resolved by a previous pass. A file's resolution
        // is stable once made, so re-verifying it again on every subsequent selection
        // change is unnecessary, and gets expensive fast as the batch grows.
        const unclaimed = pendingFiles.filter((f) => !this.claimedStems.has(f.id));

        // Every new pick is checked against the backend, never replayed from an earlier
        // resolution — a name suggested for a previous upload is taken by now, so the lowest
        // free suffix has moved on (UAC 6.c).
        const filesToCheck: UploadFile[] = unclaimed;

        if (filesToCheck.length === 0) {
            this.publishDuplicates();
            return EMPTY;
        }

        const claimedNames = new Set<string>([
            ...this.claimedStems.values(),
            ...this.reservedKeys(),
        ]);

        // Processed one at a time (not parallel) so each file's claim is registered
        // before the next file is checked against it.
        const checks$ = filesToCheck.map((f) => {
            const isBlocked = f.status === 'blocked';
            // Raw `currentName` (already extension-free per the pantry), NOT `getUploadFileStem`
            // — that lowercases for comparison, which would destroy the original casing before
            // `preserveCasing` ever gets a chance to keep it in a bumped suggestion.
            //
            // For a blocked file, sanitize with the pantry's own `sanitizeStem` — not this
            // app's own cleanup util — since that's the sanitizer that actually produced the
            // `suggestedRename` the user sees and accepts (it turns spaces into `-`; this app's
            // own util turned them into `_`). Checking a different candidate than the one on
            // screen let an already-taken sanitized name go unflagged as a duplicate.
            //
            // A file that accepted an auto-suggestion is re-resolved from the name the suggestion
            // was made from, so it renumbers instead of re-confirming its current suffix.
            const acceptedFrom = this.acceptedSuggestions.get(f.id);
            const searchName =
                acceptedFrom ?? (isBlocked ? sanitizeStem(f.currentName) : f.currentName);

            return () =>
                this.resolveConflictFreeName(
                    searchName,
                    f.mimeType,
                    f.extension,
                    claimedNames,
                ).pipe(
                    map(({ hasConflict, takenInDb, suggestedTitle, finalStem }) => ({
                        file: f,
                        isAccepted: acceptedFrom !== undefined,
                        isBlocked,
                        hasConflict,
                        takenInDb,
                        suggestedTitle,
                        finalStem,
                        searchName,
                    })),
                );
        });

        return of(...checks$).pipe(
            concatMap((check) => check()),
            toArray(),
            withLoading(this.isCheckingDuplicates),
            takeUntil(this.cancelDuplicateCheck$),
            tap((results) => {
                const blockedCorrections = new Map<string, string>();
                const acceptedRenames = new Map<string, string>();
                const newlyFoundNames = new Set<string>();

                results.forEach(
                    ({
                        file,
                        isAccepted,
                        isBlocked,
                        hasConflict,
                        takenInDb,
                        suggestedTitle,
                        finalStem,
                        searchName,
                    }) => {
                        this.claimedStems.set(file.id, finalStem);

                        // Already accepted: apply the renumbered name directly rather than
                        // flagging the file as a duplicate again.
                        if (isAccepted) {
                            if (suggestedTitle !== file.currentName)
                                acceptedRenames.set(file.id, suggestedTitle);
                            if (!hasConflict) this.acceptedSuggestions.delete(file.id);
                            return;
                        }

                        if (!hasConflict) return;

                        // Feeds the pantry's own local pre-check; every entry needed once,
                        // flushed together below rather than per file. Only names the backend
                        // reported taken — a batch-sibling collision is already caught by the
                        // pantry's own queue check, and would outlive the sibling's removal here.
                        if (takenInDb)
                            newlyFoundNames.add(
                                (file.extension ? `${searchName}.${file.extension}` : searchName)
                                    .trim()
                                    .toLowerCase(),
                            );

                        if (isBlocked) {
                            // Keep BLOCKED status; just feed the pantry a valid rename suggestion
                            blockedCorrections.set(file.id, suggestedTitle);
                        } else {
                            this.resolvedDuplicates.set(file.id, {
                                fileId: file.id,
                                isDuplicate: true,
                                suggestedName: suggestedTitle,
                            });
                            this.suggestionSources.set(file.id, searchName);
                        }
                    },
                );

                if (newlyFoundNames.size > 0)
                    this.dbFoundFileNames.update(
                        (names) => new Set([...names, ...newlyFoundNames]),
                    );

                this.publishDuplicates();

                if (acceptedRenames.size > 0) {
                    this.uploaderComponent()?.selectedFiles.update((current) =>
                        current.map((f) => {
                            const renamed = acceptedRenames.get(f.id);
                            return renamed ? { ...f, currentName: renamed } : f;
                        }),
                    );
                }

                if (blockedCorrections.size > 0) {
                    this.uploaderComponent()?.selectedFiles.update((current) =>
                        current.map((f) => {
                            const corrected = blockedCorrections.get(f.id);
                            return corrected ? { ...f, suggestedRename: corrected } : f;
                        }),
                    );
                }
            }),
        );
    }

    /**
     * Checks a candidate filename against the backend {@link suggestNameSource} endpoint. A
     * conflict means the backend proposed a different filename — i.e. the requested name
     * already exists.
     *
     * @param name - The candidate filename, without extension.
     * @param mimeType - The file's raw (browser-reported) mime type.
     * @param extension - The file's extension, used to compare stems consistently.
     */
    private checkNameConflict(
        name: string,
        mimeType: string,
        extension?: string,
    ): Observable<{ hasConflict: boolean; response: SuggestNameResponse | null }> {
        const searchStem = this.getComparableStem(name, extension);
        const mimeKey = this.toMimeKey(mimeType, extension);

        return this.requestSuggestedName(name, mimeKey).pipe(
            map((response) => {
                const suggestedStem = this.getComparableStem(response.suggestedFileName, extension);
                return { hasConflict: suggestedStem !== searchStem, response };
            }),
            catchError(() => of({ hasConflict: false, response: null })),
        );
    }

    /**
     * Resolves a name for a candidate that is free of both backend conflicts and
     * collisions with files already claimed earlier in this same batch. The backend
     * only knows about persisted content — it has no visibility into sibling files
     * still sitting unsaved locally in the same upload batch — so two files checked
     * independently can otherwise both be told the same "next available" name.
     *
     * @param searchName - The candidate filename to check.
     * @param mimeType - The file's raw mime type.
     * @param extension - The file's extension.
     * @param claimedNames - Stems already spoken for by earlier files in this batch; mutated as names are claimed.
     */
    private resolveConflictFreeName(
        searchName: string,
        mimeType: string,
        extension: string | undefined,
        claimedNames: Set<string>,
    ): Observable<{
        hasConflict: boolean;
        takenInDb: boolean;
        suggestedTitle: string;
        finalStem: string;
    }> {
        const originalStem = this.getComparableStem(searchName, extension);
        return this.resolveConflictFreeNameAttempt(
            originalStem,
            searchName,
            mimeType,
            extension,
            claimedNames,
            0,
            false,
        );
    }

    /**
     * Recursive attempt loop backing {@link resolveConflictFreeName}. Re-verifies against
     * the backend each time the candidate name is bumped, so a locally disambiguated
     * suggestion is never handed out without confirming the backend also considers it free.
     *
     * @param originalStem - Comparable stem of the name originally requested; `hasConflict` is computed relative to this, not the current attempt.
     * @param attemptName - The name being checked on this attempt (bumped on each retry).
     * @param mimeType - The file's raw mime type.
     * @param extension - The file's extension.
     * @param claimedNames - Stems already spoken for by earlier files in this batch; mutated as names are claimed.
     * @param depth - Current retry count; caps recursion so a persistently broken backend response can't loop forever.
     * @param takenInDb - Whether the backend reported the original name taken; set from the first attempt and carried through retries.
     */
    private resolveConflictFreeNameAttempt(
        originalStem: string,
        attemptName: string,
        mimeType: string,
        extension: string | undefined,
        claimedNames: Set<string>,
        depth: number,
        takenInDb: boolean,
    ): Observable<{
        hasConflict: boolean;
        takenInDb: boolean;
        suggestedTitle: string;
        finalStem: string;
    }> {
        const attemptStem = this.getComparableStem(attemptName, extension);

        return this.checkNameConflict(attemptName, mimeType, extension).pipe(
            switchMap(({ hasConflict, response }) => {
                const originalTakenInDb = depth === 0 ? hasConflict : takenInDb;
                const rawCandidateTitle =
                    hasConflict && response
                        ? this.preserveCasing(attemptName, response.suggestedTitle)
                        : attemptName;
                // Clamped to MAX_FILENAME_LENGTH (matching the pantry uploader's own rename-stem
                // cap) so a suffix bump never pushes `stem.ext` past it — the base is shaved from
                // its middle, keeping the suffix intact, per UAC 3.b.
                const candidateTitle = this.clampStemLength(rawCandidateTitle, extension);
                const candidateStem = this.getComparableStem(candidateTitle, extension);
                // Extension-scoped: same stem, different extension is not a collision
                // (e.g. test_duplicate.png vs test_duplicate.mp4 are different files).
                const claimKey = this.getClaimKey(candidateStem, extension);

                // The backend can report a conflict but echo back the same name it was
                // just asked about (a non-incrementing suggestion) — that doesn't resolve
                // anything. Treat that the same as a batch-sibling collision: bump locally
                // and re-verify, bounded so a persistently broken backend response can't
                // loop forever.
                const backendDidNotIncrement = hasConflict && candidateStem === attemptStem;
                if ((backendDidNotIncrement || claimedNames.has(claimKey)) && depth < 25) {
                    // Jumps past the higher of the tried suffix and the backend's answer, then skips
                    // names already claimed in this batch locally, so each retry is one request
                    // instead of walking every taken suffix one call at a time.
                    return this.resolveConflictFreeNameAttempt(
                        originalStem,
                        this.nextUnclaimedName(
                            attemptName,
                            candidateTitle,
                            extension,
                            claimedNames,
                        ),
                        mimeType,
                        extension,
                        claimedNames,
                        depth + 1,
                        originalTakenInDb,
                    );
                }

                claimedNames.add(claimKey);
                return of({
                    hasConflict: candidateStem !== originalStem,
                    takenInDb: originalTakenInDb,
                    suggestedTitle: candidateTitle,
                    finalStem: claimKey,
                });
            }),
        );
    }

    /**
     * Picks the next candidate above both the tried name and the backend's answer, skipping
     * names already claimed in this batch without a backend round trip.
     *
     * @param attemptName - The name just checked.
     * @param candidateTitle - The backend's suggestion for that name.
     * @param extension - The file's extension.
     * @param claimedNames - Claim keys already taken in this batch.
     * @returns The next unclaimed name to verify against the backend.
     */
    private nextUnclaimedName(
        attemptName: string,
        candidateTitle: string,
        extension: string | undefined,
        claimedNames: Set<string>,
    ): string {
        const suffixOf = (name: string): number => Number(name.match(/_(\d+)$/)?.[1] ?? 1);
        const base = attemptName.replace(/_\d+$/, '');
        let suffix = Math.max(suffixOf(attemptName), suffixOf(candidateTitle)) + 1;
        let next = this.clampStemLength(`${base}_${suffix}`, extension);

        while (
            claimedNames.has(this.getClaimKey(this.getComparableStem(next, extension), extension))
        ) {
            suffix++;
            next = this.clampStemLength(`${base}_${suffix}`, extension);
        }
        return next;
    }

    /**
     * Shaves characters from the middle of a stem's base — keeping its trailing numeric
     * suffix (e.g. `_1`, `_10`) intact — so `stem.ext` never exceeds {@link MAX_FILENAME_LENGTH}.
     *
     * @remarks
     * Mirrors the pantry uploader's own rename-stem cap (UAC 3.b): a hard ceiling that counts
     * the extension and any duplicate-collision suffix, trimming the base rather than the
     * suffix so `…long_name.mp4` becomes `…long_na_1.mp4`, not `…long_name_.mp4` losing the
     * number.
     * @param stem - The candidate stem, with or without a trailing `_N` suffix.
     * @param extension - The file's extension, without its leading dot.
     * @returns The stem, shortened if needed to fit the cap.
     */
    private clampStemLength(stem: string, extension?: string): string {
        const extBudget = extension ? extension.length + 1 : 0;
        const budget = UploaderComponent.MAX_FILENAME_LENGTH - extBudget;
        if (stem.length <= budget) return stem;

        const suffixMatch = stem.match(/_\d+$/);
        const suffix = suffixMatch?.[0] ?? '';
        const base = suffix ? stem.slice(0, -suffix.length) : stem;
        const maxBaseLength = Math.max(0, budget - suffix.length);

        const head = Math.ceil(maxBaseLength / 2);
        const tail = maxBaseLength - head;
        const trimmedBase =
            tail > 0 ? `${base.slice(0, head)}${base.slice(-tail)}` : base.slice(0, head);
        return `${trimmedBase}${suffix}`;
    }

    /** Hard ceiling for `stem.ext`, matching the pantry uploader's own rename-stem cap (UAC 3.b). */
    private static readonly MAX_FILENAME_LENGTH = 80;

    /**
     * Rebuilds a backend-suggested rename using the casing the user actually typed or picked,
     * keeping only the numeric suffix the backend proposed.
     *
     * @remarks
     * The duplicate CHECK is rightly case-insensitive (`Spider_2` correctly conflicts with an
     * existing `spider_2`), but the backend's own suggestion for what to rename TO often
     * normalizes casing (e.g. always lowercase) — accepted verbatim, that silently overwrites
     * a user's deliberate casing the moment a further bump is needed. Falls back to the
     * backend's suggestion unchanged if it carries no recognizable numeric suffix to graft
     * the original casing onto.
     *
     * @param original - The name actually typed/picked, in its original casing.
     * @param backendSuggestion - The backend's own suggested title for the same conflict.
     */
    private preserveCasing(original: string, backendSuggestion: string): string {
        const suffixMatch = backendSuggestion.match(/_(\d+)$/);
        if (!suffixMatch) return backendSuggestion;

        const originalBase = original.replace(/_(\d+)$/, '');
        return `${originalBase}_${suffixMatch[1]}`;
    }

    /**
     * Re-validates a file's name against the backend after the pantry uploader's inline
     * rename flow confirms a rename, so the local {@link existingLibraryNames} pre-check
     * doesn't have the final say.
     *
     * @param event - The rename details emitted by the pantry uploader.
     */
    protected onFileRenamed(event: RenamedFileEvent): void {
        const file = this.uploaderComponent()
            ?.selectedFiles()
            .find((f) => f.id === event.fileId);
        if (!file) return;

        this.acceptedSuggestions.delete(event.fileId);
        this.renameCheckSub?.unsubscribe();

        this.renameCheckSub = this.checkNameConflict(event.newName, file.mimeType, event.extension)
            .pipe(withLoading(this.isCheckingDuplicates), takeUntilDestroyed(this.destroyRef))
            .subscribe(({ hasConflict, response }) => {
                const suggestedTitle =
                    hasConflict && response
                        ? this.preserveCasing(event.newName, response.suggestedTitle)
                        : undefined;
                const finalStem = suggestedTitle
                    ? this.getComparableStem(suggestedTitle, event.extension)
                    : this.getComparableStem(event.newName, event.extension);
                this.claimedStems.set(event.fileId, this.getClaimKey(finalStem, event.extension));

                if (hasConflict && suggestedTitle) {
                    // Typed name is confirmed taken; feed it to the pantry's local pre-check so
                    // typing it again is rejected there instead of passing without a recheck.
                    this.addDbFoundFileName(
                        this.getComparableStem(event.newName, event.extension),
                        event.extension,
                    );
                    this.suggestionSources.set(event.fileId, event.newName);
                    this.resolvedDuplicates.set(event.fileId, {
                        fileId: event.fileId,
                        isDuplicate: true,
                        suggestedName: suggestedTitle,
                    });
                } else {
                    this.resolvedDuplicates.delete(event.fileId);
                }
                this.publishDuplicates();
            });
    }

    /**
     * @private
     * Records a name confirmed taken in the database as a full file name, so the pantry's
     * manual-rename check rejects it too.
     *
     * @param stem - The taken name, without extension.
     * @param extension - The file's extension, when it has one.
     * @returns {void}
     */
    private addDbFoundFileName(stem: string, extension?: string): void {
        const fileName = (extension ? `${stem}.${extension}` : stem).trim().toLowerCase();
        this.dbFoundFileNames.update((names) => new Set(names).add(fileName));
    }

    /**
     * @private
     * Asks the backend matching {@link suggestNameSource} for a non-conflicting name.
     *
     * @param title - The desired title, without extension.
     * @param mimeType - The file's mime type; the lookup is scoped by it.
     * @returns Observable of the suggested title and fileName.
     */
    private requestSuggestedName(title: string, mimeType: string): Observable<SuggestNameResponse> {
        return this.mediaLibraryService.suggestName(title, mimeType, this.suggestNameSource());
    }

    /**
     * @private
     * Pushes the merged duplicate results to the pantry uploader.
     *
     * @remarks
     * A file that is no longer a duplicate is retracted with an explicit
     * `isDuplicate: false` rather than dropped: the pantry leaves any file its results
     * array doesn't mention exactly as it was, and skips the array entirely when it is
     * empty, so silence reads as "nothing changed" and not as "resolved".
     */
    private publishDuplicates(): void {
        const merged = new Map<string, DuplicateResult>(this.resolvedDuplicates);
        const retractedIds = new Set<string>();

        for (const fileId of this.publishedDuplicateIds) {
            if (merged.has(fileId)) continue;
            merged.set(fileId, { fileId, isDuplicate: false });
            retractedIds.add(fileId);
        }
        this.clearRetractedFlags(retractedIds);
        merged.forEach((result) => {
            if (result.isDuplicate) this.publishedDuplicateIds.add(result.fileId);
        });

        this.duplicateFiles.set([...merged.values()]);
    }

    /**
     * @private
     * Clears the duplicate flag and stale suggestion straight off the pantry's queue for
     * files that stopped being duplicates.
     *
     * @remarks
     * The pantry ignores an `isDuplicate: false` result for a file that still carries a
     * `suggestedRename`, and never clears `isDuplicate` once set — so after the file that held
     * the original name is removed, the next same-named file would keep its old flag and
     * suggestion. Blocked files are left alone; their `suggestedRename` is a sanitized name.
     *
     * @param fileIds - Ids of the files whose duplicate flag was retracted.
     */
    private clearRetractedFlags(fileIds: ReadonlySet<string>): void {
        if (fileIds.size === 0) return;

        this.uploaderComponent()?.selectedFiles.update((current) => {
            let changed = false;
            const next = current.map((f) => {
                if (!fileIds.has(f.id) || f.status === 'blocked') return f;
                if (!f.isDuplicate && !f.suggestedRename && f.status !== 'duplicate') return f;

                changed = true;
                return {
                    ...f,
                    isDuplicate: false,
                    suggestedRename: undefined,
                    status: f.status === 'duplicate' ? 'pending' : f.status,
                };
            });
            return changed ? next : current;
        });
    }

    /**
     * @private
     * Retracts a duplicate flag once the pantry's own "Accept"/"Accept all" buttons have
     * already applied it to the file locally (see the {@link effect} that calls this — those
     * buttons emit no event this wrapper can observe, so this is the only way to notice).
     *
     * @param files - The pantry's own live selection, read reactively.
     */
    private reconcileAcceptedDuplicates(files: UploadFile[]): void {
        let changed = false;

        for (const file of files) {
            const pending = this.resolvedDuplicates.get(file.id);
            if (!pending?.suggestedName) continue;

            const isNowResolved =
                this.getComparableStem(file.currentName, file.extension) ===
                this.getComparableStem(pending.suggestedName, file.extension);
            if (!isNowResolved) continue;

            this.resolvedDuplicates.delete(file.id);
            this.claimedStems.set(
                file.id,
                this.getClaimKey(this.getUploadFileStem(file), file.extension),
            );
            if (file.status !== 'blocked')
                this.acceptedSuggestions.set(
                    file.id,
                    this.suggestionSources.get(file.id) ?? file.originalName,
                );
            changed = true;
        }

        if (changed) this.publishDuplicates();
    }

    /**
     * Frees the claims of files removed from the pantry's list and re-resolves every
     * still-pending duplicate, so the remaining ones renumber to the lowest free suffix
     * Deselected files stay in the list, so deselecting never triggers this.
     *
     * @remarks
     * Files with an unaccepted suggestion and files that accepted an auto-suggestion are
     * re-resolved; manually renamed and non-duplicate files keep their claims. A pending file that no longer collides is
     * retracted by {@link publishDuplicates}, since its id stays in {@link publishedDuplicateIds}.
     *
     * @param files - The pantry's current, live selection.
     */
    private releaseRemovedFiles(files: UploadFile[]): void {
        const currentIds = new Set(files.map((f) => f.id));
        const removedIds = [...this.knownFileIds].filter((id) => !currentIds.has(id));
        this.knownFileIds = currentIds;
        if (removedIds.length === 0) return;

        for (const id of removedIds) {
            this.claimedStems.delete(id);
            this.resolvedDuplicates.delete(id);
            this.publishedDuplicateIds.delete(id);
            this.videoDefaultsApplied.delete(id);
            this.acceptedSuggestions.delete(id);
            this.suggestionSources.delete(id);
        }

        for (const id of [...this.resolvedDuplicates.keys(), ...this.acceptedSuggestions.keys()]) {
            this.claimedStems.delete(id);
            this.resolvedDuplicates.delete(id);
        }

        this.filesSelected$.next(files);
    }

    /**
     * Applies the default optimize toggle to selected video files so the
     * Video Optimization panel appears immediately after selection.
     *
     * @param fileIds - Optional ids to limit updates to the files from the latest selection event.
     */
    private applyVideoOptimizationDefaults(fileIds: string[]): void {
        const uploader = this.uploaderComponent();
        if (!uploader || fileIds.length === 0) return;

        const targetIds = new Set(fileIds);
        const defaultOptimize = this.defaultOptimizeVideo();

        uploader.selectedFiles.update((current) => {
            let changed = false;
            const next = current.map((f) => {
                if (!targetIds.has(f.id) || getMediaType(f) !== 'video') return f;
                if (this.videoDefaultsApplied.has(f.id)) return f;

                this.videoDefaultsApplied.add(f.id);
                if (f.optimizeVideo === defaultOptimize) return f;

                changed = true;
                return { ...f, optimizeVideo: defaultOptimize };
            });
            return changed ? next : current;
        });
    }

    /**
     * Normalizes a filename to a comparable stem (lowercase, no extension).
     *
     * @param name - Raw filename or title from the API or upload file.
     * @param extension - Optional extension when `name` does not include it.
     * @returns Lowercase stem used for duplicate comparison.
     */
    private getComparableStem(name: string, extension?: string): string {
        let stem = name.trim().toLowerCase();
        if (extension) {
            const suffix = `.${extension.toLowerCase()}`;
            if (stem.endsWith(suffix)) {
                stem = stem.slice(0, -suffix.length);
            }
        }
        const lastDot = stem.lastIndexOf('.');
        return lastDot === -1 ? stem : stem.substring(0, lastDot);
    }

    /**
     * Returns the comparable stem for an upload file.
     *
     * @param file - Selected upload file from the pantry uploader.
     * @returns Normalized stem for duplicate checks.
     */
    private getUploadFileStem(file: UploadFile): string {
        return this.getComparableStem(file.currentName, file.extension);
    }

    /**
     * @private
     * Builds the key used to track a claimed name across a batch. Two files can
     * legitimately share the same stem as long as their extensions differ (e.g.
     * `test_duplicate.png` and `test_duplicate.mp4` are different files, not a
     * collision) — so the claim key includes the extension, unlike the bare stem
     * used for a single file's own conflict comparison.
     *
     * @param stem - Normalized, extension-free name.
     * @param extension - The file's extension, when known.
     * @returns Composite claim key.
     */
    private getClaimKey(stem: string, extension?: string): string {
        return extension ? `${stem}.${extension.toLowerCase()}` : stem;
    }

    /**
     * @private
     * The mime type a name is claimed under.
     *
     * @remarks
     * Normalized the way the app registers uploaded content (`image/jpg` for a `.jpg`, which
     * the browser reports as `image/jpeg`). Without it a held blob's reserved key never
     * matches a freshly picked `.jpg`, and the `suggest-name` lookup is scoped by a type no
     * row was ever stored under.
     *
     * @param mimeType - Raw mime type.
     * @param extension - The file's extension, when known.
     * @returns The normalized, lowercase mime type.
     */
    private toMimeKey(mimeType: string, extension?: string): string {
        return normalizeFileType(mimeType, extension).toLowerCase();
    }

    /**
     * @private
     * The extension of a file name, without its leading dot.
     *
     * @param fileName - Full file name, or `undefined` when the caller has none.
     * @returns The lowercase extension, or `undefined` when the name carries none.
     */
    private getExtension(fileName?: string): string | undefined {
        if (!fileName) return undefined;
        const lastDot = fileName.lastIndexOf('.');
        return lastDot > 0 ? fileName.slice(lastDot + 1).toLowerCase() : undefined;
    }

    /**
     * Cancels the current file upload if one is in progress.
     * Invokes the cancel callback and resets it to undefined afterward
     * to prevent duplicate cancellation attempts.
     */
    protected onCancelUpload(): void {
        this.cancelUpload?.();
        this.cancelUpload = undefined;
    }

    /**
     * Aborts the in-flight upload from outside the modal (e.g. the background upload toast).
     * Once cancelled, no further progress/success/error callbacks fire, so the parent never
     * receives an `onUploadSuccess` and no content record is created.
     */
    public cancelActiveUpload(): void {
        this.onCancelUpload();
    }

    /**
     * Hands the files to the caller's {@link uploadHandler} and mirrors its progress in the modal.
     *
     * @param handler - Runs the transfer and returns a cancel for the batch.
     * @param files - The files to upload.
     */
    private runExternalUpload(handler: UploadTransferHandler, files: UploadFile[]): void {
        this.activeBatchIds.set(files.map((f) => f.id));
        this.uploadStarted.emit(files);

        // Closing the modal clears the batch ids, so a handed-off batch stops mirroring here
        const isMirrored = (fileId: string): boolean => this.activeBatchIds().includes(fileId);

        const cancelBatch = handler(files, {
            onProgress: (fileId, percent) => {
                if (isMirrored(fileId)) this.uploaderComponent()?.updateProgress(fileId, percent);
            },
            onSaved: (fileId, url) => {
                if (!isMirrored(fileId)) return;
                this.uploaderComponent()?.markFileUploaded(fileId, url);
                const file = files.find((f) => f.id === fileId);
                if (file) this.addDbFoundFileName(this.getUploadFileStem(file), file.extension);
            },
            onError: (fileId, error) => {
                if (isMirrored(fileId)) this.uploaderComponent()?.markFileError(fileId, error);
            },
        });

        this.onCancelUpload = () => {
            cancelBatch();
            this.activeBatchIds.set([]);
            this.uploadCancelled.emit();
        };
    }

    /**
     * Initiates the upload process for the provided files.
     * Sets up a cancellation mechanism that halts any further progress,
     * success, or error updates if the upload is cancelled mid-flight.
     *
     * @param files - The list of files to be uploaded.
     */
    protected onUploadFiles(files: UploadFile[]): void {
        // On the Specific Folder tab, a caller that requires a folder pick blocks the upload here
        // — before anything is sent anywhere — rather than letting it upload to some default
        // destination the user never chose.
        if (this.isFolderPickRequired()) {
            this.uploadBlocked.emit();
            return;
        }

        // Deferred mode: hand the raw files (with blobs) back and close — no cloud upload.
        if (this.deferUpload()) {
            this.filesDeferred.emit(files);
            this.onUploaderClose();
            return;
        }

        const handler = this.uploadHandler();
        if (handler) {
            this.runExternalUpload(handler, files);
            return;
        }

        // Flag indicating if the upload has been cancelled
        let cancelled = false;
        let triggerFilestackAbort: (() => void) | undefined;

        // Set the cancel upload callback
        this.onCancelUpload = () => {
            cancelled = true;
            this.activeBatchIds.set([]);
            triggerFilestackAbort?.();
            this.uploadCancelled.emit();
        };

        this.activeBatchIds.set(files.map((f) => f.id));
        this.uploadStarted.emit(files);

        this.filestackService.uploadFiles(
            files,
            this.uploadConfig() ?? getUploaderConfig(this.env),
            (fileId, percent) => {
                if (cancelled) return;
                this.uploaderComponent()?.updateProgress(fileId, percent);
                const uploadingFile = files.find((f) => f.id === fileId);
                this.uploadProgress.emit({
                    fileId,
                    fileName: uploadingFile?.currentName ?? '',
                    percent,
                });
            },
            (fileId, cdnUrl, s3Url, uuid, optimizeVideo, handle, media) => {
                if (cancelled) return;

                const file = files.find((f) => f.id === fileId);

                /**
                 * Emit the uploaded file/object and
                 * a callback function to trigger when the it has been save to the database really
                 */
                if (file && media) {
                    this.onUploadSuccess.emit({
                        file: {
                            ...file,
                            mimeType: normalizeFileType(file.mimeType, file.extension),
                            url: cdnUrl,
                            s3Url,
                            uuid,
                            optimizeVideo: optimizeVideo ?? file.optimizeVideo,
                            handle,
                        },
                        media,
                        cb: (fileId, url) => {
                            this.uploaderComponent()?.markFileUploaded(fileId, url);
                            // Confirmed on the server now — feed it back into the pre-check
                            // so a later selection in this same session knows it's taken.
                            this.addDbFoundFileName(this.getUploadFileStem(file), file.extension);
                        },
                    });
                }
            },
            (fileId, error) => {
                if (cancelled) return;
                this.uploaderComponent()?.markFileError(fileId, error);
                this.uploadError.emit({ fileId, error });
            },
            (cancelRegistration) => {
                // Allows us to natively abort backend filestack HTTP requests.
                triggerFilestackAbort = cancelRegistration;
            },
        );
    }
}
