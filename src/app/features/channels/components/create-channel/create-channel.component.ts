/** Angular Imports */
import { HttpErrorResponse } from '@angular/common/http';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    OnDestroy,
    OnInit,
    signal,
    viewChild,
} from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { filter, firstValueFrom, Observable, Subscription, takeUntil } from 'rxjs';

/** Core imports */
import {
    ApiSingleResponse,
    AuthService,
    ChannelApiContent,
    ChannelCreationStateService,
    ChannelLibraryService,
    ChannelService,
    ChannelsListStateService,
    CreateChannelRequest,
    FilestackUploadService,
    PendingUploadFile,
    SocketService,
} from '@core';
import { LayoutService } from '@core/services/layout/layout.service';
import { SubNavbarService } from '@layouts/main-layout/components/sub-navbar/sub-navbar.service';

/** Component imports */
import { resolveChannelDefaultThumbnailUrl } from '@features/channels/channels.util';
import {
    ChannelInformationComponent,
    ChannelPreviewComponent,
    SelectContentComponent,
} from '@features/channels/components/create-channel/steps';
import { parseContentDurationToSeconds } from '@features/channels/components/create-channel/steps/channel-preview/channel-preview.utils';
import { Button, StepData, Stepper } from '@ntv360/component-pantry';
import { UnsavedModalComponent } from '@shared/components';
import { CHANNEL_STEPS } from '@shared/constants/channel-steps.constant';
import { FILE_ICONS } from '@shared/constants/file-icons';
import { FileUploadResponse } from '@shared/interfaces/file-upload.interface';
import { getBaseFilename, getFileExtension, readContentIdFromCreateResponse } from '@shared/utils';

const components = [
    Button,
    Stepper,
    ChannelInformationComponent,
    ChannelPreviewComponent,
    SelectContentComponent,
    UnsavedModalComponent,
];

@Component({
    selector: 'app-create-channel',
    imports: [components],
    templateUrl: './create-channel.component.html',
    styleUrl: './create-channel.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        class: 'block h-full overflow-hidden',
        '(window:beforeunload)': 'unloadNotification($event)',
    },
})
export class CreateChannelComponent implements OnInit, OnDestroy {
    /** Succes redirect delay (in ms) before redirecting to single channels page*/
    private readonly SUCCESS_REDIRECT_DELAY_MS: number = 1000;

    /**Router service */
    private readonly router = inject(Router);

    /** Service in controlling layout overflowing */
    private readonly layoutService = inject(LayoutService);

    /** Sub-navbar service, used to hide the shared bar while this wizard is open */
    private readonly subNavbarService = inject(SubNavbarService);

    /**State service */
    private readonly stateService = inject(ChannelCreationStateService);

    /**Filestack service */
    private readonly filestackUploadService = inject(FilestackUploadService);

    /** Socket service, used to register newly uploaded videos for conversion-complete pushes */
    private readonly socketService = inject(SocketService);

    /**Channel service */
    private readonly channelService = inject(ChannelService);

    /**
     * Channels-list page's cache. Invalidated on a successful creation so the list refetches
     * the next time it mounts, instead of showing a stale page until a manual refresh - see
     * {@link ChannelsListStateService.invalidateChannelItems}.
     */
    private readonly channelsListState = inject(ChannelsListStateService);

    /**Channel library service */
    private readonly channelLibraryService = inject(ChannelLibraryService);

    /**Sanitizer service */
    private readonly sanitizer = inject(DomSanitizer);

    /**Auth service */
    private readonly authService = inject(AuthService);

    /**Router subscription */
    private readonly routerSubscription?: Subscription;

    /** Steps for the stepper */
    public steps = CHANNEL_STEPS;
    /** Current step */
    public currentStep = signal<number>(0);

    /** Success modal visibility and content */
    public showSuccessModal = signal<boolean>(false);
    /** Success modal message */
    public successModalMessage = signal<string>(
        'Your channel has been created successfully. Redirecting to channels...',
    );

    /** Submitting modal visibility */
    public showSubmittingModal = signal<boolean>(false);

    /**
     * Whether this submission includes an active Filestack upload - gates the submitting
     * modal's progress bar/cancel action, and the navigation guards in
     * {@link canDeactivate}/{@link unloadNotification}.
     */
    public isStillUploading = signal<boolean>(false);

    /** Id of the background upload this component is currently tracking, if any */
    private currentBackgroundUploadId = signal<string | null>(null);

    /**
     * Non-empty when the submitting modal should show its error state instead of the
     * spinner/progress UI. Cleared at the start of every submission attempt.
     */
    protected submittingModalErrorMessage = signal<string>('');

    /** The tracked background upload's live entry, read from the shared state service */
    private readonly backgroundUploadEntry = computed(() => {
        const id = this.currentBackgroundUploadId();
        if (!id) return null;
        return this.stateService.backgroundUploads().find((entry) => entry.id === id) ?? null;
    });

