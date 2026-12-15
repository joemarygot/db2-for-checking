/** Angular Imports */
import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';

/** Third-Party Imports */
import { ThumbnailItem } from '@ntv360/component-pantry';
import { Observable, Subject } from 'rxjs';

import { AuthUser } from '@core/services/auth/auth.interface';
import { AuthService } from '@core/services/auth/auth.service';
import { DEFAULT_CHANNEL_THUMBNAIL_PATH } from '@features/channels/channels.util';
import { parseContentDurationToSeconds } from '@features/channels/components/create-channel/steps/channel-preview/channel-preview.utils';
import { ChannelContentSubmission, ChannelSubmission } from '@features/channels/interfaces';
import {
    BackgroundUploadToastState,
    ChannelCreationStepStateMap,
    ChannelInformationState,
    ChannelPreviewState,
    DEFAULT_CHANNEL_INFORMATION_STATE,
    DEFAULT_CHANNEL_PREVIEW_STATE,
    DEFAULT_SELECT_CONTENT_STATE,
    SelectContentState,
} from './create-channel.interface';

/** LocalStorage keys */
const CONTENT_CACHE_KEY = 'channel_creation_selected_content';
const BG_UPLOAD_STATE_KEY = 'channel_creation_bg_upload_state';

/**
 * Thumbnail URL a draft carries while the user has not picked an image of their own.
 *
 * @remarks
 * Kept only so saved drafts written before `/ntv-main-logo.png` replaced it still resolve as
 * "using the default" — see {@link ChannelCreationStateService.isDefaultThumbnailUrl}. The asset
 * itself is gone, so nothing may render or fetch this path.
 */
const LEGACY_DEFAULT_CHANNEL_THUMBNAIL_PATH = '/default_thumbnail.png';

/**
 * Service to manage the channel creation draft state across steps
 * Uses Angular signals for reactive state management
 */
@Injectable({
    providedIn: 'root',
})
export class ChannelCreationStateService {
    /** Platform Id */
    private readonly platformId = inject(PLATFORM_ID);
    /** Auth Service */
    private readonly authService = inject(AuthService);

    /** _draft State */
    private readonly _draftState = signal<ChannelCreationStepStateMap>(
        this.createInitialDraftState(),
    );

    /** background submission progress state */
    public backgroundUploadProgress = signal<number>(0);
    /** Is Background Uploading */
    public isBackgroundUploading = signal<boolean>(false);
    /** Background Uploading Name */
    public backgroundUploadingName = signal<string>('');

    /** All active background upload toasts (used for stacking). */
    public readonly backgroundUploads = signal<BackgroundUploadToastState[]>([]);
    /** IDs of background uploads requested to cancel by the user. */
    private readonly cancelledBackgroundUploadIds = signal<Set<string>>(new Set<string>());
    /** Per-upload cancel notifiers used to abort in-flight observable requests. */
    private readonly backgroundUploadCancelSignals = new Map<string, Subject<void>>();

    /**
     * Stamped with Date.now() each time a channel is successfully created.
     * Consumers can watch this signal to react to any successful creation
     * (both standard and background flows) without race conditions.
     */
    public channelCreatedAt = signal<number | null>(null);

    /**
     * @public
     * @definition Marks a channel as just created (call after successful API response)
     */
    public markChannelCreated(): void {
        this.channelCreatedAt.set(Date.now());
    }

    /**
     * @public
     * @definition Creates a new background upload toast entry and returns its id.
     * @description Creates a new background upload toast entry and returns its id.
     * Also updates legacy single-toast signals for backwards compatibility.
     * @param channelName - Channel name to display
     * @returns Toast id
     */
    public startBackgroundUpload(channelName: string): string {
        const id =
            typeof crypto !== 'undefined' && 'randomUUID' in crypto
                ? crypto.randomUUID()
                : `${Date.now()}_${Math.random().toString(16).slice(2)}`;

        this.backgroundUploads.update((current) => [...current, { id, channelName, progress: 0 }]);
        this.backgroundUploadCancelSignals.set(id, new Subject<void>());
        this.syncLegacyBackgroundUploadSignals();
        return id;
    }

