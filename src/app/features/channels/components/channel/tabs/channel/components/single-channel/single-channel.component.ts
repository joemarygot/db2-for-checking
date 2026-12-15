/** Angular Imports */
import { Component, computed, DestroyRef, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
    catchError,
    combineLatest,
    debounceTime,
    distinctUntilChanged,
    EMPTY,
    filter,
    forkJoin,
    map,
    Observable,
    of,
    switchMap,
} from 'rxjs';

/** Third Party Imports */
import { Skeleton, TabHeader, Tabs } from '@ntv360/component-pantry';

/** Core Imports */
import {
    ApiChannelContentRow,
    ApiGetAllResponse,
    ApiUser,
    AuthService,
    ChannelLibraryService,
    ChannelService,
    FilestackUploadService,
    UsersService,
} from '@core';

/** Shared Imports */
import { ButtonComponent, ConfirmationModalComponent } from '@shared/components';
import { AddContentComponent } from '@shared/components/modals/add-content/add-content.component';
import { UIChannelLibraryItem } from '@shared/interfaces';
import { getFileTypes, withLoading } from '@shared/utils';

/** Layout Imports */
import { MainLayoutStore, SubNavbarService } from '@layouts/main-layout';

/** Feature Imports */
import { GenreObject } from '@features/channels/components/channel/channels-list/channels-list.interfaces';
import { EditChannelModalComponent } from '@features/channels/components/channel/edit-channel-modal/edit-channel-modal.component';
import { SuccessModalData } from '@features/users/components/create-user/success-modal/success-modal.interfaces';

/** Local Imports */
import { EditDurationSaveEvent } from './components/edit-duration-modal/edit-duration-modal.component';
import {
    CONTENT_PAGE_LIMIT,
    DEFAULT_ADDED_CONTENT_DURATION,
    HEADER_DESCRIPTION_MAX_LENGTH,
    REORDER_FETCH_LIMIT,
} from './single-channel.constants';
import {
    SingleChannelContentItem,
    SingleChannelDetail,
    SingleChannelMediaTypeFilter,
} from './single-channel.interfaces';
import {
    formatUserName,
    isUserId,
    mapApiChannelDetailToUi,
    mapChannelContentRowToUi,
    mapSingleChannelDetailToGenreItem,
} from './single-channel.utils';
import { ChannelContentsComponent } from './tabs/contents/contents.component';
import { ChannelPlayingWhereComponent } from './tabs/contents/playing-where/playing-where.component';

@Component({
    selector: 'app-single-channel',
    imports: [
        AddContentComponent,
        ButtonComponent,
        ChannelContentsComponent,
        ChannelPlayingWhereComponent,
        ConfirmationModalComponent,
        EditChannelModalComponent,
        Skeleton,
        Tabs,
    ],
    templateUrl: './single-channel.component.html',
    styleUrl: './single-channel.component.scss',
})
export class SingleChannelComponent implements OnInit, OnDestroy {
    /** Channel BFF client — `GET /channels/:id` detail + genre lookup */
    private channelService = inject(ChannelService);

    /** Users client — resolves the bare creator ids the channel/content rows carry */
    private usersService = inject(UsersService);

    /** Resolves the signed-in role */
    private authService = inject(AuthService);

    /** Whether the page is view-only: Dealer and Dealer Admin can view a channel but not change it */
    public isReadOnly = computed<boolean>(
        () => !this.authService.isRoleReady() || this.authService.isDealerScoped(),
    );

    /** Provides the `:id` route param */
    private route = inject(ActivatedRoute);

    /** Navigates back to the channel list */
    private router = inject(Router);

    /** Cleans up subscriptions on destroy */
    private destroyRef = inject(DestroyRef);

    /** Hides the sub-navbar's default date while this page's own header is shown */
    private subNavbarService = inject(SubNavbarService);

    /** Uploads AI-generated thumbnails so the channel can be patched with a real CDN url. */
    private filestackService = inject(FilestackUploadService);

    /** Channel Library client, its cache cleared when this channel's contents change */
    private channelLibraryService = inject(ChannelLibraryService);

    /** Channel id, extracted from the route param */
    public channelId = signal<string | null>(null);

    /** Whether the channel detail / content grid is loading */
    public isLoading = signal<boolean>(false);

    /** Whether Reorder's full-content fetch is in flight — see {@link onEnterReorderRequested} */
    public isPreparingReorder = signal<boolean>(false);

    /** The loaded channel's detail — header + channel info card */
    public channel = signal<SingleChannelDetail | null>(null);