    /**
     * Live upload progress (0-100) shown inside the submitting modal, read from the tracked
     * background upload.
     */
    protected readonly submissionProgress = computed(
        () => this.backgroundUploadEntry()?.progress ?? 0,
    );

    /** Flag to allow navigation after user clicks Continue on success modal */
    private allowNavigationAway: boolean = false;

    /** Unsaved modal visibility and content */
    public showUnsavedModal = signal<boolean>(false);
    /** Unsaved modal message */
    public unsavedModalMessage = signal<string>(
        'Unsaved changes will not be saved once you leave this page. Are you sure you want to proceed?',
    );
    /** Unsaved modal confirm label */
    public readonly unsavedModalConfirmLabel = signal<string>('Leave');

    /** Unsaved modal cancel label */
    public readonly unsavedModalCancelLabel = signal<string>('Cancel');

    /** Pending deactivation resolve function */
    private pendingDeactivationResolve: ((value: boolean) => void) | null = null;
    /** Success Redirect Timeout */
    private successRedirectTimeout: ReturnType<typeof setTimeout> | null = null;

    /**
     * Id of the channel created by the most recent submission.
     *
     * @remarks
     * Per UAC, a successful creation should land the user on that channel's single-channel
     * page rather than the channels dashboard. Populated from the create response in both
     * {@link executeSubmission} and {@link executeSubmissionWithUploads}, and consumed by
     * {@link onSuccessModalClose}.
     */
    private createdChannelId: string | null = null;

    constructor() {
        // Reset to first step when navigating to this route
        this.routerSubscription = this.router.events
            .pipe(filter((event) => event instanceof NavigationEnd))
            .subscribe((event) => {
                if (event instanceof NavigationEnd && event.url === '/channels/create-channel') {
                    this.currentStep.set(0);
                }
            });
    }

    /**
     * @public
     * @definition Initialize component - reset to first step
     * @description Initialize component - reset to first step
     * @returns void
     */
    public ngOnInit(): void {
        this.currentStep.set(0);
        if (this.stateService.isBackgroundUploading()) {
            this.stateService.resetDraftOnlyPreserveBackgroundUpload();
        }

        this.layoutService.setOverflowHidden(true);
        this.subNavbarService.setHidden(true);
    }

    /**
     * @public
     * @definition Navigate back to channels list
     * @description Navigate back to channels list
     * @returns void
     */
    public goBackToChannels(): void {
        this.navigateToChannelsContext();
    }

    /**
     * @public
     * @definition Cleanup subscriptions
     * @description Cleanup subscriptions
     * @returns void
     */
    public ngOnDestroy(): void {
        this.subNavbarService.setHidden(false);

        if (this.routerSubscription) {
            this.routerSubscription.unsubscribe();
        }
        if (this.successRedirectTimeout) {
            clearTimeout(this.successRedirectTimeout);
            this.successRedirectTimeout = null;
        }
    }

    /** Data computed from state service */
    public readonly channelInfo = this.stateService.channelInformation;

    /** Data computed from state service */
    public readonly selectContent = this.stateService.selectContent;

    /**
     * @private
     * @definition Returns true when a string has at least one non-whitespace character.
     * @description Returns true when a string has at least one non-whitespace character.
     * @param value - Candidate text value
     * @returns boolean
     */
    private hasNonWhitespaceValue(value: string | null | undefined): boolean {
        return String(value ?? '').trim().length > 0;
    }

    /**
     * @public
     * @definition Check if a specific step is valid
     * Check if a specific step is valid
     * @param stepIndex - The index of the step to check
     * @returns boolean - True if the step is valid
     */
    public isStepValid(stepIndex: number): boolean {
        switch (stepIndex) {
            case 0: // Channel Information
                const info = this.channelInfo();
                const infoComp = this.channelInfoComponent();
                const hasInvalidChars =
                    infoComp?.channelForm.get('channelName')?.hasError('invalidChars') ?? false;
                const isDuplicate = infoComp?.isNameDuplicate() ?? false;
                const isChecking = infoComp?.isCheckingName() ?? false;
                const hasDescriptionTooLong = (infoComp?.descriptionLength() ?? 0) >= 80;
                return (
                    this.hasNonWhitespaceValue(info.channelName) &&
                    this.hasNonWhitespaceValue(info.genre) &&
                    this.hasNonWhitespaceValue(info.description) &&
                    !hasInvalidChars &&
                    !isDuplicate &&
                    !isChecking &&
                    !hasDescriptionTooLong
                );
            case 1: // Select Content
                const content = this.selectContent();
                return content.selectedIds && content.selectedIds.length > 0;
            case 2: // Channel Preview
                return true; // Always valid as it's just a preview
            default:
                return true;
        }
    }

    /**
     * Whether the currently active step is complete — drives the disabled state of the "Next"
     * button. Reads {@link isStepValid} inside a `computed` so it stays reactive to the
     * underlying form/selection signals without every caller re-deriving it.
     */
    public readonly isCurrentStepValid = computed<boolean>(() =>
        this.isStepValid(this.currentStep()),
    );