    /**
     * @public
     * @definition Updates progress for a specific background upload toast.
     * @description Updates progress for a specific background upload toast.
     * @param id - Toast id
     * @param progress - Progress 0-100
     * @returns void
     */
    public updateBackgroundUploadProgress(id: string, progress: number): void {
        if (this.isBackgroundUploadCancelled(id)) {
            return;
        }
        this.backgroundUploads.update((current) =>
            current.map((entry) => (entry.id === id ? { ...entry, progress } : entry)),
        );
        this.syncLegacyBackgroundUploadSignals();
    }

    /**
     * @public
     * @definition Removes a background upload toast entry.
     * @description Removes a background upload toast entry.
     * @param id - Toast id
     * @returns void
     */
    public removeBackgroundUpload(id: string): void {
        this.backgroundUploads.update((current) => current.filter((entry) => entry.id !== id));
        const cancelSignal = this.backgroundUploadCancelSignals.get(id);
        if (cancelSignal) {
            cancelSignal.complete();
            this.backgroundUploadCancelSignals.delete(id);
        }
        this.syncLegacyBackgroundUploadSignals();
    }

    /**
     * @public
     * @definition Marks a background upload as cancelled by user request.
     * @description Marks a background upload as cancelled by user request.
     * @param id - Toast id
     * @returns void
     */
    public cancelBackgroundUpload(id: string): void {
        const cancelSignal = this.backgroundUploadCancelSignals.get(id);
        if (cancelSignal) {
            cancelSignal.next();
        }
        this.cancelledBackgroundUploadIds.update((current) => {
            const next = new Set(current);
            next.add(id);
            return next;
        });
    }

    /**
     * @public
     * @definition Returns an observable that emits when the given background upload is cancelled.
     * @description Returns an observable that emits when the given background upload is cancelled.
     * @param id - Background upload id
     * @returns Cancel signal observable
     */
    public getBackgroundUploadCancelSignal(id: string): Observable<void> {
        const signal = this.backgroundUploadCancelSignals.get(id);
        if (!signal) {
            return new Observable<void>((subscriber) => {
                subscriber.complete();
            });
        }
        return signal.asObservable();
    }

    /**
     * @public
     * @definition Returns true when a background upload has been marked for cancellation.
     * @description Returns true when a background upload has been marked for cancellation.
     * @param id - Toast id
     * @returns Whether cancellation was requested
     */
    public isBackgroundUploadCancelled(id: string): boolean {
        return this.cancelledBackgroundUploadIds().has(id);
    }

    /**
     * @private
     * @definition Keeps the older single-toast signals in sync with the first active toast entry.
     * @description Keeps the older single-toast signals in sync with the first active toast entry.
     * @returns void
     */
    private syncLegacyBackgroundUploadSignals(): void {
        const uploads = this.backgroundUploads();
        const first = uploads[0] ?? null;
        this.isBackgroundUploading.set(uploads.length > 0);
        this.backgroundUploadingName.set(first?.channelName ?? '');
        this.backgroundUploadProgress.set(first?.progress ?? 0);
    }

    constructor() {
        // Clear any stale localStorage cache on initialization
        this.clearContentCache();
    }

    /**
     * @public
     * @definition Thumbnail URL a draft carries until the user picks an image of their own.
     * @description Acts as a sentinel rather than something rendered: {@link isDefaultThumbnailUrl}
     * recognises it, and the preview and upload paths both resolve the real asset through
     * `resolveChannelDefaultThumbnailUrl()`. Deliberately the bare path, not an absolute URL, so
     * the equality check that recognises it keeps matching.
     * @returns Public path of the default channel thumbnail
     */
    public getDefaultThumbnailPublicPath(): string {
        return DEFAULT_CHANNEL_THUMBNAIL_PATH;
    }

