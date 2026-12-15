/** Angular Imports */
import { isPlatformBrowser } from '@angular/common';
import {
    ChangeDetectorRef,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    input,
    output,
    PLATFORM_ID,
    untracked,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FilestackUploadService } from '@core';

/** Third Party Imports */
import {
    Skeleton,
    ThumbnailAction,
    ThumbnailActionEvent,
    ThumbnailClickEvent,
    ThumbnailGalleryComponent,
    ThumbnailItem,
    ThumbnailLayout,
    ThumbnailSelectionEvent,
    ThumbnailSize,
    ThumbnailVariant,
} from '@ntv360/component-pantry';

/** Core/Shared Imports */
import { AuthUser } from '@core/services/auth/auth.interface';
import { AuthService } from '@core/services/auth/auth.service';
import { ClientTypeName, UIChannelLibraryItem } from '@shared/interfaces';
import { getSkeletonArray, toMediaThumbnailUrl, waitForVideoPosterToBeReady } from '@shared/utils';

/** Display/layout configuration passed through to the pantry thumbnail gallery */
export interface ChannelLibraryThumbnailConfig {
    size?: ThumbnailSize;
    layout?: ThumbnailLayout;
    variant?: ThumbnailVariant;
    thumbnailWidth?: string;
    thumbnailHeight?: string;
}

/** Path to the shared SVG icon sprite */
const SPRITE_PATH = 'assets/icons/icons-sprite.svg';

/** How often Filestack is polled for encoding progress */
const CONVERSION_POLL_INTERVAL_MS = 10000;

/** Figma's accent-action red (`theme('colors.accent.main')`) — the active tile's border */
const ACTIVE_TILE_COLOR: string = '#D10334';

/** Class of the overlay element that draws the active tile's red border */
const ACTIVE_RING_CLASS: string = 'channel-library-gallery__active-ring';

/** Tile dimensions applied when the caller doesn't override them */
const DEFAULT_THUMBNAIL_WIDTH = '197px';
const DEFAULT_THUMBNAIL_HEIGHT = '172px';

/** Number of skeleton tiles rendered while the initial page loads */
const GALLERY_SKELETON_COUNT = 18;

/** Grace period before a paused hover preview is re-driven, so the pantry's own resume wins first */
const HOVER_PREVIEW_RESUME_DELAY_MS = 600;

/** How long a hover preview may sit on its spinner before playback is forced */
const HOVER_PREVIEW_STALL_TIMEOUT_MS = 4000;

/** Selector for the pantry's hover-preview video element */
const HOVER_PREVIEW_VIDEO_SELECTOR = 'video.thumbnail-item__video';

/**
 * Markup for the injected "Converting" overlay. No icon of our own — the pantry tile already
 * shows its own placeholder graphic underneath while `thumbnail` is empty, and stacking our own
 * logo on top of it doubled up visually. The percentage and bar width are patched in afterwards
 * from the Filestack poll.
 */
const CONVERTING_OVERLAY_HTML = `
    <div class="conversion-status-overlay conversion-status-overlay--indeterminate" role="status" aria-live="polite" aria-label="Converting video">
        <div class="conversion-status-overlay__content">
            <span class="conversion-status-overlay__caption">Converting</span>
            <span class="conversion-status-overlay__percent" aria-hidden="true">0%</span>
        </div>
        <div class="conversion-status-overlay__bar" aria-hidden="true">
            <div class="conversion-status-overlay__bar-fill"></div>
        </div>
    </div>`;

/** Markup for the injected "Conversion failed" overlay */
const CONVERSION_FAILED_OVERLAY_HTML = `
    <div class="conversion-status-overlay conversion-status-overlay--failed" role="alert" aria-label="Conversion failed">
        <div class="conversion-status-overlay__icon-bg" aria-hidden="true">
            <svg width="32" height="32" aria-hidden="true">
                <use href="${SPRITE_PATH}#warning"></use>
            </svg>
        </div>
        <div class="conversion-status-overlay__content">
            <span class="conversion-status-overlay__caption">Conversion failed</span>
        </div>
    </div>`;

/** Markup for the injected "Uploading" overlay, styled like the converting overlay */
const UPLOADING_OVERLAY_HTML: string = `
    <div class="conversion-status-overlay" data-upload-state="uploading" role="status" aria-live="polite" aria-label="Uploading">
        <div class="conversion-status-overlay__content">
            <span class="conversion-status-overlay__caption">Uploading</span>
            <span class="conversion-status-overlay__percent" aria-hidden="true">0%</span>
        </div>
        <div class="conversion-status-overlay__bar" aria-hidden="true">
            <div class="conversion-status-overlay__bar-fill"></div>
        </div>
    </div>`;

/** Markup for the injected "Upload failed" overlay, with its Retry action */
const UPLOAD_FAILED_OVERLAY_HTML: string = `
    <div class="conversion-status-overlay conversion-status-overlay--failed upload-status-overlay--failed" data-upload-state="failed" role="alert" aria-label="Upload failed">
        <div class="conversion-status-overlay__icon-bg" aria-hidden="true">
            <svg width="32" height="32" aria-hidden="true">
                <use href="${SPRITE_PATH}#warning"></use>
            </svg>
        </div>
        <div class="conversion-status-overlay__content">
            <span class="conversion-status-overlay__caption">Upload failed</span>
            <button type="button" class="upload-status-overlay__retry" data-upload-action="retry">Retry</button>
        </div>
    </div>`;

/** Context-menu actions the gallery routes to `editClick`/`deleteClick` */
const THUMBNAIL_CONTEXT_MENU_ACTIONS: ThumbnailAction[] = [
    { type: 'edit', label: 'Edit' },
    { type: 'delete', label: 'Delete' },
];

/**
 * Gallery grid for channel library content. Wraps the pantry `ThumbnailGalleryComponent`,
 * mapping edit/delete overflow-menu actions to dedicated outputs and translating
 * selection/items back to {@link UIChannelLibraryItem} shape.
 */
@Component({
    selector: 'app-channel-library-gallery',
    imports: [Skeleton, ThumbnailGalleryComponent],
    templateUrl: './channel-library-gallery.component.html',
    styleUrl: './channel-library-gallery.component.scss',
})
export class ChannelLibraryGalleryComponent {
    /** Auth service, used to gate per-tile edit/delete/menu visibility for dealer-scoped roles */
    private authService = inject(AuthService);