    /**
     * Whether the "Submit" button on the final step should be disabled.
     *
     * @remarks
     * Mirrors the guard at the top of {@link onSubmit}: submission depends on the Channel
     * Information and Select Content steps, not the preview step itself, so both are checked
     * regardless of which step is current — the button is only ever rendered on the last step,
     * but a stale/invalid earlier step must still block it.
     */
    public readonly isSubmitDisabled = computed<boolean>(
        () => !this.isStepValid(0) || !this.isStepValid(1),
    );

    /**
     * @public
     * @definition On step click handler
     * @description On step click handler
     * @param event - The step that was clicked
     * @returns void
     */
    public onStepClick(event: { step: StepData; index: number }): void {
        // Can only navigate to previous steps or the immediately next step if current is valid
        // Also cannot jump over invalid steps

        // If trying to go back, always allow
        if (event.index < this.currentStep()) {
            this.exitPreviewReorderIfNeeded();
            this.currentStep.set(event.index);
            return;
        }

        // If trying to go forward
        // Check if all steps before the target are valid
        let canProceed = true;
        for (let i = 0; i < event.index; i++) {
            if (!this.isStepValid(i)) {
                canProceed = false;
                break;
            }
        }

        if (canProceed) {
            this.currentStep.set(event.index);
        }
    }

    /**
     * @public
     * @definition Navigate to the previous step
     * @description Navigate to the previous step
     * @returns void
     */
    public onPreviousStep(): void {
        const current = this.currentStep();
        if (current > 0) {
            this.exitPreviewReorderIfNeeded();
            this.currentStep.set(current - 1);
        }
    }

    /** Channel information component reference */
    public readonly channelInfoComponent = viewChild(ChannelInformationComponent);

    /** True while an async check is in flight on the current step — used to show loading on Next */
    public readonly isNextLoading = computed(() => {
        const step = this.currentStep();
        if (step === 0) return this.channelInfoComponent()?.isCheckingName() ?? false;
        if (step === 1) return this.selectContentComponent()?.isLoading() ?? false;
        return false;
    });

    /** Select content component reference */
    public readonly selectContentComponent = viewChild(SelectContentComponent);
    /** Channel preview component reference */
    public readonly channelPreviewComponent = viewChild(ChannelPreviewComponent);

    /**
     * @private
     * @definition Exits preview reorder mode when navigating away from preview step
     * @description Exits preview reorder mode when navigating away from preview step
     * @returns void
     */
    private exitPreviewReorderIfNeeded(): void {
        if (this.currentStep() !== 2) {
            return;
        }
        const previewComponent = this.channelPreviewComponent();
        if (previewComponent?.isDraggable()) {
            previewComponent.cancelReorder();
        }
    }

    /**
     * @public
     * @definition Navigate to the next step
     * @description Navigate to the next step
     * @returns Promise<void>
     */
    public onNextStep(): void {
        const current = this.currentStep();
        const maxStep = this.steps.length - 1;

        // Check if current step is valid before proceeding
        if (this.isStepValid(current)) {
            if (current < maxStep) {
                this.currentStep.set(current + 1);
            }
        } else {
            // Trigger validation display if invalid
            if (current === 0) {
                const component = this.channelInfoComponent();
                if (component) {
                    component.markFormTouched();
                }
            } else if (current === 1) {
                const component = this.selectContentComponent();
                if (component) {
                    component.validate();
                }
            }
        }
    }

    /**
     * @public
     * @definition Check if current step is the first step
     * @description Check if current step is the first step
     * @returns boolean
     */
    public isFirstStep(): boolean {
        return this.currentStep() === 0;
    }

    /**
     * @public
     * @definition Check if current step is the last step
     * @description Check if current step is the last step
     * @returns boolean
     */
    public isLastStep(): boolean {
        return this.currentStep() === this.steps.length - 1;
    }

    /**
     * @public
     * @definition Handle form submission on the last step
     * @description Handle form submission on the last step
     * @returns Promise<void>
     */
    public async onSubmit(): Promise<void> {
        // Guard against edge cases where user reaches preview with stale/invalid step data.
        if (!this.isStepValid(0) || !this.isStepValid(1)) {
            this.channelInfoComponent()?.markFormTouched();
            this.selectContentComponent()?.validate();
            return;
        }

        // Show submitting modal - it stays up for the whole submission, in both branches below.
        this.submittingModalErrorMessage.set('');
        this.showSubmittingModal.set(true);

        // Get current channel info/state
        const selectContentState = this.stateService.selectContent();
        const pendingUploadFiles = selectContentState.pendingUploadFiles || [];
        const hasPendingSelectedIds = (selectContentState.selectedIds || []).some((id) =>
            String(id).startsWith('pending-'),
        );

        // Check if there are content files still "uploading" (pending in Step 2). These need a
        // real Filestack transfer before the channel can be created, so the submitting modal
        // shows a progress bar/cancel action for this branch only.
        if (pendingUploadFiles.length > 0 || hasPendingSelectedIds) {
            this.isStillUploading.set(true);
            await this.executeSubmissionWithUploads();
            return;
        }

        // Standard submission flow (selected content are from media lib)
        await this.executeSubmission();
    }

