/** Angular imports */
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    input,
    output,
    signal,
    untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
    catchError,
    debounceTime,
    EMPTY,
    from,
    map,
    mergeMap,
    Observable,
    of,
    Subject,
    Subscription,
    tap,
} from 'rxjs';

/** Core imports */
import {
    ApiContent,
    ApiFolder,
    ApiPagination,
    ApiSingleResponse,
    AuthService,
    CreateFolderDto,
    EnvironmentService,
    FolderContentsService,
    FoldersService,
    MediaLibraryService,
    ProcessedUpload,
    SocketService,
} from '@core';
import { MediaLibraryUploadDto } from '@core/dto';

/** Third party imports */
import { Button, DropdownOption, Skeleton, UploadFile } from '@ntv360/component-pantry';

/** Shared imports */
import { UploaderComponent } from '@shared/components';
import { getContentType, Logger, waitForVideoPosterToBeReady, withLoading } from '@shared/utils';

/** Local imports */
import { PLAYLIST_LIBRARY_DRAG_TYPE } from '@features/playlists/constants';
import type { UiPlaylistLibraryItem } from '@features/playlists/interfaces';
import { PlaylistUploadFolderComponent } from '../upload-folder/playlist-upload-folder.component';

/** Which list the sidebar shows: the top level, or one of the lists it navigates into. */
export type LibraryView = 'root' | 'dealer' | 'floating' | 'folder';

/** Folders and content items loaded per request. */
const PAGE_SIZE = 10;

/** How long to wait after the last keystroke before searching the server. */
const SEARCH_DEBOUNCE_MS = 300;

/**
 * Content library sidebar of the single playlist page: search, the Upload Content button, the
 * Assigned to Dealer and Floating Contents lists, and the expandable Folders section, with the
 * lists each navigable through a back chevron.
 *
 * @remarks Content goes into the playlist three ways: the "+" on a row, "Add all +" inside a
 * folder, and dragging a row into the Media Contents container. The first two emit
 * {@link contentAdd}; a drag carries the item under {@link PLAYLIST_LIBRARY_DRAG_TYPE} for the
 * drop itself, and separately fires {@link itemDragStart}/{@link itemDragEnd} so the container can
 * preview it at its landing position the moment the drag begins, the same way it previews a card
 * being reordered.
 */
@Component({
    selector: 'app-playlist-content-library',
    imports: [Button, PlaylistUploadFolderComponent, Skeleton, UploaderComponent],
    templateUrl: './playlist-content-library.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './playlist-content-library.component.scss',
})
export class PlaylistContentLibraryComponent {
    /** Placeholder rows for the folder list's first load — five fill the panel. */
    protected readonly folderRowSkeletons: number[] = [1, 2, 3, 4, 5];

    /** Placeholder rows for the item list's first load — five fill the panel. */
    protected readonly itemRowSkeletons: number[] = [1, 2, 3, 4, 5];

    /** Fetches dealer/floating/folder content lists and suggests upload names. */
    private mediaLibraryService = inject(MediaLibraryService);
    /** Fetches and creates the folders shown in the Folders section. */
    private foldersService = inject(FoldersService);
    /** Tears down subscriptions when the component is destroyed. */
    private destroyRef = inject(DestroyRef);
    /** Fetches a folder's contents, used to count and list its items. */
    private folderContentsService = inject(FolderContentsService);
    /** Reads the current user, used to scope uploads and content. */
    private authService = inject(AuthService);
    /** Reads environment config, e.g. the Filestack API key. */
    private env = inject(EnvironmentService);
    /** Notifies other clients when uploaded content changes. */
    private socketService = inject(SocketService);

    /** Content ids of videos that skipped conversion and whose poster is still being generated */
    private contentIdsWaitingForPoster = signal<Set<string>>(new Set());

    /**
     * Dealer the playlist belongs to. The Assigned to Dealer list shows the contents assigned to
     * that dealer, as {@link MediaLibraryService.getDealerContents} returns them.
     */
    public dealerId = input<string | null>(null);

    /** Emits the items to put at the start of the playlist: one from a "+", all of a folder's from "Add all +" */
    public contentAdd = output<UiPlaylistLibraryItem[]>();

    /**
     * Emits the row being dragged the moment the drag starts, so the Media Contents container
     * knows what it is previewing before it can read the drag data itself — a browser only allows
     * that on drop, not while dragging over a target.
     */
    public itemDragStart = output<UiPlaylistLibraryItem>();

