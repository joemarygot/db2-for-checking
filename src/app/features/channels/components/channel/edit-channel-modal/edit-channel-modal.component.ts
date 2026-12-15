/** Angular Imports */
import { DOCUMENT } from '@angular/common';
import {
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    input,
    OnDestroy,
    output,
    Renderer2,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';

/** Third Party Imports */
import { Autocomplete, Button, Input, Modal } from '@ntv360/component-pantry';
import { catchError, EMPTY, from, map, Observable, of, switchMap } from 'rxjs';

/** Core Imports */
import { ChannelService, CreateChannelRequest, FilestackUploadService } from '@core';

/** Shared Imports */
import { AiImageModalComponent, SavingModalComponent, UnsavedModalComponent } from '@shared';
import { SVG_ICONS } from '@shared/constants';
import {
    buildGenreChipColorRules,
    ImageFileRejection,
    validateStillImageFile,
    withLoading,
    withMinimumDuration,
} from '@shared/utils';

/** Local Imports */
import { resolveChannelDefaultThumbnailUrl } from '@features/channels/channels.util';
import { THUMBNAIL_REJECTION_MESSAGES } from '@features/channels/constants';
import { GenreItem, GenreObject } from '../channels-list/channels-list.interfaces';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Option row consumed by the genre picker. */
interface GenreSelectOption {
    label: string;
    value: string;
}

/** Image types Filestack is handed for a channel thumbnail. */
const ALLOWED_THUMBNAIL_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png']);

/** `accept` list for the hidden file input, mirroring {@link ALLOWED_THUMBNAIL_MIME_TYPES}. */
const THUMBNAIL_ACCEPT = 'image/png,image/jpeg';

/**
 * How long the blocking save modal stays up at minimum. A patch that resolves in well under a
 * second would otherwise flash the modal on and straight back off, reading as a glitch rather
 * than as confirmation that the save was picked up.
 */
const MIN_SAVE_MODAL_MS: number = 2000;

/**
 * Placeholder `metadata.genre` carries when a channel resolved no genre at all — the list
 * mapper writes the em dash rather than leaving the field out.
 */
const EMPTY_GENRE_PLACEHOLDER: string = '—';

/**
 * Reads a channel's genres as picker rows.
 *
 * @remarks
 * `genreObjects` already carries id and name together, so it is preferred. `metadata.genre`
 * holds only the first genre id and is the fallback for rows the list mapper could not resolve
 * against the master list.
 *
 * @param channel - Channel being edited.
 * @param genres - Master genre list, used to name a bare id.
 * @returns The channel's genres as `{ label, value }` rows.
 */
function resolveChannelGenreOptions(
    channel: GenreItem | null,
    genres: GenreObject[],
): GenreSelectOption[] {
    if (!channel) return [];

    const fromObjects = (channel.genreObjects ?? [])
        .filter((genre) => !!genre.genreId)
        .map((genre) => ({ label: genre.genreName, value: genre.genreId }));

    if (fromObjects.length > 0) return fromObjects;

    const firstGenreId = channel.metadata?.genre;
    if (!firstGenreId || firstGenreId === EMPTY_GENRE_PLACEHOLDER) return [];

    const match = genres.find((genre) => genre.genreId === firstGenreId);
    return [{ label: match?.genreName ?? firstGenreId, value: firstGenreId }];
}

/**
 * Compares two id lists as sets, so reordering alone does not read as a change.
 *
 * @param left - First id list.
 * @param right - Second id list.
 * @returns True when both hold the same ids.
 */
function haveSameIds(left: string[], right: string[]): boolean {
    if (left.length !== right.length) return false;
    const rightSet = new Set(right);
    return left.every((id) => rightSet.has(id));
}

/**
 * Channel Details modal — edits a channel's name, description, genres and thumbnail.
 *
 * @description
 * Self-saving: it uploads a replaced thumbnail to Filestack, patches the channel, then emits
 * {@link EditChannelModalComponent.channelUpdated} so the host refetches the list. The host
 * owns only visibility and which channel is being edited.
 *
 * @remarks
 * Genres are multi-select by contract — `CreateChannelRequest.genreIds` takes an array and a
 * channel routinely carries several — so a single-select control here would silently drop the
 * extras on save.
 *
 * @example
 * <app-edit-channel-modal
 *     [isVisible]="showEditChannelModal()"
 *     [channel]="editingChannel()"
 *     [genres]="genres()"
 *     (channelUpdated)="onChannelUpdated()"
 *     (modalClose)="onEditModalClosed()" />
 */
@Component({
    selector: 'app-edit-channel-modal',
    standalone: true,
    imports: [ModalCloseComponent, 
        AiImageModalComponent,
        Autocomplete,
        Button,
        FormsModule,
        Input,
        Modal,
        SavingModalComponent,
        UnsavedModalComponent,
    ],
    templateUrl: './edit-channel-modal.component.html',
    styleUrl: './edit-channel-modal.component.scss',
})
export class EditChannelModalComponent implements OnDestroy {
    /** Channel API, called directly since this modal owns its own save. */
    private channelService = inject(ChannelService);

    /** Uploads a replaced thumbnail before the patch goes out. */
    private filestackService = inject(FilestackUploadService);

    /** Teardown for the save subscription. */
    private destroyRef = inject(DestroyRef);

    /** Whether the modal is rendered. */
    public isVisible = input<boolean>(false);

    /** Channel being edited; drives the form prefill. */
    public channel = input<GenreItem | null>(null);

    /** Master genre list, already fetched by the host. */
    public genres = input<GenreObject[]>([]);

    /** Whether the Thumbnail field is rendered. Off for hosts with their own Change Thumbnail control. */
    public showThumbnail = input<boolean>(true);

    /** Emits once the patch succeeds, so the host can refetch the list. */
    public channelUpdated = output<void>();

    /** Emits when the modal is dismissed without saving. */
    public modalClose = output<void>();

    /** Relative path to the SVG sprite asset. */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Sprite-based icon ids. */
    public icons = SVG_ICONS;

    /** `accept` list for the thumbnail file picker. */
    public thumbnailAccept = THUMBNAIL_ACCEPT;

    /** Thumbnail shown for channels that have none of their own. */
    public defaultThumbnail = resolveChannelDefaultThumbnailUrl();

    /** Hidden file input backing the upload button. */
    private thumbnailInput = viewChild<ElementRef<HTMLInputElement>>('thumbnailInput');

    /** AI generation modal, opened by the generate action. */
    private aiImageModal = viewChild<AiImageModalComponent>('aiImageModal');

    /** Channel name field. */
    public channelName = signal<string>('');

    /** Description field. */
    public description = signal<string>('');

    /** Selected genre rows; two-way bound to the picker. */
    public selectedGenres = signal<GenreSelectOption[]>([]);

    /** Thumbnail currently displayed — the channel's own, or a local preview of a picked file. */
    public thumbnailPreview = signal<string>('');

    /** Newly picked thumbnail awaiting upload, or null while untouched. */
    private thumbnailFile = signal<File | null>(null);

    /** Rejected-file message for the thumbnail row. */
    public thumbnailError = signal<string | null>(null);

    /** Whether a save is in flight. */
    public isSaving = signal<boolean>(false);

    /** Save failure message. */
    public saveError = signal<string | null>(null);

    /** Whether the discard-changes prompt is up. */
    public showUnsavedModal = signal<boolean>(false);

    /** Id of the channel the form was last hydrated from, so live edits are not overwritten. */
    private hydratedFor = signal<string | null>(null);

    /**
     * Set right after a successful save, ahead of the host's own close.
     *
     * @remarks
     * The host closes this modal by flipping `isVisible` to `false`, which the pantry `ntv-modal`
     * treats identically to a user-initiated close — its own internal effect calls its `close()`
     * and re-emits `(modalClose)`, landing back on {@link onRequestClose}. The form fields are
     * still holding the just-saved (now-stale) edits at that point, so `isDirty` reads `true` and
     * the discard-changes prompt fires right on the heels of a successful save. This flag lets
     * that one call through without the dirty check.
     */
    private justSaved = signal<boolean>(false);

    /** Blob url held for the local preview; revoked whenever it is replaced or dropped. */
    private previewObjectUrl: string | null = null;

    /** Genre rows offered by the picker. */
    public genreOptions = computed<GenreSelectOption[]>(() =>
        this.genres().map((genre) => ({ label: genre.genreName, value: genre.genreId })),
    );

    /** Selected genre ids, pre-populating `ntv-autocomplete`'s `[value]` on hydration. */
    public selectedGenreIds = computed<string[]>(() =>
        this.selectedGenres().map((option) => option.value),
    );

    /** Incoming values, used for both the dirty check and the patch diff. */
    private baseline = computed(() => {
        const channel = this.channel();

        return {
            channelName: (channel?.name ?? '').trim(),
            description: (channel?.metadata?.description ?? '').trim(),
            genreIds: resolveChannelGenreOptions(channel, this.genres()).map(
                (option) => option.value,
            ),
        };
    });

    /** Whether anything in the form differs from {@link baseline}. */
    public isDirty = computed<boolean>(() => {
        const base = this.baseline();

        if (this.thumbnailFile()) return true;
        if (this.channelName().trim() !== base.channelName) return true;
        if (this.description().trim() !== base.description) return true;

        return !haveSameIds(
            this.selectedGenres().map((option) => option.value),
            base.genreIds,
        );
    });

    /** Whether Save is available: a named channel, something changed, nothing in flight. */
    public canSave = computed<boolean>(
        () => !this.isSaving() && this.channelName().trim().length > 0 && this.isDirty(),
    );

    /** Document, used to mount the genre chip colour stylesheet. */
    private document = inject(DOCUMENT);

    /** Renderer used to create and remove the genre chip colour stylesheet. */
    private renderer = inject(Renderer2);

    /** Stylesheet carrying one chip colour rule per genre, or null until genres load. */
    private genreChipStyle: HTMLStyleElement | null = null;

    public constructor() {
        this.initFormHydration();
        effect(() => this.applyGenreChipColors());
        this.destroyRef.onDestroy(() => this.removeGenreChipStyle());
    }

    /** Colours each selected genre chip with the genre's own colours from the API. */
    private applyGenreChipColors(): void {
        const rules = buildGenreChipColorRules(
            '.edit-channel__field--genre',
            this.genres().map((genre) => ({
                label: genre.genreName,
                bgColor: genre.bgColor,
                textColor: genre.textColor,
            })),
        );

        if (!this.genreChipStyle) {
            this.genreChipStyle = this.renderer.createElement('style') as HTMLStyleElement;
            this.renderer.appendChild(this.document.head, this.genreChipStyle);
        }

        this.genreChipStyle.textContent = rules;
    }

    /** Removes the generated genre chip stylesheet so it does not outlive the modal. */
    private removeGenreChipStyle(): void {
        if (!this.genreChipStyle) return;

        this.renderer.removeChild(this.document.head, this.genreChipStyle);
        this.genreChipStyle = null;
    }

    /**
     * Resolves `ntv-autocomplete`'s emitted genre id(s) back into full `{ label, value }` rows
     * and stores them — mirrors the create-channel genre picker's own resolution
     * ({@link ChannelInformationComponent.onGenreChange}), since the picker's `selectionChange`
     * only carries ids, not the rows {@link selectedGenres} needs for the trigger chips and the
     * dirty/patch diff.
     *
     * @param event - Selection-change payload (`{ value: string | string[] }`).
     * @returns void
     */
    public onGenreSelectionChange(event: unknown): void {
        const typedEvent = event as { value?: string | string[] } | null;
        const values = typedEvent?.value;
        const ids = Array.isArray(values) ? values : values ? [values] : [];

        const options = this.genreOptions();
        const resolved = ids
            .map((id) => options.find((option) => option.value === id))
            .filter((option): option is GenreSelectOption => !!option);

        this.selectedGenres.set(resolved);
    }

    /**
     * Opens the file picker for a replacement thumbnail.
     *
     * @returns void
     */
    public onPickThumbnail(): void {
        this.thumbnailInput()?.nativeElement.click();
    }

    /**
     * Opens the AI generation modal for a replacement thumbnail.
     *
     * @returns void
     */
    public onGenerateThumbnail(): void {
        this.thumbnailError.set(null);
        this.aiImageModal()?.open();
    }

    /**
     * Accepts a generated thumbnail, holding it for upload at save time.
     *
     * @remarks
     * The modal hands back a blob url rather than a file, so it is read back into a `File` and
     * routed through the same pending-upload path a picked file takes. Doing that here rather
     * than at save time keeps {@link onSave} to a single upload branch.
     *
     * @param image - Blob url and filename of the picked generation.
     * @returns void
     */
    public onAiImageGenerated(image: { url: string; filename: string }): void {
        void this.adoptGeneratedThumbnail(image);
    }

    /**
     * Accepts a picked thumbnail, holding it for upload at save time.
     *
     * @remarks
     * The input is cleared straight away so re-picking the same file still fires `change`.
     * Validation runs against the file's own bytes rather than its name or reported MIME type —
     * see {@link validateStillImageFile} — so a video, an oversized image, or a GIF renamed to
     * `.png` is all caught here rather than at upload.
     *
     * @param event - Change event from the hidden file input.
     * @returns void
     */
    public onThumbnailSelected(event: Event): void {
        const input = event.target as HTMLInputElement;
        const file = input.files?.[0] ?? null;
        input.value = '';

        if (!file) return;

        if (!ALLOWED_THUMBNAIL_MIME_TYPES.has(file.type)) {
            this.rejectThumbnail('not-an-image');
            return;
        }

        void (async () => {
            try {
                const { isValid, rejection } = await validateStillImageFile(file);
                if (!isValid) {
                    this.rejectThumbnail(rejection ?? 'not-an-image');
                    return;
                }

                this.thumbnailError.set(null);
                this.thumbnailFile.set(file);
                this.setPreviewFromFile(file);
            } catch {
                this.rejectThumbnail('not-an-image');
            }
        })();
    }

    /**
     * Rejects a picked thumbnail, surfacing the reason on the thumbnail row.
     *
     * @param rejection - Why the file was rejected.
     * @returns void
     */
    private rejectThumbnail(rejection: ImageFileRejection): void {
        this.thumbnailError.set(THUMBNAIL_REJECTION_MESSAGES[rejection]);
    }

    /**
     * Falls back to the shared default when a thumbnail url fails to load.
     *
     * @param event - Error event from the preview image.
     * @returns void
     */
    public onThumbnailError(event: Event): void {
        const image = event.target as HTMLImageElement;
        if (image.src === this.defaultThumbnail) return;
        image.src = this.defaultThumbnail;
    }

    /**
     * Uploads a replaced thumbnail, patches the channel, then hands off to the host.
     *
     * @remarks
     * The patch body carries only what changed — the endpoint is partial by contract — and the
     * upload is sequenced ahead of it, so the patch never fires against an image that failed to
     * store. `withLoading` sits on the outer chain, so Save stays disabled across both legs.
     *
     * `withMinimumDuration` sits upstream of `withLoading`, which is what keeps `isSaving` true
     * across the hold and so keeps the progress modal up for its full {@link MIN_SAVE_MODAL_MS}.
     * The floor covers failures too, so a fast rejection does not flash the modal before the
     * error text appears.
     *
     * @returns void
     */
    public onSave(): void {
        const channel = this.channel();
        if (!this.canSave() || !channel) return;

        const thumbnailFile = this.thumbnailFile();
        const uploadedUrl$: Observable<string | null> = thumbnailFile
            ? from(this.filestackService.uploadFile(thumbnailFile)).pipe(map((urls) => urls.cdnUrl))
            : of(null);

        this.saveError.set(null);

        uploadedUrl$
            .pipe(
                switchMap((thumbnailUrl) =>
                    this.channelService.editChannel(channel.id, this.buildPatchBody(thumbnailUrl)),
                ),
                withMinimumDuration(MIN_SAVE_MODAL_MS),
                withLoading(this.isSaving),
                catchError(() => {
                    this.saveError.set(
                        `Failed to update ${channel.name || 'this channel'}. Please try again.`,
                    );
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.releasePreview();
                    this.hydratedFor.set(null);
                    this.justSaved.set(true);
                    this.channelUpdated.emit();
                },
            });
    }

    /**
     * Handles a dismissal, prompting first when there is unsaved work.
     *
     * @remarks
     * Also reached right after a successful save — the host closes this modal by flipping
     * `isVisible`, which the pantry `ntv-modal` surfaces as its own `(modalClose)`. See
     * {@link justSaved}.
     *
     * @returns void
     */
    public onRequestClose(): void {
        if (this.isSaving()) return;

        if (this.justSaved()) {
            this.justSaved.set(false);
            this.close();
            return;
        }

        if (this.isDirty()) {
            this.showUnsavedModal.set(true);
            return;
        }

        this.close();
    }

    /**
     * Resolves the discard-changes prompt.
     *
     * @param discard - True to drop the edits and close, false to keep editing.
     * @returns void
     */
    public onUnsavedDecision(discard: boolean): void {
        this.showUnsavedModal.set(false);
        if (discard) this.close();
    }

    /**
     * Releases the held preview url when the modal is torn down mid-edit.
     *
     * @returns void
     */
    public ngOnDestroy(): void {
        this.releasePreview();
    }

    /**
     * Prefills the form whenever a different channel is opened.
     *
     * @remarks
     * Keyed on the channel id rather than on the input itself: the host re-emits the same channel
     * while the list refreshes underneath it, and re-running on that would wipe live edits.
     * Closing clears the key, so re-opening the same channel hydrates afresh.
     *
     * @returns void
     */
    private initFormHydration(): void {
        effect(() => {
            const channel = this.channel();
            const isVisible = this.isVisible();

            if (!isVisible) {
                untracked(() => this.hydratedFor.set(null));
                return;
            }

            if (!channel || untracked(() => this.hydratedFor()) === channel.id) return;

            untracked(() => {
                this.hydratedFor.set(channel.id);
                this.resetForm(channel);
            });
        });
    }

    /**
     * Loads a channel's values into the form and drops any held edit state.
     *
     * @param channel - Channel to hydrate from.
     * @returns void
     */
    private resetForm(channel: GenreItem): void {
        this.releasePreview();

        this.channelName.set(channel.name ?? '');
        this.description.set(channel.metadata?.description ?? '');
        this.selectedGenres.set(resolveChannelGenreOptions(channel, this.genres()));
        this.thumbnailPreview.set(channel.src ?? '');
        this.thumbnailFile.set(null);
        this.thumbnailError.set(null);
        this.saveError.set(null);
        this.justSaved.set(false);
    }

    /**
     * Builds the patch body from the fields that actually changed.
     *
     * @param thumbnailUrl - CDN url of a freshly uploaded thumbnail, or null when untouched.
     * @returns Partial channel payload for `editChannel`.
     */
    private buildPatchBody(thumbnailUrl: string | null): CreateChannelRequest {
        const base = this.baseline();
        const body: CreateChannelRequest = {};

        const channelName = this.channelName().trim();
        if (channelName !== base.channelName) body.channelName = channelName;

        const description = this.description().trim();
        if (description !== base.description) body.description = description;

        const genreIds = this.selectedGenres().map((option) => option.value);
        if (!haveSameIds(genreIds, base.genreIds)) body.genreIds = genreIds;

        if (thumbnailUrl) body.thumbnailUrl = thumbnailUrl;

        return body;
    }

    /**
     * Reads a generated blob url back into a file and stages it as the pending thumbnail.
     *
     * @remarks
     * The generation's own blob url is revoked once it has been read — the staged file owns the
     * bytes from that point, and {@link setPreviewFromFile} mints the url the preview renders.
     *
     * @param image - Blob url and filename of the picked generation.
     * @returns Resolves once the generation is staged, or the failure has been surfaced.
     */
    private async adoptGeneratedThumbnail(image: { url: string; filename: string }): Promise<void> {
        try {
            const response = await fetch(image.url);
            if (!response.ok) throw new Error(`Failed to read generated image: ${response.status}`);

            const blob = await response.blob();
            const type = ALLOWED_THUMBNAIL_MIME_TYPES.has(blob.type) ? blob.type : 'image/png';
            const file = new File([blob], image.filename || `ai-thumbnail-${Date.now()}.png`, {
                type,
            });

            this.thumbnailError.set(null);
            this.thumbnailFile.set(file);
            this.setPreviewFromFile(file);
        } catch {
            this.thumbnailError.set('Could not use the generated image. Please try again.');
        } finally {
            URL.revokeObjectURL(image.url);
        }
    }

    /**
     * Points the preview at a locally picked file.
     *
     * @param file - The picked image.
     * @returns void
     */
    private setPreviewFromFile(file: File): void {
        this.releasePreview();
        this.previewObjectUrl = URL.createObjectURL(file);
        this.thumbnailPreview.set(this.previewObjectUrl);
    }

    /**
     * Revokes the held blob url, if any.
     *
     * @returns void
     */
    private releasePreview(): void {
        if (!this.previewObjectUrl) return;
        URL.revokeObjectURL(this.previewObjectUrl);
        this.previewObjectUrl = null;
    }

    /**
     * Drops edit state and tells the host to unmount.
     *
     * @returns void
     */
    private close(): void {
        this.releasePreview();
        this.hydratedFor.set(null);
        this.modalClose.emit();
    }
}