    /**
     * @private
     * @definition Executes the submission process (uploads + logic)
     * @description Executes the submission process (uploads + logic)
     * @returns Promise<void>
     */
    private async executeSubmission(): Promise<void> {
        try {
            const info = this.stateService.channelInformation();

            // Handle thumbnail upload if needed (default/custom/blob all use Filestack path)
            const uploadedThumbnailUrl = await this.uploadThumbnailIfNeeded(
                info.thumbnailUrl,
                info.pendingImageFile,
            );
            if (uploadedThumbnailUrl) {
                this.stateService.updateChannelInformation({
                    thumbnailUrl: uploadedThumbnailUrl,
                    pendingImageFile: null,
                });
            }

            // Build payload and create channel
            const payload = this.stateService.getSubmissionPayload();
            if (payload.contents.length === 0) {
                this.failSubmission(
                    'Unable to create the channel: none of the selected content could be resolved. Please reselect your content and try again.',
                );
                return;
            }
            this.channelService.createChannel(payload).subscribe({
                next: (response) => {
                    this.createdChannelId = response?.data?.channelId ?? null;
                    this.stateService.revokeAllBlobUrlsInSelectContent();
                    this.stateService.markChannelCreated();
                    this.channelsListState.invalidateChannelItems();
                    this.showSubmittingModal.set(false);
                    this.showSuccessModal.set(true);
                    this.scheduleSuccessRedirect();
                },
                error: (error) => {
                    // A duplicate-name error already sends the user back to Step 1 with an
                    // inline field error - a modal error on top of that would be redundant.
                    if (this.handleSubmissionError(error)) {
                        this.showSubmittingModal.set(false);
                        return;
                    }
                    this.failSubmission('Unable to create the channel. Please try again.');
                },
            });
        } catch {
            this.failSubmission('Unable to create the channel. Please try again.');
        }
    }

    /**
     * @private
     * @description Uploads any pending Filestack content first, with the submitting modal
     * showing real progress while it runs, then creates the channel once every upload has
     * resolved to a content id.
     * @returns Promise<void>
     */
    private async executeSubmissionWithUploads(): Promise<void> {
        // Snapshot all data at the start to avoid issues with state resets
        const liveInfo = this.stateService.channelInformation();
        const pendingThumbnailFile = liveInfo.pendingImageFile;
        const info = JSON.parse(JSON.stringify(liveInfo));
        const selectContentState = this.stateService.selectContent();
        const selectedIds = [...selectContentState.selectedIds];
        const cachedMediaItems = [...selectContentState.cachedMediaItems];
        const pendingUploadFiles = selectContentState.pendingUploadFiles || [];
        const hasPendingVideoUpload = pendingUploadFiles.some((pending) =>
            this.filestackUploadService.isUploadVideoFile(pending.file),
        );

        const backgroundUploadId = this.stateService.startBackgroundUpload(info.channelName);
        this.stateService.updateBackgroundUploadProgress(backgroundUploadId, 10);
        this.currentBackgroundUploadId.set(backgroundUploadId);
        const isCancelled = (): boolean =>
            this.stateService.isBackgroundUploadCancelled(backgroundUploadId);
        const cancelSignal$ = this.stateService.getBackgroundUploadCancelSignal(backgroundUploadId);

        try {
            const contentIdMap: Record<string, string> = {};

            // 1. Process uploads
            let completed = 0;
            for (const pending of pendingUploadFiles) {
                if (isCancelled()) {
                    this.stateService.removeBackgroundUpload(backgroundUploadId);
                    return;
                }
                const contentId = await this.uploadAndCreateContent(
                    pending,
                    isCancelled,
                    cancelSignal$,
                );
                if (isCancelled()) {
                    this.stateService.removeBackgroundUpload(backgroundUploadId);
                    return;
                }
                if (contentId) {
                    contentIdMap[pending.tempId] = contentId;
                    contentIdMap[String(pending.item.id)] = contentId;
                }

                completed++;
                const progress = 10 + Math.floor((completed / pendingUploadFiles.length) * 70);
                this.stateService.updateBackgroundUploadProgress(backgroundUploadId, progress);
            }

            // 1.1 Handle thumbnail upload (same Filestack logic as normal submit)
            try {
                if (isCancelled()) {
                    this.stateService.removeBackgroundUpload(backgroundUploadId);
                    return;
                }
                const uploadedThumbnailUrl = await this.uploadThumbnailIfNeeded(
                    info.thumbnailUrl,
                    pendingThumbnailFile,
                    cancelSignal$,
                );
                if (isCancelled()) {
                    this.stateService.removeBackgroundUpload(backgroundUploadId);
                    return;
                }
                if (uploadedThumbnailUrl) {
                    info.thumbnailUrl = uploadedThumbnailUrl;
                }
            } catch {}

            // 2. Finalize payload using snapshotted data and persisted content ids
            this.stateService.updateBackgroundUploadProgress(backgroundUploadId, 90);

            const payload = this.stateService.getSubmissionPayload({
                contentIdOverrides: contentIdMap,
                channelInformation: info,
                selectContent: { selectedIds, cachedMediaItems },
            });

            const unresolvedPendingIds = selectedIds.filter(
                (id) => String(id).startsWith('pending-') && !contentIdMap[String(id)],
            );
            if (payload.contents.length === 0 || unresolvedPendingIds.length > 0) {
                this.stateService.removeBackgroundUpload(backgroundUploadId);
                this.failSubmission(`Failed to create "${info.channelName}". Please try again.`);
                return;
            }

            if (isCancelled()) {
                this.stateService.removeBackgroundUpload(backgroundUploadId);
                return;
            }

            // 3. Finalize channel creation
            this.channelService
                .createChannel(payload as unknown as CreateChannelRequest)
                .pipe(takeUntil(cancelSignal$))
                .subscribe({
                    next: (response) => {
                        if (isCancelled()) {
                            this.stateService.removeBackgroundUpload(backgroundUploadId);
                            return;
                        }
                        this.stateService.updateBackgroundUploadProgress(backgroundUploadId, 100);
                        this.stateService.markChannelCreated();
                        this.channelsListState.invalidateChannelItems();
                        this.stateService.removeBackgroundUpload(backgroundUploadId);
                        this.createdChannelId = response?.data?.channelId ?? null;
                        this.successModalMessage.set(
                            hasPendingVideoUpload
                                ? `"${info.channelName}" created. Uploaded video is still processing and will appear in the channel once it's ready.`
                                : 'Your channel has been created successfully. Redirecting to channels...',
                        );
                        this.isStillUploading.set(false);
                        this.showSubmittingModal.set(false);
                        this.showSuccessModal.set(true);
                        this.scheduleSuccessRedirect();
                    },
                    error: () => {
                        this.stateService.removeBackgroundUpload(backgroundUploadId);
                        this.failSubmission(
                            `Failed to create "${info.channelName}". Please try again.`,
                        );
                    },
                });
        } catch {
            this.stateService.removeBackgroundUpload(backgroundUploadId);
            this.failSubmission(`Failed to create "${info.channelName}". Please try again.`);
        }
    }