    /** Emits when a drag started from a row ends, dropped or not. */
    public itemDragEnd = output<void>();

    /** The list currently shown */
    protected view = signal<LibraryView>('root');

    /** Text typed in the search field; it searches whichever list is showing, server-side */
    protected searchTerm = signal<string>('');

    /** Fires on every keystroke in the search field; debounced before it re-fetches. */
    private searchTrigger = new Subject<void>();

    /** Folders loaded so far */
    protected folders = signal<ApiFolder[]>([]);

    /** Pagination of the folder list */
    protected foldersPagination = signal<ApiPagination | null>(null);

    /** Whether the Folders section is expanded; open by default */
    protected foldersExpanded = signal<boolean>(true);

    /** Whether a page of folders is loading */
    protected isLoadingFolders = signal<boolean>(false);

    /** Whether the folder list currently loading is an append ("Show More"), not a fresh/search one */
    protected isAppendingFolders = signal<boolean>(false);

    /** Real content count of each folder loaded so far, keyed by folder id */
    protected folderCounts = signal<Record<string, number>>({});

    /** Contents already fetched while counting each folder, so opening one does not ask again */
    private folderContents = new Map<string, ApiContent[]>();

    /** The folder whose contents are shown, in the `folder` view */
    protected activeFolder = signal<ApiFolder | null>(null);

    /** Content items of the list navigated into */
    protected items = signal<UiPlaylistLibraryItem[]>([]);

    /** Pagination of the item list, when the list is paged (dealer and floating) */
    protected itemsPagination = signal<ApiPagination | null>(null);

    /** Whether the item list is loading */
    protected isLoadingItems = signal<boolean>(false);

    /** Whether the item list currently loading is an append ("Show More"), not a fresh/search one */
    protected isAppendingItems = signal<boolean>(false);

    /** Subscription of the item request in flight, cancelled when the list changes */
    private itemsSubscription?: Subscription;

    /** How many of a folder's items are shown; more come 10 at a time */
    protected visibleCount = signal<number>(PAGE_SIZE);

    /** Whether the Upload Content modal is open */
    protected showUploader = signal<boolean>(false);

    /**
     * Whether the user can create folders. Only dealers can, an admin cannot — the same rule the
     * media library's New Folder button follows, and it reads false until the role has resolved.
     */
    protected canCreateFolder = computed<boolean>(
        () => this.authService.isRoleReady() && this.authService.isDealerScoped(),
    );

    /** Id of the folder picked in the uploader's Specific Folder tab */
    protected uploadFolderId = signal<string | null>(null);

    /** True while a folder created from the uploader's New Folder field is being saved */
    protected isSavingUploadFolder = signal<boolean>(false);

    /**
     * Shown under the folder dropdown after the uploader blocks a confirm on the Specific Folder
     * tab for not having a folder picked. Cleared the moment one is.
     */
    protected showUploadFolderRequired = signal<boolean>(false);

    /**
     * Folders the uploader's dropdown offers. The count rides as each option's description, which
     * the dropdown shows on the right of the folder's name.
     */
    protected uploadFolderOptions = computed<DropdownOption[]>(() =>
        this.folders().map((folder) => ({
            label: folder.folderName,
            description: this.contentsLabel(this.folderCount(folder)),
            value: folder.folderId,
        })),
    );

    /**
     * Items shown now. A folder hands over everything it holds at once (search included), so it
     * shows the first {@link visibleCount}; the other lists are already paged by the API.
     */
    protected visibleItems = computed(() =>
        this.view() === 'folder' ? this.items().slice(0, this.visibleCount()) : this.items(),
    );

    /** How many items the open list holds in all */
    protected itemsTotal = computed(() =>
        this.view() === 'folder'
            ? this.items().length
            : (this.itemsPagination()?.totalCount ?? this.items().length),
    );

    /** Whether the open list has more items to show */
    protected hasMoreItems = computed(() =>
        this.view() === 'folder'
            ? this.visibleCount() < this.items().length
            : !!this.itemsPagination()?.hasNextPage,
    );

    /** What an empty item list says: still loading, no dealer to list content of, or nothing found */
    protected emptyMessage = computed(() => {
        if (this.isLoadingItems()) return 'Loading...';
        if (this.view() === 'dealer' && !this.dealerId())
            return 'No dealer is assigned to this playlist';
        return 'No content found';
    });

