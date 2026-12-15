/** Angular Imports */
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';

/** Third Party Imports */
import { Modal, Skeleton, ThumbnailItemComponent } from '@ntv360/component-pantry';
import { catchError, debounceTime, EMPTY, map, skip } from 'rxjs';

/** Core Imports */
import { ApiPagination, FolderContentsService, FoldersService } from '@core';

/** Shared Imports */
import { SearchbarComponent } from '@shared/components/searchbar/searchbar.component';
import {
    FilterDropdownComponent,
    FilterOption,
} from '@shared/components/filter-dropdown/filter-dropdown.component';
import { Logger, withLoading } from '@shared/utils';

/** Local Imports */
import {
    ALL_FOLDERS_ASSET_COUNT_RANGES,
    ALL_FOLDERS_CONTENTS_PAGE_SIZE,
    ALL_FOLDERS_CONTENTS_SEARCH_DEBOUNCE_MS,
    ALL_FOLDERS_MENU_ACTIONS,
    ALL_FOLDERS_MODAL_PAGE_SIZE,
    ALL_FOLDERS_NAME_SORT_OPTIONS,
} from '../../constants';
import {
    FolderMenuAction,
    FolderMenuActionId,
    UiMediaFolder,
    UiThumbnailContent,
} from '../../interfaces';
import { folderMenuLabel } from '../../utils/folder-menu-label.util';
import { mapFolderToUi } from '../../utils/map-folder-to-ui.util';
import { toThumbnailContent } from '../../utils/to-thumbnail-content.util';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/**
 * Builds an empty pagination state, used whenever a list is reset.
 *
 * @param limit - Page size the list fetches with.
 * @returns Pagination for an empty first page.
 */
function emptyPagination(limit: number): ApiPagination {
    return {
        totalCount: 0,
        page: 1,
        limit,
        totalPages: 0,
        hasNextPage: false,
        hasPreviousPage: false,
    };
}

/**
 * "All Folders" ("Show More") browser for the media library's Folders section.
 *
 * @description
 * Lists every folder as a 4-column scrollable grid with its own search box and its own
 * `GET /api/folders` pagination — it fetches a fresh first page every time it opens rather
 * than reusing the collapsed section's list, since the two need different page sizes.
 * Clicking a card opens that folder inside the modal: a breadcrumb back to the list and a
 * read-only, server-searched, paginated grid of its contents from
 * `GET /api/folders/:id/contents`. The ellipsis menu reuses the popover state the collapsed
 * section already owns, so only one instance of it exists.
 *
 * @example
 * <app-all-folders-modal
 *     [isVisible]="showAllFoldersModal()"
 *     [isDealerView]="canAccessFolders()"
 *     [openFolderMenuId]="openFolderMenuId()"
 *     [refreshTrigger]="allFoldersRefreshTrigger()"
 *     (toggleFolderMenu)="onToggleFolderMenu($event)"
 *     (renameFolder)="onRenameFolder($event)"
 *     (deleteFolder)="onDeleteFolderRequested($event)"
 *     (modalClose)="onCloseAllFoldersModal()" />
 */
@Component({
    selector: 'app-all-folders-modal',
    standalone: true,
    imports: [ModalCloseComponent, FilterDropdownComponent, Modal, SearchbarComponent, Skeleton, ThumbnailItemComponent],
    templateUrl: './all-folders-modal.component.html',
    styleUrl: './all-folders-modal.component.scss',
})
export class AllFoldersModalComponent {
    /** Folders service used to fetch this modal's own paginated folder list */
    private foldersService = inject(FoldersService);

    /** Folder contents service used to list an opened folder's contents */
    private folderContentsService = inject(FolderContentsService);

    /** Whether the modal is visible */
    public isVisible = input.required<boolean>();

    /** Whether the signed-in session is dealer-scoped; gates the ellipsis menu */
    public isDealerView = input<boolean>(false);

    /** Identifier of the folder whose actions popover is open, or `null` when none is */
    public openFolderMenuId = input<string | null>(null);

    /** Bumped by the parent after a folder is renamed or deleted; refetches the folder list */
    public refreshTrigger = input<number>(0);

    /** Emits the folder id whose actions popover was toggled */
    public toggleFolderMenu = output<string>();