    /**
     * @private
     * @description Puts the submitting modal into its error state (icon + message + a Close
     * action) instead of hiding it outright, and clears the in-flight flags so the navigation
     * guards in {@link canDeactivate}/{@link unloadNotification} stop blocking a page leave.
     * @param message - User-facing error text
     * @returns void
     */
    private failSubmission(message: string): void {
        this.isStillUploading.set(false);
        this.currentBackgroundUploadId.set(null);
        this.submittingModalErrorMessage.set(message);
        this.showSubmittingModal.set(true);
    }

    /**
     * @private
     * @definition Returns true when thumbnail URL is local/temporary and must be uploaded before channel creation.
     * @description Returns true when thumbnail URL is local/temporary and must be uploaded before channel creation.
     */
    private requiresThumbnailUpload(thumbnailUrl: string): boolean {
        const url = (thumbnailUrl || '').trim();
        if (!url) return false;
        return (
            url.startsWith('blob:') ||
            url.includes('localhost') ||
            this.stateService.isDefaultThumbnailUrl(url)
        );
    }

    /**
     * @private
     * @description Uploads pending/custom/default thumbnail to Filestack when needed.
     * @returns Uploaded URL, or null when no upload is required/possible.
     */
    private async uploadThumbnailIfNeeded(
        thumbnailUrl: string | null | undefined,
        pendingImageFile: File | null | undefined,
        cancelSignal$?: Observable<void>,
    ): Promise<string | null> {
        if (pendingImageFile) {
            const uploadResponse = await this.firstValueUntilCancelled(
                this.filestackUploadService.uploadContentFile(pendingImageFile),
                cancelSignal$,
                'Filestack thumbnail upload',
            );
            return this.resolveThumbnailS3Url(uploadResponse);
        }

        const currentUrl = (thumbnailUrl || '').trim();
        if (!currentUrl || !this.requiresThumbnailUpload(currentUrl)) {
            return null;
        }

        const fetchUrl = this.stateService.isDefaultThumbnailUrl(currentUrl)
            ? resolveChannelDefaultThumbnailUrl()
            : currentUrl;
        const response = await fetch(fetchUrl);
        if (!response.ok) {
            throw new Error(`Failed to fetch thumbnail for upload: ${response.status}`);
        }
        const blob = await response.blob();
        const fileName = this.stateService.isDefaultThumbnailUrl(currentUrl)
            ? 'default_thumbnail.png'
            : 'thumbnail.png';
        const file = new File([blob], fileName, { type: blob.type || 'image/png' });
        const uploadResponse = await this.firstValueUntilCancelled(
            this.filestackUploadService.uploadContentFile(file),
            cancelSignal$,
            'Filestack default-thumbnail upload',
        );
        return this.resolveThumbnailS3Url(uploadResponse);
    }