    /**
     * Channel description for the page header, capped at {@link HEADER_DESCRIPTION_MAX_LENGTH}
     * characters (ellipsis when cut). The header also clamps it to two lines.
     */
    public headerDescription = computed<string>(() => {
        const description = this.channel()?.description?.trim() || '—';
        return description.length > HEADER_DESCRIPTION_MAX_LENGTH
            ? `${description.slice(0, HEADER_DESCRIPTION_MAX_LENGTH).trimEnd()}…`
            : description;
    });

    /** Master genre list, cached from the initial load for the edit modal's genre picker */
    public genres = signal<GenreObject[]>([]);

    /** Whether the Channel Details edit modal is shown */
    public showEditChannelModal = signal<boolean>(false);

    /** Whether the Add Content picker modal is shown */
    public showAddContentModal = signal<boolean>(false);

    /** Whether the add-contents request is in flight */
    public isAddingContents = signal<boolean>(false);

    /** Whether the Contents Added success modal is shown */
    public showAddContentSuccessModal = signal<boolean>(false);

    /** Data handed to the Contents Added success modal */
    public addContentSuccessData = signal<Partial<SuccessModalData>>({});

    /**
     * The loaded channel, reshaped for `app-edit-channel-modal` — that modal was built for the
     * channels-list table's row shape, not this page's own {@link SingleChannelDetail}.
     */
    public editingChannelItem = computed(() => {
        const channel = this.channel();
        return channel ? mapSingleChannelDetailToGenreItem(channel) : null;
    });

    /** Whether the Channel Updated success modal is shown */
    public showChannelUpdateSuccessModal = signal<boolean>(false);

    /** Data handed to the Channel Updated success modal */
    public channelUpdateSuccessData = signal<Partial<SuccessModalData>>({});

    /** Whether a generated thumbnail is uploading/applying — held here so it survives the contents tab unmounting. */
    public isThumbnailPending = signal<boolean>(false);

    /** Whether the Thumbnail Updated success modal is shown */
    public showThumbnailSuccessModal = signal<boolean>(false);

    /** Data handed to the Thumbnail Updated success modal */
    public thumbnailSuccessData = signal<Partial<SuccessModalData>>({});

    /** All contents loaded for this channel */
    public contents = signal<SingleChannelContentItem[]>([]);

    /** Total contents reported by `GET /api/channel-contents`, for the "All contents" count */
    public totalContentsCount = signal<number>(0);

    /** Last content page fetched, so "Show More" knows what to ask for next */
    public contentsPage = signal<number>(1);

    /** Whether the API reports another page of contents after the ones loaded */
    public hasMoreContents = signal<boolean>(false);

    /** Whether another page of contents is in flight */
    public isLoadingMoreContents = signal<boolean>(false);

    /** Page tabs — Content Management / Playing Where */
    public pageTabs: TabHeader[] = [{ label: 'Content Management' }, { label: 'Playing Where' }];

    /** Zero-based index of the currently active page tab */
    public activeTab = signal<number>(0);

    /** Whether the "Content Management" tab is active */
    public isContentManagementTab = computed(() => this.activeTab() === 0);

    /** Ids of the content items pending deletion, awaiting confirmation */
    public pendingDeleteIds = signal<string[]>([]);

    /** Whether the Bulk Delete confirmation modal is shown */
    public showBulkDeleteModal = computed(() => this.pendingDeleteIds().length > 0);

    /** Confirmation copy for the delete modal — single vs bulk, named where possible. */
    public deleteModalCopy = computed<{ title: string; message: string }>(() => {
        const ids = this.pendingDeleteIds();
        if (ids.length === 1) {
            const name = this.contents().find((item) => item.id === ids[0])?.title;
            return {
                title: 'Confirm Deleting Content',
                message: `Are you sure you want to delete ${name ? `"${name}"` : 'this content item'}? This action cannot be undone.`,
            };
        }

        return {
            title: 'Confirm Bulk Deleting Contents',
            message: `Are you sure you want to delete ${ids.length} content items? This action cannot be undone.`,
        };
    });

    /** Whether the bulk-delete request is in flight */
    public isBulkDeleting = signal<boolean>(false);

    /** Ids of the last successfully deleted content items, handed to the contents tab for selection cleanup. */
    public deletedIds = signal<string[]>([]);

    /** Whether the Bulk Delete success modal is shown */
    public showBulkDeleteSuccessModal = signal<boolean>(false);

    /** Data handed to the Bulk Delete success modal */
    public bulkDeleteSuccessData = signal<Partial<SuccessModalData>>({});

    /** Whether the edit-duration request is in flight */
    public isSavingDuration = signal<boolean>(false);

    /** Whether the Duration Updated success modal is shown */
    public showDurationSuccessModal = signal<boolean>(false);