    /** Header of the list navigated into: its name and how many items it holds */
    protected listTitle = computed(() => {
        const view = this.view();
        const count = this.itemsPagination()?.totalCount ?? this.items().length;

        if (view === 'dealer') return { name: 'Assigned to Dealer', count };
        if (view === 'floating') return { name: 'Floating Contents', count };
        return { name: this.activeFolder()?.folderName ?? 'Folder', count };
    });

    constructor() {
        // Folders do not depend on the dealer, so they load once — not again when the dealer id
        // arrives with the playlist.
        this.loadFolders();

        effect(() => {
            this.dealerId();
            untracked(() => {
                if (this.view() === 'dealer') this.loadItems();
            });
        });

        // Clears the "pick a folder" error the moment one is picked, rather than leaving it up
        // until the next failed confirm attempt.
        effect(() => {
            if (this.uploadFolderId()) untracked(() => this.showUploadFolderRequired.set(false));
        });

        // Searches the server once typing settles — the Folders section if it's showing,
        // otherwise whichever list is open (dealer/floating/a folder's contents).
        this.searchTrigger
            .pipe(debounceTime(SEARCH_DEBOUNCE_MS), takeUntilDestroyed(this.destroyRef))
            .subscribe(() => {
                if (this.view() === 'root') {
                    this.loadFolders();
                    return;
                }
                this.visibleCount.set(PAGE_SIZE);
                this.loadItems();
            });
    }

    /**
     * How many contents a folder holds: the count fetched from its contents, until that arrives
     * the one the folder list carried.
     *
     * @param folder - The folder to count.
     */
    protected folderCount(folder: ApiFolder): number {
        return this.folderCounts()[folder.folderId] ?? folder.contentCount ?? 0;
    }

    /**
     * How a folder's size reads in the uploader's dropdown, e.g. `3 contents`.
     *
     * @param count - How many contents the folder holds.
     */
    private contentsLabel(count: number): string {
        return `${count} ${count === 1 ? 'content' : 'contents'}`;
    }

    /** Toggles the Folders section open or closed. */
    protected onToggleFolders(): void {
        this.foldersExpanded.update((expanded) => !expanded);
    }

    /**
     * Records the search text and queues a debounced server search of the list showing.
     *
     * @param value - Text typed in the search field.
     */
    protected onSearch(value: string): void {
        this.searchTerm.set(value);
        this.searchTrigger.next();
    }

    /**
     * Opens the Upload Content modal. Clears whatever folder a previous session had picked in
     * the Specific Folder tab — otherwise a stale selection could silently link a later upload
     * (made without picking a folder at all) into a folder from an earlier session.
     */
    protected onOpenUploader(): void {
        this.uploadFolderId.set(null);
        this.showUploadFolderRequired.set(false);
        this.showUploader.set(true);
    }

    /** Forgets the Specific Folder tab's pick once the uploader closes, for the same reason. */
    protected onUploaderClose(): void {
        this.uploadFolderId.set(null);
        this.showUploadFolderRequired.set(false);
    }

    /**
     * Shows the "pick a folder" error after the uploader blocks a confirm on the Specific Folder
     * tab for not having one selected.
     */
    protected onUploadBlocked(): void {
        this.showUploadFolderRequired.set(true);
    }

    /**
     * Creates the folder named in the uploader's New Folder field via {@link FoldersService}, the
     * same call the Media Library's own New Folder makes, so it shows up there too. Owned by the
     * playlist's dealer, and picked in the dropdown once saved.
     *
     * @param name - The name that was saved.
     */
    protected onUploadFolderCreate(name: string): void {
        if (!this.canCreateFolder() || this.isSavingUploadFolder()) return;

        const dealerId = this.dealerId();
        const dto: CreateFolderDto = {
            folderName: name,
            ownerId: dealerId ?? '',
            createdBy: this.authService.getUserId() ?? '',
        };

        this.foldersService
            .createFolder(dto)
            .pipe(
                withLoading(this.isSavingUploadFolder),
                catchError((err: unknown) => {
                    Logger.error('PlaylistContentLibraryComponent', 'Error creating folder', err);
                    return EMPTY;
                }),
            )
            .subscribe((res) => {
                const folder = res.data;
                this.folders.update((current) => [...current, folder]);
                this.folderCounts.update((counts) => ({ ...counts, [folder.folderId]: 0 }));
                this.uploadFolderId.set(folder.folderId);
            });
    }