    /**
     * @public
     * @definition True when the URL is the default thumbnail asset (media folder copy or legacy public root file).
     * @description True when the URL is the default thumbnail asset (media folder copy or legacy public root file).
     * @param url - Thumbnail URL to inspect
     * @returns Whether this is the default asset
     */
    public isDefaultThumbnailUrl(url: string | null | undefined): boolean {
        const u = (url || '').trim();
        if (!u) return false;

        // Current default asset, as a bare path or resolved to an absolute URL.
        if (u === DEFAULT_CHANNEL_THUMBNAIL_PATH || u.endsWith(DEFAULT_CHANNEL_THUMBNAIL_PATH)) {
            return true;
        }

        // Drafts saved before `/ntv-main-logo.png` replaced the previous asset.
        if (
            u === LEGACY_DEFAULT_CHANNEL_THUMBNAIL_PATH ||
            u.endsWith(LEGACY_DEFAULT_CHANNEL_THUMBNAIL_PATH)
        ) {
            return true;
        }

        // Legacy paths — kept for backward compatibility with any saved state
        if (
            u.endsWith('/media/default-thumbnail.png') ||
            u.endsWith('/media/default_channel_thumbnail.png') ||
            // `/ntv-main-logo.png` was the default before `/ntv-default-thumbnail.png` replaced it.
            u.endsWith('/ntv-main-logo.png')
        ) {
            return true;
        }

        return false;
    }

    /**
     * @private
     * @definition Builds initial channel information with the default thumbnail URL under the media folder.
     * @description Builds initial channel information with the default thumbnail URL under the media folder.
     * @returns Default channel information state
     */
    private buildChannelInformationDefaults(): ChannelInformationState {
        return {
            ...DEFAULT_CHANNEL_INFORMATION_STATE,
            thumbnailUrl: this.getDefaultThumbnailPublicPath(),
        };
    }

    /**
     * @private
     * @definition Initial draft snapshot for the creation flow.
     * @description Initial draft snapshot for the creation flow.
     * @returns Full default step state map
     */
    private createInitialDraftState(): ChannelCreationStepStateMap {
        return {
            channelInformation: this.buildChannelInformationDefaults(),
            selectContent: { ...DEFAULT_SELECT_CONTENT_STATE },
            channelPreview: { ...DEFAULT_CHANNEL_PREVIEW_STATE },
        };
    }

    /**
     * @public
     * @definition Clears the content cache from localStorage
     * Clears the content cache from localStorage
     */
    public clearContentCache(): void {
        if (!isPlatformBrowser(this.platformId)) return;
        localStorage.removeItem(CONTENT_CACHE_KEY);
        localStorage.removeItem(BG_UPLOAD_STATE_KEY);
    }

    /**
     * @public
     * @definition /
     * @deprecated No longer using localStorage - returns null
     */
    public getCachedContent(): ThumbnailItem[] | null {
        return null;
    }

    /** Computed signal for channel information state */
    public readonly channelInformation = computed(() => this._draftState().channelInformation);

    /** Computed signal for select content state */
    public readonly selectContent = computed(() => this._draftState().selectContent);

    /** Computed signal for channel preview state */
    public readonly channelPreview = computed(() => this._draftState().channelPreview);

    /** Computed signal for the complete draft state */
    public readonly draftState = computed(() => this._draftState());

    /**
     * Updates the state for a specific step
     * @param stepKey - The key of the step to update (e.g., 'channelInformation')
     * @param stepData - The data to update for that step
     */
    public updateStepState<K extends keyof ChannelCreationStepStateMap>(
        stepKey: K,
        stepData: Partial<ChannelCreationStepStateMap[K]>,
    ): void {
        this._draftState.update((currentState) => ({
            ...currentState,
            [stepKey]: {
                ...currentState[stepKey],
                ...stepData,
            },
        }));
    }

    /** Updates channel information state
     * Updates channel information state
     * @param data - Partial channel information data to update
     */
    public updateChannelInformation(data: Partial<ChannelInformationState>): void {
        this.updateStepState('channelInformation', data);
    }

    /** Updates select content state
     * Updates select content state and persists to localStorage
     * @param data - Partial select content data to update
     */
    public updateSelectContent(data: Partial<SelectContentState>): void {
        this.updateStepState('selectContent', data);
        // No longer persisting to localStorage - data is in-memory only
    }