    /** Data handed to the Duration Updated success modal */
    public durationSuccessData = signal<Partial<SuccessModalData>>({});

    /** Whether the reorder save request is in flight */
    public isReorderSaving = signal<boolean>(false);

    /** Whether the Reorder success modal is shown */
    public showReorderSuccessModal = signal<boolean>(false);

    /** Data handed to the Reorder success modal */
    public reorderSuccessData = signal<Partial<SuccessModalData>>({});

    /**
     * Whether the content grid is in drag-and-drop reorder mode — two-way bound to the contents
     * tab's own `isReorderMode` model. Owned here (rather than left to the tab) because both
     * edges of the state are page-level concerns: entering it requires fetching every content
     * item first (see {@link onEnterReorderRequested}), and Save must not exit it until the PATCH
     * actually succeeds (see {@link onReorderSaved}).
     */
    public contentReorderMode = signal<boolean>(false);

    /** Current search term applied to the channel contents grid, sent to `GET /api/channel-contents` */
    public contentSearchTerm = signal<string>('');

    /** Current media-type filter applied to the channel contents grid */
    public contentMediaType = signal<SingleChannelMediaTypeFilter>('all');

    /** Whether the initial contents load has completed, gating the search/filter refetch stream */
    private contentsReady = signal<boolean>(false);

    /** Content-uploader ids already requested via `GET /users/:id`, so a re-load is a no-op */
    private requestedContentCreatorIds = new Set<string>();

    /** Resolved uploader display names by user id, re-applied to every freshly fetched page */
    private contentCreatorNames = new Map<string, string>();

    /** Whether Mark All's full-content fetch is in flight — see {@link onMarkAllRequested} */
    public isPreparingMarkAll = signal<boolean>(false);

    /**
     * Whether {@link contents} currently holds Mark All's full unpaginated list, so clearing the
     * selection knows to restore the paginated view — see {@link onMarkAllCleared}.
     */
    private isShowingAllForMarkAll = false;

    constructor() {
        combineLatest([toObservable(this.contentSearchTerm), toObservable(this.contentMediaType)])
            .pipe(
                debounceTime(300),
                distinctUntilChanged(([prevTerm, prevType], [term, type]) => {
                    return prevTerm === term && prevType === type;
                }),
                filter(() => this.contentsReady()),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => this.loadContents(1, false));
    }

    ngOnInit(): void {
        this.channelId.set(this.route.snapshot.params['id'] ?? null);
        MainLayoutStore.setBreadcrumb('Fetching...');
        this.subNavbarService.setHideDate(true);
        this.loadChannel();
    }

    ngOnDestroy(): void {
        MainLayoutStore.clearBreadcrumb();
        this.subNavbarService.setHideDate(false);
    }

    /**
     * @public
     * @description Selects a page tab.
     * @param index - Zero-based index of the tab to activate.
     * @returns void
     */
    public setActiveTab(index: number): void {
        if (index === this.activeTab()) return;
        this.activeTab.set(index);

        // Leaving the contents tab unsaved discards the drag order and exits reorder mode
        if (this.contentReorderMode()) {
            this.contentReorderMode.set(false);
            this.onReorderCancelled();
        }
    }

    /**
     * @public
     * @description Stages the content items the contents tab selected for deletion and opens the
     * Bulk Delete confirmation modal.
     * @param contentIds - Ids of the items to delete.
     * @returns void
     */
    public onBulkDeleteRequested(contentIds: string[]): void {
        if (!contentIds.length) return;
        this.pendingDeleteIds.set(contentIds);
    }

    /**
     * @public
     * @description Closes the Bulk Delete confirmation modal without deleting anything.
     * @returns void
     */
    public closeBulkDeleteModal(): void {
        if (this.isBulkDeleting()) return;
        this.pendingDeleteIds.set([]);
    }