    /**
     * @private
     * @description Resolves an uploaded thumbnail to its N-Compass S3 object URL rather than the
     * Filestack CDN URL, matching how channel contents are stored.
     * @param uploadResponse - The Filestack upload result, or `null` when cancelled.
     * @returns The S3 URL, the CDN URL when no storage key came back, or `null` on failure.
     */
    private resolveThumbnailS3Url(uploadResponse: FileUploadResponse | null): string | null {
        if (!uploadResponse?.success) return null;
        if (uploadResponse.key)
            return this.filestackUploadService.getS3UrlFromKey(uploadResponse.key);
        return uploadResponse.url ?? null;
    }

    /**
     * @private
     * @description Handles a channel-creation error. A duplicate-name conflict is sent back to
     * Step 1 with an inline field error instead of a generic modal message.
     * @param error - The error to handle
     * @returns Whether the error was already handled (and the user redirected), so the caller
     * should skip showing a generic error as well.
     */
    private handleSubmissionError(error: unknown): boolean {
        const errorBody = (error as HttpErrorResponse).error;
        if (errorBody?.errors && Array.isArray(errorBody.errors)) {
            const isDuplicate = errorBody.errors.some(
                (err: string) => err.includes('Duplicate entry') && err.includes('channels.IDX'),
            );
            if (isDuplicate) {
                this.currentStep.set(0);
                const component = this.channelInfoComponent();
                if (component) component.triggerDuplicateNameError();
                return true;
            }
        }
        return false;
    }

    /**
     * @private
     * Uploads a deferred file to Filestack, creates content, returns contentId
     * @param pending - The pending upload file
     * @returns The content ID or null if the upload fails
     */
    private async uploadAndCreateContent(
        pending: PendingUploadFile,
        isCancelled?: () => boolean,
        cancelSignal$?: Observable<void>,
    ): Promise<string | null> {
        const { file, item } = pending;
        const ownerId = this.authService.getUserTraits()?.data?.userId ?? '';

        const fileExt = getFileExtension(file.name).toLowerCase();
        const isVideo =
            file.type.startsWith('video/') ||
            fileExt === 'mp4' ||
            fileExt === 'webm' ||
            fileExt === 'mov';

        const meta = item.metadata;
        const metaFileName = typeof meta?.['fileName'] === 'string' ? meta['fileName'].trim() : '';
        const displayName = typeof item.name === 'string' ? item.name.trim() : '';

        /** Deferred uploads keep the user-facing name on the item; blob File.name is often a UUID */
        const baseName =
            (displayName ? getBaseFilename(displayName) : '') ||
            (metaFileName ? getBaseFilename(metaFileName) : '') ||
            getBaseFilename(file.name);

        const uploadFileName = fileExt ? `${baseName}.${fileExt}` : baseName;

        if (isCancelled?.()) return null;

        const uploadResponse = await this.firstValueUntilCancelled(
            this.filestackUploadService.uploadContentFile(file, undefined, {
                fileName: uploadFileName,
            }),
            cancelSignal$,
            `Filestack upload of "${file.name}"`,
        );

        if (!uploadResponse) return null;

        if (isCancelled?.()) return null;

        if (!uploadResponse.success || !uploadResponse.url) return null;

        const s3Url = uploadResponse.key
            ? this.filestackUploadService.getS3UrlFromKey(uploadResponse.key)
            : uploadResponse.url;

        // Same poster/conversion and record fields every other upload path uses
        const media = await this.filestackUploadService.processUploadedFile(file, {
            handle: uploadResponse.handle,
            key: uploadResponse.key,
            url: s3Url,
        });
        if (isCancelled?.()) return null;

        /** Picker-read duration of a deferred upload; falls back to the probed media duration. */
        const metaDuration = parseContentDurationToSeconds(item.metadata?.duration);
        const duration = metaDuration > 0 ? metaDuration : media.duration;

        let fileExtension = getFileExtension(file.name);
        if (!fileExtension && metaFileName) {
            fileExtension = getFileExtension(metaFileName);
        }
        if (!fileExtension) {
            fileExtension = isVideo ? 'webm' : 'png';
        }

        let fileType = file.type || (isVideo ? 'video/webm' : 'image/png');
        const extLower = fileExtension.toLowerCase();
        if (extLower === 'webm') {
            fileType = 'video/webm';
        }

        const createPayload: {
            title: string;
            ownerId: string;
            fileName: string;
            fileType: string;
            fileSize: number;
            url: string;
            thumbnail: string;
            isProtected: boolean;
            isConverted: boolean;
            isChannel: boolean;
            metadata: string;
            createdBy: string;
            description: string;
            duration?: number;
        } = {
            title: baseName,
            ownerId,
            fileName: `${baseName}.${fileExtension}`,
            fileType,
            fileSize: file.size,
            url: s3Url,
            thumbnail: media.thumbnail,
            isProtected: false,
            isConverted: media.isConverted,
            isChannel: true,
            metadata: media.metadata,
            createdBy: ownerId,
            description: '',
        };
        if (media.isVideo) createPayload.duration = duration;
        if (isCancelled?.()) {
            return null;
        }

        let response: ApiSingleResponse<ChannelApiContent> | null;
        try {
            response = cancelSignal$
                ? await firstValueFrom(
                      this.channelLibraryService
                          .createContent(createPayload)
                          .pipe(takeUntil(cancelSignal$)),
                  )
                : await firstValueFrom(this.channelLibraryService.createContent(createPayload));
        } catch (error) {
            if (isCancelled?.()) {
                return null;
            }
            throw error;
        }
        if (!response) return null;
        const contentId = readContentIdFromCreateResponse(response);

        if (contentId && media.conversionUuid)
            this.socketService.sendVideoConversionUuid(media.conversionUuid);

        return contentId ?? null;
    }