    /** Emits the folder to rename */
    public renameFolder = output<UiMediaFolder>();

    /** Emits the folder to reassign to another host or advertiser */
    public reassignFolder = output<UiMediaFolder>();

    /** Emits the folder to duplicate */
    public duplicateFolder = output<UiMediaFolder>();

    /** Emits the folder to delete */
    public deleteFolder = output<UiMediaFolder>();

    /** Emits when the modal is dismissed */
    public modalClose = output<void>();

    /** Rows of a folder card's ellipsis menu */
    protected readonly folderMenuActions: FolderMenuAction[] = ALL_FOLDERS_MENU_ACTIONS;

    /** Label of a folder menu row — `Assign` in place of `Reassign` until fully assigned */
    protected readonly folderMenuLabel: typeof folderMenuLabel = folderMenuLabel;

    /** Folders loaded so far, across every page fetched this session */
    protected folders = signal<UiMediaFolder[]>([]);

    /** Whether the first page is loading */
    protected isLoading = signal<boolean>(false);

    /** Whether a "Show More" page is loading */
    protected isLoadingMore = signal<boolean>(false);

    /** Pagination state for {@link folders} */
    protected paginationMeta = signal<ApiPagination>(emptyPagination(ALL_FOLDERS_MODAL_PAGE_SIZE));

    /** Search term typed into the folder search box */
    protected searchTerm = signal<string>('');

    /** Name order sent to the API, or `null` for the API's default order */
    protected nameSort = signal<'asc' | 'desc' | null>(null);

    /** Ids of the checked Asset Count brackets; empty shows every folder */
    protected assetCountRangeIds = signal<string[]>([]);

    /** Expanded state of each Sort by group, keyed by group id; groups start expanded */
    private sortExpandedMap = signal<Record<string, boolean>>({});

    /**
     * Folders filtered by {@link searchTerm} and the checked Asset Count brackets, from
     * whatever pages have loaded so far. A folder passes when it falls in any checked bracket.
     */
    protected filteredFolders = computed<UiMediaFolder[]>(() => {
        const term = this.searchTerm().trim().toLowerCase();
        const rangeIds = this.assetCountRangeIds();
        const ranges = ALL_FOLDERS_ASSET_COUNT_RANGES.filter((range) =>
            rangeIds.includes(range.id),
        );

        return this.folders().filter((folder) => {
            if (term && !folder.name.toLowerCase().includes(term)) return false;
            if (!ranges.length) return true;

            const count = folder.contentCount ?? 0;
            return ranges.some(
                (range) => count >= range.min && (range.max === null || count <= range.max),
            );
        });
    });

    /**
     * Name and Asset Count groups shaped for the Sort by `app-filter-dropdown` in `grouped`
     * mode, drawn as checkboxes per the design.
     *
     * @remarks
     * The two name orders can't both apply, so this rebuilds from {@link nameSort} and ticking
     * one drops the other. Node ids are namespaced (`name:asc`, `assetCount:1-50`) so
     * {@link onSortChange} can tell the groups apart.
     */
    protected sortTree = computed<FilterOption[]>(() => {
        const nameSort = this.nameSort();
        const rangeIds = this.assetCountRangeIds();
        const expandedMap = this.sortExpandedMap();

        return [
            {
                id: 'name',
                label: 'Name',
                expanded: expandedMap['name'] ?? true,
                children: ALL_FOLDERS_NAME_SORT_OPTIONS.map(({ direction, label }) => ({
                    id: `name:${direction}`,
                    label,
                    checked: nameSort === direction,
                })),
            },
            {
                id: 'assetCount',
                label: 'Asset Count',
                expanded: expandedMap['assetCount'] ?? true,
                children: ALL_FOLDERS_ASSET_COUNT_RANGES.map(({ id, label }) => ({
                    id: `assetCount:${id}`,
                    label,
                    checked: rangeIds.includes(id),
                })),
            },
        ];
    });

    /** Folder opened inside the modal, or `null` while browsing the folder list */
    protected openFolder = signal<UiMediaFolder | null>(null);

    /** Contents of {@link openFolder} loaded so far, across every page fetched */
    protected folderContents = signal<UiThumbnailContent[]>([]);

    /** Pagination state for {@link folderContents} */
    protected contentsMeta = signal<ApiPagination>(emptyPagination(ALL_FOLDERS_CONTENTS_PAGE_SIZE));