    /**
     * @public
     * @description Deletes the staged content items via `DELETE /channel-contents/:channelId/:contentId`
     * (one request per id, fanned out) then refetches the channel.
     * @returns void
     */
    public onConfirmBulkDelete(): void {
        const channelId = this.channelId();
        const contentIds = this.pendingDeleteIds();
        if (!channelId || !contentIds.length) return;

        forkJoin(
            contentIds.map((contentId) =>
                this.channelService.deleteChannelContent(channelId, contentId),
            ),
        )
            .pipe(
                withLoading(this.isBulkDeleting),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.pendingDeleteIds.set([]);
                this.deletedIds.set(contentIds);
                this.channelLibraryService.clearCache();
                this.openBulkDeleteSuccessModal(contentIds.length);

                // Refetched rather than spliced out locally: the server owns the paging
                // window and the channel's own duration/size totals, all of which the delete
                // just changed. Dropping the rows client-side would leave the count reading
                // the loaded length instead of the real total, and the info card stale.
                this.loadChannel();
            });
    }

    /**
     * @private
     * @description Opens the Bulk Delete success modal with a count-aware message.
     * @param count - Number of content items deleted.
     * @returns void
     */
    private openBulkDeleteSuccessModal(count: number): void {
        this.bulkDeleteSuccessData.set({
            title: count === 1 ? 'Content Deleted' : 'Contents Deleted',
            message:
                count === 1
                    ? 'The content item has been successfully deleted.'
                    : `${count} content items have been successfully deleted.`,
            buttonLabel: 'Close',
        });
        this.showBulkDeleteSuccessModal.set(true);
    }

    /**
     * @public
     * @description Closes the Bulk Delete success modal.
     * @returns void
     */
    public closeBulkDeleteSuccessModal(): void {
        this.showBulkDeleteSuccessModal.set(false);
    }

    /**
     * Saves an image's new duration via `PATCH /channel-contents/:channelId/:contentId`, then
     * refetches the channel and opens the success modal.
     *
     * @param event - The edited item's id, new duration, and whether it applies to every image.
     */
    public onEditDurationRequested(event: EditDurationSaveEvent): void {
        const channelId = this.channelId();
        if (!channelId || this.isSavingDuration()) return;

        this.resolveDurationTargetIds(channelId, event)
            .pipe(
                switchMap((contentIds) =>
                    contentIds.length
                        ? forkJoin(
                              contentIds.map((contentId) =>
                                  this.channelService.updateChannelContentDuration(
                                      channelId,
                                      contentId,
                                      event.durationSeconds,
                                  ),
                              ),
                          )
                        : of([]),
                ),
                withLoading(this.isSavingDuration),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.openDurationSuccessModal(event.applyToAll);

                // Refetched so the channel's own duration total on the info card updates too.
                this.loadChannel();
            });
    }

    /**
     * Resolves the content ids a duration edit targets — the edited item, or every image.
     *
     * @param channelId - The channel being edited.
     * @param event - The edit-duration payload.
     * @returns Observable of the content ids to patch.
     */
    private resolveDurationTargetIds(
        channelId: string,
        event: EditDurationSaveEvent,
    ): Observable<string[]> {
        if (!event.applyToAll) return of([event.itemId]);

        return this.channelService
            .getChannelContents(channelId, {
                filters: { fileType: { _in: getFileTypes('images') } },
                limit: REORDER_FETCH_LIMIT,
                page: 1,
            })
            .pipe(
                map((response) =>
                    this.normalizeContentsResponse(response, 1).rows.map(
                        (row) => mapChannelContentRowToUi(row).id,
                    ),
                ),
            );
    }

    /**
     * Opens the Duration Updated success modal.
     *
     * @param applyToAll - Whether the duration was applied to every image.
     */
    private openDurationSuccessModal(applyToAll: boolean): void {
        this.durationSuccessData.set({
            title: 'Duration Updated',
            message: applyToAll
                ? 'The duration has been successfully applied to every image in this channel.'
                : 'The content duration has been successfully updated.',
            buttonLabel: 'Close',
        });
        this.showDurationSuccessModal.set(true);
    }

    /** Closes the Duration Updated success modal */
    public closeDurationSuccessModal(): void {
        this.showDurationSuccessModal.set(false);
    }

    /**
     * Saves the new order as the channel's play order and leaves reorder mode.
     *
     * @param items - The contents in their new order.
     */
    public onReorderSaved(items: SingleChannelContentItem[]): void {
        const channelId = this.channelId();
        if (!channelId || this.isReorderSaving()) return;

        this.channelService
            .reorderChannelContents(
                channelId,
                items.map((item) => item.id),
            )
            .pipe(
                withLoading(this.isReorderSaving),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.contentReorderMode.set(false);
                this.loadContents(1, false);
                this.openReorderSuccessModal();
            });
    }

    /**
     * @private
     * @description Opens the Reorder success modal with its fixed copy.
     * @returns void
     */
    private openReorderSuccessModal(): void {
        this.reorderSuccessData.set({
            title: 'Order Saved',
            message: 'The new content order has been saved.',
            buttonLabel: 'Close',
        });
        this.showReorderSuccessModal.set(true);
    }

    /**
     * @public
     * @description Closes the Reorder success modal.
     * @returns void
     */
    public closeReorderSuccessModal(): void {
        this.showReorderSuccessModal.set(false);
    }

    /**
     * @public
     * @description Navigates back to the channel list.
     * @returns void
     */
    public goToChannelList(): void {
        this.router.navigate(['/channels']);
    }

    /**
     * @public
     * @description Opens the Add Content picker modal.
     * @returns void
     */
    public openAddContentModal(): void {
        this.showAddContentModal.set(true);
    }

    /**
     * @public
     * @description Closes the Add Content picker modal without adding anything.
     * @returns void
     */
    public closeAddContentModal(): void {
        this.showAddContentModal.set(false);
    }

    /**
     * @public
     * @description Appends the picker's selection to the end of this channel via
     * `POST /api/channels/:channelId/contents`, then refetches the channel and opens the success modal.
     * @param items - The content items chosen in the picker.
     * @returns void
     */
    public onAddContentSelected(items: UIChannelLibraryItem[]): void {
        const channelId = this.channelId();
        if (!channelId || !items.length || this.isAddingContents()) return;

        this.channelService
            .addChannelContents(channelId, {
                contents: items.map((item) => ({
                    contentId: item.id,
                    duration:
                        item.mediaType === 'video' && item.duration
                            ? Math.round(item.duration)
                            : DEFAULT_ADDED_CONTENT_DURATION,
                })),
            })
            .pipe(
                withLoading(this.isAddingContents),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.showAddContentModal.set(false);
                this.channelLibraryService.clearCache();
                this.openAddContentSuccessModal(items.length);
                this.loadChannel();
            });
    }

    /**
     * @private
     * @description Opens the Contents Added success modal with a count-aware message.
     * @param count - Number of content items added.
     * @returns void
     */
    private openAddContentSuccessModal(count: number): void {
        this.addContentSuccessData.set({
            title: count === 1 ? 'Content Added' : 'Contents Added',
            message:
                count === 1
                    ? 'The content item has been successfully added to this channel.'
                    : `${count} content items have been successfully added to this channel.`,
            buttonLabel: 'Close',
        });
        this.showAddContentSuccessModal.set(true);
    }

    /**
     * @public
     * @description Closes the Contents Added success modal.
     * @returns void
     */
    public closeAddContentSuccessModal(): void {
        this.showAddContentSuccessModal.set(false);
    }

    /**
     * @public
     * @description Opens the Channel Details edit modal.
     * @returns void
     */
    public openEditChannelModal(): void {
        this.showEditChannelModal.set(true);
    }

    /**
     * @public
     * @description Closes the Channel Details edit modal without saving.
     * @returns void
     */
    public closeEditChannelModal(): void {
        this.showEditChannelModal.set(false);
    }

    /**
     * @public
     * @description Closes the edit modal and refetches the channel detail once its own save
     * succeeds — the modal owns the save itself, this page only refreshes what it displays.
     * @returns void
     */
    public onChannelUpdated(): void {
        this.showEditChannelModal.set(false);
        this.loadChannel();
        this.channelUpdateSuccessData.set({
            title: 'Channel Updated',
            message: 'This channel’s details have been successfully updated.',
            buttonLabel: 'Close',
        });
        this.showChannelUpdateSuccessModal.set(true);
    }

    /**
     * @public
     * @description Closes the Channel Updated success modal.
     * @returns void
     */
    public closeChannelUpdateSuccessModal(): void {
        this.showChannelUpdateSuccessModal.set(false);
    }

    /**
     * @public
     * @description Patches the channel's thumbnail once the "Change Thumbnail" uploader finishes,
     * then reflects it locally rather than refetching the whole channel.
     * @param thumbnailUrl - CDN url of the newly uploaded thumbnail.
     * @returns void
     */
    public onChannelThumbnailUploaded(thumbnailUrl: string): void {
        const id = this.channelId();
        if (!id) return;

        this.channelService
            .editChannel(id, { thumbnailUrl })
            .pipe(
                catchError(() => {
                    this.isThumbnailPending.set(false);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.channel.update((channel) =>
                    channel ? { ...channel, thumbnailUrl } : channel,
                );
                this.isThumbnailPending.set(false);
                this.thumbnailSuccessData.set({
                    title: 'Thumbnail Updated',
                    message: 'This channel’s thumbnail has been successfully updated.',
                    buttonLabel: 'Close',
                });
                this.showThumbnailSuccessModal.set(true);
            });
    }

    /**
     * @public
     * @description Uploads a thumbnail generated by the AI modal, then applies it to the channel.
     * Run here rather than the contents tab that raised it — that tab is destroyed on tab switch,
     * this page isn't, so it owns the in-flight upload and {@link isThumbnailPending}.
     * @param image - Blob url and filename of the picked generation.
     * @returns void
     */
    public onChannelThumbnailGenerated(image: { url: string; filename: string }): void {
        this.isThumbnailPending.set(true);

        void (async () => {
            try {
                const response = await fetch(image.url);
                if (!response.ok) {
                    throw new Error(`Failed to read generated image: ${response.status}`);
                }

                const blob = await response.blob();
                const file = new File([blob], image.filename || `ai-thumbnail-${Date.now()}.png`, {
                    type: blob.type || 'image/png',
                });

                const { cdnUrl } = await this.filestackService.uploadFile(file);
                this.onChannelThumbnailUploaded(cdnUrl);
            } catch {
                this.isThumbnailPending.set(false);
            } finally {
                URL.revokeObjectURL(image.url);
            }
        })();
    }

    /**
     * @public
     * @description Closes the Thumbnail Updated success modal.
     * @returns void
     */
    public closeThumbnailSuccessModal(): void {
        this.showThumbnailSuccessModal.set(false);
    }

    /**
     * @public
     * @description Applies a search term to the content grid, refetching `GET /api/channel-contents`
     * from page 1 (debounced — see the constructor's search/filter stream).
     * @param term - The search term emitted after debounce.
     * @returns void
     */
    public onContentSearchChanged(term: string): void {
        this.contentSearchTerm.set(term);
    }

    /**
     * @public
     * @description Applies a media-type filter to the content grid, refetching
     * `GET /api/channel-contents` from page 1.
     * @param type - The media type to filter by, or `'all'` to clear the filter.
     * @returns void
     */
    public onContentMediaTypeChanged(type: SingleChannelMediaTypeFilter): void {
        this.contentMediaType.set(type);
    }

    /**
     * @private
     * @description Normalizes `GET /api/channels/:channelId/contents` responses.
     *
     * @remarks
     * `data` has been observed in two shapes: the row array directly, or the channel-detail shape
     * with rows nested at `data.contents`. Either way, `meta.pagination` is always the source of
     * truth for count/paging — trusting it (rather than falling back to `rows.length`/`hasNextPage:
     * false` whenever `data` isn't a bare array) is what makes the Reorder full-fetch actually
     * detect a server-side page-size cap instead of silently treating a truncated first page as
     * "everything loaded."
     * @param response - The raw response.
     * @param requestedPage - The page that was requested, used as the fallback `page` value.
     * @returns The row array plus the pagination fields {@link loadContents} applies.
     */
    private normalizeContentsResponse(
        response: ApiGetAllResponse<ApiChannelContentRow>,
        requestedPage: number,
    ): { rows: ApiChannelContentRow[]; totalCount: number; page: number; hasNextPage: boolean } {
        const data = response.data as unknown;
        const nested = (data as { contents?: unknown } | null)?.contents;
        const rows = Array.isArray(data)
            ? data
            : Array.isArray(nested)
              ? (nested as ApiChannelContentRow[])
              : [];

        return {
            rows,
            totalCount: response.meta?.pagination?.totalCount ?? rows.length,
            page: response.meta?.pagination?.page ?? requestedPage,
            hasNextPage: response.meta?.pagination?.hasNextPage ?? false,
        };
    }

    /**
     * @private
     * @description Builds the `filters` object sent to `GET /api/channels/:channelId/contents`: an
     * optional title search and media-type filter. Channel scoping is the endpoint's path param,
     * not part of `filters` — see the call sites.
     * @returns The filters object for the current search/media-type state.
     */
    private buildContentFilters(): Record<string, unknown> {
        const filters: Record<string, unknown> = {};

        const search = this.contentSearchTerm().trim();
        if (search) filters['title'] = { _ilike: search };

        const mediaType = this.contentMediaType();
        if (mediaType !== 'all') {
            filters['fileType'] = {
                _in: getFileTypes(mediaType === 'video' ? 'videos' : 'images'),
            };
        }

        return filters;
    }

    /**
     * @private
     * @description Fetches one page of channel contents and applies it to {@link contents} — either
     * appended (`loadMoreContents`) or replacing the list (initial load, search/filter changes).
     * Uploader names for the fetched rows are resolved right after — see
     * {@link resolveContentCreatorNames}.
     * @param page - The page to fetch.
     * @param append - Whether to append to the existing list rather than replace it.
     * @param options - `onSuccess` runs after `contents` is updated.
     * @returns void
     */
    private loadContents(
        page: number,
        append: boolean,
        options: { onSuccess?: () => void } = {},
    ): void {
        const id = this.channelId();
        if (!id) return;

        if (!append) this.isShowingAllForMarkAll = false;

        const loadingSignal = append ? this.isLoadingMoreContents : this.isLoading;
        loadingSignal.set(true);

        this.channelService
            .getChannelContents(id, {
                filters: this.buildContentFilters(),
                limit: CONTENT_PAGE_LIMIT,
                page,
                sortBy: 'sequenceOrder',
                sortOrder: 'ASC',
            })
            .pipe(
                catchError(() => {
                    loadingSignal.set(false);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((response) => {
                const {
                    rows,
                    totalCount,
                    page: resolvedPage,
                    hasNextPage,
                } = this.normalizeContentsResponse(response, page);
                const mappedContents = this.applyContentCreatorNames(
                    rows.map(mapChannelContentRowToUi),
                );

                this.contents.set(
                    append ? [...this.contents(), ...mappedContents] : mappedContents,
                );
                this.totalContentsCount.set(totalCount);
                this.contentsPage.set(resolvedPage);
                this.hasMoreContents.set(hasNextPage);
                loadingSignal.set(false);
                this.resolveContentCreatorNames(mappedContents);
                options.onSuccess?.();
            });
    }

    /**
     * @public
     * @description Fetches every content item for the channel in one request, ignoring the active
     * search/media-type filter — reorder works on the channel's whole content set, pausing
     * whatever's currently searched/filtered rather than reordering just the narrowed view — then
     * enters reorder mode, so the grid has nothing left to page in while dragging. Always
     * refetches on click, even if the full list already appears loaded, so reorder always starts
     * from the latest order/count. The paused search/filter is restored once reorder mode exits —
     * see {@link onReorderSaved} and {@link onReorderCancelled}.
     * @returns void
     */
    public onEnterReorderRequested(): void {
        const id = this.channelId();
        if (!id) return;

        this.isPreparingReorder.set(true);
        this.channelService
            .getChannelContents(id, {
                limit: REORDER_FETCH_LIMIT,
                page: 1,
                sortBy: 'sequenceOrder',
                sortOrder: 'ASC',
            })
            .pipe(
                catchError(() => {
                    this.isPreparingReorder.set(false);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((response) => {
                const { rows, totalCount } = this.normalizeContentsResponse(response, 1);
                const mappedContents = this.applyContentCreatorNames(
                    rows.map(mapChannelContentRowToUi),
                );

                this.contents.set(mappedContents);
                this.totalContentsCount.set(totalCount);
                this.contentsPage.set(1);
                this.hasMoreContents.set(false);
                this.isPreparingReorder.set(false);
                this.contentReorderMode.set(true);
                this.resolveContentCreatorNames(mappedContents);
            });
    }

    /**
     * @public
     * @description Fetches every content item matching the active search/media-type filter in one
     * request — same full fetch as Reorder, but keeping the filter, so Mark All never selects
     * anything the user can't see — then hands the full list to the contents tab, which marks
     * every item once {@link isPreparingMarkAll} clears. Restored by {@link onMarkAllCleared}.
     * @returns void
     */
    public onMarkAllRequested(): void {
        const id = this.channelId();
        if (!id) return;

        this.isPreparingMarkAll.set(true);
        this.channelService
            .getChannelContents(id, {
                filters: this.buildContentFilters(),
                limit: REORDER_FETCH_LIMIT,
                page: 1,
                sortBy: 'sequenceOrder',
                sortOrder: 'ASC',
            })
            .pipe(
                catchError(() => {
                    this.isPreparingMarkAll.set(false);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((response) => {
                const { rows, totalCount } = this.normalizeContentsResponse(response, 1);
                const mappedContents = this.applyContentCreatorNames(
                    rows.map(mapChannelContentRowToUi),
                );

                this.contents.set(mappedContents);
                this.totalContentsCount.set(totalCount);
                this.contentsPage.set(1);
                this.hasMoreContents.set(false);
                this.isShowingAllForMarkAll = true;
                this.isPreparingMarkAll.set(false);
                this.resolveContentCreatorNames(mappedContents);
            });
    }

    /**
     * @public
     * @description Restores the paginated view once Mark All's selection is cleared, if the full
     * list was fetched for it — see {@link onMarkAllRequested}.
     * @returns void
     */
    public onMarkAllCleared(): void {
        if (!this.isShowingAllForMarkAll) return;
        this.loadContents(1, false);
    }

    /**
     * @public
     * @description Restores the paused search/media-type filter's paginated view once the
     * toolbar's own Cancel abandons reorder mode without saving. A successful save restores it
     * the same way — see {@link onReorderSaved}.
     * @returns void
     */
    public onReorderCancelled(): void {
        this.loadContents(1, false);
    }

    /**
     * @private
     * @description Loads the channel detail (`GET /channels/:id`) and its genres, then maps them
     * into the header/content-grid shape.
     * @returns void
     */
    private loadChannel(): void {
        const id = this.channelId();
        if (!id) return;

        this.isShowingAllForMarkAll = false;
        this.isLoading.set(true);
        forkJoin({
            detail: this.channelService.getChannelById(id),
            contents: this.channelService.getChannelContents(id, {
                filters: this.buildContentFilters(),
                limit: CONTENT_PAGE_LIMIT,
                page: 1,
                sortBy: 'sequenceOrder',
                sortOrder: 'ASC',
            }),
            genres: this.channelService.getGenres().pipe(
                map((response) => {
                    const res = response as { data?: GenreObject[] };
                    return res.data ?? (Array.isArray(response) ? (response as GenreObject[]) : []);
                }),
                catchError(() => of([])),
            ),
        })
            .pipe(
                catchError(() => {
                    MainLayoutStore.setBreadcrumb(id);
                    this.isLoading.set(false);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(({ detail, contents, genres }) => {
                const {
                    rows,
                    totalCount,
                    page: resolvedPage,
                    hasNextPage,
                } = this.normalizeContentsResponse(contents, 1);
                const mappedContents = this.applyContentCreatorNames(
                    rows.map(mapChannelContentRowToUi),
                );
                const channel = mapApiChannelDetailToUi(detail.data, genres, rows);

                this.channel.set(channel);
                this.genres.set(genres);
                this.contents.set(mappedContents);
                this.totalContentsCount.set(totalCount);
                this.contentsPage.set(resolvedPage);
                this.hasMoreContents.set(hasNextPage);
                MainLayoutStore.setBreadcrumb(channel.name);
                this.isLoading.set(false);
                this.contentsReady.set(true);
                this.resolveChannelCreatorName();
                this.resolveContentCreatorNames(mappedContents);
            });
    }

    /**
     * @public
     * @description Appends the next page of contents, driven by the API's `hasNextPage`.
     * @returns void
     */
    public loadMoreContents(): void {
        if (!this.channelId() || !this.hasMoreContents() || this.isLoadingMoreContents()) return;
        this.loadContents(this.contentsPage() + 1, true);
    }

    /**
     * @private
     * @description Resolves the channel's `createdBy` id to a display name via `GET /users/:id` —
     * the channel info card is always on screen, so this one lookup runs right after load.
     * @returns void
     */
    private resolveChannelCreatorName(): void {
        const channelCreatorId = this.channel()?.createdById;
        if (!isUserId(channelCreatorId)) return;

        this.usersService
            .getUserById(channelCreatorId!)
            .pipe(
                map((response) => response.data as ApiUser | undefined),
                catchError(() => of(undefined)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((user) => {
                if (!user) return;
                const name = formatUserName(user);
                this.channel.update((channel) =>
                    channel && channel.createdById === channelCreatorId
                        ? { ...channel, createdBy: name }
                        : channel,
                );
            });
    }

    /**
     * @public
     * @description Resolves the uploader of the item shown in the preview panel — normally already
     * covered by the page-load resolve, kept as a fallback for items added some other way.
     * @param item - The content item now shown in the preview panel.
     * @returns void
     */
    public onContentItemSelected(item: SingleChannelContentItem): void {
        this.resolveContentCreatorNames([item]);
    }

    /**
     * @private
     * @description Fills in uploader names already resolved in {@link contentCreatorNames}, so a
     * refetched page shows them immediately instead of flashing the placeholder.
     * @param items - Freshly mapped content items.
     * @returns The items with every known uploader name applied.
     */
    private applyContentCreatorNames(
        items: SingleChannelContentItem[],
    ): SingleChannelContentItem[] {
        return items.map((item) => {
            const name = this.contentCreatorNames.get(item.uploadedById);
            return name ? { ...item, uploadedBy: name } : item;
        });
    }

    /**
     * @private
     * @description Resolves every not-yet-requested uploader id among the given items to a full
     * name via `GET /users/:id` (one request per unique id, fanned out), then patches
     * {@link contents} — the list view shows the uploader on every row.
     * @param items - The content items whose uploaders should be resolved.
     * @returns void
     */
    private resolveContentCreatorNames(items: SingleChannelContentItem[]): void {
        const userIds = [
            ...new Set(
                items
                    .map((item) => item.uploadedById)
                    .filter((id) => isUserId(id) && !this.requestedContentCreatorIds.has(id)),
            ),
        ];
        if (!userIds.length) return;
        userIds.forEach((id) => this.requestedContentCreatorIds.add(id));

        forkJoin(
            userIds.map((userId) =>
                this.usersService.getUserById(userId).pipe(
                    map((response) => response.data as ApiUser | undefined),
                    catchError(() => of(undefined)),
                ),
            ),
        )
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((users) => {
                users.forEach((user, index) => {
                    if (user) this.contentCreatorNames.set(userIds[index], formatUserName(user));
                });
                this.contents.update((current) => this.applyContentCreatorNames(current));
            });
    }
}