    /**
     * Saves an uploaded file as real Media Library content, the same request — with the same
     * video metadata, 4K/HEVC handling, and conversion tracking — the Media Library page's own
     * `onUploadFile` makes, so the result is a normal content record — just already assigned to
     * this playlist's dealer, and to whichever folder was picked in the uploader.
     *
     * @param event - The uploaded file, its prepared content-record fields, and the callback that
     * marks it uploaded in the uploader UI.
     */
    protected onUploadFile({
        file,
        media,
        cb,
    }: {
        file: UploadFile & {
            url: string;
            s3Url?: string;
            uuid?: string;
            handle?: string;
        };
        /** Conversion-related content-record fields, from `FilestackUploadService.processUploadedFile` */
        media: ProcessedUpload;
        cb: (fileId: string, url: string) => void;
    }): void {
        const dealerId = this.dealerId() ?? '';
        const folderId = this.uploadFolderId();

        let contentUrl = file.s3Url || (file as unknown as { s3url?: string }).s3url;
        if (!contentUrl && file.url) {
            const handle = file.handle || file.url.split('/').pop()?.split('?')[0];
            contentUrl = `https://${this.env.config.s3.bucketName}.s3.${this.env.config.s3.region}.amazonaws.com/${handle}`;
        }
        contentUrl = contentUrl || file.url;

        const dto: MediaLibraryUploadDto = {
            title: file.currentName,
            ownerId: dealerId,
            fileName: file.currentName.toLowerCase().endsWith(file.extension.toLowerCase())
                ? file.currentName
                : `${file.currentName}.${file.extension}`,
            fileSize: file.size,
            fileType: file.mimeType,
            url: contentUrl,
            duration: media.duration,
            thumbnail: media.thumbnail,
            isConverted: media.isConverted,
            isProtected: false,
            uuid: media.conversionUuid,
            metadata: media.metadata,
            isChannel: false,
            contentAssignments: { dealerId },
        };

        this.mediaLibraryService
            .uploadContent(dto)
            .pipe(
                catchError((err: unknown) => {
                    Logger.error('PlaylistContentLibraryComponent', 'Error uploading content', err);
                    return EMPTY;
                }),
            )
            .subscribe((res: ApiSingleResponse<ApiContent>) => {
                // Track conversion via socket whenever a transcode started — same as
                // MediaLibraryComponent.onUploadFile.
                if (media.conversionUuid)
                    this.socketService.sendVideoConversionUuid(media.conversionUuid);

                const contentId = res.data?.contentId;
                // Before the refresh below, so the reloaded list never renders the missing poster
                if (media.isPosterPending && contentId)
                    this.showPosterWhenReady(contentId, media.thumbnail);
                if (folderId && contentId) this.linkContentToFolder(folderId, contentId);
                this.refreshAfterUpload(folderId);
                cb(file.id, file.s3Url ?? file.url);
            });
    }

    /**
     * Hides a skipped-conversion video's thumbnail until its poster exists, then shows it.
     *
     * @param contentId - The content id.
     * @param posterUrl - The poster URL.
     */
    private showPosterWhenReady(contentId: string, posterUrl: string): void {
        this.contentIdsWaitingForPoster.update((current) => new Set(current).add(contentId));

        waitForVideoPosterToBeReady(posterUrl)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((readyPosterUrl) => {
                this.contentIdsWaitingForPoster.update((current) => {
                    const next = new Set(current);
                    next.delete(contentId);
                    return next;
                });
                this.items.update((items) =>
                    items.map((item) =>
                        item.id === contentId ? { ...item, thumbnail: readyPosterUrl } : item,
                    ),
                );
            });
    }

    /**
     * Links an uploaded content into the folder picked in the uploader, via
     * `POST /api/folder-contents` — the same call the Media Library's folder view uses.
     *
     * @param folderId - The folder to place the content in.
     * @param contentId - The freshly uploaded content.
     */
    private linkContentToFolder(folderId: string, contentId: string): void {
        this.folderContentsService
            .addContent({ folderId, contentId, createdBy: this.authService.getUserId() ?? '' })
            .pipe(
                catchError((err: unknown) => {
                    Logger.error(
                        'PlaylistContentLibraryComponent',
                        'Error linking content to folder',
                        err,
                    );
                    return EMPTY;
                }),
            )
            .subscribe();
    }