    /** Whether the opened folder's first page is loading (open, or a new search) */
    protected isLoadingContents = signal<boolean>(false);

    /** Whether a "Show More" page of the opened folder is loading */
    protected isLoadingMoreContents = signal<boolean>(false);

    private router = inject(Router);

    /** Search term typed into the opened folder's search box */
    protected contentSearchTerm = signal<string>('');

    /** The trimmed term the opened folder's first page was last fetched with */
    private lastContentQuery: string = '';

    /** Placeholder cards while the opened folder loads — two rows of seven fill the grid */
    protected readonly contentSkeletons: number[] = Array.from({ length: 14 }, (_, i) => i);

    /** Placeholder folder cards while the list loads — five rows of the 4-column grid */
    protected readonly folderSkeletons: number[] = Array.from({ length: 20 }, (_, i) => i);

    /**
     * Loads a fresh first page of folders on every open and on every {@link refreshTrigger}
     * bump, and runs the opened folder's debounced server-side search.
     */
    constructor() {
        effect(() => {
            if (this.isVisible()) {
                this.openFolder.set(null);
                this.loadFolders(1, false);
            }
        });

        toObservable(this.refreshTrigger)
            .pipe(skip(1), takeUntilDestroyed())
            .subscribe(() => this.loadFolders(1, false));

        /**
         * Searches the opened folder server-side. Compared against the last fetched term
         * rather than the previous keystroke, so a no-op edit (a trailing space) clears the
         * skeleton instead of stranding it, and opening a folder doesn't fetch twice.
         */
        toObservable(this.contentSearchTerm)
            .pipe(
                skip(1),
                map((term) => term.trim()),
                debounceTime(ALL_FOLDERS_CONTENTS_SEARCH_DEBOUNCE_MS),
                takeUntilDestroyed(),
            )
            .subscribe((term) => {
                const folder = this.openFolder();
                if (!folder || term === this.lastContentQuery) {
                    this.isLoadingContents.set(false);
                    return;
                }
                this.loadFolderContents(folder.folderId, 1, false);
            });
    }

    /**
     * Loads the next page of folders and appends it to {@link folders}.
     */
    protected onLoadMore(): void {
        if (!this.paginationMeta().hasNextPage) return;
        this.loadFolders(this.paginationMeta().page + 1, true);
    }

    /**
     * Updates the folder search term.
     *
     * @param value - Raw text typed into the search box.
     */
    protected onSearch(value: string): void {
        this.searchTerm.set(value);
    }

    /**
     * Applies a checkbox toggled in the Sort by dropdown. A name order refetches from page 1;
     * an Asset Count bracket only re-filters the folders already loaded.
     *
     * @param event - The toggled node and its new checked state.
     */
    protected onSortChange(event: { node: FilterOption; checked: boolean }): void {
        const [group, key] = (event.node.id ?? '').split(':');

        if (group === 'name' && (key === 'asc' || key === 'desc')) {
            this.nameSort.set(event.checked ? key : null);
            this.loadFolders(1, false);
            return;
        }

        if (group === 'assetCount' && key) {
            this.assetCountRangeIds.update((ids) =>
                event.checked ? [...ids, key] : ids.filter((id) => id !== key),
            );
        }
    }

    /**
     * Records a Sort by group's expand/collapse state, read off the emitted node.
     *
     * @param node - The group whose toggle was clicked.
     */
    protected onSortExpandToggle(node: FilterOption): void {
        const nodeId = node.id;
        if (!nodeId) return;
        this.sortExpandedMap.update((map) => ({ ...map, [nodeId]: !!node.expanded }));
    }

    /**
     * Opens a folder inside the modal and loads its first page of contents.
     *
     * @param folder - The clicked folder card.
     */
    protected onOpenFolder(folder: UiMediaFolder): void {
        this.openFolder.set(folder);
        this.folderContents.set([]);
        this.contentsMeta.set(emptyPagination(ALL_FOLDERS_CONTENTS_PAGE_SIZE));
        this.contentSearchTerm.set('');
        this.loadFolderContents(folder.folderId, 1, false);
    }

    /**
     * Returns from an opened folder to the folder list.
     */
    protected onBackToFolders(): void {
        this.openFolder.set(null);
        this.folderContents.set([]);
        this.contentSearchTerm.set('');
    }