    /** Host element, used to reach the pantry gallery's tile nodes */
    private hostRef: ElementRef<HTMLElement> = inject(ElementRef);

    /** The pantry gallery instance — its selection state is internal, so clearing it requires calling in directly */
    public thumbnailGallery = viewChild<ThumbnailGalleryComponent>('thumbnailGallery');

    /** Platform id, guards DOM work against SSR */
    private platformId = inject(PLATFORM_ID);

    /** Filestack client, used to resolve handles and read encoding progress */
    private filestackService = inject(FilestackUploadService);

    /** Change detector, so poll results reach the view under OnPush */
    private cdr = inject(ChangeDetectorRef);

    /** Stops poster waits when the gallery is destroyed */
    private destroyRef = inject(DestroyRef);

    /** Latest encoding percentage per conversion uuid */
    private conversionProgressByUuid = new Map<string, number>();

    /** Uuids whose conversion failed, with the reported reason */
    private conversionFailedByUuid = new Map<string, string | undefined>();

    /** Ids of finished conversions still waiting for their poster */
    private postersAwaited = new Set<string>();

    /** In-flight poll keys (`handle:uuid`), guards against overlapping requests */
    private activeConversionPollKeys = new Set<string>();

    /** Handle for the recurring Filestack progress poll */
    private conversionPollTimer?: ReturnType<typeof setInterval>;

    /** Per-preview-video teardown state: pending watchdog timers and the pause listener to detach */
    private hoverPreviewGuards = new Map<
        HTMLVideoElement,
        { timers: Set<ReturnType<typeof setTimeout>>; onPause: () => void }
    >();

    /** Observer watching the pantry grid for hover-preview videos being added/removed */
    private hoverPreviewObserver?: MutationObserver;

    /** Pending animation frame for the next overlay paint, so bursts of changes paint once */
    private overlayPaintFrame: number | null = null;

    /** Scope of the pending paint: every tile, or only the upload placeholders */
    private overlayPaintScope: 'all' | 'uploads' | null = null;

    /** Item id whose tile currently carries the red active border */
    private paintedActiveItemId: string | null = null;

    constructor() {
        // Mirrors the parent-owned selection onto the pantry's internal checked set — on every
        // change to it, and whenever the gallery is (re)created or handed new items. The pantry
        // declares `selectedItems` private and its only public setters (`toggleSelection`,
        // `selectAll`) emit `selectionChange` per call, which would echo back into the parent's
        // selection — so the signal is written directly, via TS's bracket-access escape hatch.
        // Items are not a dependency: the pantry keeps its checked set across new items, and
        // re-running here on every page appended would re-map every tile for nothing.
        effect(() => {
            const ids = this.selectedIds();
            const gallery = this.thumbnailGallery();
            if (!ids || !gallery) return;
            const pantrySelection = untracked(() => gallery['selectedItems']());
            const isInSync =
                pantrySelection.size === ids.size &&
                Array.from(ids).every((id) => pantrySelection.has(id));
            if (isInSync) return;
            gallery['selectedItems'].set(new Set(ids));
        });

        // The pantry renders tiles internally, so conversion state is painted onto its DOM
        // rather than through a template. Deferred a tick so the grid exists first.
        effect(() => {
            this.items();
            this.pendingConversionUuids();
            if (!isPlatformBrowser(this.platformId)) return;
            this.scheduleOverlayPaint('all');
            setTimeout(() => void this.pollConversionProgress());
        });

        // Progress ticks many times a second; only the upload placeholders need repainting.
        effect(() => {
            this.uploadProgress();
            if (!isPlatformBrowser(this.platformId)) return;
            this.scheduleOverlayPaint('uploads');
        });

        // Moves the red border between the two affected tiles instead of rescanning the grid.
        effect(() => {
            const activeId = this.activeItemId();
            if (!isPlatformBrowser(this.platformId)) return;
            const previousId = this.paintedActiveItemId;
            this.paintedActiveItemId = activeId;
            requestAnimationFrame(() => this.moveActiveBorder(previousId, activeId));
        });

        if (isPlatformBrowser(this.platformId)) {
            this.conversionPollTimer = setInterval(
                () => void this.pollConversionProgress(),
                CONVERSION_POLL_INTERVAL_MS,
            );

            // The pantry swallows clicks inside `.thumbnail-item__info`, so a click on the tile's
            // name never reaches its own click output. Delegated from the host instead.
            // Capture phase, so the handler still runs if the pantry stops propagation on its way up.
            const host = this.hostRef.nativeElement;
            const onHostClick = (event: MouseEvent) => {
                if (this.handleUploadRetryClick(event)) return;
                this.handleNameClick(event);
                this.handleHoverSelectClick(event);
            };
            host.addEventListener('click', onHostClick, true);

            this.observeHoverPreviews(host);

            const destroyRef = inject(DestroyRef);
            destroyRef.onDestroy(() => {
                clearInterval(this.conversionPollTimer);
                if (this.overlayPaintFrame !== null) cancelAnimationFrame(this.overlayPaintFrame);
                host.removeEventListener('click', onHostClick, true);
                this.teardownHoverPreviews();
            });
        }
    }