    /**
     * Navigates to wherever the upload actually landed — the folder it was linked into, or
     * Assigned to Dealer when none was picked — so the user can see it arrived, the same way
     * clicking that row in the sidebar would open it.
     *
     * @param folderId - The folder the upload was linked into, when one was picked.
     */
    private refreshAfterUpload(folderId: string | null): void {
        if (folderId) {
            this.folderContents.delete(folderId);
            this.folderCounts.update((counts) => {
                const { [folderId]: _removed, ...rest } = counts;
                return rest;
            });
            const folder = this.folders().find((item) => item.folderId === folderId);
            if (folder) {
                this.loadFolderCounts([folder]);
                this.onOpenFolder(folder);
            }
            return;
        }

        this.onOpenDealer();
    }

    /** Opens the list of content assigned to the playlist's dealer. */
    protected onOpenDealer(): void {
        this.enter('dealer');
        this.loadItems();
    }

    /** Opens the list of floating content. */
    protected onOpenFloating(): void {
        this.enter('floating');
        this.loadItems();
    }

    /**
     * Opens one folder's contents.
     *
     * @param folder - The folder that was selected.
     */
    protected onOpenFolder(folder: ApiFolder): void {
        this.activeFolder.set(folder);
        this.enter('folder');
        this.loadItems();
    }

    /**
     * Adds one item to the start of the playlist.
     *
     * @param item - The row whose "+" was clicked.
     */
    protected onAddItem(item: UiPlaylistLibraryItem): void {
        this.contentAdd.emit([item]);
    }

    /** Adds every content of the open folder to the start of the playlist, in the folder's order. */
    protected onAddAll(): void {
        const items = this.items();
        if (items.length) this.contentAdd.emit(items);
    }

    /**
     * Starts dragging a row: the item rides along as JSON for the Media Contents container to
     * read on drop, and is also emitted immediately via {@link itemDragStart} so the container can
     * preview it — at its landing position, the way Reorder previews a card being moved — while the
     * drag is still in flight.
     *
     * @param event - The drag event of the row.
     * @param item - The row being dragged.
     */
    protected onDragStart(event: DragEvent, item: UiPlaylistLibraryItem): void {
        if (!event.dataTransfer) return;

        event.dataTransfer.effectAllowed = 'copy';
        event.dataTransfer.setData(PLAYLIST_LIBRARY_DRAG_TYPE, JSON.stringify(item));
        this.itemDragStart.emit(item);
    }

    /** Reports that a row's drag ended, dropped or not. */
    protected onDragEnd(): void {
        this.itemDragEnd.emit();
    }

    /** Goes back from a list to the top level. */
    protected onBack(): void {
        this.itemsSubscription?.unsubscribe();
        this.items.set([]);
        this.itemsPagination.set(null);
        this.activeFolder.set(null);
        this.searchTerm.set('');
        this.view.set('root');
    }

    /** Loads the next page of folders. */
    protected onShowMoreFolders(): void {
        this.loadFolders(true);
    }

    /** Shows 10 more items of a folder, or loads the next page of the other lists. */
    protected onShowMoreItems(): void {
        if (this.view() === 'folder') {
            this.visibleCount.update((count) => count + PAGE_SIZE);
            return;
        }

        this.loadItems(true);
    }

    /**
     * Switches to a list and clears what the previous one left behind.
     *
     * @param view - The list to show.
     */
    private enter(view: LibraryView): void {
        this.visibleCount.set(PAGE_SIZE);
        this.items.set([]);
        this.itemsPagination.set(null);
        this.searchTerm.set('');
        this.view.set(view);
    }

    /**
     * Loads a page of folders.
     *
     * @param append - When true, adds the page to the folders already loaded.
     */
    private loadFolders(append = false): void {
        const page = append ? (this.foldersPagination()?.page ?? 1) + 1 : 1;
        const term = this.searchTerm().trim();

        this.isAppendingFolders.set(append);
        this.foldersService
            .getAll({ page, limit: PAGE_SIZE, ...(term ? { search: term } : {}) })
            .pipe(
                withLoading(this.isLoadingFolders),
                catchError((err: unknown) => {
                    Logger.error('PlaylistContentLibraryComponent', 'Error fetching folders', err);
                    return EMPTY;
                }),
            )
            .subscribe((res) => {
                this.foldersPagination.set(res.meta?.pagination ?? null);
                this.folders.update((current) => (append ? [...current, ...res.data] : res.data));
                this.loadFolderCounts(res.data);
            });
    }