    /**
     * @private
     * @description Resolves the first emission from an observable and aborts when cancel signal emits.
     * @remarks
     * A caught error here almost always means the source request itself failed (network error, 4xx/5xx,
     * etc.) rather than a genuine cancellation - `takeUntil` ends the source quietly on cancel, it
     * doesn't throw. Logged at error level (not silently swallowed) so a failed upload doesn't look
     * identical to "nothing happened" in the console.
     * @param source$ - Observable source
     * @param cancelSignal$ - Optional cancel notifier
     * @param context - Label identifying this call site, included in the error log
     * @returns First emitted value, or null when cancelled before emission or the request failed
     */
    private async firstValueUntilCancelled<T>(
        source$: Observable<T>,
        cancelSignal$?: Observable<void>,
        context?: string,
    ): Promise<T | null> {
        if (!cancelSignal$) {
            return firstValueFrom(source$);
        }
        try {
            return await firstValueFrom(source$.pipe(takeUntil(cancelSignal$)));
        } catch {
            return null;
        }
    }

    /**
     * @public
     * @definition Handle success modal close - navigate to channels page
     * @description Handle success modal close - navigate to channels page. Shared by both
     * submission flows: whichever one succeeds populates {@link createdChannelId} before
     * showing the success modal.
     * @returns void
     */
    public onSuccessModalClose(): void {
        this.clearSuccessRedirectTimeout();
        this.showSuccessModal.set(false);
        this.allowNavigationAway = true;

        const createdChannelId = this.createdChannelId;
        this.resetCreationState();
        this.navigateToChannelsContext(createdChannelId);
    }

    /**
     * @protected
     * @description Dismisses the submitting modal's error state, letting the user adjust
     * their selections and resubmit.
     * @returns void
     */
    protected onSubmittingModalDismiss(): void {
        this.showSubmittingModal.set(false);
        this.submittingModalErrorMessage.set('');
    }

    /**
     * @protected
     * @description Cancels the in-progress Filestack upload from the submitting modal's
     * Cancel action, letting the user stop and adjust their selections instead of waiting it
     * out.
     * @returns void
     */
    protected onSubmittingModalCancel(): void {
        const id = this.currentBackgroundUploadId();
        if (id) this.stateService.cancelBackgroundUpload(id);
        this.isStillUploading.set(false);
        this.showSubmittingModal.set(false);
        this.currentBackgroundUploadId.set(null);
    }

    /**
     * Success icon SVG, sanitized once. A getter minted a new `SafeHtml` on every change-detection
     * pass, so Angular saw a changed `[innerHTML]` and rewrote the icon's DOM each time.
     */
    public readonly successIcon: SafeHtml = this.sanitizer.bypassSecurityTrustHtml(
        FILE_ICONS['SUCCESS'],
    );

    /** Error icon SVG for the submitting modal's error state, sanitized once for the same
     *  reason as {@link successIcon}. */
    public readonly errorIcon: SafeHtml = this.sanitizer.bypassSecurityTrustHtml(
        FILE_ICONS['ERROR'],
    );

    /**
     * @public
     * @definition Toggles the success modal visibility
     * @description Toggles the success modal visibility
     * @returns void
     */
    public toggleSuccessModal(): void {
        // Keep modal stable; it auto-closes during redirect flow.
    }

    /**
     * @private
     * @description Schedules the standard-flow success-modal redirect.
     * @returns void
     */
    private scheduleSuccessRedirect(): void {
        this.clearSuccessRedirectTimeout();
        this.successRedirectTimeout = setTimeout(() => {
            this.onSuccessModalClose();
        }, this.SUCCESS_REDIRECT_DELAY_MS);
    }