    /** Updates channel preview state
     * Updates channel preview state
     * @param data - Partial channel preview data to update
     */
    public updateChannelPreview(data: Partial<ChannelPreviewState>): void {
        this.updateStepState('channelPreview', data);
    }

    /** Updates the duration of a specific content item
     * Updates the duration of a specific content item
     * @param contentId - The ID of the content item
     * @param duration - The new duration in seconds
     */
    public updateContentDuration(contentId: string, duration: number): void {
        this._draftState.update((currentState) => {
            const selectContent = currentState.selectContent;

            // Update in cached items
            const cachedMediaItems = selectContent.cachedMediaItems.map((item) => {
                if (item.id === contentId) {
                    return {
                        ...item,
                        metadata: {
                            ...item.metadata,
                            duration: duration.toString(),
                        },
                    };
                }
                return item;
            });

            // Update in selected items
            const selectedItems = selectContent.selectedItems.map((item) => {
                if (item.id === contentId) {
                    return {
                        ...item,
                        metadata: {
                            ...item.metadata,
                            duration: duration.toString(),
                        },
                    };
                }
                return item;
            });

            return {
                ...currentState,
                selectContent: {
                    ...selectContent,
                    cachedMediaItems,
                    selectedItems,
                },
            };
        });
    }

    /** Revokes all blob URLs in the current select content state. Call only when the user successfully finishes (data uploaded to server) or cancels/resets the stepper. Never revoke when Step 2 is destroyed or when navigating between steps.
     * @description Revokes all blob URLs in the current select content state. Call only when the user successfully finishes (data uploaded to server) or cancels/resets the stepper. Never revoke when Step 2 is destroyed or when navigating between steps.
     */
    public revokeAllBlobUrlsInSelectContent(): void {
        const state = this._draftState();
        const { cachedMediaItems, pendingUploadFiles } = state.selectContent;
        const urlsToRevoke = new Set<string>();

        const collect = (url: string | undefined): void => {
            if (url && typeof url === 'string' && url.startsWith('blob:')) {
                urlsToRevoke.add(url);
            }
        };

        [...cachedMediaItems].forEach((item: ThumbnailItem) => {
            collect(item.url);
            collect(item.src);
            collect(item.thumbnail);
            collect(item.metadata?.['thumbnail'] as string | undefined);
            collect(item.metadata?.['videoUrl'] as string | undefined);
            collect(item.metadata?.['originalBlobUrl'] as string | undefined);
        });
        (pendingUploadFiles || []).forEach((p) => {
            const item = p.item;
            collect(item?.url);
            collect(item?.src);
            collect(item?.thumbnail);
            collect(item?.metadata?.['thumbnail'] as string | undefined);
            collect(item?.metadata?.['videoUrl'] as string | undefined);
            collect(item?.metadata?.['originalBlobUrl'] as string | undefined);
        });

        urlsToRevoke.forEach((url) => {
            try {
                URL.revokeObjectURL(url);
            } catch {
                // ignore
            }
        });
    }

    /** Resets all step states to their default values and clears localStorage cache. Revokes blob URLs from select content before clearing so they are not leaked.
     * @description Resets all step states to their default values and clears localStorage cache. Revokes blob URLs from select content before clearing so they are not leaked.
     */
    public resetAllStates(): void {
        this.revokeAllBlobUrlsInSelectContent();
        this._draftState.set({
            channelInformation: this.buildChannelInformationDefaults(),
            selectContent: { ...DEFAULT_SELECT_CONTENT_STATE },
            channelPreview: { ...DEFAULT_CHANNEL_PREVIEW_STATE },
        });
        // Clear localStorage cache when resetting
        this.clearContentCache();
    }

    /** Resets the create-channel draft (blob URLs revoked) while a background submission is still running. Used when opening a new create flow while the prior channel finishes uploading in the background (same tab or new tab in the same origin).
     * @description Resets the create-channel draft (blob URLs revoked) while a background submission is still running. Used when opening a new create flow while the prior channel finishes uploading in the background (same tab or new tab in the same origin).
     */
    public resetDraftOnlyPreserveBackgroundUpload(): void {
        this.revokeAllBlobUrlsInSelectContent();
        this._draftState.set({
            channelInformation: this.buildChannelInformationDefaults(),
            selectContent: { ...DEFAULT_SELECT_CONTENT_STATE },
            channelPreview: { ...DEFAULT_CHANNEL_PREVIEW_STATE },
        });
        this.clearContentCache();
    }