    /**
     * @private
     * @description Watches the pantry grid for hover-preview `<video>` elements. The pantry renders
     * them itself, only while a tile is hovered, so there is no template hook to bind to — they are
     * hardened as they appear and released as they go.
     * @param host - The gallery host element to observe.
     * @returns void
     */
    private observeHoverPreviews(host: HTMLElement): void {
        this.hoverPreviewObserver = new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
                mutation.addedNodes.forEach((node) =>
                    this.forEachPreviewVideo(node, (video) => this.hardenPreviewVideo(video)),
                );
                mutation.removedNodes.forEach((node) =>
                    this.forEachPreviewVideo(node, (video) => this.releasePreviewVideo(video)),
                );
            });
        });

        this.hoverPreviewObserver.observe(host, { childList: true, subtree: true });

        host.querySelectorAll<HTMLVideoElement>(HOVER_PREVIEW_VIDEO_SELECTOR).forEach((video) =>
            this.hardenPreviewVideo(video),
        );
    }

    /**
     * @private
     * @description Runs a callback for every hover-preview video within a mutated node.
     * @param node - The added or removed node.
     * @param callback - Invoked once per preview video found.
     * @returns void
     */
    private forEachPreviewVideo(node: Node, callback: (video: HTMLVideoElement) => void): void {
        if (!(node instanceof HTMLElement)) return;

        if (node instanceof HTMLVideoElement) {
            if (node.matches(HOVER_PREVIEW_VIDEO_SELECTOR)) callback(node);
            return;
        }

        // Most mutations here are hover buttons, spinners and our own overlays with no video
        // inside; the live tag collection skips them without running a selector match.
        const videos = node.getElementsByTagName('video');
        if (!videos.length) return;

        Array.from(videos).forEach((video) => {
            if (video.matches(HOVER_PREVIEW_VIDEO_SELECTOR)) callback(video);
        });
    }

    /**
     * @private
     * @description Prepares a freshly rendered hover preview: forces it silent and arms the
     * watchdog that recovers a stalled playback attempt.
     *
     * The pantry template carries a static `muted` attribute, but Angular builds the element
     * through the DOM renderer, where that attribute never reflects onto the `muted` property —
     * so the preview plays with sound. Setting the property is the only thing that mutes it.
     * @param video - The preview video element.
     * @returns void
     */
    private hardenPreviewVideo(video: HTMLVideoElement): void {
        video.muted = true;
        video.defaultMuted = true;
        video.volume = 0;

        if (this.hoverPreviewGuards.has(video)) return;

        const onPause = () => this.scheduleHoverPreviewResume(video);
        this.hoverPreviewGuards.set(video, { timers: new Set(), onPause });
        video.addEventListener('pause', onPause);

        this.scheduleHoverPreviewResume(video, HOVER_PREVIEW_STALL_TIMEOUT_MS);
    }

    /**
     * @private
     * @description Queues a stall check for a preview video.
     * @param video - The preview video element.
     * @param delay - How long to wait before checking.
     * @returns void
     */
    private scheduleHoverPreviewResume(
        video: HTMLVideoElement,
        delay: number = HOVER_PREVIEW_RESUME_DELAY_MS,
    ): void {
        const guard = this.hoverPreviewGuards.get(video);
        if (!guard) return;

        const timer = setTimeout(() => {
            guard.timers.delete(timer);
            this.resumeStalledPreview(video);
        }, delay);

        guard.timers.add(timer);
    }

    /**
     * @private
     * @description Re-drives a hover preview that is stuck paused behind its own spinner. The
     * pantry pauses the video mid-load to sync it with a 2s minimum spinner, then resumes it from
     * an uncancelled timer; hovering across tiles quickly lets a stale timer pause the *next*
     * tile's video, which then never emits `playing` and leaves the spinner up forever.
     * @param video - The preview video element.
     * @returns void
     */
    private resumeStalledPreview(video: HTMLVideoElement): void {
        if (!video.isConnected || !video.paused) return;

        const tile = video.closest<HTMLElement>('ntv-thumbnail-item');
        // Pointer already left — the pause was the intended teardown, not a stall
        if (!tile?.matches(':hover')) return;
        // Spinner gone means the tile settled on its own; a paused idle tile is a normal state
        if (!tile.querySelector('.thumbnail-item__loading-overlay')) return;

        video.muted = true;
        void video.play().catch(() => undefined);
    }

    /**
     * @private
     * @description Tears a preview video down as the pantry removes it: cancels its watchdogs and
     * frees the decoder. Rapid hovering churns through elements and browsers cap how many live
     * media elements they keep; without an explicit release that cap is reached and later previews
     * silently never load — a state that survives a soft reload.
     * @param video - The preview video element.
     * @returns void
     */
    private releasePreviewVideo(video: HTMLVideoElement): void {
        const guard = this.hoverPreviewGuards.get(video);
        if (guard) {
            guard.timers.forEach((timer) => clearTimeout(timer));
            video.removeEventListener('pause', guard.onPause);
            this.hoverPreviewGuards.delete(video);
        }

        video.pause();
        video.removeAttribute('src');
        video.load();
    }

    /**
     * @private
     * @description Stops observing and releases every tracked preview video.
     * @returns void
     */
    private teardownHoverPreviews(): void {
        this.hoverPreviewObserver?.disconnect();
        this.hoverPreviewObserver = undefined;
        Array.from(this.hoverPreviewGuards.keys()).forEach((video) =>
            this.releasePreviewVideo(video),
        );
    }

    /**
     * @description Emits {@link uploadRetry} when a failed tile's Retry button is clicked.
     * @param event - The delegated click event.
     */
    private handleUploadRetryClick(event: MouseEvent): boolean {
        const target = event.target as HTMLElement | null;
        const retryButton = target?.closest<HTMLElement>('[data-upload-action="retry"]');
        if (!retryButton) return false;

        event.stopPropagation();
        event.preventDefault();

        const item = this.resolveItemForNameElement(retryButton);
        if (item?.uploadStatus === 'failed') this.uploadRetry.emit(item);
        return true;
    }

    /**
     * @private
     * @description Routes a click on a tile's name label to {@link itemClick}, matching the tile
     * to its item by index — the pantry renders tiles in `items()` order.
     * @param event - The delegated click event.
     * @returns void
     */
    private handleNameClick(event: MouseEvent): void {
        if (!this.nameClickable() || this.bulkSelectMode()) return;

        const target = event.target as HTMLElement | null;
        const nameElement = target?.closest<HTMLElement>(
            '.thumbnail-item__name, .thumbnail-item__name-text',
        );
        if (!nameElement) return;

        const item = this.resolveItemForNameElement(nameElement);
        if (!item) return;

        event.stopPropagation();
        event.preventDefault();
        this.itemClick.emit(item);
    }

    /**
     * @private
     * @description Routes a plain tile click back to {@link itemClick} while {@link hoverSelect}
     * has forced the pantry's own `selectable` on to keep its hover checkbox available. Without
     * this, every click on the tile — not just the checkbox — would toggle selection instead of
     * opening the item, since the pantry ties both behaviors to the same flag.
     * @param event - The delegated click event.
     * @returns void
     */
    private handleHoverSelectClick(event: MouseEvent): void {
        if (!this.hoverSelect() || this.bulkSelectMode()) return;

        const target = event.target as HTMLElement | null;
        if (!target) return;

        // Every pantry-owned control on the tile (checkbox, edit, delete, more-options) is a
        // real <button> — deferring to it here, rather than to the pantry's own selection toggle.
        if (target.closest('button')) return;
        // The pantry already ignores clicks here itself; `handleNameClick` owns this area instead.
        if (target.closest('.thumbnail-item__info')) return;

        const item = this.resolveItemForNameElement(target);
        if (!item) return;

        event.stopPropagation();
        event.preventDefault();
        this.itemClick.emit(item);
    }

    /**
     * @private
     * @description Resolves the content item behind a clicked descendant of a tile — the clicked
     * name label ({@link handleNameClick}) or any other point on the tile
     * ({@link handleHoverSelectClick}). Matches the tile by index first (the pantry renders tiles
     * in `items()` order), falling back to the name label's `title`, which the pantry sets from
     * the item name.
     * @param nameElement - Any element inside the clicked tile.
     * @returns The matching item, or undefined when none resolves.
     */
    private resolveItemForNameElement(nameElement: HTMLElement): UIChannelLibraryItem | undefined {
        const contentItems = this.items();
        const tileHost = nameElement.closest<HTMLElement>('ntv-thumbnail-item, .thumbnail-item');

        if (tileHost) {
            const selector = tileHost.matches('ntv-thumbnail-item')
                ? 'ntv-thumbnail-item'
                : '.thumbnail-item';
            const tiles = Array.from(
                this.hostRef.nativeElement.querySelectorAll<HTMLElement>(selector),
            );
            const index = tiles.indexOf(tileHost);
            if (index > -1 && contentItems[index]) return contentItems[index];
        }

        const label = (
            nameElement.getAttribute('title') ||
            nameElement.closest<HTMLElement>('.thumbnail-item__name')?.getAttribute('title') ||
            nameElement.textContent ||
            ''
        ).trim();

        return label ? contentItems.find((candidate) => candidate.title === label) : undefined;
    }

    /**
     * @private
     * @description Polls Filestack for the encoding progress of every tile currently believed to
     * be converting. WebSocket reports success/failure; this is the only source of a percentage.
     * @returns Promise that resolves once the cycle's requests settle
     */
    private async pollConversionProgress(): Promise<void> {
        // Items already at 100% only wait on their poster — nothing left to poll
        const convertingItems = this.items().filter(
            (item) =>
                this.isItemConverting(item) &&
                !(item.uuid && this.conversionProgressByUuid.get(item.uuid) === 100),
        );
        if (!convertingItems.length) return;

        let progressUpdated = false;

        await Promise.all(
            convertingItems.map(async (item) => {
                const uuid = item.uuid;
                const handleId = this.resolveHandleId(item);
                if (!uuid || !handleId) return;

                const pollKey = `${handleId}:${uuid}`;
                if (this.activeConversionPollKeys.has(pollKey)) return;
                this.activeConversionPollKeys.add(pollKey);

                try {
                    const status = await this.filestackService.getVideoConversionStatus(
                        uuid,
                        handleId,
                    );
                    if (!status) return;

                    if (status.status === 'failed') {
                        const wasAlreadyFailed = this.conversionFailedByUuid.has(uuid);
                        this.conversionProgressByUuid.delete(uuid);
                        this.conversionFailedByUuid.set(uuid, status.errorMessage);
                        progressUpdated = true;

                        if (!wasAlreadyFailed) {
                            this.conversionFailed.emit({
                                uuid,
                                errorMessage: status.errorMessage ?? null,
                            });
                        }
                        return;
                    }

                    if (status.status === 'completed') {
                        this.conversionFailedByUuid.delete(uuid);
                        const wasAlreadyComplete = this.conversionProgressByUuid.get(uuid) === 100;
                        this.conversionProgressByUuid.set(uuid, 100);
                        progressUpdated = true;

                        if (!wasAlreadyComplete) {
                            // Patch the tile's own <img>/<video poster> directly — self-contained,
                            // doesn't depend on the parent locating and patching the right row.
                            this.applyResolvedThumbnail(item);
                            // Still tell the parent, so its own data model catches up too.
                            this.conversionComplete.emit(item);
                        }
                        return;
                    }

                    // No percentage reported — drop back to the indeterminate state (no number shown)
                    if (typeof status.encodingProgress !== 'number') {
                        if (this.conversionProgressByUuid.delete(uuid)) progressUpdated = true;
                        return;
                    }

                    const percent = Math.min(100, Math.max(0, Math.round(status.encodingProgress)));
                    if (this.conversionProgressByUuid.get(uuid) !== percent) {
                        this.conversionProgressByUuid.set(uuid, percent);
                        progressUpdated = true;
                    }
                } catch {
                    // Transient polling errors are ignored — the socket stays the completion source
                } finally {
                    this.activeConversionPollKeys.delete(pollKey);
                }
            }),
        );

        if (progressUpdated) {
            this.applyConversionOverlays();
            this.cdr.markForCheck();
        }
    }

    /**
     * @private
     * @description Resolves the Filestack handle for an item: registry, then metadata, then
     * extracted from an asset URL (and registered back for the next cycle).
     * @param item - The converting content item
     * @returns The handle, or undefined when none can be resolved
     */
    private resolveHandleId(item: UIChannelLibraryItem): string | undefined {
        const uuid = item.uuid;
        if (uuid) {
            const registered = this.filestackService.getConversionHandle(uuid);
            if (registered) return registered;
        }

        if (item.handleId) return item.handleId;

        const extracted =
            this.filestackService.extractHandleFromAssetUrl(item.url) ??
            this.filestackService.extractHandleFromAssetUrl(item.thumbnailUrl);

        if (extracted && uuid) {
            this.filestackService.registerConversionHandle(uuid, extracted);
        }
        return extracted;
    }

    /**
     * @private
     * @description Whether a tile should show the converting overlay (and therefore be polled).
     * @param item - The content item to test
     * @returns True when the item is a video still awaiting conversion
     */
    private isItemConverting(item: UIChannelLibraryItem): boolean {
        if (item.uploadStatus) return false;
        if (this.isItemFailed(item)) return false;
        if (item.mediaType !== 'video') return false;

        // Finished, but its poster isn't there yet — keep "Converting" instead of a blank tile
        if (this.postersAwaited.has(item.id)) return true;

        // Self-terminating: once our own poll has already seen 100%, stop — independent of
        // whether the parent's `item.isConverted` flip landed (id-matching lives one level up
        // and shouldn't be able to leave this poll running forever if it ever misses).
        if (item.uuid && this.conversionProgressByUuid.get(item.uuid) === 100) return false;

        if (item.isConverted === false) return true;

        // The parent tracks pending uploads by Filestack uuid; older rows key off the content id
        const pending = this.pendingConversionUuids();
        return pending.has(item.id) || (!!item.uuid && pending.has(item.uuid));
    }

    /**
     * @private
     * @description Whether a tile's conversion permanently failed, per the API or a poll result.
     * @param item - The content item to test
     * @returns True when the conversion failed
     */
    private isItemFailed(item: UIChannelLibraryItem): boolean {
        if (item.uploadStatus) return false;
        return (
            item.isConvertingFailed === true ||
            (!!item.uuid && this.conversionFailedByUuid.has(item.uuid))
        );
    }

    /**
     * @private
     * @description Patches a converted tile's `<img>`/`<video poster>` once its poster exists.
     * @param item - The item that finished converting
     * @returns void
     */
    private applyResolvedThumbnail(item: UIChannelLibraryItem): void {
        const posterSource = item.posterUrl ?? item.url;
        if (!posterSource) return;

        this.postersAwaited.add(item.id);

        waitForVideoPosterToBeReady(posterSource)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((thumbnailUrl) => {
                this.postersAwaited.delete(item.id);
                this.applyConversionOverlays();
                this.cdr.markForCheck();

                // Looked up now, not before the wait — the grid may have re-ordered meanwhile
                const index = this.items().findIndex((candidate) => candidate.id === item.id);
                if (index === -1) return;

                const tileHost =
                    this.hostRef.nativeElement.querySelectorAll<HTMLElement>('ntv-thumbnail-item')[
                        index
                    ];
                if (!tileHost) return;

                const image = tileHost.querySelector<HTMLImageElement>('.thumbnail-item__image');
                const video = tileHost.querySelector<HTMLVideoElement>('.thumbnail-item__video');

                // Strip the cache-bust query before routing through the BFF: its own cache key
                // is the plain poster URL, and the query would defeat that lookup.
                const thumbnail = toMediaThumbnailUrl(thumbnailUrl.split('?')[0]);
                if (image) image.src = thumbnail;
                if (video) video.poster = thumbnail;
            });
    }

    /**
     * @public
     * @description Repaints the converting/failed tile overlays. Callers need this when they
     * mutate conversion state from outside the gallery's own polling cycle.
     * @returns void
     */
    public refreshConversionOverlays(): void {
        this.applyConversionOverlays();
    }

    /**
     * @private
     * @description Paints converting/failed state onto each rendered tile. Tiles are matched to
     * items by index — the pantry renders them in `items()` order.
     * @returns void
     */
    private applyConversionOverlays(): void {
        const tiles = this.getTileHosts();
        const contentItems = this.items();

        tiles.forEach((tileHost, index) => {
            const contentItem = contentItems[index];
            if (!contentItem) return;

            const tile = this.resolveTile(tileHost);

            if (contentItem.uploadStatus) {
                this.paintUploadTile(
                    tile,
                    contentItem.uploadStatus === 'failed',
                    this.uploadProgress().get(contentItem.id) ?? 0,
                );
            } else {
                const isFailed = this.isItemFailed(contentItem);
                const isConverting = this.isItemConverting(contentItem);
                const progress = contentItem.uuid
                    ? this.conversionProgressByUuid.get(contentItem.uuid)
                    : undefined;

                this.paintTile(tile, isConverting, isFailed, progress);
            }

            // No public pantry input drives this (see `activeItemId`'s doc comment) — painted
            // onto the tile directly, same index-matched pass as the conversion overlay above.
            // Inline `!important` style, not a class: the pantry binds `[class]` on the tile and
            // rewrites the whole attribute on every change-detection pass, wiping any class added
            // here. Recolors the tile's own border (1px, set by the consumer's SCSS) rather than
            // drawing a separate ring, which the tile's positioned children would paint over.
            this.paintActiveBorder(tile, contentItem.id === this.activeItemId());
        });
    }

    /**
     * Queues an overlay paint for the next frame, merging every request made before it runs.
     *
     * @param scope - `all` repaints every tile; `uploads` only the upload placeholders.
     */
    private scheduleOverlayPaint(scope: 'all' | 'uploads'): void {
        if (this.overlayPaintScope !== 'all') this.overlayPaintScope = scope;
        if (this.overlayPaintFrame !== null) return;

        this.overlayPaintFrame = requestAnimationFrame(() => {
            const pendingScope = this.overlayPaintScope;
            this.overlayPaintFrame = null;
            this.overlayPaintScope = null;

            if (pendingScope === 'all') this.applyConversionOverlays();
            else this.applyUploadOverlays();
        });
    }

    /** Repaints only the upload placeholder tiles, the only ones upload progress moves */
    private applyUploadOverlays(): void {
        const contentItems = this.items();
        if (!contentItems.some((item) => item.uploadStatus)) return;

        const tiles = this.getTileHosts();
        const progress = this.uploadProgress();

        contentItems.forEach((contentItem, index) => {
            if (!contentItem.uploadStatus || !tiles[index]) return;

            this.paintUploadTile(
                this.resolveTile(tiles[index]),
                contentItem.uploadStatus === 'failed',
                progress.get(contentItem.id) ?? 0,
            );
        });
    }

    /**
     * Moves the red active border from one tile to another without touching the rest.
     *
     * @param previousId - Item id that carried the border, or null.
     * @param activeId - Item id that should carry it now, or null.
     */
    private moveActiveBorder(previousId: string | null, activeId: string | null): void {
        const contentItems = this.items();
        const tiles = this.getTileHosts();

        [previousId, activeId].forEach((id) => {
            if (!id) return;
            const index = contentItems.findIndex((item) => item.id === id);
            if (index === -1 || !tiles[index]) return;

            this.paintActiveBorder(this.resolveTile(tiles[index]), id === activeId);
        });
    }

    /**
     * Lists the rendered tile hosts, in `items()` order.
     *
     * @returns The pantry's `ntv-thumbnail-item` elements.
     */
    private getTileHosts(): NodeListOf<HTMLElement> {
        // The `.thumbnail-gallery__grid-item` wrapper only exists on the draggable branch, so
        // match on the thumbnail component host instead — it renders in every layout.
        return this.hostRef.nativeElement.querySelectorAll<HTMLElement>('ntv-thumbnail-item');
    }

    /**
     * Resolves the element of a tile that owns its overlays and border.
     *
     * @param tileHost - The tile's `ntv-thumbnail-item` host.
     * @returns The `.thumbnail-item` element, its container, or the host itself.
     */
    private resolveTile(tileHost: HTMLElement): HTMLElement {
        // Existing SCSS keys off `.thumbnail-item` / `.thumbnail-item__container`
        return (
            tileHost.querySelector<HTMLElement>('.thumbnail-item') ??
            tileHost.querySelector<HTMLElement>('.thumbnail-item__container') ??
            tileHost
        );
    }

    /**
     * @private
     * @description Recolors a tile's border red while its item is the active one, or clears it.
     * @param tile - The rendered tile element that owns the border.
     * @param isActive - Whether the tile's item is {@link activeItemId}.
     * @returns void
     */
    private paintActiveBorder(tile: HTMLElement, isActive: boolean): void {
        // An overlay element rather than an outline/border on the tile itself: the tile's image
        // and z-indexed layers paint over anything drawn on the tile. Same technique as the
        // pantry's own selected stroke (`::after`, inset 0, z-14) — sits one layer above it.
        const ring = tile.querySelector<HTMLElement>(`:scope > .${ACTIVE_RING_CLASS}`);

        if (!isActive) {
            ring?.remove();
            return;
        }
        if (ring) return;

        const overlay = document.createElement('span');
        overlay.className = ACTIVE_RING_CLASS;
        Object.assign(overlay.style, {
            position: 'absolute',
            inset: '0',
            zIndex: '15',
            border: `1px solid ${ACTIVE_TILE_COLOR}`,
            borderRadius: 'inherit',
            pointerEvents: 'none',
        });
        tile.appendChild(overlay);
    }

    /**
     * @private
     * @description Applies or clears the conversion overlay and state classes on a single tile.
     * @param tile - The tile element to paint
     * @param isConverting - Whether the tile's video is still converting
     * @param isFailed - Whether the tile's conversion permanently failed
     * @returns void
     */
    private paintTile(
        tile: HTMLElement,
        isConverting: boolean,
        isFailed: boolean,
        progress?: number,
    ): void {
        let overlay = tile.querySelector<HTMLElement>('.conversion-status-overlay');

        if (overlay?.dataset['uploadState']) {
            overlay.remove();
            overlay = null;
        }

        tile.classList.toggle('conversion-pending', isConverting);
        tile.classList.toggle('conversion-failed', isFailed);

        if (!isConverting && !isFailed) {
            overlay?.remove();
            return;
        }

        // Re-create only when the state actually flipped, so the animation doesn't restart
        const isAlreadyFailed = overlay?.classList.contains('conversion-status-overlay--failed');
        if (!overlay || isAlreadyFailed !== isFailed) {
            overlay?.remove();
            tile.insertAdjacentHTML(
                'beforeend',
                isFailed ? CONVERSION_FAILED_OVERLAY_HTML : CONVERTING_OVERLAY_HTML,
            );
            overlay = tile.querySelector<HTMLElement>('.conversion-status-overlay');
        }

        if (isFailed || !overlay) return;

        // No percentage yet (or the poll didn't report one) — pulse the bar and hide the number
        const isIndeterminate = progress === undefined;
        overlay.classList.toggle('conversion-status-overlay--indeterminate', isIndeterminate);

        const percent = progress ?? 0;
        const percentLabel = overlay.querySelector<HTMLElement>(
            '.conversion-status-overlay__percent',
        );
        const barFill = overlay.querySelector<HTMLElement>('.conversion-status-overlay__bar-fill');

        if (percentLabel) percentLabel.textContent = isIndeterminate ? '' : `${percent}%`;
        if (barFill && !isIndeterminate) barFill.style.width = `${percent}%`;
        overlay.setAttribute(
            'aria-label',
            isIndeterminate
                ? 'Converting video, calculating progress'
                : `Converting video, ${percent} percent complete`,
        );
    }

    /**
     * @description Paints the uploading (with percentage) or failed overlay on a placeholder tile.
     * @param tile - The tile element to paint.
     * @param isFailed - Whether the upload failed.
     * @param progress - Upload percentage, 0–100.
     */
    private paintUploadTile(tile: HTMLElement, isFailed: boolean, progress: number): void {
        let overlay = tile.querySelector<HTMLElement>('.conversion-status-overlay');
        const state = isFailed ? 'failed' : 'uploading';

        tile.classList.toggle('conversion-pending', !isFailed);
        tile.classList.toggle('conversion-failed', isFailed);

        if (overlay?.dataset['uploadState'] !== state) {
            overlay?.remove();
            tile.insertAdjacentHTML(
                'beforeend',
                isFailed ? UPLOAD_FAILED_OVERLAY_HTML : UPLOADING_OVERLAY_HTML,
            );
            overlay = tile.querySelector<HTMLElement>('.conversion-status-overlay');
        }

        if (isFailed || !overlay) return;

        const percent = Math.min(100, Math.max(0, Math.round(progress)));
        const percentLabel = overlay.querySelector<HTMLElement>(
            '.conversion-status-overlay__percent',
        );
        const barFill = overlay.querySelector<HTMLElement>('.conversion-status-overlay__bar-fill');

        if (percentLabel) percentLabel.textContent = `${percent}%`;
        if (barFill) barFill.style.width = `${percent}%`;
    }

    /** Context-menu actions forwarded to the pantry gallery */
    protected thumbnailContextMenuActions = THUMBNAIL_CONTEXT_MENU_ACTIONS;

    /** Content items to render in the grid */
    public items = input.required<UIChannelLibraryItem[]>();

    /** Uuids uploaded this session that are still awaiting conversion */
    public pendingConversionUuids = input<Set<string>>(new Set<string>());

    /** Live upload percentage per upload placeholder id */
    public uploadProgress = input<ReadonlyMap<string, number>>(new Map<string, number>());

    /** Whether the initial page of items is loading */
    public isLoading = input<boolean>(false);

    /** Whether an additional page is being appended */
    public isLoadingMore = input<boolean>(false);

    /** Whether more items are available beyond the current page */
    public hasMoreItems = input<boolean>(false);

    /** Whether bulk selection mode is active */
    public bulkSelectMode = input<boolean>(false);

    /**
     * Whether a selection checkbox appears on tile hover, without requiring
     * {@link bulkSelectMode}.
     *
     * @remarks
     * The pantry only renders its hover checkbox while its own `selectable` is true, and once
     * true it also makes a plain click anywhere on the tile toggle selection instead of firing
     * `itemClick` — so a delegated capture-phase handler reroutes non-button tile clicks back to
     * `itemClick`, leaving only the checkbox (and other pantry buttons) to select.
     */
    public hoverSelect = input<boolean>(false);

    /** Number of columns in the grid layout */
    public galleryColumns = input<number>(9);

    /** Whether to enable hover effects on tiles */
    public hoverEffects = input<boolean>(true);

    /** Whether to show a duration badge on video tiles */
    public showDuration = input<boolean>(true);

    /** Whether to show the thumbnail tag (media type badge) */
    public showThumbnailTag = input<boolean>(false);

    /** Whether to show the thumbnail info tag */
    public showThumbnailInfoTag = input<boolean>(false);

    /** Custom text color for the thumbnail info tag */
    public infoTagTextColor = input<string>('');

    /** Custom background color for the thumbnail info tag */
    public infoTagBackgroundColor = input<string>('');

    /** Whether to show the per-tile delete button (dealer-scoped roles never see it) */
    public showDeleteButton = input<boolean>(true);

    /** Whether the per-tile overflow menu is visible (dealer-scoped roles never see it) */
    public menuOptionVisible = input<boolean>(false);

    /** Whether to show the pantry's own right-click context menu */
    public showContextMenu = input<boolean>(false);

    /** Total item count reported by the backend */
    public totalItemsCount = input<number>(0);

    /** Total item count formatted for display */
    public displayTotalCount = input<string>('');

    /** Whether tiles can be dragged for reordering */
    public draggable = input<boolean>(false);

    /** Whether to show the per-tile edit button (dealer-scoped roles never see it) */
    public showEditButton = input<boolean>(true);

    /** Whether tiles are clickable */
    public clickable = input<boolean>(true);

    /** Whether the tile's name label is a link to the item's detail page */
    public nameClickable = input<boolean>(false);

    /** Whether to show the per-tile action buttons */
    public showActionButtons = input<boolean>(true);

    /** Whether tiles are selectable outside of bulk-select mode */
    public selectable = input<boolean>(false);

    /**
     * Id of the item currently shown elsewhere (e.g. the preview panel) — outlines that one
     * tile red (Figma node 7440:29454's "Seasonal Drinks" tile), independent of bulk-select.
     * `null`/unset outlines nothing.
     *
     * @remarks
     * `ntv-thumbnail-gallery` has no public input for this (its selection state is private,
     * driven only by its own click handlers — see the effect in the constructor that works
     * around it by toggling a class on the rendered tiles directly).
     */
    public activeItemId = input<string | null>(null);

    /** Whether multiple tiles can be selected at once */
    public multiSelect = input<boolean>(true);

    /**
     * Parent-owned selection to show as checked tiles. `null` (default) leaves the pantry's own
     * internal selection alone, as before.
     *
     * @remarks
     * The pantry keeps its checked state internally and resets it whenever the gallery is
     * re-created (e.g. a search/filter blanks then refills {@link items}). Passing the parent's
     * saved ids here re-applies them to whatever tiles are rendered, so a selection survives
     * search and filtering. Ids not in the current page are kept, just not drawn.
     */
    public selectedIds = input<ReadonlySet<string> | null>(null);

    /** Display/layout configuration for the pantry thumbnail gallery */
    public thumbnailConfig = input<ChannelLibraryThumbnailConfig>({});

    /** Height applied to the scrollable gallery viewport */
    public contentHeight = input<string>('');

    /** Whether to show item name labels */
    public showLabels = input<boolean>(true);

    /** Whether to show item metadata (size, modified date) */
    public showMetadata = input<boolean>(true);

    /** Renders "Show more" inline, at the end of a horizontal scroll row, instead of the footer */
    public inlineShowMore = input<boolean>(false);

    /** Whether to show the footer (item count / "Show more") */
    public showFooter = input<boolean>(true);

    /** Whether to show the item-count text in the footer */
    public showItemCount = input<boolean>(true);

    /** Noun used in the footer count, e.g. `Showing 5 of 5 contents` */
    public itemLabel = input<string>('items');

    /** Whether converting/failed tiles remain selectable during bulk-select mode */
    public allowConvertingSelectionInBulk = input<boolean>(false);

    /** Whether converting tiles remain clickable for preview */
    public allowConvertingItemPreview = input<boolean>(false);

    /** Number of skeleton tiles rendered while the initial page loads */
    public skeletonCount = input<number>(GALLERY_SKELETON_COUNT);

    /** Item count shown in the footer, capped at the total so it never reads above it */
    public shownItemCount = computed<number>(() => {
        const total = this.displayTotalCount();
        return total === '' ? this.items().length : Math.min(this.items().length, Number(total));
    });

    /** Whether the skeleton grid replaces the gallery (initial load, nothing rendered yet) */
    public showSkeletonGrid = computed(() => this.isLoading() && this.items().length === 0);

    /** Tile width used by both the real tiles and their skeletons */
    public skeletonTileWidth = computed(
        () => this.thumbnailConfig().thumbnailWidth || DEFAULT_THUMBNAIL_WIDTH,
    );

    /** Tile height used by both the real tiles and their skeletons */
    public skeletonTileHeight = computed(
        () => this.thumbnailConfig().thumbnailHeight || DEFAULT_THUMBNAIL_HEIGHT,
    );

    /**
     * @public
     * @description Builds a fixed-length array for skeleton `@for` loops.
     * @param count - Number of skeleton tiles to render.
     * @returns An index array of the requested length.
     */
    public getSkeletonArray(count: number): number[] {
        return getSkeletonArray(count);
    }

    /** Emits the clicked item */
    public itemClick = output<UIChannelLibraryItem>();

    /** Emits the item whose edit action was triggered */
    public editClick = output<UIChannelLibraryItem>();

    /** Emits the item whose delete action was triggered */
    public deleteClick = output<UIChannelLibraryItem>();

    /** Emits non edit/delete overflow-menu actions */
    public actionClick = output<{ action: string; item: UIChannelLibraryItem }>();

    /** Emits the current selection */
    public selectionChange = output<UIChannelLibraryItem[]>();

    /**
     * Emits one tile's own check/uncheck — unlike {@link selectionChange}, which reports only
     * the tiles currently rendered, so a parent keeping selections across search/filter can
     * add/remove just that id.
     */
    public selectionToggle = output<{ item: UIChannelLibraryItem; selected: boolean }>();

    /** Emits when the "Show more" control is activated */
    public showMore = output<void>();

    /** Emits the reordered items after a drag-and-drop reorder */
    public reorder = output<UIChannelLibraryItem[]>();

    /** Emits when a queued video conversion finishes */
    public conversionComplete = output<UIChannelLibraryItem>();

    /** Emits the failed background-upload placeholder whose Retry was clicked */
    public uploadRetry = output<UIChannelLibraryItem>();

    /** Emits once per item whose video conversion permanently failed */
    public conversionFailed = output<{ uuid: string; errorMessage: string | null }>();

    /**
     * Whether the current user's role is scoped to a single dealer.
     *
     * @remarks
     * Derived from the reactive traits signal rather than re-reading and parsing storage on
     * every change-detection pass the template makes.
     */
    public isDealerScopedRole = computed<boolean>(
        () =>
            (this.authService.userTraits() as AuthUser | null)?.data?.clientTypeName ===
            ClientTypeName.DEALER,
    );

    /**
     * @public
     * @description Clears the pantry gallery's selection. Its checked state is tracked
     * internally and doesn't reset just because `selectable`/`bulkSelectMode` flips off, so the
     * parent must call this explicitly when bulk-select mode is turned off.
     * @returns void
     */
    public clearSelection(): void {
        this.thumbnailGallery()?.clearSelection();
    }

    /**
     * @public
     * @description Selects every item currently bound to the pantry gallery (i.e. {@link items}).
     * Its checked state is tracked internally and isn't driven by any selection input, so a
     * parent-side "select all" action (e.g. Mark All) must call this explicitly to mark the
     * tiles, rather than only updating its own selection state.
     * @returns void
     */
    public selectAll(): void {
        this.thumbnailGallery()?.selectAll();
    }

    /** Items mapped to the shape expected by the pantry thumbnail gallery */
    protected galleryItems = computed<ThumbnailItem[]>(
        () =>
            this.items().map((item) => ({
                id: item.id,
                name: item.title,
                type: item.mediaType,
                // Tiles load a resized WebP from the BFF instead of the full-size original
                thumbnail: item.thumbnailUrl
                    ? toMediaThumbnailUrl(item.thumbnailUrl.split('?')[0])
                    : item.thumbnailUrl,
                url: item.url || item.thumbnailUrl,
                src: item.url || item.thumbnailUrl,
                duration: item.duration ? String(item.duration) : undefined,
            })),
        { equal: (previous, next) => this.haveSameGalleryItems(previous, next) },
    );

    /** Tells whether two mapped item lists would render identically in the pantry.
     *
     * @param previous - The list the pantry currently holds.
     * @param next - The freshly mapped list.
     * @returns True when every tile shows the same content in the same order.
     */
    private haveSameGalleryItems(previous: ThumbnailItem[], next: ThumbnailItem[]): boolean {
        if (previous.length !== next.length) return false;
        return previous.every((item, index) => {
            const other = next[index];
            return (
                item.id === other.id &&
                item.name === other.name &&
                item.type === other.type &&
                item.thumbnail === other.thumbnail &&
                item.url === other.url &&
                item.duration === other.duration
            );
        });
    }

    /** Resolves the original feature item behind a pantry thumbnail item.
     *
     * @param thumbnailItem - The pantry-shaped item to resolve.
     * @returns The matching feature item, if found.
     */
    private resolveItem(thumbnailItem: ThumbnailItem): UIChannelLibraryItem | undefined {
        return this.items().find((item) => item.id === thumbnailItem.id);
    }

    /**
     * @protected
     * @description Forwards a tile click, resolved back to the feature item shape.
     * @param event - The click event emitted by the pantry gallery.
     */
    protected onItemClick(event: ThumbnailClickEvent): void {
        const item = this.resolveItem(event.item);
        if (item) this.itemClick.emit(item);
    }

    /**
     * @protected
     * @description Routes an overflow-menu action to `editClick`/`deleteClick`, or forwards it as-is.
     * @param event - The action event emitted by the pantry gallery.
     */
    protected onActionClick(event: ThumbnailActionEvent): void {
        const item = this.resolveItem(event.item);
        if (!item) return;

        if (event.action === 'edit') {
            this.editClick.emit(item);
        } else if (event.action === 'delete') {
            this.deleteClick.emit(item);
        } else {
            this.actionClick.emit({ action: event.action, item });
        }
    }

    /**
     * @protected
     * @description Forwards the gallery's current selection to `selectionChange`.
     * @param event - The selection event emitted by the pantry gallery.
     */
    protected onSelectionChange(event: ThumbnailSelectionEvent): void {
        const selected = event.selectedItems
            .map((thumbnailItem) => this.resolveItem(thumbnailItem))
            .filter((item): item is UIChannelLibraryItem => !!item);
        this.selectionChange.emit(selected);

        // A single tile's own toggle (clear/selectAll carry no item)
        const toggled = event.item ? this.resolveItem(event.item) : undefined;
        if (toggled) this.selectionToggle.emit({ item: toggled, selected: event.selected });
    }

    /**
     * @protected
     * @description Forwards a drag-and-drop reorder, resolved back to the feature item shape.
     * @param reordered - The reordered pantry thumbnail items.
     */
    protected onReorder(reordered: ThumbnailItem[]): void {
        const items = reordered
            .map((thumbnailItem) => this.resolveItem(thumbnailItem))
            .filter((item): item is UIChannelLibraryItem => !!item);
        this.reorder.emit(items);
    }

    /** @protected @description Handles the "Show more" control click. */
    protected onShowMore(): void {
        this.showMore.emit();
    }
}