    /**
     * @private
     * @definition Clears any existing scheduled success redirect.
     * Clears any existing scheduled success redirect.
     * @returns void
     */
    private clearSuccessRedirectTimeout(): void {
        if (this.successRedirectTimeout) {
            clearTimeout(this.successRedirectTimeout);
            this.successRedirectTimeout = null;
        }
    }

    /**
     * @private
     * @definition Reset all states when leaving the creation flow
     * @description Reset all states when leaving the creation flow
     * @returns void
     */
    private resetCreationState(): void {
        this.stateService.resetAllStates();
        this.createdChannelId = null;
    }

    /**
     * @private
     * @definition Returns the user to the channels context. If this page was opened from another tab,
     * @description Returns the user to the channels context. If this page was opened from another tab,
     * focuses that tab and closes the current one so background toasts remain visible in a single place.
     * Falls back to in-app navigation when no opener tab is available.
     * @param channelId - When provided (a standard, non-background successful creation), navigates
     * to that channel's single-channel page instead of the channels dashboard.
     * @returns void
     */
    private navigateToChannelsContext(channelId?: string | null): void {
        const openerWindow = window.opener as Window | null;
        if (openerWindow && !openerWindow.closed) {
            try {
                openerWindow.focus();
                window.close();
                return;
            } catch {
                // Cross-origin or browser restrictions can block opener access.
                // Fall through to in-app navigation.
            }
        }

        if (channelId) {
            this.router.navigate(['/channels', channelId]);
            return;
        }

        this.router.navigate(['/channels']);
    }

    /**
     * @public
     * @definition Check if the user can deactivate the component
     * @description Check if the user can deactivate the component
     * @returns boolean | Promise<boolean>
     */
    public canDeactivate(): boolean | Promise<boolean> {
        // If user clicked Continue on success modal, allow navigation
        if (this.allowNavigationAway || this.showSuccessModal()) {
            return true;
        }

        // Check if currently submitting
        if (this.showSubmittingModal()) {
            return new Promise((resolve) => {
                this.pendingDeactivationResolve = resolve;
                this.unsavedModalMessage.set(
                    'Reloading the page will cancel the creation of channel. Are you sure you wanted to cancel creation?',
                );
                this.unsavedModalConfirmLabel.set('Yes');
                this.unsavedModalCancelLabel.set('Back');
                this.showUnsavedModal.set(true);
            });
        }

        if (this.hasUnsavedDraft()) {
            return new Promise((resolve) => {
                this.pendingDeactivationResolve = resolve;
                this.unsavedModalMessage.set(
                    'Unsaved changes will not be saved once you leave this page. Are you sure you want to proceed?',
                );
                this.unsavedModalConfirmLabel.set('Leave');
                this.unsavedModalCancelLabel.set('Cancel');
                this.showUnsavedModal.set(true);
            });
        }

        return true;
    }

    /**
     * Throws the draft away without asking, closing the unsaved-changes modal if it is up. Called
     * by `canDeactivateGuard` when the session has ended and the user must leave regardless.
     */
    public discardDraft(): void {
        this.showUnsavedModal.set(false);
        this.pendingDeactivationResolve = null;
        this.allowNavigationAway = true;
        this.resetCreationState();
    }

    /**
     * @public
     * @definition Handle unsaved modal confirmation
     * @description Handle unsaved modal confirmation
     * @param confirmed - Whether the user confirmed to leave
     * @returns void
     */
    public onUnsavedModalConfirm(confirmed: boolean): void {
        this.showUnsavedModal.set(false);
        if (confirmed) {
            this.resetCreationState();
        }
        if (this.pendingDeactivationResolve) {
            this.pendingDeactivationResolve(confirmed);
            this.pendingDeactivationResolve = null;
        }
    }

    /**
     * @public
     * @definition Handle browser refresh/close
     * @description Handle browser refresh/close
     * @param $event - BeforeUnloadEvent
     * @returns void
     */
    public unloadNotification($event: BeforeUnloadEvent): void {
        // If user already confirmed navigation, skip the warning
        if (this.allowNavigationAway) return;

        if (this.showSubmittingModal()) {
            $event.preventDefault();
            $event.returnValue =
                'Reloading the page will cancel the creation of channel. Are you sure you wanted to cancel creation?';
            return;
        }

        if (this.hasUnsavedDraft()) {
            $event.returnValue = true;
        }
    }

    /**
     * @private
     * @description True when the user has entered anything worth warning about before leaving:
     * a name, genre, description, a thumbnail of their own, or selected content.
     * @returns Whether the draft has unsaved changes
     */
    private hasUnsavedDraft(): boolean {
        const info = this.stateService.channelInformation();
        const content = this.stateService.selectContent();

        return (
            this.hasNonWhitespaceValue(info.channelName) ||
            this.hasNonWhitespaceValue(info.genre) ||
            this.hasNonWhitespaceValue(info.description) ||
            !this.stateService.isDefaultThumbnailUrl(info.thumbnailUrl) ||
            content.selectedIds?.length > 0
        );
    }
}