    /** Resets a specific step state to its default value
     * @description Resets a specific step state to its default value
     * @param stepKey - The key of the step to reset
     */
    public resetStepState<K extends keyof ChannelCreationStepStateMap>(stepKey: K): void {
        const defaults: ChannelCreationStepStateMap = {
            channelInformation: this.buildChannelInformationDefaults(),
            selectContent: { ...DEFAULT_SELECT_CONTENT_STATE },
            channelPreview: { ...DEFAULT_CHANNEL_PREVIEW_STATE },
        };

        this._draftState.update((currentState) => ({
            ...currentState,
            [stepKey]: defaults[stepKey],
        }));

        // Clear cache if resetting selectContent step
        if (stepKey === 'selectContent') {
            this.clearContentCache();
        }
    }

    /** Gets the complete channel creation payload for submission
     * @param options - Optional snapshot and temp-id overrides for deferred uploads
     * @returns Object with all channel creation data
     */
    public getSubmissionPayload(options?: {
        contentIdOverrides?: Record<string, string>;
        channelInformation?: ChannelInformationState;
        selectContent?: Pick<SelectContentState, 'selectedIds' | 'cachedMediaItems'>;
    }): ChannelSubmission {
        const state = this._draftState();
        const channelInformation = options?.channelInformation ?? state.channelInformation;
        const selectContent = options?.selectContent ?? state.selectContent;

        const contents = this.buildContentsSubmission(
            selectContent.selectedIds,
            selectContent.cachedMediaItems,
            options?.contentIdOverrides,
        );

        return {
            channelName: channelInformation.channelName,
            description: channelInformation.description,
            genreIds: channelInformation.genreIds,
            thumbnailUrl: channelInformation.thumbnailUrl,
            createdBy: this.authService.getUserTraits<AuthUser>()?.data?.userId ?? '',
            contents,
        };
    }

    /** Maps selected gallery ids to channel contents using real persisted content ids
     * @param selectedIds - Selected item ids (may include deferred pending-* temp ids)
     * @param cachedMediaItems - Cached gallery items for duration and file type
     * @param contentIdOverrides - Map of pending temp id to persisted content id after upload
     * @returns Channel contents ready for submission
     */
    private buildContentsSubmission(
        selectedIds: string[],
        cachedMediaItems: ThumbnailItem[],
        contentIdOverrides?: Record<string, string>,
    ): ChannelContentSubmission[] {
        return selectedIds
            .map((id, index) => {
                const resolvedContentId = this.resolveContentIdForSubmission(
                    id,
                    contentIdOverrides,
                );
                if (!resolvedContentId) {
                    return null;
                }

                const item = cachedMediaItems.find((i) => String(i.id) === String(id));
                if (!item) {
                    return null;
                }

                const rawDuration =
                    item.metadata?.duration ??
                    (item as { duration?: string | number }).duration ??
                    0;
                let duration = parseContentDurationToSeconds(rawDuration);
                if (Number.isNaN(duration) || duration < 0) {
                    duration = 0;
                }

                if (!duration && item.type === 'image') {
                    duration = 20;
                }

                return {
                    contentId: resolvedContentId,
                    sequenceOrder: index + 1,
                    duration,
                };
            })
            .filter((item): item is ChannelContentSubmission => item !== null);
    }

    /** Resolves a gallery selection id to the persisted content id used by the API
     * @param selectedId - Selected gallery id
     * @param contentIdOverrides - Map of deferred temp id to persisted content id
     * @returns Persisted content id, or null when a pending id could not be resolved
     */
    private resolveContentIdForSubmission(
        selectedId: string,
        contentIdOverrides?: Record<string, string>,
    ): string | null {
        const id = String(selectedId);
        const override = contentIdOverrides?.[id];
        if (override) {
            return override;
        }
        if (id.startsWith('pending-')) {
            return null;
        }
        return id;
    }
}