    /**
     * Updates the opened folder's search term; the debounced stream refetches.
     *
     * @param value - Raw text typed into the search box.
     */
    protected onContentSearch(value: string): void {
        this.contentSearchTerm.set(value);
        // Show skeletons from the keystroke rather than after the debounce fires.
        this.isLoadingContents.set(true);
    }

    /**
     * Loads the opened folder's next page of contents and appends it.
     */
    protected onLoadMoreContents(): void {
        const folder = this.openFolder();
        if (!folder || !this.contentsMeta().hasNextPage) return;
        this.loadFolderContents(folder.folderId, this.contentsMeta().page + 1, true);
    }

    /**
     * Emits the output matching a clicked folder menu row.
     *
     * @param actionId - The clicked row's action.
     * @param folder - The folder the menu belongs to.
     * @param event - The click, kept from also opening the folder card.
     */
    protected onFolderMenuAction(
        actionId: FolderMenuActionId,
        folder: UiMediaFolder,
        event: Event,
    ): void {
        event.stopPropagation();

        switch (actionId) {
            case 'rename':
                this.renameFolder.emit(folder);
                break;
            case 'reassign':
                this.reassignFolder.emit(folder);
                break;
            case 'duplicate':
                this.duplicateFolder.emit(folder);
                break;
            case 'delete':
                this.deleteFolder.emit(folder);
                break;
        }
    }

    /**
     * Dismisses the modal.
     */
    protected onCancel(): void {
        this.modalClose.emit();
    }

    /**
     * Fetches a page of folders from `GET /api/folders`.
     *
     * @param page - The page number to fetch.
     * @param append - When `true`, appends to {@link folders} (Show More); otherwise
     * replaces it (a fresh open).
     */
    private loadFolders(page: number, append: boolean): void {
        const nameSort = this.nameSort();

        this.foldersService
            .getAll({
                limit: ALL_FOLDERS_MODAL_PAGE_SIZE,
                page,
                sortBy: nameSort ? 'folderName' : undefined,
                sortOrder: nameSort ?? undefined,
            })
            .pipe(
                withLoading(append ? this.isLoadingMore : this.isLoading),
                catchError((error: unknown) => {
                    Logger.error('AllFoldersModalComponent', 'error loading folders', error);
                    return EMPTY;
                }),
            )
            .subscribe((res) => {
                const mapped = res.data.map((folder) => mapFolderToUi(folder));
                this.folders.update((prev) => (append ? [...prev, ...mapped] : mapped));
                this.paginationMeta.set(res.meta.pagination);
            });
    }

    /**
     * Opens the clicked content's details page in a new tab.
     *
     * @param content - The clicked content.
     */
    protected onViewContent(content: UiThumbnailContent): void {
        const url = this.router.serializeUrl(
            this.router.createUrlTree(['/media-library', content.contentId]),
        );

        window.open(url, '_blank');
    }

    /**
     * Fetches a page of the opened folder's contents from `GET /api/folders/:id/contents`,
     * applying the current search term.
     *
     * @param folderId - The opened folder.
     * @param page - The page number to fetch.
     * @param append - When `true`, appends (Show More); otherwise replaces the grid.
     */
    private loadFolderContents(folderId: string, page: number, append: boolean): void {
        const search = this.contentSearchTerm().trim();
        if (!append) this.lastContentQuery = search;

        this.folderContentsService
            .getByFolderPage(folderId, {
                page,
                limit: ALL_FOLDERS_CONTENTS_PAGE_SIZE,
                search: search || undefined,
            })
            .pipe(
                withLoading(append ? this.isLoadingMoreContents : this.isLoadingContents),
                catchError((error: unknown) => {
                    Logger.error(
                        'AllFoldersModalComponent',
                        'error loading folder contents',
                        error,
                    );
                    return EMPTY;
                }),
            )
            .subscribe((res) => {
                // Ignore a late response for a folder the user has since left.
                if (this.openFolder()?.folderId !== folderId) return;

                const mapped = res.data.map(toThumbnailContent);
                this.folderContents.update((prev) => (append ? [...prev, ...mapped] : mapped));
                this.contentsMeta.set(res.meta.pagination);
            });
    }
}