    /**
     * Counts the real contents of each folder. The folder list does not reliably carry a count, so
     * each folder's contents are asked for, a few at a time, and only once per folder.
     *
     * @param folders - Folders whose contents to count.
     */
    private loadFolderCounts(folders: ApiFolder[]): void {
        const counted = this.folderCounts();
        const pending = folders.filter((folder) => counted[folder.folderId] === undefined);

        from(pending)
            .pipe(
                mergeMap(
                    (folder) =>
                        this.folderContentsService.getByFolder(folder.folderId).pipe(
                            tap((contents) => this.folderContents.set(folder.folderId, contents)),
                            map((contents) => [folder.folderId, contents.length] as const),
                            catchError(() => EMPTY),
                        ),
                    4,
                ),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(([folderId, count]) =>
                this.folderCounts.update((counts) => ({ ...counts, [folderId]: count })),
            );
    }

    /**
     * Loads the item list of the current view.
     *
     * @param append - When true, adds the next page to the items already loaded.
     */
    private loadItems(append = false): void {
        const view = this.view();
        const page = append ? (this.itemsPagination()?.page ?? 1) + 1 : 1;
        const term = this.searchTerm().trim();
        const params = { page, limit: PAGE_SIZE, ...(term ? { search: term } : {}) };

        let request$: Observable<{ items: ApiContent[]; pagination: ApiPagination | null }> | null =
            null;

        if (view === 'folder') {
            const folderId = this.activeFolder()?.folderId;
            // The cache only ever holds the folder's whole, unfiltered contents, so a search
            // term always goes to the server even when that folder was opened before.
            const cached = !term && folderId ? this.folderContents.get(folderId) : undefined;
            if (cached) {
                request$ = of({ items: cached, pagination: null });
            } else if (folderId) {
                request$ = this.folderContentsService
                    .getByFolder(folderId, undefined, term || undefined)
                    .pipe(map((items) => ({ items, pagination: null })));
            }
        } else if (view === 'dealer') {
            const dealerId = this.dealerId();
            if (dealerId) {
                // `search` is not honoured for a dealer's own session, and `getDealerContents`
                // owns its `filters`, so a search goes through the plain list scoped by
                // `?dealerId=` with a title filter — as the Add Content modal's dealer tab does.
                const dealerRequest$ = term
                    ? this.mediaLibraryService.getContents({
                          dealerId,
                          excludeFoldered: false,
                          filters: { title: { _ilike: term } },
                          page,
                          limit: PAGE_SIZE,
                      })
                    : this.mediaLibraryService.getDealerContents(dealerId, params);
                request$ = dealerRequest$.pipe(
                    map((res) => ({ items: res.data, pagination: res.meta?.pagination ?? null })),
                );
            }
        } else if (view === 'floating') {
            request$ = this.mediaLibraryService
                .getFloatingContents(null, params)
                .pipe(
                    map((res) => ({ items: res.data, pagination: res.meta?.pagination ?? null })),
                );
        }

        if (!request$) return;

        this.isAppendingItems.set(append);

        this.itemsSubscription?.unsubscribe();
        this.itemsSubscription = request$
            .pipe(
                withLoading(this.isLoadingItems),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(({ items, pagination }) => {
                this.itemsPagination.set(pagination);
                const mapped = items.map((item) => this.toItem(item));
                this.items.update((current) => (append ? [...current, ...mapped] : mapped));
            });
    }

    /**
     * Maps a content record to a sidebar row.
     *
     * @param content - The content record from the API.
     */
    private toItem(content: ApiContent): UiPlaylistLibraryItem {
        const duration = Number(content.duration ?? 0);

        return {
            id: content.contentId,
            name: content.title || content.fileName,
            type: getContentType(content.fileType || content.fileName) as 'image' | 'video',
            // No poster until it exists — otherwise the row shows a broken image
            thumbnail: this.contentIdsWaitingForPoster().has(content.contentId)
                ? ''
                : content.thumbnail || content.url || '',
            mediaUrl: content.url ?? '',
            duration: duration > 0 ? duration : null,
            uploader: content.createdByName || content.ownerName || '',
        };
    }
}
