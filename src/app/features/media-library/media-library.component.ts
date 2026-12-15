/** Angular imports */
import { DatePipe, isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import {
    AfterViewInit,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    HostListener,
    inject,
    NgZone,
    OnDestroy,
    OnInit,
    PLATFORM_ID,
    signal,
    TemplateRef,
    Type,
    untracked,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EnvironmentService } from '@core';
import {
    catchError,
    debounceTime,
    distinctUntilChanged,
    EMPTY,
    forkJoin,
    map,
    Observable,
    of,
    Subscription,
    switchMap,
} from 'rxjs';

/** Component imports */
import { FormsModule } from '@angular/forms';
import {
    Button,
    DuplicateResult,
    Input,
    Modal,
    Skeleton,
    ThumbnailItem,
    ThumbnailItemComponent,
    ThumbnailItemSelectionEvent,
    UploadFile,
} from '@ntv360/component-pantry';
import {
    ConfirmationModalComponent,
    EmptyComponent,
    FilterDropdownComponent,
    FilterOption,
    UploaderComponent,
} from '@shared/components';
import { DealerSelectionBaseComponent } from './ui/dealer-selection-base/dealer-selection-base.component';
import { FilterByUserModalComponent } from './ui/filter-by-user-modal/filter-by-user-modal.component';

/** Pipe imports */
import { FileSizePipe } from '@shared/pipes';

/** Local imports */
import {
    AdvertisersService,
    ApiPagination,
    ApiSingleResponse,
    FolderContentsService,
    FoldersService,
    HostsService,
    MediaLibraryService,
    ProcessedUpload,
    SocketService,
    VideoConversionStatus,
} from '@core';
import { MediaLibraryUploadDto } from '@core/dto';
import { AdvertiserScrapeService } from '@core/services/advertiser-scrape/advertiser-scrape.service';
import { AuthUser } from '@core/services/auth/auth.interface';
import { AuthService } from '@core/services/auth/auth.service';
import {
    ApiContent,
    ApiContentFolder,
    ApiContentStats,
    Stat,
} from '@core/services/media-library/media-library.interface';
import { SubNavbarService } from '@layouts/main-layout/components/sub-navbar/sub-navbar.service';
import {
    ClientTypeName,
    DeleteType,
    FileTypes,
    FilterOperator,
    FilterParams,
    NtvTableCellDirective,
    PaginationLimit,
    SearchbarComponent,
    SortOrder,
    StatsCardComponent,
    StatsData,
    TableColumn,
    TableComponent,
    ViewType,
} from '@shared';
import { ToastService } from '@shared/components/toast/toast.service';
import {
    buildWeeklyTrendStats,
    createStatItem,
    downloadMedia,
    getContentType,
    getFileTypes,
    getFilterChipBackground,
    getFilterChipColor,
    getSkeletonArray,
    hasTriggeredConversion,
    isConversionPending,
    QueryParams,
    toMediaThumbnailUrl,
    waitForVideoPosterToBeReady,
    withLoading,
} from '@shared/utils';
import { AllFoldersModalComponent } from './components/all-folders-modal/all-folders-modal.component';
import { ContentScanModalComponent } from './components/content-scan-modal/content-scan-modal.component';
import { FolderFormModalComponent } from './components/folder-form-modal/folder-form-modal.component';
import { MoveFilesModalComponent } from './components/move-files-modal/move-files-modal.component';
import {
    ACTIVE_FILTER_TAG_LABELS,
    ALL_FOLDERS_MENU_ACTIONS,
    CONTENT_NAME_CHECK_DEBOUNCE_MS,
    CREATE_FOLDER_SUCCESS_MODAL_MS,
    DELETE_PLAYLIST_LOOKUP_LIMIT,
    DELETE_SUCCESS_MODAL_MS,
    DUPLICATE_REPLACE_UNDO_MS,
    FOLDER_ADD_TOAST_BATCH_MS,
    FOLDER_CONTENT_MENU_COLORS,
    FOLDER_CONTENTS_PAGE_SIZE,
    FOLDER_PREVIEW_DETAIL_ROWS,
    FOLDERS_MODAL_LIMIT,
    FOLDERS_SECTION_LIMIT,
    HIDE_FOR_TM,
    MEDIA_LIBRARY_BUTTONS,
    MEDIA_LIBRARY_SEARCH_DEBOUNCE_MS,
    MEDIA_LIBRARY_SKELETON_COUNT,
    MEDIA_LIBRARY_TABLE_COLUMNS,
    MEDIA_TYPE_FILTER_DEBOUNCE_MS,
    MEDIA_TYPE_FILTER_OPTIONS,
    MEDIA_TYPE_GROUP_ID,
    SEARCH_FILTER_TAG_MAX_LENGTH,
    SORT_ORDER_LABELS,
    VIEW_ARCHIVES_LABEL,
    VIEW_ARCHIVES_OPTION_ID,
    VIEW_GROUP_ID,
    VIEW_LIBRARY_LABEL,
    VIEW_LIBRARY_OPTION_ID,
} from './constants';
import {
    ActiveFilterChip,
    ActiveFilterTagLabels,
    ContentScanAssignment,
    ContentScanFile,
    ContentScanOutcome,
    FolderContentAction,
    FolderFormMode,
    FolderFormValue,
    FolderMenuAction,
    FolderMenuActionId,
    FolderPreviewDetail,
    MediaLibraryButton,
    MediaLibraryButtons,
    MediaTypeFilterOption,
    UiDealerSelection,
    UiMediaFolder,
    UiThumbnailContent,
    UploadAssignTo,
} from './interfaces';
import { folderMenuLabel, isFolderFullyAssigned } from './utils/folder-menu-label.util';
import { mapFolderToUi } from './utils/map-folder-to-ui.util';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Success text of the uploader when nothing else needs saying. */
const DEFAULT_UPLOAD_SUCCESS: string = 'Your content has been uploaded successfully.';

/** A transferred file of an Others upload, held until the AI Content Scan says who it is for. */
interface PendingScanUpload {
    /** The transferred file. */
    file: UploadFile & { url: string; s3Url?: string };
    /** Content-record fields from the Filestack upload. */
    media: ProcessedUpload;
    /** Callback telling the uploader the record was saved. */
    cb: (fileId: string, url: string) => void;
    /** Final address of the file. */
    contentUrl: string;
}

/** Pipe and directive imports */
const directives: Type<unknown>[] = [NtvTableCellDirective];

/** Mini cards drawn in a multi-select drag ghost before the rest collapse into "+N". */
const DRAG_GHOST_MAX_CARDS: number = 3;

/** Gap between the cursor and the multi-select drag ghost's top-left corner. */
const DRAG_GHOST_OFFSET_PX: number = 12;

/**
 * Builds the folder preview panel's empty pagination state, used whenever it resets.
 *
 * @returns Pagination for an empty first page.
 */
function emptyFolderContentsPagination(): ApiPagination {
    return {
        totalCount: 0,
        page: 1,
        limit: FOLDER_CONTENTS_PAGE_SIZE,
        totalPages: 0,
        hasNextPage: false,
        hasPreviousPage: false,
    };
}

@Component({
    selector: 'app-media-library',
    imports: [ModalCloseComponent, 
        StatsCardComponent,
        Button,
        SearchbarComponent,
        ThumbnailItemComponent,
        ConfirmationModalComponent,
        AllFoldersModalComponent,
        FolderFormModalComponent,
        MoveFilesModalComponent,
        TableComponent,
        ...directives,
        DatePipe,
        EmptyComponent,
        FilterByUserModalComponent,
        DealerSelectionBaseComponent,
        ContentScanModalComponent,
        Modal,
        Input,
        FormsModule,
        UploaderComponent,
        Skeleton,
        FilterDropdownComponent,
    ],
    templateUrl: './media-library.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './media-library.component.scss',
})
export class MediaLibraryComponent implements OnInit, AfterViewInit, OnDestroy {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /**
     * Sub-Navbar service used to programmatically project content into its view
     */
    protected subNavbarService = inject(SubNavbarService);

    /**
     * Auth service used to resolve the current user id for uploaded media ownership.
     */
    private readonly authService = inject(AuthService);

    /**
     * Runtime environment configuration for S3 URL construction.
     */
    private readonly env = inject(EnvironmentService);

    /**
     * Current authenticated user id used as the media-library ownerId.
     */
    protected readonly currentUserId: string | undefined = this.authService.getUserTraits<{
        data: { userId: string };
    }>()?.data.userId;

    /**
     * Inject platform id to check if the component is running in the browser
     */
    private platformId = inject(PLATFORM_ID);

    /**
     * Flag to check if the component is running in the browser
     */
    protected isBrowser: boolean = isPlatformBrowser(this.platformId);

    /**
     * Router service used to navigate to the media details page
     */
    private router = inject(Router);

    /**
     * Inject destroy ref instance for auto-unsubscribing
     */
    private destroyRef = inject(DestroyRef);

    /**
     * Inject media library service
     */
    private mediaLibraryService = inject(MediaLibraryService);

    /**
     * Inject folders service
     */
    private foldersService = inject(FoldersService);

    /**
     * Inject hosts service, used to resolve a folder's assigned host business name
     */
    private hostsService = inject(HostsService);

    /**
     * Inject advertisers service, used to resolve a folder's assigned advertiser business name
     */
    private advertisersService = inject(AdvertisersService);

    /**
     * Inject folder contents service
     */
    private folderContentsService = inject(FolderContentsService);

    /**
     * Toast service used to confirm a successful Move Files action.
     */
    private toastService = inject(ToastService);

    /**
     * Inject socket service for real-time conversion updates
     */
    private socketService = inject(SocketService);

    /**
     * Inject element ref and ng zone for DOM manipulation and animations
     */
    private el = inject(ElementRef);
    private ngZone = inject(NgZone);

    /**
     * Content reference to project into the sub-navbar component
     */
    protected subNavBarContent = viewChild<TemplateRef<unknown>>('subNavBarContent');

    /**
     * Constant values used for html structure, contains icons, label, ang certain customization properties
     */
    protected tableColumns: TableColumn[] = MEDIA_LIBRARY_TABLE_COLUMNS;
    protected mediaLibraryButtons: MediaLibraryButtons = MEDIA_LIBRARY_BUTTONS;
    protected showForTM: boolean = HIDE_FOR_TM;

    /** Idle time the search boxes wait after the last keystroke before searching */
    protected readonly searchDebounceMs: number = MEDIA_LIBRARY_SEARCH_DEBOUNCE_MS;

    /** Placeholder tiles shown in the Media Contents grid while it loads */
    protected readonly contentSkeletons: number[] = getSkeletonArray(MEDIA_LIBRARY_SKELETON_COUNT);

    /** Options listed in the Media Type filter dropdown */
    protected mediaTypeFilterOptions: MediaTypeFilterOption[] = MEDIA_TYPE_FILTER_OPTIONS;

    /** Rows of a folder card's ellipsis menu */
    protected readonly folderMenuActions: FolderMenuAction[] = ALL_FOLDERS_MENU_ACTIONS;

    /** Label of a folder menu row — `Assign` in place of `Reassign` until fully assigned */
    protected readonly folderMenuLabel: typeof folderMenuLabel = folderMenuLabel;

    /** Folder preview panel details, as rows of two fields */
    protected readonly folderPreviewDetailRows: FolderPreviewDetail[][] =
        FOLDER_PREVIEW_DETAIL_ROWS;

    /** Checked Media Type filter options; empty when unfiltered. Combined with OR. */
    protected selectedMediaTypes = signal<MediaTypeFilterOption[]>([]);

    /** Rows of the Filter by dropdown: one Media Type group holding the checkable types */
    protected mediaTypeFilterTree = signal<FilterOption[]>(this.buildMediaTypeTree([], false));

    /** Whether Archived Content is ticked in the Filter by dropdown, applied or not yet */
    protected isArchivedSelected = signal<boolean>(false);

    /** Whether the list shows archived content — the applied form of {@link isArchivedSelected} */
    protected isArchivedView = signal<boolean>(false);

    /** Whether the archive confirmation modal is visible */
    protected showArchiveConfirmationModal = signal<boolean>(false);

    /** The content the archive confirmation is for */
    protected archiveTarget = signal<ThumbnailItem | null>(null);

    /** Whether an archive request is in flight */
    protected isArchivingContent = signal<boolean>(false);

    /** Whether the bulk restore confirmation modal is visible */
    protected showBulkRestoreModal = signal<boolean>(false);

    /** Bulk restore confirmation message, naming how many contents are selected. */
    protected bulkRestoreMessage = computed<string>(() => {
        const count = this.selectedItemIds().size;
        const noun = count === 1 ? 'media content' : 'media contents';
        return `Are you sure you want to restore the selected <b>${count}</b> ${noun}?`;
    });

    /** Ids of the contents being restored, shown as processing tiles */
    protected processingContentIds = signal<Set<string>>(new Set<string>());

    /** Checked filter values last sent to the API, joined; skips an apply that changed nothing */
    private appliedMediaTypeKey: string = '';

    /** Pending debounced apply of the Media Type filter */
    private mediaTypeApplyTimeout?: ReturnType<typeof setTimeout>;

    /** Main Media Contents searchbar, emptied when the filter chips are cleared */
    private contentSearchbar = viewChild<SearchbarComponent>('contentSearchbar');

    /**
     * Holds the media library stats
     */
    protected stats = signal<StatsData[]>([]);

    /**
     * Holds the paginated contents
     */
    protected contents = signal<UiThumbnailContent[]>([]);

    /**
     * Whether set the content to filler/filter
     */
    protected isContentFiller = signal<boolean>(false);

    /**
     * The currently selected item for details
     */
    protected selectedItem = signal<ThumbnailItem | null>(null);

    /**
     * Current content view type
     */
    protected currentViewType = signal<ViewType>(ViewType.GRID);

    /**
     * A Set containing IDs of all selected items
     */
    public selectedItemIds = signal<Set<string>>(new Set());

    /**
     * Holds the number of stats card to be displayed based on the api response. Defaults to 4
     */
    protected numberOfStatsCard = signal<number>(4);

    /**
     * Debounced search key for media library contents searching
     */
    private searchKey = signal<string>('');

    /**
     * Filter parameters for media library contents
     */
    private filterParams = signal<Record<string, FilterOperator>>({});

    /**
     * Query params for media library contents
     *
     * @example
     * ```typescript
     * {
     *   sortBy: 'createdAt',
     *   sortOrder: 'asc',
     * }
     * ```
     */
    private queryParams = signal<QueryParams>({
        limit: PaginationLimit.LARGE,
    });

    /**
     * Whether to sort the contents in ascending or descending order. Defaults to `asc`
     */
    private sortContentsBy = signal<SortOrder>(SortOrder.ASC);

    /**
     * Pagination state for the current data set.
     * Tracks page position, limits, and navigation availability.
     * Updated after each successful API response.
     */
    protected paginationMeta = signal<ApiPagination>({
        totalCount: 0,
        page: 1,
        limit: this.queryParams().limit!,
        totalPages: 0,
        hasNextPage: false,
        hasPreviousPage: false,
    });

    /**
     * Whether the next contents load appends to the list instead of replacing it.
     *
     * @remarks
     * Set by {@link onNextPage} alone and consumed once by the load effect. Append used to be
     * inferred from `page > 1`, which is only correct while every non-paging change also resets
     * the page — a filter or search applied while on page 2+ that missed that reset appended its
     * results onto the previous page's instead of replacing them. Naming the intent directly
     * removes that coupling, matching how `ChannelLibraryComponent.loadContents` takes `append`
     * as an explicit argument.
     */
    private appendNextContentsLoad = false;

    /** ========================= Modal states ========================= */

    /**
     * Whether to show the delete confirmation modal on a selected item
     */
    protected showDeleteConfirmationModal = signal<boolean>(false);

    /**
     * Whether to show the filter by user modal
     */
    protected showFilterByUserModal = signal<boolean>(false);

    /**
     * Holds the filter by user signal value such as the selectedDealer,
     * selectedHost, selectedAdvertiser
     *
     * Types to an array to support the autocomplete emitted value array value.
     */
    protected filterByUser = signal<UiDealerSelection>({
        selectedAdvertiser: [],
        selectedDealer: [],
        selectedHost: [],
    });

    /**
     * Holds the uploading content for data such as the dealer, host, and selected advertiser
     * Also includes whether to optimize the video. Defaults to `false`
     *
     * Types to an array to support the autocomplete emitted value array value.
     */
    protected uploadContentFor = signal<
        UiDealerSelection & { optimizeVideoUpload: boolean; assignTo: UploadAssignTo | '' }
    >({
        selectedAdvertiser: [],
        selectedDealer: [],
        selectedHost: [],
        optimizeVideoUpload: false,
        assignTo: '',
    });

    /** Files of an Others upload held for the AI Content Scan, by uploader file id. */
    private pendingScanUploads = new Map<string, PendingScanUpload>();

    /** Files of the current Others batch the uploader has not handed back or failed yet. */
    private scanBatchSize = 0;

    /** Files shown in the AI Content Scan pop-up; null while it is closed. */
    protected scanFiles = signal<ContentScanFile[] | null>(null);

    /** Dealer the scanned files are uploaded for. */
    protected scanDealerId = signal<string>('');

    /** Text of the uploader's success message for the current batch. */
    protected uploadSuccessMessage = signal<string>(DEFAULT_UPLOAD_SUCCESS);

    /** ================== Loading states =========================  */

    /**
     * Flag whether the contents are loading
     */
    protected isLoadingContents = signal<boolean>(false);

    /**
     * Flag whether content search is loading
     */
    protected isSearchingContents = signal<boolean>(false);

    /**
     * Flag whether contents stats is loading
     */
    protected isLoadingStats = signal<boolean>(false);

    /**
     * Flag whether deleting contents is loading
     */
    protected isDeletingContents = signal<boolean>(false);

    /**
     * Flag whether loading more contents is loading
     */
    protected isLoadingMoreContents = signal<boolean>(false);

    /** ======================== End of loading states ================= */

    /**
     * Determines what kind of delete is to be executed. Either a single delete or bulk-delete
     */
    private deleteType = signal<DeleteType>(DeleteType.SINGLE);

    /** Controls the visibility of the edit content modal */
    protected showEditContentModal = signal<boolean>(false);

    /** The current value of the filename in the edit modal */
    protected editFileName = signal<string>('');

    /** The name the rename modal opened with, used to tell a real edit from the prefill */
    protected originalContentName = signal<string>('');

    /** Whether the rename modal's uniqueness check is in flight */
    protected isCheckingContentName = signal<boolean>(false);

    /** Whether the name typed into the rename modal already belongs to another content */
    protected isDuplicateContentName = signal<boolean>(false);

    /** Controls the visibility of  dealer selection modal */
    protected showDealerSelectionModal = signal<boolean>(false);

    /** Controls the visibility of the uploader component */
    protected showUploader = signal<boolean>(false);

    /** Scraper of advertiser details from uploaded ads. */
    protected readonly scrape = inject(AdvertiserScrapeService);

    /** Status text for the uploader footer while an advertiser is picked. */
    protected scrapeStatus = computed<string>(() => {
        const name = this.uploadContentFor().selectedAdvertiser[0]?.label;
        if (!(this.isDealerView() || this.isAdminView()) || !name) return '';
        return this.scrape.scanningIds().size
            ? `Scraping advertiser details for ${name}…`
            : `Advertiser details for ${name} will be read from these ads`;
    });

    /** Controls the visibility of the single content modal */
    protected showSingleContentModal = signal<boolean>(true);

    /** Holds the duplicate selected files based on filenames. Used by the uploader component */
    protected duplicateFiles = signal<DuplicateResult[]>([]);

    /**
     * Timeout instance for the delete folder success modal
     */
    private deleteFolderSuccessTimeout?: NodeJS.Timeout;

    /** Auto-close timer for the folder created success modal */
    private createFolderSuccessTimeout?: NodeJS.Timeout;

    /**
     * GetAll subscription instance to cancel previous in-flight request before starting new one when performing search or filtering
     */
    private getAllWithSearchSubscription?: Subscription;

    /** Whether more than one content is selected — what every bulk action needs to be armed. */
    protected hasMultipleSelected = computed<boolean>(() => this.selectedItemIds().size >= 2);

    /**
     * Whether the bulk delete button is armed — once more than one content (or folder) is
     * selected.
     */
    protected enableBulkDelete = computed<boolean>(
        () => this.hasMultipleSelected() || this.focusedFolderIds().size >= 2,
    );

    /** Whether the Bulk Add button is armed — once more than one content is selected. */
    protected enableBulkMove = computed<boolean>(() => this.hasMultipleSelected());

    /** Whether the Bulk Restore button is armed — once more than one content is selected. */
    protected enableBulkRestore = computed<boolean>(() => this.hasMultipleSelected());

    /** Mode the Move Files picker opens in — `add` from the main grid's "Add To" row */
    protected moveFilesMode = signal<'move' | 'add'>('move');

    /** Whether the Add Files picker was opened from the main grid's "Add To" row (titled "Move Files") */
    protected moveFilesFromAddTo = signal<boolean>(false);

    /**
     * Folders shown above the media contents grid, loaded from `GET /api/folders` with
     * a small `limit` — the collapsed section only ever shows a first page. See
     * {@link allFolders} for the full list backing the "Show More" and Move Files modals.
     */
    protected folders = signal<UiMediaFolder[]>([]);

    /** Whether the folder list is loading */
    protected isLoadingFolders = signal<boolean>(false);

    /** Whether {@link folders} has more folders than the collapsed section's `limit` fetched */
    protected foldersHasNextPage = signal<boolean>(false);

    /** Total folder count from the API pagination meta, not just the collapsed section's page */
    protected foldersTotalCount = signal<number>(0);

    /**
     * Every folder, loaded with a larger `limit` for the "Show More" (All Folders) modal
     * and the Move Files destination picker, which both need the full list rather than
     * the collapsed section's first page.
     */
    protected allFolders = signal<UiMediaFolder[]>([]);

    /** Whether the "Show More" (All Folders) modal is visible */
    protected showAllFoldersModal = signal<boolean>(false);

    /** Whether a folder-detail request is in flight */
    protected isLoadingFolderDetail = signal<boolean>(false);

    /** Whether the assigned host's name is still being resolved */
    private isLoadingAssignedHost = signal<boolean>(false);

    /** Whether the assigned advertiser's name is still being resolved */
    private isLoadingAssignedAdvertiser = signal<boolean>(false);

    /**
     * Whether the preview panel's detail rows should render skeletons.
     *
     * @remarks
     * Covers the host lookup too, so the raw host id never flashes before its name arrives.
     */
    protected isLoadingFolderInfo = computed<boolean>(
        () =>
            this.isLoadingFolderDetail() ||
            this.isLoadingAssignedHost() ||
            this.isLoadingAssignedAdvertiser(),
    );

    /** Whether a delete-folder request is in flight */
    protected isDeletingFolder = signal<boolean>(false);

    /**
     * Folder the uploader was opened from, or `null` when it was opened from the toolbar.
     *
     * @remarks
     * Set for the whole uploader session, so every file uploaded while it is open is also
     * linked into that folder. Cleared by the upload paths that are not folder-scoped.
     */
    private folderIdForUpload = signal<string | null>(null);

    /** Folder the upload is for while the assign pop-up is open, null for the library root. */
    private pendingUploadFolderId = signal<string | null>(null);

    /** The signed-in dealer as an upload selection, kept when the pop-up is reset. */
    private ownDealer: { label: string; value: string }[] = [];

    /** The signed-in dealer, handed to Filter by User so its Dealer field can be hidden. */
    protected lockedFilterDealer = signal<{ label: string; value: string }[]>([]);

    /**
     * Detail loaded from `GET /api/folders/:id` for the currently selected folder.
     *
     * @remarks
     * Cleared whenever the selection changes, so {@link selectedFolder} falls back to
     * the list row while the detail request is in flight.
     */
    private selectedFolderDetail = signal<UiMediaFolder | null>(null);

    /**
     * Whether the signed-in session is dealer-scoped and its role has resolved.
     *
     * @remarks
     * Guarded by `isRoleReady` so dealer-only controls are not flashed during SSR,
     * where {@link AuthService.isDealerScoped} fails closed to `true`.
     */
    protected isDealerView = computed<boolean>(
        () => this.authService.isRoleReady() && this.authService.isDealerScoped(),
    );

    /**
     * Whether the signed-in session is admin-scoped and its role has resolved.
     *
     * @remarks
     * Not the strict negation of {@link isDealerView} — both read `false` until the
     * role resolves, so neither role's controls are flashed during SSR.
     */
    protected isAdminView = computed<boolean>(
        () => this.authService.isRoleReady() && !this.authService.isDealerScoped(),
    );

    /**
     * Whether the signed-in session is a Super Admin and its role has resolved.
     */
    protected isSuperAdmin = computed<boolean>(
        () => this.authService.isRoleReady() && this.authService.isSuperAdmin(),
    );

    /**
     * Whether the session gets folders at all — the Folders section itself, its 3-dot
     * menu (rename, reassign, duplicate, delete), and the collapsible section chevrons.
     * Dealers only: Super Admin and every admin-scoped role are locked out.
     *
     * @remarks
     * Deliberately does NOT read {@link isDealerView}: that flag's `isDealerScoped` fails
     * closed to `true` for a role it doesn't recognize, which would hand folders to a
     * plain Admin account too (any role with a blank or unrecognized `roleName`).
     * This checks the role string directly and fails closed to `false` instead.
     */
    protected canAccessFolders = computed<boolean>(() => {
        if (!this.authService.isRoleReady()) return false;

        const role = this.authService.effectiveRoleName()?.toLowerCase();
        return role === 'dealer' || role === 'dealer admin';
    });

    /**
     * Right-hand toolbar controls. Bulk Delete is shown to every role; Bulk Move only to
     * the roles that get folders at all, since it moves content into one, and not in the
     * Archives view. Bulk Restore is the Archives view's own control, for every role.
     */
    protected rightControls = computed<MediaLibraryButton[]>(() => {
        const archived = this.isArchivedView();
        return this.mediaLibraryButtons.rightControls.filter((btn) => {
            if (btn.action === 'onBulkRestore') return archived;
            if (btn.action === 'onBulkMove') return this.canAccessFolders() && !archived;
            return true;
        });
    });

    /**
     * Whether the Folders section is shown: the roles that get folders, except in the Archives
     * view, where archived content sits outside every folder.
     */
    protected showFoldersSection = computed<boolean>(
        () => this.canAccessFolders() && !this.isArchivedView(),
    );

    /**
     * Identifier of the folder whose preview panel is open, or `null` when closed.
     */
    protected selectedFolderId = signal<string | null>(null);

    /** Folder cards highlighted by single clicks; a preview only opens on a double click */
    protected focusedFolderIds = signal<Set<string>>(new Set());

    /** Folders queued for the bulk folder delete confirmation. */
    protected foldersPendingDelete = signal<UiMediaFolder[]>([]);

    /**
     * Identifier of the folder whose actions menu is open, or `null` when none is.
     */
    protected openFolderMenuId = signal<string | null>(null);

    /**
     * Id of the content whose actions menu is open, or `null` when none is.
     *
     * @remarks
     * Thumbnails each own their menu's visibility and nothing coordinates between siblings, so
     * without feeding this back through `activeContextMenuId` every menu opened stays open.
     */
    protected activeContentMenuId = signal<string | null>(null);

    /**
     * Options listed in the folder preview content item's native context menu.
     *
     * @remarks
     * `iconKey` is read by the `folderContentMenuItem` row template, which renders the sprite
     * icon in place of the pantry's default `icon` HTML. Only `edit`, `copy`, `download` and
     * `delete` map to thumbnail outputs — `move` and `remove` go through
     * {@link onFolderContentMenuAction} instead.
     *
     * Admin-scoped sessions get Download and Delete only. Edit is dealer- and Super
     * Admin-only, while the folder-targeting rows (Move To, Remove from folder) are
     * dealer-only — they're meaningless to a role that never sees folders at all.
     */
    protected folderContentActions = computed<FolderContentAction[]>(() => {
        const download: FolderContentAction = {
            type: 'download',
            label: 'Download',
            iconKey: 'download',
            iconColor: FOLDER_CONTENT_MENU_COLORS.icon,
            textColor: FOLDER_CONTENT_MENU_COLORS.label,
        };

        const deleteContent: FolderContentAction = {
            type: 'delete',
            label: 'Delete',
            iconKey: 'trash',
            iconColor: FOLDER_CONTENT_MENU_COLORS.icon,
            textColor: FOLDER_CONTENT_MENU_COLORS.label,
        };

        const archiveContent: FolderContentAction = {
            type: 'archive',
            label: 'Archive Content',
            iconKey: 'archive',
            iconColor: FOLDER_CONTENT_MENU_COLORS.icon,
            textColor: FOLDER_CONTENT_MENU_COLORS.label,
        };

        if (this.isArchivedView())
            return [
                {
                    type: 'restore',
                    label: 'Restore',
                    iconKey: 'undo',
                    iconColor: FOLDER_CONTENT_MENU_COLORS.icon,
                    textColor: FOLDER_CONTENT_MENU_COLORS.label,
                },
                { ...deleteContent, label: 'Permanently Delete' },
            ];

        if (!this.isDealerView() && !this.isSuperAdmin())
            return this.isAdminView() ? [download, archiveContent, deleteContent] : [download];

        const actions: FolderContentAction[] = [
            {
                type: 'edit',
                label: 'Edit',
                iconKey: 'pencil-edit',
                iconColor: FOLDER_CONTENT_MENU_COLORS.icon,
                textColor: FOLDER_CONTENT_MENU_COLORS.label,
            },
            download,
        ];

        if (this.canAccessFolders())
            actions.push(
                {
                    type: 'move',
                    label: 'Move To',
                    iconKey: 'folder',
                    iconColor: FOLDER_CONTENT_MENU_COLORS.icon,
                    textColor: FOLDER_CONTENT_MENU_COLORS.label,
                },
                {
                    type: 'remove',
                    label: 'Remove from Folder',
                    iconKey: 'folder-xmark',
                    iconColor: FOLDER_CONTENT_MENU_COLORS.icon,
                    textColor: FOLDER_CONTENT_MENU_COLORS.label,
                },
            );

        actions.push(archiveContent, deleteContent);
        return actions;
    });

    /**
     * Menu actions for the main Media Contents grid — same as {@link folderContentActions},
     * but the `move` row reads "Add To", since content there isn't inside a folder yet.
     * The folder panel keeps "Move To".
     */
    protected libraryContentActions = computed<FolderContentAction[]>(() =>
        this.folderContentActions().map((action) =>
            action.type === 'move' ? { ...action, label: 'Add To' } : action,
        ),
    );

    /** Whether the create/rename folder modal is visible */
    protected showFolderFormModal = signal<boolean>(false);

    /** Whether a create-folder request is in flight */
    protected isSavingFolder = signal<boolean>(false);

    /** Whether the folder form is creating or renaming */
    protected folderFormMode = signal<FolderFormMode>('create');

    /** The folder targeted by the form or delete confirmation */
    protected folderBeingEdited = signal<UiMediaFolder | null>(null);

    /** Whether a folder duplicate is in flight; blocks a second Duplicate click meanwhile */
    private isDuplicatingFolder: boolean = false;

    /** Whether the folder delete confirmation is visible */
    protected showDeleteFolderModal = signal<boolean>(false);

    /** Whether the folder delete success modal is visible */
    protected showDeleteFolderSuccessModal = signal<boolean>(false);

    /** Whether the folder created success modal is visible */
    protected showCreateFolderSuccessModal = signal<boolean>(false);

    /** Bumped after a folder is renamed or deleted so the All Folders modal refetches its list */
    protected allFoldersRefreshTrigger = signal<number>(0);

    /** Whether the Move Files destination picker is visible */
    protected showMoveFilesModal = signal<boolean>(false);

    /** Ids of the contents currently queued to be moved */
    protected moveFilesContentIds = signal<string[]>([]);

    /**
     * Names of every folder any queued content currently belongs to, shown in the Move
     * Files modal's "Current Location" tag. Empty when none of them belong to a folder yet.
     */
    protected moveFilesCurrentFolderNames = signal<string[]>([]);

    /** Whether {@link moveFilesCurrentFolderNames} is still being fetched */
    protected isLoadingMoveFilesLocation = signal<boolean>(false);

    /**
     * Add Files picker only: how many of the queued contents each folder already holds,
     * keyed by folder id — drives the rows' "already added" indicator.
     */
    protected addFilesExistingCounts = signal<Record<string, number>>({});

    /** Whether {@link allFolders} is loading for the Move Files destination list */
    protected isLoadingAllFolders = signal<boolean>(false);

    /** Whether a move request is in flight */
    protected isMovingFiles = signal<boolean>(false);

    /** Whether the folder preview panel is currently being dragged over */
    protected isFolderPanelDragOver = signal<boolean>(false);

    /**
     * Ids of the main-grid contents currently being dragged — the whole selection when the
     * grabbed card is part of a multi-selection, else just that card. Empty outside a drag.
     */
    protected draggingContentIds = signal<string[]>([]);

    /**
     * How many of the dragged contents each folder already holds, keyed by folder id — the
     * tile shows that count as a badge while dragging.
     */
    protected dragContentFolderCounts = signal<Map<string, number>>(new Map<string, number>());

    /** Id of the folder tile currently being dragged over — outlined as the drop target */
    protected dragOverFolderId = signal<string | null>(null);

    /** In-flight lookup of the dragged content's folders, cancelled when the drag ends */
    private dragFoldersSub: Subscription | null = null;

    /** Removes the multi-select drag ghost and its cursor-follow listener; null outside a drag */
    private teardownDragGhost: (() => void) | null = null;

    /** Uploads linked into a folder since the last "assets added" toast (non-rendered scratch) */
    private pendingFolderAddCount = 0;

    /** Debounce timer for the "assets added" toast (non-rendered scratch) */
    private folderAddToastTimer: ReturnType<typeof setTimeout> | null = null;

    /**
     * The folder backing the preview panel, or `null` when no folder is selected.
     *
     * @remarks
     * Prefers {@link selectedFolderDetail} once `GET /api/folders/:id` resolves, falling
     * back to the list row so the panel has something to render while it loads.
     */
    protected selectedFolder = computed<UiMediaFolder | null>(() => {
        const folderId = this.selectedFolderId();
        if (!folderId) return null;
        return (
            this.selectedFolderDetail() ??
            this.folders().find((f) => f.folderId === folderId) ??
            null
        );
    });

    /** Whether the folder preview title is cut off, so its hover tooltip is worth showing */
    protected isFolderTitleTruncated = signal<boolean>(false);

    /**
     * Measures the folder preview title on hover — the tooltip only renders when the name
     * is actually truncated.
     *
     * @param title - The title heading element.
     */
    protected onFolderTitleHover(title: HTMLElement): void {
        this.isFolderTitleTruncated.set(title.scrollWidth > title.clientWidth);
    }

    /**
     * Search key sent as `search` with the folder preview panel's content requests.
     */
    protected folderSearchKey = signal<string>('');

    /**
     * Contents loaded so far from `GET /api/folders/:id/contents` for the selected folder,
     * across every page fetched for the current search.
     */
    private folderContentsRaw = signal<UiThumbnailContent[]>([]);

    /** Contents rendered inside the folder preview panel */
    protected folderContents = this.folderContentsRaw.asReadonly();

    /** Pagination state for {@link folderContents} */
    protected folderContentsMeta = signal<ApiPagination>(emptyFolderContentsPagination());

    /** Whether the folder preview panel's first page is loading (open, or a new search) */
    protected isLoadingFolderContents = signal<boolean>(false);

    /** Whether a "Show More" page of the folder preview panel is loading */
    protected isLoadingMoreFolderContents = signal<boolean>(false);

    /** In-flight folder contents request, cancelled when a newer first page is requested */
    private folderContentsSubscription?: Subscription;

    /**
     * Widget totals backing the Widgets stats card.
     *
     * @remarks
     * The stats endpoint has no widget metric yet, so this stays zeroed until it does.
     */
    private totalWidgets = signal<Stat>({
        thisWeek: 0,
        lastWeek: 0,
        twoWeeksAgo: 0,
        overall: 0,
    });

    /**
     * Whether the folders section is expanded
     */
    protected isFoldersExpanded = signal<boolean>(true);

    /**
     * Whether the media contents section is expanded
     */
    protected isContentsExpanded = signal<boolean>(true);

    /**
     * Every active filter — applied sort order, each Media Type, search term, and the
     * filter-by-user selections — as removable chips under the sort controls.
     *
     * @remarks
     * Sort reads the order actually sent (`queryParams().sortOrder`), not the sort button's
     * label, which names the order the next click applies. No chip until the user sorts.
     */
    protected activeFilterChips = computed<ActiveFilterChip[]>(() => {
        const { selectedDealer, selectedHost, selectedAdvertiser } = this.filterByUser();
        const mediaTypes: MediaTypeFilterOption[] = this.selectedMediaTypes();
        const search: string = this.searchKey().trim();
        const sortOrder: QueryParams['sortOrder'] = this.queryParams().sortOrder;
        const labels: ActiveFilterTagLabels = ACTIVE_FILTER_TAG_LABELS;
        const chips: ActiveFilterChip[] = [];

        if (sortOrder) {
            const order: SortOrder =
                sortOrder.toLowerCase() === SortOrder.ASC ? SortOrder.ASC : SortOrder.DESC;
            chips.push({
                key: 'sort',
                groupLabel: labels.sort,
                label: SORT_ORDER_LABELS[order],
                onRemove: () => this.onClearSortFilter(),
            });
        }
        for (const option of mediaTypes)
            chips.push({
                key: `media-type-${option.value}`,
                groupLabel: labels.mediaType,
                label: option.label,
                onRemove: () => this.onRemoveMediaTypeFilter(option),
            });
        if (this.isArchivedSelected())
            chips.push({
                key: 'archived',
                groupLabel: labels.view,
                label: VIEW_ARCHIVES_LABEL,
                onRemove: () => this.onRemoveArchivedFilter(),
            });
        if (search) {
            const shown: string =
                search.length > SEARCH_FILTER_TAG_MAX_LENGTH
                    ? `${search.slice(0, SEARCH_FILTER_TAG_MAX_LENGTH)}…`
                    : search;
            chips.push({
                key: 'search',
                groupLabel: labels.search,
                label: shown,
                onRemove: () => this.onClearSearchFilter(),
            });
        }
        if (selectedDealer[0])
            chips.push({
                key: 'dealer',
                groupLabel: labels.dealer,
                label: selectedDealer[0].label,
                onRemove: () => this.onClearUserFilters(),
            });
        if (selectedHost[0])
            chips.push({
                key: 'host',
                groupLabel: labels.host,
                label: selectedHost[0].label,
                onRemove: () => this.onClearUserFilters(),
            });
        if (selectedAdvertiser[0])
            chips.push({
                key: 'advertiser',
                groupLabel: labels.advertiser,
                label: selectedAdvertiser[0].label,
                onRemove: () => this.onClearUserFilters(),
            });

        return chips;
    });

    /**
     * Search contents based on the debounced search key
     */
    constructor() {
        /**
         * Effect to load contents based on the pagination, search, and filter parameters.
         * When search key or filter params change, the page is reset to 1 so existing
         * results are replaced. When only queryParams change (e.g. next page), new
         * results are appended.
         */
        effect(() => {
            const searchKey = this.searchKey();
            const filterParams = this.filterParams();
            const queryParams = this.queryParams();

            // Load paginated contents with filtering and query parameters
            untracked(() => {
                // Consumed once: any load that `onNextPage` did not ask to append replaces.
                const append = this.appendNextContentsLoad;
                this.appendNextContentsLoad = false;

                const trimmedSearch = searchKey.trim();

                this.getAllContents(
                    {
                        filters: {
                            ...(trimmedSearch ? { fileName: { _ilike: `${trimmedSearch}` } } : {}),
                            ...filterParams,
                        },
                        ...queryParams,
                    },
                    append,
                );
            });
        });

        /**
         * Effect to re-apply conversion overlays when contents or pending conversions change.
         */
        effect(() => {
            this.contents();
            this.pendingConversions(); // Explicitly track pending conversions for zoneless update
            this.contentIdsWaitingForPoster();

            if (this.isBrowser) this.applyConvertingOverlay();
        });

        /**
         * Loads the Folders section once the role resolves to one that gets folders.
         * Admin-scoped sessions never hit the folders API.
         */
        effect(() => {
            if (this.canAccessFolders()) untracked(() => this.loadFolders());
        });

        /**
         * Checks the rename modal's input against the names already in the library.
         *
         * @remarks
         * Content names are unique, so Save stays blocked while the typed name belongs to
         * another content. Matched against both `title` and `fileName` because a rename
         * writes both, and the content being renamed is excluded so re-saving its own
         * name is not flagged.
         */
        toObservable(this.editFileName)
            .pipe(
                debounceTime(CONTENT_NAME_CHECK_DEBOUNCE_MS),
                distinctUntilChanged(),
                switchMap((name) => {
                    const trimmed = name.trim();
                    const isUnchanged =
                        trimmed.toLowerCase() === this.originalContentName().trim().toLowerCase();

                    // The prefill on open counts as a change too, so skip anything that
                    // still matches the name the modal opened with — nothing to check yet.
                    if (!this.showEditContentModal() || !trimmed || isUnchanged) {
                        this.isDuplicateContentName.set(false);
                        return of([] as ApiContent[]);
                    }

                    return this.mediaLibraryService.searchContentByFileName(trimmed).pipe(
                        map((res) => res?.data ?? []),
                        catchError(() => of([] as ApiContent[])),
                    );
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((matches) => {
                this.isCheckingContentName.set(false);

                const typed = this.editFileName().trim().toLowerCase();
                const currentId = this.selectedItem()?.id;

                this.isDuplicateContentName.set(
                    matches.some(
                        (content) =>
                            content.contentId !== currentId &&
                            [content.title, content.fileName].some(
                                (value) => value?.trim().toLowerCase() === typed,
                            ),
                    ),
                );
            });
    }

    /**
     * Save preference to the browser e.g the chosen layout view
     */
    ngOnInit(): void {
        if (isPlatformBrowser(this.platformId)) {
            // Ensure WebSocket connection is established and register view page action
            this.socketService.connect();
            this.socketService.sendViewPageAction('channellibrary');

            // Consolidated WebSocket Listener for Video Conversion
            this.socketService.conversionComplete$
                .pipe(takeUntilDestroyed(this.destroyRef))
                .subscribe((data: VideoConversionStatus) => {
                    // The socket service already normalizes ContentId/contentId into `uuid`.
                    if (!data.uuid) return;
                    this.handleConversionComplete(data.uuid);
                });

            const preference = localStorage.getItem('media-library-view-preference');
            if (preference) this.currentViewType.set(preference as ViewType);

            // Native listener, not a template binding: `dragover` fires every few ms and a
            // template listener would schedule a change detection pass on each one (zoneless)
            const hostEl = this.el.nativeElement as HTMLElement;
            hostEl.addEventListener('dragover', this.onDelegatedDragOver);
            this.destroyRef.onDestroy(() =>
                hostEl.removeEventListener('dragover', this.onDelegatedDragOver),
            );
        }

        this.getContentsStats();
        this.setDealerIdFromCurrentUserForUploadContext();
    }

    /**
     * Checks if the current logged in user is dealer, if so, it automatically sets the
     * upload media context for that dealer.
     */
    private setDealerIdFromCurrentUserForUploadContext(): void {
        this.authService.getCurrentUser().subscribe((res) => {
            const isDealer = (res as AuthUser).data.clientTypeName === ClientTypeName.DEALER;
            const dealerId = isDealer ? (res as AuthUser).data.userId : null;
            if (isDealer && dealerId) {
                this.ownDealer = [{ label: (res as AuthUser).data.firstName, value: dealerId }];
                this.lockedFilterDealer.set(this.ownDealer);
                this.uploadContentFor.update((prev) => ({
                    ...prev,
                    selectedDealer: this.ownDealer,
                }));
            }
        });
    }

    /**
     * Updates the local state when a video conversion finishes
     * Removes the pending uuid from the pending list, and replaces the extension to webm format so we don't have
     * to refetch/refresh the data
     * @param uuid - The UUID of the converted video
     */
    private handleConversionComplete(uuid: string): void {
        // Find the actual item to get both the Filestack UUID and Database contentId
        const item = this.contents().find((i) => i.uuid === uuid || i.contentId === uuid);

        // Removes the pending id from the list and points the item at its converted MP4
        if (item) {
            if (item.uuid) {
                this.socketService.removePendingConversion(item.uuid);
                this.markConversionComplete(item.contentId);
            }
            if (item.contentId) {
                this.socketService.removePendingConversion(item.contentId);
                this.markConversionComplete(item.contentId);
            }
        }

        // Optional: Trigger a slight delay and reapply the conversion overlay
        setTimeout(() => {
            this.applyConvertingOverlay();
        }, 1000);
    }

    /**
     * Project the content into the sub-navbar component after view initializes
     */
    ngAfterViewInit(): void {
        if (this.subNavBarContent()) this.subNavbarService.setContent(this.subNavBarContent()!);
    }

    /**
     * Clear the projected content from the sub-navbar component
     */
    ngOnDestroy(): void {
        this.subNavbarService.clearContent();
        clearTimeout(this.mediaTypeApplyTimeout);
        clearTimeout(this.createFolderSuccessTimeout);
    }

    /**
     * Opens the detail view of a clicked media item in a new tab.
     *
     * @param data - The thumbnail content whose detail page will be opened
     */
    protected onItemClicked(data: UiThumbnailContent): void {
        const url = this.router.serializeUrl(
            this.router.createUrlTree(['/media-library', data.contentId]),
        );

        window.open(url, '_blank');
    }

    /**
     * Handles checking and unchecking of a thumbnail item checkbox.
     * Adds the item ID to the selected set when checked, removes it when unchecked.
     *
     * @param data - The selection event containing the item and its new selection state
     */
    protected onSelectionToggle(data: ThumbnailItemSelectionEvent): void {
        const currentSet = new Set(this.selectedItemIds());
        if (data.selected) {
            currentSet.add(data.item.id);
        } else {
            currentSet.delete(data.item.id);
        }
        this.selectedItemIds.set(currentSet);
    }

    /**
     * Syncs {@link selectedItemIds} with the latest selection state from the table.
     *
     * @param event - Array of currently selected thumbnail items emitted from table component
     */
    protected onSelectionChange(event: UiThumbnailContent[]): void {
        // Update the selected item ids
        this.selectedItemIds.set(new Set(event.map((item) => item.contentId)));
    }

    /**
     * Loads the next page of contents, appending it to the list.
     *
     * @remarks
     * Guarded the way `ChannelLibraryComponent.showMoreItems` is: a click with no next page, or
     * one that lands while a load is already running, is dropped rather than queueing a second
     * request for the same page — repeated clicks otherwise duplicated rows in the grid.
     */
    protected onNextPage(): void {
        const paginationMeta = this.paginationMeta();

        if (!paginationMeta.hasNextPage || this.isLoadingMoreContents() || this.isLoadingContents())
            return;

        this.appendNextContentsLoad = true;
        this.queryParams.update((params) => ({
            ...params,
            page: paginationMeta.page + 1,
        }));
    }

    /** ================== Filtering ==================== */
    /**
     * Sort contents by title, toggling ascending/descending.
     *
     * @remarks
     * You might notice that the `onSortContents` seems to not exist in this file.
     * It is because the `onSortContents` is a method that is being called from the `layout.constant.ts` file.
     * The `layout.constant.ts` file is a file that contains the constants used for the layout component.
     *
     * It is defined as `'action'` property in the `layout.constant.ts` file.
     *
     * Invoked dynamically via {@link stringToFnCall} using the action name
     * defined in {@link MEDIA_LIBRARY_BUTTONS}.
     */
    protected onSortContents(): void {
        const sortContentsBy = this.sortContentsBy();
        this.sortContentsBy.set(sortContentsBy === SortOrder.ASC ? SortOrder.DESC : SortOrder.ASC);

        this.queryParams.update((params) => ({
            ...params,
            page: 1,
            sortBy: FilterParams.TITLE,
            sortOrder: sortContentsBy,
        }));
    }

    /**
     * Open filter by user modal
     *
     * Invoked dynamically via {@link stringToFnCall} using the action name
     * defined in {@link MEDIA_LIBRARY_BUTTONS}.
     */
    protected onOpenFilterByUserModal(): void {
        this.showFilterByUserModal.set(true);
    }

    /**
     * Filter by selected dealer, host, and advertiser
     *
     * Invoked dynamically via {@link stringToFnCall} using the action name
     * defined in {@link MEDIA_LIBRARY_BUTTONS}.
     */
    protected onFilterByUser(filters: {
        ownerId: string | null;
        dealerId: string | null;
        hostId: string | null;
        advertiserId: string | null;
    }): void {
        // The modal's two-way bindings write into the object in place; re-set it so the
        // filter chips recompute from the applied picks.
        this.filterByUser.update((selection) => ({ ...selection }));

        // Drop the previous user filters first so a cleared pick doesn't linger
        this.filterParams.update((params) => {
            const { ownerId, hostId, dealerId, advertiserId, ...rest } = params;
            return rest;
        });

        if (filters.ownerId === null && filters.advertiserId === null) return;

        const ownerIds: string[] = [filters.ownerId, filters.advertiserId].filter(
            (id): id is string => id !== null,
        );

        // `dealerId` is the selected dealer's `user.userId`
        const filterParams: Record<string, FilterOperator> = {
            ownerId: { _in: ownerIds },
            ...(filters.dealerId ? { dealerId: { _eq: filters.dealerId } } : {}),
        };

        this.filterParams.update((params) => ({
            ...params,
            ...filterParams,
        }));
        this.queryParams.update((params) => ({ ...params, page: 1 }));
    }

    /**
     * Sends the checked Media Type filter, but only when it differs from what is already
     * applied — so a flush right after the debounce fired doesn't fetch twice.
     */
    private applyMediaTypeFilter(): void {
        clearTimeout(this.mediaTypeApplyTimeout);
        this.mediaTypeApplyTimeout = undefined;

        const selected: MediaTypeFilterOption[] = this.selectedMediaTypes();
        const archived: boolean = this.isArchivedSelected();
        const key: string = [
            ...selected.map((option) => option.value),
            archived ? 'archived' : '',
        ].join();
        if (key === this.appliedMediaTypeKey) return;

        this.appliedMediaTypeKey = key;
        this.applyArchivedView(archived);
        this.onFilterByContentType(selected);
    }

    /**
     * Switches the list between the library and Archives, and drops the selection since it
     * belongs to the list being left.
     *
     * @param archived - Whether the list shows archived content.
     */
    private applyArchivedView(archived: boolean): void {
        this.isArchivedView.set(archived);
        if (archived) {
            this.onCloseFolderPreview();
            this.focusedFolderIds.set(new Set());
        }
        this.activeContentMenuId.set(null);
        this.selectedItemIds.set(new Set<string>());
        this.filterParams.update((params) => {
            const { isArchived, ...rest } = params;
            return archived ? { ...rest, isArchived: { _eq: true } } : rest;
        });
    }

    /**
     * Unticks Archived Content from its filter chip and returns to the library right away.
     */
    protected onRemoveArchivedFilter(): void {
        this.isArchivedSelected.set(false);
        this.mediaTypeFilterTree.set(this.buildMediaTypeTree(this.selectedMediaTypes()));
        this.applyMediaTypeFilter();
    }

    /**
     * Rows of the Filter by dropdown for a set of checked Media Type options.
     *
     * @param selected - The Media Type options that start checked.
     * @param archived - Whether Archived Content starts checked.
     * @returns An expanded Media Type group of checkable types, then the View group.
     */
    private buildMediaTypeTree(
        selected: MediaTypeFilterOption[],
        archived: boolean = this.isArchivedSelected(),
    ): FilterOption[] {
        const tree: FilterOption[] = [
            {
                id: MEDIA_TYPE_GROUP_ID,
                label: ACTIVE_FILTER_TAG_LABELS.mediaType,
                expanded: true,
                children: this.mediaTypeFilterOptions.map((option) => ({
                    id: option.value,
                    label: option.label,
                    value: option.value,
                    checked: selected.some((item) => item.value === option.value),
                })),
            },
        ];

        tree.push({
            id: VIEW_GROUP_ID,
            label: ACTIVE_FILTER_TAG_LABELS.view,
            expanded: true,
            isRadio: true,
            children: [
                {
                    id: VIEW_LIBRARY_OPTION_ID,
                    label: VIEW_LIBRARY_LABEL,
                    value: VIEW_LIBRARY_OPTION_ID,
                    isDefault: true,
                    checked: !archived,
                },
                {
                    id: VIEW_ARCHIVES_OPTION_ID,
                    label: VIEW_ARCHIVES_LABEL,
                    value: VIEW_ARCHIVES_OPTION_ID,
                    checked: archived,
                },
            ],
        });

        return tree;
    }

    /**
     * Handles a change in the Filter by dropdown. Checked types are combined with OR and
     * applied once clicks settle for {@link MEDIA_TYPE_FILTER_DEBOUNCE_MS}.
     *
     * @param items - The checked groups emitted by the dropdown, each with its checked rows.
     */
    protected onMediaTypeFilterChange(items: FilterOption[]): void {
        const values: (string | undefined)[] = items
            .filter((group) => group.id === MEDIA_TYPE_GROUP_ID)
            .flatMap((group) => group.children ?? [])
            .map((row) => row.value);

        this.selectedMediaTypes.set(
            this.mediaTypeFilterOptions.filter((option) => values.includes(option.value)),
        );
        this.isArchivedSelected.set(
            items
                .filter((group) => group.id === VIEW_GROUP_ID)
                .flatMap((group) => group.children ?? [])
                .some((row) => row.value === VIEW_ARCHIVES_OPTION_ID),
        );

        clearTimeout(this.mediaTypeApplyTimeout);
        this.mediaTypeApplyTimeout = setTimeout(
            () => this.applyMediaTypeFilter(),
            MEDIA_TYPE_FILTER_DEBOUNCE_MS,
        );
    }

    /**
     * Unchecks one Media Type from its filter chip and applies the change right away.
     *
     * @param option - The Media Type option whose chip was removed.
     */
    protected onRemoveMediaTypeFilter(option: MediaTypeFilterOption): void {
        const next: MediaTypeFilterOption[] = this.selectedMediaTypes().filter(
            (item) => item.value !== option.value,
        );
        this.selectedMediaTypes.set(next);
        this.mediaTypeFilterTree.set(this.buildMediaTypeTree(next));
        this.applyMediaTypeFilter();
    }

    /**
     * Resets the sort order and drops the sort from the query.
     */
    protected onClearSortFilter(): void {
        this.sortContentsBy.set(SortOrder.ASC);
        this.queryParams.update(({ sortBy, sortOrder, ...rest }) => rest);
    }

    /**
     * Empties the main Media Contents searchbar and the stored search term.
     */
    protected onClearSearchFilter(): void {
        this.contentSearchbar()?.clear();
        this.searchKey.set('');
    }

    /**
     * Border colour of a filter chip, resolved from its group.
     *
     * @param groupLabel - The chip's group label.
     * @returns The group's chip colour.
     */
    protected chipColor(groupLabel: string): string {
        return getFilterChipColor(groupLabel);
    }

    /**
     * Background tint of a filter chip, resolved from its group.
     *
     * @param groupLabel - The chip's group label.
     * @returns The group's chip background colour.
     */
    protected chipBackground(groupLabel: string): string {
        return getFilterChipBackground(groupLabel);
    }

    /**
     * Closes the folder actions popover and any open content actions menu when a click
     * lands outside them — covers both the Folders section and the Media Contents grids
     * (main grid and folder preview grid share {@link activeContentMenuId}).
     *
     * @param event - The document-level click event.
     */
    @HostListener('document:click', ['$event'])
    protected onDocumentClickForOpenMenus(event: MouseEvent): void {
        const target = event.target;
        if (!(target instanceof Element)) return;

        if (
            this.openFolderMenuId() !== null &&
            !target.closest('.media-library__folder-actions, .all-folders__card-actions')
        )
            this.openFolderMenuId.set(null);

        if (
            this.focusedFolderIds().size > 0 &&
            !target.closest('.media-library__folder, .controls__right, .confirmation-modal')
        )
            this.focusedFolderIds.set(new Set());

        if (
            this.activeContentMenuId() !== null &&
            !target.closest('.thumbnail-item__context-menu, .thumbnail-item__action-button--more')
        )
            this.activeContentMenuId.set(null);
    }

    /**
     * Filters content by file type.
     * An empty list clears the filter; otherwise the mapped fileType lists of every checked
     * option are merged into one `_in`, so the types are matched with OR.
     *
     * @param options - The checked Media Type options.
     */
    protected onFilterByContentType(options: MediaTypeFilterOption[]): void {
        if (!options.length) {
            this.filterParams.update((params) => {
                const { fileType, ...rest } = params;
                return rest;
            });
            this.queryParams.update((params) => ({ ...params, page: 1 }));
            return;
        }

        const fileTypes: string[] = options.flatMap((option) =>
            getFileTypes(option.value.toLowerCase() as FileTypes),
        );

        this.filterParams.update((params) => ({
            ...params,
            fileType: { _in: fileTypes },
        }));
        this.queryParams.update((params) => ({ ...params, page: 1 }));
    }

    /**
     * Clears the dealer, host, and advertiser filter selections and their query filters.
     */
    protected onClearUserFilters(): void {
        this.filterByUser.set({
            selectedAdvertiser: [],
            selectedDealer: [],
            selectedHost: [],
        });

        this.filterParams.update((params) => {
            const { ownerId, hostId, dealerId, ...rest } = params;
            return rest;
        });
        this.queryParams.update((params) => ({ ...params, page: 1 }));
    }

    /**
     * Clears every active filter at once — sort, Media Type, search, and filter-by-user —
     * from the chips' Clear All link. All signals change in the same tick, so contents reload once.
     */
    protected onClearAllFilters(): void {
        this.onClearSortFilter();

        clearTimeout(this.mediaTypeApplyTimeout);
        this.mediaTypeApplyTimeout = undefined;
        this.selectedMediaTypes.set([]);
        this.isArchivedSelected.set(false);
        this.mediaTypeFilterTree.set(this.buildMediaTypeTree([]));
        this.appliedMediaTypeKey = '';
        this.applyArchivedView(false);
        this.filterParams.update((params) => {
            const { fileType, ...rest } = params;
            return rest;
        });

        this.onClearSearchFilter();

        this.onClearUserFilters();
    }

    /**
     * Toggles the visibility of the folders section.
     */
    protected onToggleFolders(): void {
        this.isFoldersExpanded.update((expanded) => !expanded);
    }

    /**
     * Toggles the visibility of the media contents section.
     */
    protected onToggleContents(): void {
        this.isContentsExpanded.update((expanded) => !expanded);
    }

    /**
     * Opens the preview panel for a folder, or closes it when the same folder is clicked again.
     *
     * @param folderId - Identifier of the clicked folder.
     */
    protected onSelectFolder(folderId: string): void {
        this.folderSearchKey.set('');
        this.selectedFolderDetail.set(null);
        this.resetFolderContents();
        const isClosing = this.selectedFolderId() === folderId;
        this.selectedFolderId.set(isClosing ? null : folderId);

        if (!isClosing) {
            this.loadFolderDetail(folderId);
            this.loadFolderContents(folderId);
        }
    }

    /**
     * Highlights a folder card after a single click, leaving the preview panel as it is.
     *
     * @param folderId - Identifier of the clicked folder.
     */
    protected onFocusFolder(folderId: string): void {
        this.focusedFolderIds.update((current) => {
            const next = new Set(current);
            if (!next.delete(folderId)) next.add(folderId);
            return next;
        });
    }

    /**
     * Opens the preview panel for a folder after a double click. Double clicking the folder
     * that is already open keeps it open; the panel's close icon closes it.
     *
     * @param folderId - Identifier of the double-clicked folder.
     */
    protected onOpenFolderPreview(folderId: string): void {
        this.focusedFolderIds.set(new Set([folderId]));
        if (this.selectedFolderId() !== folderId) this.onSelectFolder(folderId);
    }

    /**
     * Closes the folder preview panel.
     */
    protected onCloseFolderPreview(): void {
        this.selectedFolderId.set(null);
        this.selectedFolderDetail.set(null);
        this.folderSearchKey.set('');
        this.resetFolderContents();
    }

    /**
     * Searches the open folder server-side and reloads its first page.
     *
     * @param searchKey - The debounced search term typed inside the panel.
     */
    protected onSearchFolderContents(searchKey: string): void {
        if (searchKey.trim() === this.folderSearchKey().trim()) return;
        this.folderSearchKey.set(searchKey);

        const folderId = this.selectedFolderId();
        if (!folderId) return;

        // Drop the previous search's results so the skeletons don't render beside them.
        this.resetFolderContents();
        this.loadFolderContents(folderId);
    }

    /**
     * Fetches the open folder's next page for the current search and appends it.
     */
    protected onShowMoreFolderContents(): void {
        const folderId = this.selectedFolderId();
        const meta = this.folderContentsMeta();
        if (!folderId || !meta.hasNextPage || this.isLoadingMoreFolderContents()) return;

        this.loadFolderContents(folderId, meta.page + 1, true);
    }

    /**
     * Clears the folder preview panel's loaded contents, pagination and in-flight request.
     */
    private resetFolderContents(): void {
        this.folderContentsSubscription?.unsubscribe();
        this.folderContentsRaw.set([]);
        this.folderContentsMeta.set(emptyFolderContentsPagination());
        this.isLoadingFolderContents.set(false);
        this.isLoadingMoreFolderContents.set(false);
    }

    /**
     * Opens the New Folder modal.
     */
    protected onCreateFolder(): void {
        this.folderFormMode.set('create');
        this.folderBeingEdited.set(null);
        this.showFolderFormModal.set(true);
    }

    /**
     * Runs the handler for a clicked folder menu row.
     *
     * @param actionId - The clicked row's action.
     * @param folder - The folder the menu belongs to.
     * @param event - The click, kept from also selecting the folder card.
     */
    protected onFolderMenuAction(
        actionId: FolderMenuActionId,
        folder: UiMediaFolder,
        event: Event,
    ): void {
        event.stopPropagation();

        switch (actionId) {
            case 'rename':
                this.onRenameFolder(folder);
                break;
            case 'reassign':
                this.onReassignFolder(folder);
                break;
            case 'duplicate':
                this.onDuplicateFolder(folder);
                break;
            case 'delete':
                this.onDeleteFolderRequested(folder);
                break;
        }
    }

    /**
     * Opens the Rename Folder modal for a folder.
     *
     * @param folder - The folder to rename.
     */
    protected onRenameFolder(folder: UiMediaFolder): void {
        this.folderFormMode.set('rename');
        this.folderBeingEdited.set(folder);
        this.openFolderMenuId.set(null);
        this.showFolderFormModal.set(true);
    }

    /**
     * Opens the Reassign Folder modal for a folder.
     *
     * @param folder - The folder to reassign.
     */
    protected onReassignFolder(folder: UiMediaFolder): void {
        this.folderFormMode.set('reassign');
        this.folderBeingEdited.set(folder);
        this.openFolderMenuId.set(null);
        this.showFolderFormModal.set(true);
    }

    /**
     * Duplicates a folder and its contents via `POST /api/folders/:id/clone`.
     *
     * @param folder - The folder to duplicate.
     */
    protected onDuplicateFolder(folder: UiMediaFolder): void {
        this.openFolderMenuId.set(null);
        if (this.isDuplicatingFolder) return;
        this.isDuplicatingFolder = true;

        this.foldersService
            .cloneFolder(folder.folderId)
            .pipe(
                catchError((error: unknown) => {
                    this.toastService.error('Please try again.', 'Couldn’t duplicate folder');
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (response) => {
                    const copyName = response.data?.folderName ?? folder.name;
                    this.loadFolders();
                    this.allFoldersRefreshTrigger.update((n) => n + 1);
                    this.toastService.success('Added to your folder list', `“${copyName}” Created`);
                },
                complete: () => (this.isDuplicatingFolder = false),
            });
    }

    /**
     * Opens the delete confirmation for a folder.
     *
     * @param folder - The folder to delete.
     */
    protected onDeleteFolderRequested(folder: UiMediaFolder): void {
        this.folderBeingEdited.set(folder);
        this.openFolderMenuId.set(null);
        this.showDeleteFolderModal.set(true);
    }

    /**
     * Toggles the per-folder actions menu.
     *
     * @param folderId - Identifier of the folder whose menu was clicked.
     */
    protected onToggleFolderMenu(folderId: string): void {
        this.openFolderMenuId.update((current) => (current === folderId ? null : folderId));
    }

    /**
     * Handles the folder form's save action: creates a new folder, or updates the
     * folder being renamed or reassigned.
     *
     * @param value - The name, host and advertiser collected by the modal.
     */
    protected onSaveFolder(value: FolderFormValue): void {
        const userId = this.currentUserId ?? '';

        if (this.folderFormMode() !== 'create') {
            const folder = this.folderBeingEdited();
            if (!folder) return;

            // Rename keeps the current assignment; reassign sends the newly picked one
            const isReassign = this.folderFormMode() === 'reassign';
            const wasAssigned = isFolderFullyAssigned(folder);
            const hostLocationId = isReassign ? value.assignedHostId : folder.hostLocationId;
            const advertiserId = isReassign ? value.assignedAdvertiserId : folder.advertiserId;

            this.foldersService
                .updateFolder(folder.folderId, {
                    folderName: value.name,
                    ownerId: folder.ownerId ?? userId,
                    updatedBy: userId,
                    ...(hostLocationId ? { hostLocationId } : {}),
                    ...(advertiserId ? { advertiserId } : {}),
                })
                .pipe(
                    withLoading(this.isSavingFolder),
                    catchError(() => EMPTY),
                )
                .subscribe(() => {
                    this.showFolderFormModal.set(false);
                    this.folderBeingEdited.set(null);
                    this.loadFolders();
                    this.allFoldersRefreshTrigger.update((n) => n + 1);
                    if (this.selectedFolderId() === folder.folderId)
                        this.loadFolderDetail(folder.folderId);
                    if (isReassign) {
                        this.toastService.success(
                            `“${folder.name}” has been ${wasAssigned ? 'reassigned' : 'assigned'}`,
                            wasAssigned ? 'Folder Reassigned' : 'Folder Assigned',
                        );
                    }
                });
            return;
        }

        this.foldersService
            .createFolder({
                folderName: value.name,
                ownerId: userId,
                createdBy: userId,
                ...(value.assignedHostId ? { hostLocationId: value.assignedHostId } : {}),
                ...(value.assignedAdvertiserId ? { advertiserId: value.assignedAdvertiserId } : {}),
            })
            .pipe(
                withLoading(this.isSavingFolder),
                catchError(() => EMPTY),
            )
            .subscribe((response) => {
                this.showFolderFormModal.set(false);
                this.loadFolders();
                this.allFoldersRefreshTrigger.update((n) => n + 1);
                this.openCreatedFolder(response.data.folderId);
                this.showCreateFolderSuccessModal.set(true);
                this.createFolderSuccessTimeout = setTimeout(
                    () => this.onCloseCreateFolderSuccess(),
                    CREATE_FOLDER_SUCCESS_MODAL_MS,
                );
            });
    }

    /**
     * Makes a just-created folder the active one: expands the Folders section and opens the
     * folder in the preview panel.
     *
     * @param folderId - Id of the created folder.
     */
    private openCreatedFolder(folderId: string): void {
        this.isFoldersExpanded.set(true);
        if (this.selectedFolderId() !== folderId) this.onSelectFolder(folderId);
    }

    /**
     * Closes the folder created success modal, either on confirm or after its 2-second timeout.
     */
    protected onCloseCreateFolderSuccess(): void {
        clearTimeout(this.createFolderSuccessTimeout);
        this.createFolderSuccessTimeout = undefined;
        this.showCreateFolderSuccessModal.set(false);
    }

    /**
     * Handles the folder delete confirmation.
     */
    protected onDeleteFolder(): void {
        const folder = this.folderBeingEdited();
        if (!folder) return;

        const pending = this.foldersPendingDelete();
        const targets = pending.length > 0 ? pending : [folder];

        forkJoin(targets.map((target) => this.foldersService.deleteFolder(target.folderId)))
            .pipe(
                withLoading(this.isDeletingFolder),
                catchError(() => EMPTY),
            )
            .subscribe(() => {
                this.showDeleteFolderModal.set(false);
                this.folderBeingEdited.set(null);
                this.foldersPendingDelete.set([]);
                this.focusedFolderIds.set(new Set());
                if (targets.some((target) => target.folderId === this.selectedFolderId()))
                    this.onCloseFolderPreview();
                this.loadFolders();
                this.allFoldersRefreshTrigger.update((n) => n + 1);
                this.showDeleteFolderSuccessModal.set(true);
                this.deleteFolderSuccessTimeout = setTimeout(
                    () => this.onCloseDeleteFolderSuccess(),
                    DELETE_SUCCESS_MODAL_MS,
                );
            });
    }

    /**
     * Dismisses the folder delete confirmation.
     */
    protected onCancelDeleteFolder(): void {
        this.showDeleteFolderModal.set(false);
        this.folderBeingEdited.set(null);
        this.foldersPendingDelete.set([]);
    }

    /**
     * Closes the folder delete success modal, either on confirm or after its 2-second timeout.
     */
    protected onCloseDeleteFolderSuccess(): void {
        clearTimeout(this.deleteFolderSuccessTimeout);
        this.deleteFolderSuccessTimeout = undefined;
        this.showDeleteFolderSuccessModal.set(false);
    }

    /**
     * Handles the dealer-only "Bulk Add" action: opens the picker in `add` mode (Add Files)
     * for every currently selected content — same as the main grid's "Add To" row, so no
     * Current Location is loaded.
     *
     * Invoked dynamically via {@link stringToFnCall} using the action name
     * defined in {@link MEDIA_LIBRARY_BUTTONS}.
     */
    protected onBulkMove(): void {
        if (!this.enableBulkMove()) return;

        const ids = [...this.selectedItemIds()];

        this.moveFilesContentIds.set(ids);
        this.moveFilesMode.set('add');
        this.moveFilesFromAddTo.set(false);
        this.showMoveFilesModal.set(true);
        this.loadAllFolders();
        this.loadAddFilesExistingCounts(ids);
    }

    /**
     * Counts, per folder, how many of the queued contents it already holds — for the Add
     * Files picker's "already added" row indicator.
     *
     * @param contentIds - The contents about to be added.
     */
    private loadAddFilesExistingCounts(contentIds: string[]): void {
        this.addFilesExistingCounts.set({});

        forkJoin(
            contentIds.map((contentId) => this.mediaLibraryService.getContentFolders(contentId)),
        )
            .pipe(
                catchError(() => of([] as ApiContentFolder[][])),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((foldersByContent) => {
                const counts: Record<string, number> = {};
                for (const folder of foldersByContent.flat()) {
                    counts[folder.folderId] = (counts[folder.folderId] ?? 0) + 1;
                }
                this.addFilesExistingCounts.set(counts);
            });
    }

    /**
     * Opens the Move Files destination picker for a single content, from its "Move To"
     * (folder panel) or "Add To" (main grid) context menu action.
     *
     * @param data - The thumbnail content requesting to be moved.
     * @param fromPanel - Whether it was opened from the folder preview panel; the main grid
     * opens the picker in `add` mode instead, which has no Current Location to load.
     */
    protected onMoveFilesRequested(data: ThumbnailItem, fromPanel: boolean = false): void {
        this.moveFilesContentIds.set([data.id]);
        this.moveFilesMode.set(fromPanel ? 'move' : 'add');
        this.moveFilesFromAddTo.set(!fromPanel);
        this.showMoveFilesModal.set(true);
        this.loadAllFolders();
        if (fromPanel) this.loadMoveFilesCurrentFolders([data.id]);
        else this.loadAddFilesExistingCounts([data.id]);
    }

    /**
     * Dismisses the Move Files destination picker without moving anything.
     */
    protected onCancelMoveFiles(): void {
        this.showMoveFilesModal.set(false);
        this.moveFilesContentIds.set([]);
        this.moveFilesCurrentFolderNames.set([]);
    }

    /**
     * Loads the distinct folder names every queued content currently belongs to, for the
     * Move Files modal's "Current Location" tag and footer.
     *
     * @param contentIds - The contents about to be moved.
     */
    private loadMoveFilesCurrentFolders(contentIds: string[]): void {
        forkJoin(
            contentIds.map((contentId) => this.mediaLibraryService.getContentFolders(contentId)),
        )
            .pipe(
                withLoading(this.isLoadingMoveFilesLocation),
                catchError(() => of([] as ApiContentFolder[][])),
            )
            .subscribe((foldersByContent) => {
                const uniqueNames = new Map<string, string>();
                for (const folders of foldersByContent) {
                    for (const folder of folders) {
                        uniqueNames.set(folder.folderId, folder.folderName);
                    }
                }
                this.moveFilesCurrentFolderNames.set([...uniqueNames.values()]);
            });
    }

    /** Whether the Remove Files modal is visible */
    protected showRemoveFilesModal = signal<boolean>(false);

    /** Ids of the contents queued to be removed from a folder */
    protected removeFilesContentIds = signal<string[]>([]);

    /** Folders the queued content belongs to — the only ones it can be removed from */
    protected removeFilesFolders = signal<UiMediaFolder[]>([]);

    /** Whether {@link removeFilesFolders} is still loading */
    protected isLoadingRemoveFilesFolders = signal<boolean>(false);

    /** Name of the content queued for removal, shown in the confirmation */
    private removeFilesContentName = signal<string>('');

    /**
     * Folder whose panel opened the Remove Files modal — its "Current Location" tag. Empty
     * when the modal was opened from the main grid, where no tag is shown.
     */
    protected removeFilesCurrentLocation = signal<string[]>([]);

    /** Folder ids picked in the Remove Files modal, awaiting the confirmation step */
    private pendingRemoveFolderIds = signal<string[]>([]);

    /** Whether the Remove from Folder confirmation is visible */
    protected showRemoveConfirmModal = signal<boolean>(false);

    /** Whether the remove request is in flight; drives the Remove button's spinner */
    protected isRemovingFromFolder = signal<boolean>(false);

    /**
     * Whether the removal was started from the open folder's panel — the folder is already
     * known there, so the picker is skipped and the confirmation reads "from this folder".
     */
    private isRemoveFromPanel = signal<boolean>(false);

    /**
     * Remove from Folder confirmation message, naming the content and every folder picked.
     * Bound through the modal's `innerHTML`, so both are escaped.
     */
    protected removeConfirmMessage = computed<string>(() => {
        const contentName = `<b>${this.escapeHtml(this.removeFilesContentName())}</b>`;
        if (this.isRemoveFromPanel()) {
            return `Are you sure you want to remove ${contentName} from this folder?`;
        }

        const picked = new Set(this.pendingRemoveFolderIds());
        const folderNames = this.removeFilesFolders()
            .filter((folder) => picked.has(folder.folderId))
            .map((folder) => `<b>${this.escapeHtml(folder.name)}</b>`);
        const folderWord = folderNames.length === 1 ? 'folder' : 'folders';

        return `Are you sure you want to remove ${contentName} from the ${folderWord} ${folderNames.join(', ')}?`;
    });

    /**
     * Routes a folder content menu row's click to its handler.
     *
     * @remarks
     * `move` and `remove` aren't in the pantry's fixed output set (only `edit`/`delete`/
     * `copy`/`download` are), so the row template dispatches them here instead of a
     * `ThumbnailItemComponent` output — see {@link folderContentMenuItem}.
     *
     * @param action - The clicked row's action.
     * @param item - The content the menu belongs to.
     * @param fromPanel - Whether the menu belongs to the folder preview panel's grid.
     */
    protected onFolderContentMenuAction(
        action: FolderContentAction,
        item: ThumbnailItem,
        fromPanel: boolean = false,
    ): void {
        if (action.type === 'move') this.onMoveFilesRequested(item, fromPanel);
        else if (action.type === 'remove') this.onRemoveFromFolderRequested(item, fromPanel);
        else if (action.type === 'archive') this.onArchiveRequested(item);
        else if (action.type === 'restore') this.onRestoreContent(item);
    }

    /**
     * Opens the archive confirmation for a content, from its "Archive Content" menu row.
     *
     * @param item - The content to archive.
     */
    protected onArchiveRequested(item: ThumbnailItem): void {
        this.activeContentMenuId.set(null);
        this.archiveTarget.set(item);
        this.showArchiveConfirmationModal.set(true);
    }

    /** Dismisses the archive confirmation without archiving anything. */
    protected onCancelArchive(): void {
        this.showArchiveConfirmationModal.set(false);
        this.archiveTarget.set(null);
    }

    /**
     * Moves the confirmed content to Archives through `POST /api/media-library/:id/archive`,
     * then reloads the list so it leaves the library.
     */
    protected onArchiveContent(): void {
        const item = this.archiveTarget();
        if (!item) return;

        this.mediaLibraryService
            .archiveContent(item.id)
            .pipe(
                withLoading(this.isArchivingContent),
                catchError(() => {
                    this.toastService.error('Please try again.', 'Couldn’t archive content');
                    return EMPTY;
                }),
            )
            .subscribe(() => {
                this.onCancelArchive();
                this.toastService.destructive(
                    `“${item.name ?? 'Content'}” was moved to Archives`,
                    'Content archived',
                );
                this.refreshAfterDelete();
            });
    }

    /** Opens the bulk restore confirmation for the selected archived contents. */
    protected onBulkRestore(): void {
        if (!this.enableBulkRestore()) return;

        this.activeContentMenuId.set(null);
        this.showBulkRestoreModal.set(true);
    }

    /** Dismisses the bulk restore confirmation without restoring anything. */
    protected onCancelBulkRestore(): void {
        this.showBulkRestoreModal.set(false);
    }

    /**
     * Restores every selected archived content, one `POST /api/media-library/:id/restore` each.
     * The tiles show a processing state and a loading toast until every request settles, then
     * a success toast counts what came back (and an error toast what did not).
     */
    protected onConfirmBulkRestore(): void {
        const ids: string[] = [...this.selectedItemIds()];
        this.showBulkRestoreModal.set(false);

        this.runBulkContentAction(ids, (id) => this.mediaLibraryService.restoreContent(id), {
            loading: (count) => `Restoring ${count} ${count === 1 ? 'content' : 'contents'}…`,
            loadingTitle: 'Restoring content',
            success: (count) =>
                `${count} ${count === 1 ? 'content is' : 'contents are'} back in your library`,
            successTitle: 'Content restored',
            error: (count) =>
                `${count} ${count === 1 ? 'content' : 'contents'} could not be restored. Please try again.`,
            errorTitle: 'Couldn’t restore content',
        });
    }

    /**
     * Archives every selected content instead of deleting it, from the bulk delete
     * confirmation's "Archive instead" link: one `POST /api/media-library/:id/archive` each.
     */
    protected onArchiveSelectedInstead(): void {
        const ids: string[] = [...this.selectedItemIds()];
        this.onCancelDelete();

        this.runBulkContentAction(ids, (id) => this.mediaLibraryService.archiveContent(id), {
            loading: (count) => `Archiving ${count} ${count === 1 ? 'content' : 'contents'}…`,
            loadingTitle: 'Archiving content',
            success: (count) =>
                `${count} ${count === 1 ? 'content was' : 'contents were'} moved to Archives`,
            successTitle: 'Content archived',
            isDestructive: true,
            error: (count) =>
                `${count} ${count === 1 ? 'content' : 'contents'} could not be archived. Please try again.`,
            errorTitle: 'Couldn’t archive content',
        });
    }

    /**
     * Runs one request per content, with the tiles in a processing state and a loading toast
     * until every request settles, then a success toast for what worked and an error toast for
     * what did not. Clears the selection and reloads the list afterwards.
     *
     * @param ids - The contents to act on.
     * @param request - Builds the request for one content.
     * @param copy - The toast wording, given the number of contents it speaks about.
     */
    private runBulkContentAction(
        ids: string[],
        request: (id: string) => Observable<unknown>,
        copy: {
            loading: (count: number) => string;
            loadingTitle: string;
            success: (count: number) => string;
            successTitle: string;
            error: (count: number) => string;
            errorTitle: string;
            isDestructive?: boolean;
        },
    ): void {
        if (ids.length === 0) return;

        this.activeContentMenuId.set(null);
        this.processingContentIds.update((current) => new Set([...current, ...ids]));
        const loadingToastId: string = this.toastService.loading(
            copy.loading(ids.length),
            copy.loadingTitle,
        );

        forkJoin(
            ids.map((id) =>
                request(id).pipe(
                    map(() => true),
                    catchError(() => of(false)),
                ),
            ),
        )
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((results) => {
                this.toastService.dismiss(loadingToastId);
                this.processingContentIds.update((current) => {
                    const next = new Set(current);
                    ids.forEach((id) => next.delete(id));
                    return next;
                });

                const succeeded: number = results.filter(Boolean).length;
                const failed: number = results.length - succeeded;
                if (succeeded > 0 && copy.isDestructive)
                    this.toastService.destructive(copy.success(succeeded), copy.successTitle);
                else if (succeeded > 0)
                    this.toastService.success(copy.success(succeeded), copy.successTitle);
                if (failed > 0) this.toastService.error(copy.error(failed), copy.errorTitle);

                this.selectedItemIds.set(new Set<string>());
                this.refreshAfterDelete();
            });
    }

    /**
     * Restores an archived content through `POST /api/media-library/:id/restore`. The tile shows
     * a processing state and a loading toast until the request settles, then a success toast.
     *
     * @param item - The archived content to restore.
     */
    protected onRestoreContent(item: ThumbnailItem): void {
        if (this.processingContentIds().has(item.id)) return;

        this.activeContentMenuId.set(null);
        this.processingContentIds.update((ids) => new Set(ids).add(item.id));
        const name: string = item.name ?? 'Content';
        const loadingToastId: string = this.toastService.loading(
            `Restoring “${name}”…`,
            'Restoring content',
        );

        const settle = (): void => {
            this.toastService.dismiss(loadingToastId);
            this.processingContentIds.update((ids) => {
                const next = new Set(ids);
                next.delete(item.id);
                return next;
            });
        };

        this.mediaLibraryService
            .restoreContent(item.id)
            .pipe(
                catchError(() => {
                    settle();
                    this.toastService.error('Please try again.', 'Couldn’t restore content');
                    return EMPTY;
                }),
            )
            .subscribe(() => {
                settle();
                this.toastService.success(`“${name}” is back in your library`, 'Content restored');
                this.refreshAfterDelete();
            });
    }

    /**
     * Starts removing a content from a folder, from its "Remove from Folder" menu row. From
     * the open folder's panel it goes straight to the confirmation; from the main grid it
     * opens the Remove Files picker and loads the folders the content belongs to.
     *
     * @param data - The thumbnail content requesting removal.
     * @param fromPanel - Whether it was opened from the folder preview panel.
     */
    protected onRemoveFromFolderRequested(data: ThumbnailItem, fromPanel: boolean = false): void {
        const panelFolder = fromPanel ? this.selectedFolder() : null;

        this.removeFilesContentIds.set([data.id]);
        this.removeFilesContentName.set(data.name ?? '');
        this.isRemoveFromPanel.set(!!panelFolder);

        if (panelFolder) {
            this.removeFilesFolders.set([
                { folderId: panelFolder.folderId, name: panelFolder.name },
            ]);
            this.pendingRemoveFolderIds.set([panelFolder.folderId]);
            this.showRemoveConfirmModal.set(true);
            return;
        }

        this.removeFilesCurrentLocation.set([]);
        this.removeFilesFolders.set([]);
        this.showRemoveFilesModal.set(true);

        this.mediaLibraryService
            .getContentFolders(data.id)
            .pipe(
                withLoading(this.isLoadingRemoveFilesFolders),
                catchError(() => of([] as ApiContentFolder[])),
            )
            .subscribe((folders) =>
                this.removeFilesFolders.set(
                    folders.map((folder) => ({
                        folderId: folder.folderId,
                        name: folder.folderName,
                    })),
                ),
            );
    }

    /** Dismisses the Remove Files modal without removing anything. */
    protected onCancelRemoveFiles(): void {
        this.showRemoveFilesModal.set(false);
        this.showRemoveConfirmModal.set(false);
        this.removeFilesContentIds.set([]);
        this.removeFilesContentName.set('');
        this.removeFilesCurrentLocation.set([]);
        this.removeFilesFolders.set([]);
        this.pendingRemoveFolderIds.set([]);
        this.isRemoveFromPanel.set(false);
    }

    /**
     * Takes the folders picked in the Remove Files modal and asks for confirmation before
     * anything is removed. The picker stays open underneath so Cancel returns to it.
     *
     * @param folderIds - The folders chosen in the Remove Files modal.
     */
    protected onConfirmRemoveFiles(folderIds: string[]): void {
        if (folderIds.length === 0) return;
        this.pendingRemoveFolderIds.set(folderIds);
        this.showRemoveConfirmModal.set(true);
    }

    /**
     * Backs out of the Remove from Folder confirmation — returning to the picker when it was
     * opened from the main grid, or closing the flow outright when started from the panel.
     */
    protected onCancelRemoveConfirm(): void {
        if (this.isRemoveFromPanel()) {
            this.onCancelRemoveFiles();
            return;
        }
        this.showRemoveConfirmModal.set(false);
        this.pendingRemoveFolderIds.set([]);
    }

    /**
     * Removes the content from only the confirmed folders via
     * `POST /api/folders/:id/contents/bulk-delete` (one request per folder); it stays in the
     * main grid and in every folder that wasn't picked. A success toast confirms it.
     */
    protected onRemoveConfirmed(): void {
        const folderIds = this.pendingRemoveFolderIds();
        const contentIds = this.removeFilesContentIds();
        if (folderIds.length === 0 || contentIds.length === 0) return;

        const contentName = this.removeFilesContentName();
        const folderNames = this.removeFilesFolders()
            .filter((folder) => folderIds.includes(folder.folderId))
            .map((folder) => folder.name);

        forkJoin(
            folderIds.map((folderId) =>
                this.folderContentsService.bulkDelete(folderId, contentIds),
            ),
        )
            .pipe(
                withLoading(this.isRemovingFromFolder),
                catchError((error: unknown) => {
                    this.toastService.error('Please try again.', 'Couldn’t remove from folder');
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                const target =
                    folderNames.length === 1
                        ? `“${folderNames[0]}”`
                        : `${folderNames.length} folders`;
                this.toastService.success(
                    `${contentName || this.assetsLabel(contentIds.length)} was removed from ${target}`,
                    'Removed from folder',
                );

                this.applyRemovedFromFolders(folderIds, contentIds);
                this.onCancelRemoveFiles();
            });
    }

    /**
     * Reflects a finished removal locally: drops the contents from the open folder's panel
     * and lowers the affected folder tiles' counts, then re-reads the open folder in the
     * background so its Date Modified updates.
     *
     * @param folderIds - Folders the contents were removed from.
     * @param contentIds - The removed contents.
     */
    private applyRemovedFromFolders(folderIds: string[], contentIds: string[]): void {
        const removed = new Set(contentIds);
        const decrement = (count: number | undefined): number =>
            Math.max((count ?? 0) - contentIds.length, 0);

        this.folders.update((list) =>
            list.map((f) =>
                folderIds.includes(f.folderId)
                    ? { ...f, contentCount: decrement(f.contentCount) }
                    : f,
            ),
        );

        const openFolderId = this.selectedFolderId();
        if (!openFolderId || !folderIds.includes(openFolderId)) return;

        this.folderContentsRaw.update((list) => list.filter((c) => !removed.has(c.contentId)));
        this.folderContentsMeta.update((meta) => ({
            ...meta,
            totalCount: Math.max(meta.totalCount - contentIds.length, 0),
        }));
        this.selectedFolderDetail.update((f) =>
            f ? { ...f, contentCount: decrement(f.contentCount) } : f,
        );
        this.refreshFolderDetail(openFolderId);
    }

    /**
     * Closes the Move Files modal and opens the chosen folder in the preview panel.
     *
     * @param folderId - The folder drilled into when "VIEW FOLDER" was clicked.
     */
    protected onViewFolderFromMove(folderId: string): void {
        this.onCancelMoveFiles();
        if (this.selectedFolderId() !== folderId) this.onSelectFolder(folderId);
    }

    /**
     * Links every queued content into the chosen destination folder via
     * `POST /api/folders/:id/contents/bulk-assign` in one request — skipping any that are
     * already in that folder, so a content is never placed in the same folder twice.
     *
     * @param folderId - The destination folder chosen in the picker.
     *
     * @remarks
     * The picker already flags duplicates from its preview, but the destination is re-read
     * here so the skip holds even if that preview was stale. There is no unlink endpoint
     * yet, so a content already placed in another folder is only added to the new one —
     * it is not removed from its previous folder.
     */
    protected onConfirmMoveFiles(folderId: string): void {
        const contentIds = this.moveFilesContentIds();
        if (contentIds.length === 0) return;

        const folderName = this.allFolders().find((f) => f.folderId === folderId)?.name ?? 'folder';

        this.addContentsToFolder(folderId, contentIds)
            .pipe(
                withLoading(this.isMovingFiles),
                catchError(() => EMPTY),
            )
            .subscribe(({ added, skipped }) => {
                this.showMoveFilesToast(added, skipped, folderName);

                this.showMoveFilesModal.set(false);
                this.moveFilesContentIds.set([]);
                this.moveFilesCurrentFolderNames.set([]);
                this.selectedItemIds.set(new Set<string>());

                if (added > 0 && this.selectedFolderId() === folderId) {
                    this.loadFolderContents(folderId);
                    this.refreshFolderDetail(folderId);
                }
            });
    }

    /**
     * Confirms the Add Files picker ("Add To" on the main grid): adds the contents to every
     * checked folder, skipping any folder that already holds a given content.
     *
     * @param folderIds - Every folder checked in the picker.
     */
    protected onConfirmAddFiles(folderIds: string[]): void {
        const contentIds = this.moveFilesContentIds();
        if (contentIds.length === 0 || folderIds.length === 0) return;

        forkJoin(folderIds.map((folderId) => this.addContentsToFolder(folderId, contentIds)))
            .pipe(
                withLoading(this.isMovingFiles),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((results) => {
                const added = results.reduce((total, result) => total + result.added, 0);
                const skipped = results.reduce((total, result) => total + result.skipped, 0);
                this.showAddFilesToast(added, skipped, folderIds);

                this.showMoveFilesModal.set(false);
                this.moveFilesContentIds.set([]);
                this.selectedItemIds.set(new Set<string>());

                const openFolderId = this.selectedFolderId();
                if (added > 0 && openFolderId && folderIds.includes(openFolderId)) {
                    this.loadFolderContents(openFolderId);
                    this.refreshFolderDetail(openFolderId);
                }
            });
    }

    /**
     * Adds contents to a folder, re-reading it first so contents it already holds are
     * skipped rather than placed twice.
     *
     * @param folderId - The destination folder.
     * @param contentIds - The contents to add.
     * @returns How many were added and how many were skipped as already there.
     */
    private addContentsToFolder(
        folderId: string,
        contentIds: string[],
    ): Observable<{ added: number; skipped: number }> {
        return this.folderContentsService.getByFolder(folderId).pipe(
            switchMap((existing) => {
                const existingIds = new Set(existing.map((content) => content.contentId));
                const toAdd = contentIds.filter((id) => !existingIds.has(id));
                const skipped = contentIds.length - toAdd.length;

                if (toAdd.length === 0) return of({ added: 0, skipped });

                return this.folderContentsService
                    .bulkAssign(folderId, toAdd)
                    .pipe(map(() => ({ added: toAdd.length, skipped })));
            }),
        );
    }

    /**
     * Reports a finished Add Files: how many placements were made across the checked
     * folders and how many were skipped as already there.
     *
     * @param added - Content placements made, summed over every folder.
     * @param skipped - Placements skipped because that folder already had the content.
     * @param folderIds - Every folder checked in the picker.
     */
    private showAddFilesToast(added: number, skipped: number, folderIds: string[]): void {
        const target =
            folderIds.length === 1
                ? `“${this.allFolders().find((f) => f.folderId === folderIds[0])?.name ?? 'folder'}”`
                : `${folderIds.length} folders`;

        if (added === 0) {
            this.toastService.warning(`Already in ${target} — nothing added`);
            return;
        }

        const skippedNote = skipped > 0 ? ` (${skipped} already there, skipped)` : '';
        this.toastService.success(
            `Added to ${target}${skippedNote}`,
            `${this.assetsLabel(added)} added`,
        );
    }

    /**
     * Reports a finished move: how many were added and how many were already there.
     *
     * @param added - Contents newly placed in the folder.
     * @param skipped - Contents skipped because the folder already had them.
     * @param folderName - The destination folder's name.
     */
    private showMoveFilesToast(added: number, skipped: number, folderName: string): void {
        if (added === 0) {
            this.toastService.warning(
                `${this.assetsLabel(skipped)} already in “${folderName}” — nothing moved`,
            );
            return;
        }

        const skippedNote = skipped > 0 ? ` (${skipped} already there, skipped)` : '';
        this.toastService.success(
            `Moved to “${folderName}”${skippedNote}`,
            `${this.assetsLabel(added)} moved`,
        );
    }

    /**
     * Formats an asset count for toast titles.
     *
     * @param count - Number of assets.
     * @returns `"1 asset"` or `"N assets"`.
     */
    private assetsLabel(count: number): string {
        return `${count} ${count === 1 ? 'asset' : 'assets'}`;
    }

    /**
     * Marks a main-grid thumbnail as the payload of an HTML5 drag, so it can be dropped onto
     * the folder preview panel or straight onto a folder tile. Dealer view only — mirrors the
     * "Add content" tile's gating. Grabbing a card that's part of a multi-selection drags the
     * whole selection. Also looks up the folders the dragged contents already belong to, so
     * those tiles can flag them while the drag is in progress.
     *
     * @param event - The native dragstart event.
     * @param item - The content being dragged.
     */
    protected onGridItemDragStart(event: DragEvent, item: UiThumbnailContent): void {
        if (!this.canAccessFolders()) return;

        const selected = this.selectedItemIds();
        const contentIds =
            selected.size > 1 && selected.has(item.contentId)
                ? this.contents()
                      .map((content) => content.contentId)
                      .filter((id) => selected.has(id))
                : [item.contentId];

        // Firefox won't start a drag without data; the ids themselves are read from the signal.
        event.dataTransfer?.setData('text/plain', contentIds.join(','));
        if (event.dataTransfer) {
            event.dataTransfer.effectAllowed = 'move';
            if (contentIds.length > 1) this.setMultiDragImage(event, contentIds);
        }

        this.draggingContentIds.set(contentIds);
        this.dragContentFolderCounts.set(new Map<string, number>());
        this.dragFoldersSub?.unsubscribe();
        this.dragFoldersSub = forkJoin(
            contentIds.map((contentId) => this.mediaLibraryService.getContentFolders(contentId)),
        )
            .pipe(
                catchError(() => of([] as ApiContentFolder[][])),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((foldersByContent) => {
                const counts = new Map<string, number>();
                for (const folders of foldersByContent) {
                    for (const folder of folders) {
                        counts.set(folder.folderId, (counts.get(folder.folderId) ?? 0) + 1);
                    }
                }
                this.dragContentFolderCounts.set(counts);
            });
    }

    /**
     * Swaps the browser's single-card drag ghost for a row of mini selected cards (thumbnail,
     * red check, name) when a multi-selection is dragged — up to
     * {@link DRAG_GHOST_MAX_CARDS}, then a "+N" tile.
     *
     * @param event - The dragstart event.
     * @param contentIds - The dragged contents, in grid order.
     *
     * @remarks
     * The browser's own drag image is replaced by an invisible one, and the ghost is a real
     * fixed element that follows the cursor on `dragover` instead — Chrome renders a
     * `setDragImage` snapshot translucent and fades wide ones out, which washed the cards out.
     * Built with `createElement` / `textContent`, never `innerHTML`, since content names are
     * user-provided. Torn down in {@link onGridItemDragEnd}.
     */
    private setMultiDragImage(event: DragEvent, contentIds: string[]): void {
        if (!this.isBrowser || !event.dataTransfer) return;

        const byId = new Map(this.contents().map((content) => [content.contentId, content]));
        const ghost = document.createElement('div');
        ghost.className = 'media-library-drag-ghost';

        for (const contentId of contentIds.slice(0, DRAG_GHOST_MAX_CARDS)) {
            const content = byId.get(contentId);

            const card = document.createElement('div');
            card.className = 'media-library-drag-ghost__card';

            const thumb = document.createElement('div');
            thumb.className = 'media-library-drag-ghost__thumb';
            const src = content?.thumbnail ?? content?.src;
            if (src) {
                const img = document.createElement('img');
                img.src = src;
                img.alt = '';
                thumb.appendChild(img);
            }
            const check = document.createElement('span');
            check.className = 'media-library-drag-ghost__check';
            thumb.appendChild(check);

            const name = document.createElement('span');
            name.className = 'media-library-drag-ghost__name';
            name.textContent = content?.name ?? '';

            card.append(thumb, name);
            ghost.appendChild(card);
        }

        const hiddenCount = contentIds.length - DRAG_GHOST_MAX_CARDS;
        if (hiddenCount > 0) {
            const more = document.createElement('div');
            more.className = 'media-library-drag-ghost__more';
            more.textContent = `+${hiddenCount}`;
            ghost.appendChild(more);
        }

        // Invisible 1px stand-in for the browser's own (translucent) drag image.
        const blank = document.createElement('div');
        blank.className = 'media-library-drag-blank';
        document.body.appendChild(blank);
        event.dataTransfer.setDragImage(blank, 0, 0);
        setTimeout(() => blank.remove());

        const moveTo = (x: number, y: number): void => {
            ghost.style.transform = `translate(${x + DRAG_GHOST_OFFSET_PX}px, ${y + DRAG_GHOST_OFFSET_PX}px)`;
        };
        // `drag` reports 0,0 in Firefox — `dragover` on the document carries real coordinates.
        const onDragOver = (e: DragEvent): void => moveTo(e.clientX, e.clientY);

        moveTo(event.clientX, event.clientY);
        document.body.appendChild(ghost);
        document.addEventListener('dragover', onDragOver);

        this.teardownDragGhost?.();
        this.teardownDragGhost = () => {
            document.removeEventListener('dragover', onDragOver);
            ghost.remove();
        };
    }

    /**
     * Clears every drag-only state once a main-grid drag finishes — dropped or cancelled.
     */
    protected onGridItemDragEnd(): void {
        this.teardownDragGhost?.();
        this.teardownDragGhost = null;
        this.dragFoldersSub?.unsubscribe();
        this.dragFoldersSub = null;
        this.draggingContentIds.set([]);
        this.dragContentFolderCounts.set(new Map<string, number>());
        this.dragOverFolderId.set(null);
    }

    /**
     * How many of the dragged contents a folder tile already holds, for its badge.
     *
     * @param folderId - The folder tile to check.
     * @returns The count while dragging, or 0 outside a drag / when it holds none.
     */
    protected draggedContentCountInFolder(folderId: string): number {
        if (this.draggingContentIds().length === 0) return 0;
        return this.dragContentFolderCounts().get(folderId) ?? 0;
    }

    /**
     * Routes a host-level `dragover` to the folder tile or folder preview panel under the cursor.
     *
     * @param event - The native dragover event.
     */
    private onDelegatedDragOver = (event: DragEvent): void => {
        const target = event.target as Element | null;
        const folderTile = target?.closest<HTMLElement>('[data-folder-id]');
        const folderId = folderTile?.dataset['folderId'];

        if (folderId) {
            this.onFolderDragOver(event, folderId);
            return;
        }
        if (target?.closest('.media-library__folder-preview')) this.onFolderPanelDragOver(event);
    };

    /**
     * Lets a folder tile accept a dropped content and outlines it as the drop target.
     *
     * @param event - The native dragover event.
     * @param folderId - The folder tile being dragged over.
     */
    protected onFolderDragOver(event: DragEvent, folderId: string): void {
        if (!this.isDealerView() || this.draggingContentIds().length === 0) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
        this.dragOverFolderId.set(folderId);
    }

    /**
     * Clears a folder tile's drop-target outline once the drag leaves it.
     *
     * @param event - The native dragleave event.
     * @param folderId - The folder tile being left.
     */
    protected onFolderDragLeave(event: DragEvent, folderId: string): void {
        const target = event.currentTarget as HTMLElement | null;
        // dragleave also fires when moving onto the tile's own children; ignore those
        if (target?.contains(event.relatedTarget as Node | null)) return;
        if (this.dragOverFolderId() === folderId) this.dragOverFolderId.set(null);
    }

    /**
     * Adds a content dropped onto a folder tile to that folder, without opening it. A content
     * the folder already holds is not added twice — the open folder's panel treats it as a
     * replacement (same as dropping on the panel), a closed folder just reports it.
     *
     * @param event - The native drop event.
     * @param folder - The folder tile it was dropped on.
     */
    protected onFolderDrop(event: DragEvent, folder: UiMediaFolder): void {
        event.preventDefault();
        this.dragOverFolderId.set(null);

        const contentIds = this.draggingContentIds();
        if (!this.isDealerView() || contentIds.length === 0) return;

        if (contentIds.length > 1) {
            this.addDraggedContentsToFolder(contentIds, folder);
            return;
        }

        const contentId = contentIds[0];
        const draggedItem = this.contents().find((c) => c.contentId === contentId);
        if (!draggedItem) return;

        const isOpenFolder = this.selectedFolderId() === folder.folderId;
        const isDuplicate =
            this.dragContentFolderCounts().has(folder.folderId) ||
            (isOpenFolder && this.folderContentsRaw().some((c) => c.contentId === contentId));

        if (isDuplicate) {
            this.reportDuplicateDrop(draggedItem, folder);
            return;
        }

        this.moveDraggedContentIntoFolder(draggedItem, folder);
    }

    /**
     * Handles a drop onto a folder that already holds the content: the open folder's panel
     * gets the replace/undo flow, any other folder a warning toast.
     *
     * @param item - The dropped content.
     * @param folder - The folder it was dropped on.
     */
    private reportDuplicateDrop(item: UiThumbnailContent, folder: UiMediaFolder): void {
        if (this.selectedFolderId() === folder.folderId) {
            this.replaceDuplicateInFolder(item, folder);
            return;
        }
        this.showMoveFilesToast(0, 1, folder.name);
    }

    /**
     * Allows the folder preview panel to accept a drop and toggles its drag-over styling.
     *
     * @param event - The native dragover event.
     */
    protected onFolderPanelDragOver(event: DragEvent): void {
        if (!this.isDealerView() || !this.selectedFolder()) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
        this.isFolderPanelDragOver.set(true);
    }

    /**
     * Clears the folder preview panel's drag-over styling.
     */
    protected onFolderPanelDragLeave(): void {
        this.isFolderPanelDragOver.set(false);
    }

    /**
     * Handles a content dropped onto the folder preview panel: links it into the open folder,
     * or — if it's already there — replaces it with an undo toast.
     *
     * @param event - The native drop event.
     */
    protected onFolderPanelDrop(event: DragEvent): void {
        event.preventDefault();
        this.isFolderPanelDragOver.set(false);

        const folder = this.selectedFolder();
        const contentIds = this.draggingContentIds();
        if (!this.isDealerView() || !folder || contentIds.length === 0) return;

        if (contentIds.length > 1) {
            this.addDraggedContentsToFolder(contentIds, folder);
            return;
        }

        const contentId = contentIds[0];
        const draggedItem = this.contents().find((c) => c.contentId === contentId);
        if (!draggedItem) return;

        const isDuplicate = this.folderContentsRaw().some((c) => c.contentId === contentId);
        if (isDuplicate) {
            this.replaceDuplicateInFolder(draggedItem, folder);
            return;
        }

        this.moveDraggedContentIntoFolder(draggedItem, folder);
    }

    /**
     * Replaces a dropped content the open folder already holds, with an "undo" window.
     *
     * @param item - The dropped content.
     * @param folder - The open folder it was dropped on.
     *
     * @remarks
     * The link already exists, so no request is sent — the API answers a duplicate link
     * with `409 Conflict`. The grid moves the content to the front, and the
     * "Replacement undone" toast follows once the duplicate toast's
     * {@link DUPLICATE_REPLACE_UNDO_MS} runs out. Undo inside that window restores the
     * previous order and shows the same toast immediately.
     */
    private replaceDuplicateInFolder(item: UiThumbnailContent, folder: UiMediaFolder): void {
        const previous = this.folderContentsRaw();
        this.folderContentsRaw.set([
            item,
            ...previous.filter((c) => c.contentId !== item.contentId),
        ]);

        const showUndoneToast = (): void => {
            this.toastService.success('Original files were kept', 'Replacement undone.');
        };
        const undoneTimer = setTimeout(showUndoneToast, DUPLICATE_REPLACE_UNDO_MS);

        this.toastService.show({
            severity: 'error',
            title: '1 duplicate file was found.',
            message: 'Existing files were replaced with the new versions',
            durationMs: DUPLICATE_REPLACE_UNDO_MS,
            action: {
                label: 'undo',
                handler: () => {
                    clearTimeout(undoneTimer);
                    if (this.selectedFolderId() === folder.folderId) {
                        this.folderContentsRaw.set(previous);
                    }
                    showUndoneToast();
                },
            },
        });
    }

    /**
     * Links a dragged content into a folder via `POST /api/folders/:id/contents/bulk-assign` and bumps that
     * folder tile's count. When the folder is open in the preview panel, the content is also
     * placed second in its grid — immediately next to the "+" tile. The content stays in the
     * main Media Contents grid; a folder is a placement, not a move out of the library.
     *
     * @param item - The content being moved.
     * @param folder - The destination folder — dropped on the panel or on its tile.
     *
     * @remarks
     * The local duplicate checks only see what's loaded, so they can miss a content that is
     * already in the folder. The API answers that case with `409 Conflict`, which is routed
     * to {@link reportDuplicateDrop} instead.
     */
    private moveDraggedContentIntoFolder(item: UiThumbnailContent, folder: UiMediaFolder): void {
        const folderId = folder.folderId;

        this.folderContentsService
            .bulkAssign(folderId, [item.contentId])
            .pipe(
                catchError((error: unknown) => {
                    if (
                        error instanceof HttpErrorResponse &&
                        error.status === HttpStatusCode.Conflict
                    ) {
                        this.reportDuplicateDrop(item, folder);
                        return EMPTY;
                    }
                    return EMPTY;
                }),
            )
            .subscribe(() => {
                this.toastService.success(
                    `Moved to “${folder.name}”`,
                    `${this.assetsLabel(1)} moved`,
                );

                if (this.selectedFolderId() === folderId) {
                    this.folderContentsRaw.update((list) => [
                        item,
                        ...list.filter((c) => c.contentId !== item.contentId),
                    ]);
                    this.folderContentsMeta.update((meta) => ({
                        ...meta,
                        totalCount: meta.totalCount + 1,
                    }));
                }

                this.folders.update((list) =>
                    list.map((f) =>
                        f.folderId === folderId
                            ? { ...f, contentCount: (f.contentCount ?? 0) + 1 }
                            : f,
                    ),
                );
                if (this.selectedFolderDetail()?.folderId === folderId) {
                    this.selectedFolderDetail.update((f) =>
                        f ? { ...f, contentCount: (f.contentCount ?? 0) + 1 } : f,
                    );
                }
                if (this.selectedFolderId() === folderId) this.refreshFolderDetail(folderId);
            });
    }

    /**
     * Adds a dragged multi-selection to a folder — dropped on its tile or its open panel.
     * Contents the folder already holds are skipped (no replace/undo flow for a batch), and
     * the selection is cleared afterwards, same as Bulk Move.
     *
     * @param contentIds - The dragged contents.
     * @param folder - The destination folder.
     */
    private addDraggedContentsToFolder(contentIds: string[], folder: UiMediaFolder): void {
        const folderId = folder.folderId;

        this.addContentsToFolder(folderId, contentIds)
            .pipe(
                withLoading(this.isMovingFiles),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(({ added, skipped }) => {
                this.showMoveFilesToast(added, skipped, folder.name);
                this.selectedItemIds.set(new Set<string>());
                if (added === 0) return;

                this.folders.update((list) =>
                    list.map((f) =>
                        f.folderId === folderId
                            ? { ...f, contentCount: (f.contentCount ?? 0) + added }
                            : f,
                    ),
                );
                if (this.selectedFolderId() === folderId) {
                    this.loadFolderContents(folderId);
                    this.refreshFolderDetail(folderId);
                }
            });
    }

    /** ======================= End of filtering ===================== */

    /**
     * Toggles the content filler filter state.
     *
     * @param checked - Whether the content filler filter is active
     */
    protected onSetContentToFilter(checked: boolean): void {
        this.isContentFiller.set(checked);
    }

    /**
     * Sets the current view layout and persists the preference to localStorage.
     *
     * @param viewType - The view layout to apply, either `'grid'` or `'list'`
     */
    protected onSetViewType(viewType: ViewType): void {
        this.currentViewType.set(viewType);

        if (isPlatformBrowser(this.platformId))
            localStorage.setItem('media-library-view-preference', viewType);
    }

    /**
     * Forwards a table cell click to {@link onItemClicked} with the clicked row's data.
     * Opens the media details page on a new tab
     *
     * @param event - The cell click event containing the field name and row data
     */
    protected onCellClick(event: { field: string; row: UiThumbnailContent }): void {
        this.onItemClicked(event.row);
    }

    /**
     * Handles the click event for table actions via event delegation
     * @param action The action to perform
     * @param row The row data
     */
    protected onTableAction(action: string, row: UiThumbnailContent): void {
        switch (action.toLowerCase()) {
            case 'edit':
                this.selectedItem.set(row);
                this.editFileName.set(row.fileName);
                this.originalContentName.set(row.fileName);
                this.isContentFiller.set(!!row.isProtected);
                this.isDuplicateContentName.set(false);
                this.isCheckingContentName.set(false);
                this.showEditContentModal.set(true);
                break;
            case 'viewdetails':
                this.onItemClicked(row);
                break;
            case 'delete':
                this.onDeleteRequested(row);
                break;
            case 'download':
                this.onDownloadContent(row);
                break;
            case 'copy':
                this.onCopyContentUrl(row);
                break;
        }
    }

    /**
     * Handles editing content
     */
    protected onContextMenuClick(data: ThumbnailItem): void {
        const isContent = this.isUiThumbnailContent(data);
        const currentName = isContent ? data.title : data.name;

        this.selectedItem.set(data);
        this.editFileName.set(currentName);
        this.originalContentName.set(currentName);
        this.isContentFiller.set(isContent && data.isProtected);
        this.isDuplicateContentName.set(false);
        this.isCheckingContentName.set(false);
        this.showEditContentModal.set(true);
    }

    /**
     * Narrows a pantry thumbnail item to the media-library content it was mapped from.
     *
     * @param item - The item emitted by `ntv-thumbnail-item`.
     * @returns Whether the item carries the API content fields (`contentId`, `title`, …).
     */
    private isUiThumbnailContent(item: ThumbnailItem): item is UiThumbnailContent {
        return 'contentId' in item;
    }

    /**
     * Updates the search query used to filter media library content.
     * Resets pagination back to page 1 so results are replaced.
     *
     * @param query - The search string to filter by
     */
    protected onSearchContent(query: string): void {
        if (query.trim() === this.searchKey().trim()) return;
        this.queryParams.update((params) => ({ ...params, page: 1 }));
        this.searchKey.set(query);
    }

    /**
     * Triggers the bulk delete flow for all currently selected media items.
     * Opens a confirmation modal and initiates deletion for each selected ID.
     * Sets the deleteType to be of type `DeleteType.BULK`
     *
     * Invoked dynamically via {@link stringToFnCall} using the action name
     * defined in {@link MEDIA_LIBRARY_BUTTONS}.
     */
    protected onBulkDelete(): void {
        if (!this.enableBulkDelete()) return;

        const contentIds = [...this.selectedItemIds()];

        const focusedIds = this.focusedFolderIds();
        if (contentIds.length === 0 && focusedIds.size >= 2) {
            const targets = this.folders().filter((folder) => focusedIds.has(folder.folderId));
            if (targets.length === 0) return;
            this.foldersPendingDelete.set(targets);
            this.folderBeingEdited.set(targets[0]);
            this.showDeleteFolderModal.set(true);
            return;
        }

        this.showDeleteConfirmationModal.set(true);
        this.deleteType.set(DeleteType.BULK);
        this.deleteTargetFolders.set([]);
        this.loadDeleteTargetPlaylists(contentIds, DeleteType.BULK);
        if (contentIds.length === 0 || !this.canAccessFolders()) return;

        forkJoin(
            contentIds.map((contentId) => this.mediaLibraryService.getContentFolders(contentId)),
        )
            .pipe(
                catchError(() => of([] as ApiContentFolder[][])),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((foldersByContent) => {
                // The modal may have been closed (or swapped to a single delete) meanwhile.
                if (!this.showDeleteConfirmationModal() || this.deleteType() !== DeleteType.BULK)
                    return;

                const unique = new Map<string, ApiContentFolder>();
                for (const folder of foldersByContent.flat()) unique.set(folder.folderId, folder);
                this.deleteTargetFolders.set([...unique.values()]);
            });
    }

    /**
     * The distinct folders the content(s) targeted by the delete belong to, fetched when
     * the confirmation opens. Empty while the fetch is still in flight.
     */
    protected deleteTargetFolders = signal<ApiContentFolder[]>([]);

    /**
     * The distinct names of the playlists the content(s) targeted by the delete sit in,
     * fetched when the confirmation opens. Empty while the fetch is still in flight.
     */
    protected deleteTargetPlaylists = signal<string[]>([]);

    /**
     * Loads the playlists the content(s) about to be deleted sit in.
     *
     * @param contentIds - Ids of the contents the delete targets.
     * @param type - Which delete opened the confirmation, to drop a reply that arrives after it
     * was closed or swapped for the other kind.
     */
    private loadDeleteTargetPlaylists(contentIds: string[], type: DeleteType): void {
        this.deleteTargetPlaylists.set([]);
        if (contentIds.length === 0) return;

        forkJoin(
            contentIds.map((contentId) =>
                this.mediaLibraryService
                    .getContentPlaylists(contentId, { limit: DELETE_PLAYLIST_LOOKUP_LIMIT })
                    .pipe(catchError(() => of(null))),
            ),
        )
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((results) => {
                if (!this.showDeleteConfirmationModal() || this.deleteType() !== type) return;

                const names = new Set<string>();
                for (const result of results)
                    for (const playlist of result?.data ?? []) names.add(playlist.playlistName);
                this.deleteTargetPlaylists.set([...names]);
            });
    }

    /** Delete confirmation title — Figma's "Delete Selected Media" for a bulk delete */
    protected deleteTitle = computed<string>(() => {
        if (this.deleteType() === DeleteType.BULK) return 'Delete Selected Media';
        return this.isArchivedView() ? 'Permanently Delete Media?' : 'Delete Media?';
    });

    /**
     * Label of the "archive instead" link in the bulk delete confirmation — empty (no link) for a
     * single delete and in Archives, where the contents are already archived.
     */
    protected archiveInsteadLabel = computed<string>(() =>
        this.deleteType() === DeleteType.BULK && !this.isArchivedView() ? 'Archive instead' : '',
    );

    /** Archive confirmation message, naming the content about to be archived. */
    protected archiveMessage = computed<string>(() => {
        const name = this.archiveTarget()?.name;
        const subject = name ? `<b>${this.escapeHtml(name)}</b>` : 'this content';
        return `Are you sure you want to archive ${subject}?`;
    });

    /** Empty-state title of the Media Contents grid. */
    protected emptyContentsTitle = computed<string>(() =>
        this.isArchivedView() ? 'No Archived Content' : 'No Records Found',
    );

    /**
     * Delete confirmation message — the file name for a single delete, the selected count
     * for a bulk one. Escaped since the modal binds it through `innerHTML`.
     */
    protected deleteMessage = computed<string>(() => {
        if (this.deleteType() === DeleteType.BULK) {
            const count = this.selectedItemIds().size;
            const noun = count === 1 ? 'media content' : 'media contents';
            return `Are you sure you want to delete the selected <b>${count}</b> ${noun}?`;
        }

        const name = this.selectedItem()?.name;
        return name
            ? `Are you sure you want to delete <b>${this.escapeHtml(name)}</b>?`
            : 'Are you sure you want to delete this item?';
    });

    /**
     * Extra warning shown in the delete confirmation when the content(s) belong to one or
     * more folders — `null` when they belong to none.
     *
     * @remarks
     * Bound through the modal's `innerHTML` disclaimer, so folder names are escaped. When
     * names are cut off, "+N more" carries a hover tooltip listing every folder.
     */
    protected deleteFolderWarning = computed<string | null>(() => {
        const folders = this.deleteTargetFolders();
        if (folders.length === 0) return null;

        const list = this.formatDeleteNameList(folders.map((folder) => folder.folderName));
        const folderWord = folders.length === 1 ? 'folder' : 'folders';
        const subject =
            this.deleteType() === DeleteType.BULK ? 'These files are in' : 'This file is in';

        return `${subject} <b>${folders.length} ${folderWord}</b> (${list}). Deleting it will remove it from all of them.`;
    });

    /**
     * Extra warning shown in the delete confirmation when the content(s) sit in one or more
     * playlists — `null` when they sit in none.
     *
     * @remarks
     * Built like {@link deleteFolderWarning}: names are escaped and "+N more" carries a hover
     * tooltip listing every playlist.
     */
    protected deletePlaylistWarning = computed<string | null>(() => {
        const playlists = this.deleteTargetPlaylists();
        if (playlists.length === 0) return null;

        const list = this.formatDeleteNameList(playlists);
        const playlistWord = playlists.length === 1 ? 'playlist' : 'playlists';
        const isBulk = this.deleteType() === DeleteType.BULK;
        const subject = isBulk ? 'These files are in' : 'This file is in';
        const pronoun = isBulk ? 'them' : 'it';

        return `${subject} <b>${playlists.length} ${playlistWord}</b> (${list}). Deleting ${pronoun} will remove ${pronoun} from all of them.`;
    });

    /**
     * The warning the delete confirmation leads with: the playlists the content sits in,
     * falling back to its folders only when it sits in no playlist.
     */
    protected deleteImpactWarning = computed<string | null>(
        () => this.deletePlaylistWarning() ?? this.deleteFolderWarning(),
    );

    /**
     * Joins names for a delete warning: the first three, then a "+N more" tooltip listing all.
     *
     * @param rawNames - Unescaped names.
     * @returns HTML safe to bind through the modal's `innerHTML`.
     */
    private formatDeleteNameList(rawNames: string[]): string {
        const names = rawNames.map((name) => this.escapeHtml(name));
        const visible = names.slice(0, 3);
        const hiddenCount = names.length - visible.length;
        const tooltip =
            `<span class="confirmation-modal__tooltip">+${hiddenCount} more` +
            `<span class="confirmation-modal__tooltip-panel">${names.join('\n')}</span></span>`;
        return hiddenCount > 0 ? `${visible.join(', ')} ${tooltip}` : visible.join(', ');
    }

    /**
     * Escapes a value for safe interpolation into an `innerHTML` string.
     *
     * @param value - Raw text.
     * @returns The text with HTML special characters escaped.
     */
    private escapeHtml(value: string): string {
        return value
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    /**
     * Invoked when a delete action is requested.
     * Triggers the pre-delete confirmation modal before proceeding with deletion.
     *
     * @param data - The item or context to be deleted
     */
    protected onDeleteRequested(data: ThumbnailItem): void {
        this.selectedItem.set(data);
        this.showDeleteConfirmationModal.set(true);
        this.deleteType.set(DeleteType.SINGLE);
        this.deleteTargetFolders.set([]);
        this.loadDeleteTargetPlaylists([data.id], DeleteType.SINGLE);
        if (!this.canAccessFolders()) return;

        this.mediaLibraryService
            .getContentFolders(data.id)
            .pipe(catchError(() => of([])))
            .subscribe((folders) => this.deleteTargetFolders.set(folders));
    }

    /**
     * Handles cancellation of a pending delete action.
     * Closes the confirmation modal and clears the currently selected item.
     */
    protected onCancelDelete(): void {
        this.showDeleteConfirmationModal.set(false);
        this.selectedItem.set(null);
        this.deleteTargetFolders.set([]);
        this.deleteTargetPlaylists.set([]);
    }

    /**
     * Confirms and executes deletion based on the current {@link deleteType}.
     *
     * - **Bulk**: Resolves target IDs from {@link selectedItemIds} and no-ops if empty.
     * - **Single**: Resolves the target ID from {@link selectedItem} and no-ops if absent.
     *
     * Bulk goes through {@link deleteContentsById} (the bulk-delete endpoint), single through
     * {@link deleteContentById} (`DELETE /api/media-library/:id`). Both close the confirmation
     * modal and clear the selection state on success.
     */
    protected onDeleteContent(): void {
        if (this.deleteType() === DeleteType.BULK) {
            const selectedItems = Array.from(this.selectedItemIds());
            if (selectedItems.length === 0) return;
            this.deleteContentsById(selectedItems);
            return;
        }
        const item = this.selectedItem();
        if (!item) return;

        this.deleteContentById(item.id);
    }

    /**
     * Invoked on successful deletion
     *
     * @remarks
     * The following happens after successful deletion:
     * - The delete confirmation modal is closed
     * - The currently selected item is cleared
     * - A red toast confirms the delete — no success modal, for a single or a bulk delete
     * - The contents are reloaded
     * - The contents stats are reloaded
     * - The open folder preview panel is reloaded
     * - The selectedIds are cleared if there are any
     */
    protected onDeleteSuccess(): void {
        const message: string =
            this.deleteType() === DeleteType.BULK
                ? this.bulkDeletedMessage(this.selectedItemIds().size)
                : `“${this.selectedItem()?.name ?? 'Content'}” was deleted`;

        this.showDeleteConfirmationModal.set(false);
        this.selectedItem.set(null);
        this.selectedItemIds.set(new Set<string>());
        this.toastService.destructive(message, 'Content deleted');
        this.refreshAfterDelete();
    }

    /**
     * Toast wording for a bulk delete.
     *
     * @param count - How many contents were deleted.
     * @returns The message naming the count.
     */
    private bulkDeletedMessage(count: number): string {
        return `${count} media ${count === 1 ? 'content was' : 'contents were'} deleted`;
    }

    /**
     * Reloads the Media Contents list with the search, filters and view (library or Archives)
     * currently applied, so its count stays true to what the user is looking at.
     */
    private reloadContents(): void {
        const trimmedSearch = this.searchKey().trim();

        this.getAllContents({
            filters: {
                ...(trimmedSearch ? { fileName: { _ilike: `${trimmedSearch}` } } : {}),
                ...this.filterParams(),
            },
            ...this.queryParams(),
        });
    }

    /**
     * Reloads everything a delete invalidates: the content grid, its stats, and the
     * folder preview panel's contents when a folder is open.
     */
    private refreshAfterDelete(): void {
        this.reloadContents();
        this.getContentsStats();

        // A delete also takes the content out of every folder, so their counts change too.
        if (this.canAccessFolders()) this.loadFolders();

        const folderId = this.selectedFolderId();
        if (folderId) {
            this.loadFolderContents(folderId);
            this.loadFolderDetail(folderId);
        }
    }

    /** ==================== Uploader Utilities ===================== */

    /**
     * Starts the advertiser details scrape for an uploaded file when an advertiser was picked.
     *
     * @param contentId - Id of the saved file.
     */
    private startScrape(contentId: string | undefined): void {
        const advertiser = this.uploadContentFor().selectedAdvertiser[0];
        if (!(this.isDealerView() || this.isAdminView()) || !contentId || !advertiser) return;
        this.scrape.start([contentId], { id: advertiser.value, name: advertiser.label });
    }

    /**
     * Handles the "Upload Media" toolbar action.
     *
     * @remarks
     * Admins first pick the dealer, host, and advertiser the content is assigned to,
     * then {@link onProceedToUpload} or {@link onSkipDealerSelection} opens the
     * uploader. A dealer-scoped session already implies that context, so it goes
     * straight to the uploader.
     */
    protected onUploadMedia(): void {
        if (this.isAdminView() || this.isDealerView()) {
            this.pendingUploadFolderId.set(null);
            this.showDealerSelectionModal.set(true);
            return;
        }

        this.showUploader.set(true);
    }

    /**
     * Clears the selected dealer, host, advertiser and Assign To choice of the upload context
     */
    private resetDealerSelection(): void {
        this.uploadContentFor.update((prev) => {
            return {
                ...prev,
                selectedAdvertiser: [],
                selectedDealer: this.ownDealer,
                selectedHost: [],
                assignTo: '',
            };
        });
    }

    /**
     * Takes the Assign To chip picked in the Upload Content pop-up.
     *
     * @param assignTo - Host, Advertiser, Others, or empty when the dealer changed.
     */
    protected onAssignToChange(assignTo: UploadAssignTo | ''): void {
        this.uploadContentFor.update((prev) => ({ ...prev, assignTo }));
    }

    /**
     * Whether the Upload Content pop-up is complete: a dealer, a chip, and the chip's own pick.
     *
     * @returns Whether Done can be clicked.
     */
    protected isAssignComplete(): boolean {
        const upload = this.uploadContentFor();
        if (!upload.selectedDealer.length) return false;
        if (upload.assignTo === 'others') return true;
        if (upload.assignTo === 'host') return upload.selectedHost.length > 0;
        return upload.assignTo === 'advertiser' && upload.selectedAdvertiser.length > 0;
    }

    /**
     * Whether the current upload goes through the AI Content Scan: Others in the assign pop-up.
     *
     * @returns Whether the files are scanned before their records are saved.
     */
    private isScanUpload(): boolean {
        return (
            (this.isAdminView() || this.isDealerView()) &&
            this.uploadContentFor().assignTo === 'others'
        );
    }

    /**
     * Starts a new batch: resets the success text and, for Others, counts the files to scan.
     *
     * @param files - Files of the batch.
     */
    protected onUploadStarted(files: UploadFile[]): void {
        this.uploadSuccessMessage.set(DEFAULT_UPLOAD_SUCCESS);
        if (!this.isScanUpload()) return;
        this.pendingScanUploads.clear();
        this.scanBatchSize = files.length;
    }

    /** Counts a failed file of an Others batch, so the scan does not wait for it. */
    protected onUploadFailed(): void {
        if (!this.isScanUpload()) return;
        this.scanBatchSize = Math.max(0, this.scanBatchSize - 1);
        this.openScanWhenReady();
    }

    /** Drops the files held for the AI Content Scan when the upload is cancelled. */
    protected onUploadCancelled(): void {
        this.pendingScanUploads.clear();
        this.scanBatchSize = 0;
        this.scanFiles.set(null);
    }

    /** Opens the AI Content Scan once every file of the Others batch has been transferred. */
    private openScanWhenReady(): void {
        const pending = [...this.pendingScanUploads.values()];
        if (!pending.length || pending.length < this.scanBatchSize || this.scanFiles()) return;
        this.scanDealerId.set(this.uploadContentFor().selectedDealer[0]?.value ?? '');
        this.scanFiles.set(
            pending.map(({ file, media, contentUrl }) => ({
                key: file.id,
                fileName: `${file.currentName}.${file.extension}`,
                url: contentUrl,
                thumbnailUrl: media.isPosterPending
                    ? ''
                    : media.thumbnail || (media.isVideo ? '' : contentUrl),
                isVideo: media.isVideo,
            })),
        );
    }

    /**
     * Saves every held file with the owner the scan gave it, and words the success message.
     *
     * @param outcome - Owner of each file and the advertisers created.
     */
    protected onScanFinished(outcome: ContentScanOutcome): void {
        const pending = [...this.pendingScanUploads.values()];
        this.pendingScanUploads.clear();
        this.scanBatchSize = 0;
        this.scanFiles.set(null);
        this.uploadSuccessMessage.set(uploadSuccessText(pending.length, outcome.createdNames));
        pending.forEach(({ file, media, cb, contentUrl }) =>
            this.saveUploadedContent(
                file,
                media,
                cb,
                contentUrl,
                outcome.assignments[file.id] ?? { advertiserId: null, hostLocationId: null },
            ),
        );
    }

    /**
     * Handles dismissing the dealer selection modal without uploading
     * Clears selected dealer, advertiser, and host so the next open starts empty
     */
    protected onCloseDealerSelection(): void {
        this.resetDealerSelection();
        this.showDealerSelectionModal.set(false);
    }

    /**
     * Handles the transition from dealer selection modal to uploader modal
     */
    protected onProceedToUpload(): void {
        this.showDealerSelectionModal.set(false);
        this.folderIdForUpload.set(this.pendingUploadFolderId());
        this.showUploader.set(true);
    }

    /**
     * Opens the content uploader from the folder preview panel's "Add content" tile.
     *
     * @remarks
     * Records the open folder so {@link onUploadFile} also links each uploaded content
     * into it via `POST /api/folders/:id/contents/bulk-assign`.
     */
    protected onAddFolderContent(): void {
        if (this.isDealerView()) {
            this.pendingUploadFolderId.set(this.selectedFolderId());
            this.showDealerSelectionModal.set(true);
            return;
        }
        this.folderIdForUpload.set(this.selectedFolderId());
        this.showUploader.set(true);
    }

    /**
     * Opens the content uploader from the sub-navbar's Upload Media button.
     */
    protected onOpenUploader(): void {
        this.folderIdForUpload.set(null);
        this.showUploader.set(true);
    }

    /**
     * Downloads the media file associated with a thumbnail item.
     * No-ops if the item has no URL.
     *
     * @param data - The thumbnail item whose media file will be downloaded
     */
    protected async onDownloadContent(data: ThumbnailItem): Promise<void> {
        const url = data.url || data.src;
        if (url) await downloadMedia(url, data.name || 'download');
    }

    /**
     * Copies the media content url to the clipboard
     * No-ops if the item has no URL.
     *
     *  @param data - The thumbnail item whose media url will be copied
     */
    protected async onCopyContentUrl(data: ThumbnailItem): Promise<void> {
        const url = data.url || data.src;
        if (url) {
            if (navigator.clipboard) {
                await navigator.clipboard.writeText(url);
            } else {
                const textArea = document.createElement('textarea');
                textArea.value = url;
                textArea.style.position = 'fixed';
                textArea.style.left = '-999999px';
                document.body.appendChild(textArea);
                textArea.focus();
                textArea.select();
                try {
                    document.execCommand('copy', true);
                } catch {}
                document.body.removeChild(textArea);
            }
        }
    }

    /** ========================= Utilities ============================= */

    /** Get equivalent background color of a tag based on content type
     * @param contentType The content type
     * @returns {string} The background color
     */
    protected getTagColor(contentType: string): string {
        const baseClass = 'rounded-full w-fit px-2.5 py-0.5 text-[10px] font-medium';
        switch (contentType) {
            case 'image':
                return `${baseClass} bg-information-50 text-information-main`;
            case 'video':
                return `${baseClass} bg-danger-50 text-danger-main`;
            default:
                return `${baseClass} bg-information-50 text-information-main`;
        }
    }

    /**
     * Convert string name into a function and invoke it
     * @param name The name of the function
     * @returns {Function} The function
     */
    protected stringToFnCall(name: string): void {
        if (!(name in this)) return;
        const fn: unknown = this[name as keyof this];
        if (typeof fn === 'function') fn.call(this);
    }

    /**
     * Determines the effective button variant based on its label and current UI state.
     *
     * Overrides the provided `variant` for specific bulk actions when their corresponding
     * features are enabled:
     * - "Bulk Delete" → returns `'danger'` if bulk delete is enabled
     *
     * Falls back to the original `variant` if no conditions are met.
     *
     * @param variant - The default variant assigned to the button.
     * @param label - The display label of the button used to determine conditional overrides.
     *
     * @returns The resolved button variant after applying conditional logic.
     */
    protected resolveButtonVariant(variant: string, label: string): string {
        if (label === 'Bulk Delete') return this.enableBulkDelete() ? 'danger' : variant;
        return variant;
    }

    /**
     * Whether a right-hand toolbar button is armed — once enough contents are selected to
     * act on; grey otherwise.
     *
     * @param label - The button's display label.
     * @returns `true` when the button should render in its active look.
     */
    protected isBulkActionActive(label: string | undefined): boolean {
        if (label === 'Bulk Delete') return this.enableBulkDelete();
        if (label === 'Bulk Add') return this.enableBulkMove();
        if (label === 'Bulk Restore') return this.enableBulkRestore();
        return false;
    }

    /**
     * Whether an armed toolbar button switches to the default Primary (gradient) button —
     * Bulk Add and Bulk Restore do; Bulk Delete keeps its red fill instead.
     *
     * @param label - The button's display label.
     */
    protected isPrimaryBulkAction(label: string | undefined): boolean {
        return (label === 'Bulk Add' || label === 'Bulk Restore') && this.isBulkActionActive(label);
    }

    /**
     * Resolves the button text based on the current UI state.
     *
     * @param label - The display label of the button used to determine conditional overrides.
     * @param id - An optional identifier used to identify which button is being currently checked
     *
     * @returns The text to be displayed on the button
     */
    protected resolveButtonText(label: string, id?: string): string {
        if (id === 'sort-button') return SORT_ORDER_LABELS[this.sortContentsBy()];
        return label;
    }

    /** ======================== End of utility methods ======================== */

    /**
     * Determines whether bulk select should be disabled for a given control value.
     *
     * - `undefined` — not disabled
     * - `boolean` — used directly
     * - `string` — resolves against the `enableBulkDelete` signal when value is equal to `'isBulkDeleteEnabled'`
     *
     * @param value - The control value to evaluate
     * @returns `true` if bulk select should be disabled, `false` otherwise
     *
     * @see {@link MEDIA_LIBRARY_BUTTONS } Check the disabled property of the button found in `"rightControls"` array
     */
    protected isBulkSelectDisabled(value: string | boolean | undefined): boolean {
        if (value === undefined) return false;
        if (typeof value === 'boolean') return value;
        return value === 'isBulkDeleteEnabled' ? !this.enableBulkDelete() : false;
    }

    /**
     * Maps API response to UI requirements
     *
     * @param stats - Media library overall stats
     * @param contents - Paginated contents
     *
     * @remarks
     * Parameters are marked as nullable since some method calls only pass one of the two parameters.
     *
     * @param append - When `true`, new contents are appended to existing ones (pagination).
     *                 When `false`, contents are replaced (search/filter reset).
     */
    private mapDataToUi(
        stats: ApiContentStats | null,
        contents: ApiContent[] | null,
        append = false,
    ): void {
        if (stats) {
            // Map stats
            const uiStats: StatsData[] = [
                createStatItem({
                    title: 'Contents',
                    total: stats.totalContents.overall,
                    iconKey: 'folder',
                    iconColor: '#FF5900',
                    bgColor: 'rgba(255, 89, 0, 0.12)',
                    description: 'All uploaded media across categories.',
                    stats: buildWeeklyTrendStats(stats.totalContents),
                }),
                createStatItem({
                    title: 'Videos',
                    total: stats.totalVideos.overall,
                    iconKey: 'videos',
                    iconColor: '#FFA500',
                    bgColor: 'rgba(255, 165, 0, 0.12)',
                    description: 'Includes .mp4, .mov, and other video formats.',
                    stats: buildWeeklyTrendStats(stats.totalVideos),
                }),
                createStatItem({
                    title: 'Images',
                    total: stats.totalImages.overall,
                    iconKey: 'images',
                    iconColor: '#095AF3',
                    bgColor: 'rgba(9, 90, 243, 0.12)',
                    description: 'Image assets used for ad displays.',
                    stats: buildWeeklyTrendStats(stats.totalImages),
                }),
                createStatItem({
                    title: 'Widgets',
                    total: this.totalWidgets().overall,
                    iconKey: 'wifi',
                    iconColor: '#26A69A',
                    bgColor: 'rgba(38, 166, 154, 0.12)',
                    description: 'External sources and dynamic media outputs.',
                    stats: buildWeeklyTrendStats(this.totalWidgets()),
                }),
            ];

            this.stats.set(uiStats);
            this.numberOfStatsCard.set(uiStats.length);
        }

        if (contents) {
            // Map media library contents to the UI requirements
            const mapped = contents.map((item) => this.mapApiContentToUi(item));

            // Append to existing contents or replace depending on the flag
            if (append) {
                this.contents.update((prev) => [...prev, ...mapped]);
            } else {
                this.contents.set(mapped);
            }
        }
    }

    /**
     * Maps a raw content record into the shape the thumbnail grid and folder preview render.
     *
     * @param item - The raw content record.
     */
    private mapApiContentToUi(item: ApiContent): UiThumbnailContent {
        const { fileType, ...rest } = item;
        const metadataUuid = item.metadata?.['uuid'];
        return {
            ...rest,
            id: item.contentId,
            name: item.title ?? item.fileName,
            ownerName: item.ownerName,
            type: getContentType(item.fileType),
            src: item.url,
            // No poster while converting or until it exists — a 404 hides the pantry's <img> for good.
            // Tiles load a resized WebP from the BFF instead of the full-size original.
            thumbnail:
                this.contentIdsWaitingForPoster().has(item.contentId) ||
                (!item.isConverted && hasTriggeredConversion(item.metadata))
                    ? undefined
                    : toMediaThumbnailUrl(item.thumbnail ?? '') || undefined,
            // The record's thumbnail — `url` can move to the converted file
            posterUrl: item.thumbnail || undefined,
            isConverted: !!item.isConverted,
            size: new FileSizePipe().transform(item.fileSize),
            duration: item.duration ? Number(item.duration) : 0,
            modified: item.createdAt ? new Date(item.createdAt) : undefined,
            createdAt: item.createdAt,
            uuid: item.uuid || (typeof metadataUuid === 'string' ? metadataUuid : undefined),
        } as UiThumbnailContent;
    }

    /**
     * Marks a video converted (`.mp4` URL) without a refetch; its poster shows once it exists.
     *
     * @param contentId - The contentId of the converted video
     */
    private markConversionComplete(contentId: string): void {
        const item = this.contents().find((content) => content.contentId === contentId);
        if (!item) return;

        this.contents.update((prev) =>
            prev.map((content) =>
                content.contentId === contentId
                    ? {
                          ...content,
                          isConverted: true,
                          url: content.url.replace(/\.[^/.]+$/, '.mp4'),
                          thumbnail: undefined,
                      }
                    : content,
            ),
        );

        if (item.type === 'video' || item.type === 'filler')
            this.showPosterWhenReady(contentId, item.posterUrl ?? item.url);
    }

    /** ========================= API Calls ============================= */

    /**
     * Loads the collapsed Folders section's first page from `GET /api/folders`.
     */
    private loadFolders(): void {
        this.foldersService
            .getAll({ limit: FOLDERS_SECTION_LIMIT })
            .pipe(
                withLoading(this.isLoadingFolders),
                catchError(() => EMPTY),
            )
            .subscribe((res) => {
                this.folders.set(res.data.map((folder) => mapFolderToUi(folder)));
                this.foldersHasNextPage.set(res.meta.pagination.hasNextPage);
                this.foldersTotalCount.set(res.meta.pagination.totalCount);
            });
    }

    /**
     * Loads the full folder list backing the Move Files destination picker.
     *
     * @remarks
     * Only fetched lazily when Move Files opens, not on every folder reload — there is
     * no reason to eagerly pull every folder just because one folder changed.
     */
    private loadAllFolders(): void {
        this.foldersService
            .getAll({ limit: FOLDERS_MODAL_LIMIT })
            .pipe(
                withLoading(this.isLoadingAllFolders),
                catchError(() => EMPTY),
            )
            .subscribe((res) =>
                this.allFolders.set(res.data.map((folder) => mapFolderToUi(folder))),
            );
    }

    /**
     * Opens the "Show More" modal listing every folder.
     */
    protected onOpenAllFoldersModal(): void {
        this.showAllFoldersModal.set(true);
    }

    /**
     * Closes the "Show More" modal.
     */
    protected onCloseAllFoldersModal(): void {
        this.showAllFoldersModal.set(false);
        this.openFolderMenuId.set(null);
    }

    /**
     * Loads a single folder's detail from `GET /api/folders/:id`.
     *
     * @param folderId - The folder to fetch.
     */
    private loadFolderDetail(folderId: string): void {
        // Held across the lookups so the detail rows skeleton straight through to the names.
        this.isLoadingAssignedHost.set(true);
        this.isLoadingAssignedAdvertiser.set(true);

        this.foldersService
            .getById(folderId)
            .pipe(
                withLoading(this.isLoadingFolderDetail),
                catchError(() => {
                    this.isLoadingAssignedHost.set(false);
                    this.isLoadingAssignedAdvertiser.set(false);
                    return EMPTY;
                }),
            )
            .subscribe((res) => {
                const folder = mapFolderToUi(res.data);
                this.selectedFolderDetail.set(folder);

                if (folder.hostLocationId) this.loadAssignedHostName(folder.hostLocationId);
                else this.isLoadingAssignedHost.set(false);

                if (folder.advertiserId) this.loadAssignedAdvertiserName(folder.advertiserId);
                else this.isLoadingAssignedAdvertiser.set(false);
            });
    }

    /**
     * Re-reads a folder in the background after its contents change, so the preview panel's
     * Date Modified and count update without skeletoning the detail rows.
     *
     * @param folderId - The folder whose contents just changed.
     *
     * @remarks
     * Only the fields a content change touches are patched in — the already-resolved host
     * name is kept, so no second host lookup is needed.
     */
    private refreshFolderDetail(folderId: string): void {
        this.foldersService
            .getById(folderId)
            .pipe(
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((res) => {
                const { dateModified, contentCount } = mapFolderToUi(res.data);

                this.folders.update((list) =>
                    list.map((f) =>
                        f.folderId === folderId ? { ...f, dateModified, contentCount } : f,
                    ),
                );
                this.selectedFolderDetail.update((f) =>
                    f?.folderId === folderId ? { ...f, dateModified, contentCount } : f,
                );
            });
    }

    /**
     * Resolves a folder's assigned host id into its business name via `GET /api/hosts/:id`.
     *
     * @remarks
     * The folders endpoint only embeds `hostLocation` sometimes, so the panel would otherwise
     * fall back to rendering the raw id. The business name the create payload calls
     * `businessName` comes back as `hostLocationName` on the read model.
     *
     * @param hostLocationId - The host the open folder is assigned to.
     */
    private loadAssignedHostName(hostLocationId: string): void {
        this.hostsService
            .getHostById(hostLocationId)
            .pipe(
                withLoading(this.isLoadingAssignedHost),
                catchError(() => EMPTY),
            )
            .subscribe((host) => {
                if (!host.hostLocationName) return;
                this.selectedFolderDetail.update((folder) =>
                    folder?.hostLocationId === hostLocationId
                        ? { ...folder, assignedHost: host.hostLocationName }
                        : folder,
                );
            });
    }

    /**
     * Resolves a folder's assigned advertiser id into its business name via
     * `GET /api/advertisers/:id`, so the panel never shows the raw id.
     *
     * @param advertiserId - The advertiser the open folder is assigned to.
     */
    private loadAssignedAdvertiserName(advertiserId: string): void {
        this.advertisersService
            .getById(advertiserId)
            .pipe(
                withLoading(this.isLoadingAssignedAdvertiser),
                catchError(() => EMPTY),
            )
            .subscribe((advertiser) => {
                const businessName: string | undefined =
                    advertiser?.clientInformation?.businessName;
                if (!businessName) return;
                this.selectedFolderDetail.update((folder) =>
                    folder?.advertiserId === advertiserId
                        ? { ...folder, assignedAdvertiser: businessName }
                        : folder,
                );
            });
    }

    /**
     * Loads a page of a folder's contents from `GET /api/folders/:id/contents`, applying
     * the panel's search term server-side.
     *
     * @param folderId - The folder whose contents to fetch.
     * @param page - The page number to fetch; defaults to the first page.
     * @param append - When `true`, appends to the loaded contents (Show More); otherwise
     * replaces them (open, search, or a refresh).
     *
     * @remarks
     * A first-page request cancels any earlier one, so a slow response for an old search
     * can't overwrite the results of a newer one.
     */
    private loadFolderContents(folderId: string, page: number = 1, append: boolean = false): void {
        if (!append) this.folderContentsSubscription?.unsubscribe();

        const search = this.folderSearchKey().trim();

        const request = this.folderContentsService
            .getByFolderPage(folderId, {
                page,
                limit: FOLDER_CONTENTS_PAGE_SIZE,
                search: search || undefined,
            })
            .pipe(
                withLoading(
                    append ? this.isLoadingMoreFolderContents : this.isLoadingFolderContents,
                ),
                catchError(() => EMPTY),
            )
            .subscribe((res) => {
                // Ignore a late response for a folder the user has since left.
                if (this.selectedFolderId() !== folderId) return;

                const mapped = res.data.map((item) => this.mapApiContentToUi(item));
                this.folderContentsRaw.update((prev) => (append ? [...prev, ...mapped] : mapped));
                this.folderContentsMeta.set(res.meta.pagination);
            });

        if (!append) this.folderContentsSubscription = request;
    }

    /**
     * Load medial library contents and contents stats
     *
     * @param queryParams - The query parameters to apply to the contents
     * @param append - Whether to append new results to existing contents (for pagination)
     *
     * @example
     * ```typescript
     * queryParams = {sortBy: "createdAt", sortOrder: "desc"}
     * ```
     */
    private getAllContents(queryParams: QueryParams, append = false): void {
        // Cancel previous in-flight request before we trigger a new one
        this.getAllWithSearchSubscription?.unsubscribe();

        // Flag loading more contents if append is true
        if (append) this.isLoadingMoreContents.set(true);

        // Trigger search and store the subscription
        this.getAllWithSearchSubscription = forkJoin({
            contents: this.mediaLibraryService.getContents({
                ...queryParams,
                // Sent for every role (Admin included: `?limit=40&excludeFoldered=false`).
                // Applied here rather than at each caller so the refetches after a
                // save/delete keep it too.
                excludeFoldered: false,
            }),
        })
            .pipe(
                withLoading(this.isLoadingContents),
                catchError(() => {
                    // `EMPTY` never reaches the subscriber, so the append flag has to be cleared
                    // here too — left set, a failed page load would keep "Show More" disabled for
                    // the rest of the session.
                    this.isLoadingMoreContents.set(false);
                    return EMPTY;
                }),
            )
            .subscribe(({ contents }) => {
                // Update pagination meta state
                this.paginationMeta.set(contents.meta.pagination);

                // Map data to UI (append for pagination, replace for search/filter)
                this.mapDataToUi(null, contents.data, append);

                // Unflag loading more contents
                this.isLoadingMoreContents.set(false);
            });
    }

    /**
     * Load media library contents stats
     */
    private getContentsStats(): void {
        this.mediaLibraryService
            .getContentsStats()
            .pipe(
                withLoading(this.isLoadingStats),
                catchError(() => EMPTY),
            )
            .subscribe((stats) => {
                this.mapDataToUi(stats.data, null);
            });
    }

    /** Track currently converting videos from socket service */
    protected pendingConversions = toSignal(this.socketService.pendingConversions$, {
        initialValue: new Set<string>(),
    });

    /** Content ids of videos whose poster is still being generated */
    protected contentIdsWaitingForPoster = signal<Set<string>>(new Set());

    /**
     * @private
     * @description Keeps a video tile "Converting" until its poster exists, then shows it.
     * @param contentId - The content id.
     * @param videoUrl - The video (or poster) URL.
     * @returns void
     */
    private showPosterWhenReady(contentId: string, videoUrl: string): void {
        // The socket can report the same finished conversion more than once
        if (this.contentIdsWaitingForPoster().has(contentId)) return;
        this.contentIdsWaitingForPoster.update((current) => new Set(current).add(contentId));

        waitForVideoPosterToBeReady(videoUrl)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((posterUrl) => {
                this.contentIdsWaitingForPoster.update((current) => {
                    const next = new Set(current);
                    next.delete(contentId);
                    return next;
                });
                // Strip the cache-bust query before routing through the BFF: its own cache key
                // is the plain poster URL, and the query would defeat that lookup.
                const thumbnail = toMediaThumbnailUrl(posterUrl.split('?')[0]);
                this.contents.update((items) =>
                    items.map((item) =>
                        item.contentId === contentId ? { ...item, thumbnail } : item,
                    ),
                );
                // Clears anything the pantry hid on an earlier failed load of this tile
                this.reloadThumbnailById(contentId);
            });
    }

    /**
     * Finalizes the upload process by persisting Filestack metadata to the database.
     * * Lifecycle:
     * 1. Maps the Filestack response and component state to a MediaLibraryUploadDto.
     * 2. Sends metadata to the backend via `mediaLibraryService`.
     * 3. On success, refreshes the library view and statistics.
     * 4. Executes the provided callback to transition the UI to the 'uploaded' state.
     *
     * @param params - Configuration object containing:
     * - `file`: The extended file object including the verified Filestack URL.
     * - `media`: The content-record fields from `FilestackUploadService.processUploadedFile`.
     * - `cb`: The completion callback (`markFileUploaded`) to notify the ntv-uploader component.
     */
    protected onUploadFile({
        file,
        media,
        cb,
    }: {
        file: UploadFile & {
            url: string;
            s3Url?: string;
            /** Lower-cased variant some Filestack responses carry instead of `s3Url` */
            s3url?: string;
            /** Filestack file handle, used to rebuild the S3 URL when none is present */
            handle?: string;
            uuid?: string;
        };
        /** Conversion-related content-record fields, from `FilestackUploadService.processUploadedFile` */
        media: ProcessedUpload;
        cb: (fileId: string, url: string) => void;
    }): void {
        // Hardened: Extract handle if S3 URL is missing to reconstruct it
        let contentUrl = file.s3Url || file.s3url;
        if (!contentUrl && file.url) {
            const handle = file.handle || file.url.split('/').pop()?.split('?')[0];
            // Manually reconstruct S3 URL as a fallback
            contentUrl = `https://${this.env.config.s3.bucketName}.s3.${this.env.config.s3.region}.amazonaws.com/${handle}`;
        }

        // Final fallback
        contentUrl = contentUrl || file.url;

        if (this.isScanUpload()) {
            this.pendingScanUploads.set(file.id, { file, media, cb, contentUrl });
            this.openScanWhenReady();
            return;
        }

        this.saveUploadedContent(file, media, cb, contentUrl, {
            hostLocationId: this.uploadContentFor().selectedHost?.[0]?.value ?? null,
            advertiserId: this.uploadContentFor().selectedAdvertiser?.[0]?.value ?? null,
        });
    }

    /**
     * Saves the content record of a transferred file and refreshes the library.
     *
     * @param file - The transferred file.
     * @param media - Content-record fields from the Filestack upload.
     * @param cb - Callback telling the uploader the record was saved.
     * @param contentUrl - Final address of the file.
     * @param owner - Host or advertiser the file is for.
     */
    private saveUploadedContent(
        file: UploadFile & { url: string; s3Url?: string },
        media: ProcessedUpload,
        cb: (fileId: string, url: string) => void,
        contentUrl: string,
        owner: ContentScanAssignment,
    ): void {
        const mediaLibraryContent: MediaLibraryUploadDto = {
            title: file.currentName,
            ownerId: this.currentUserId ?? '',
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
            contentAssignments: {
                hostLocationId: owner.hostLocationId ?? undefined,
                dealerId: this.uploadContentFor().selectedDealer?.[0]?.value ?? null,
                advertiserId: owner.advertiserId ?? undefined,
            },
        };

        this.mediaLibraryService
            .uploadContent(mediaLibraryContent)
            .pipe(catchError(() => EMPTY))
            .subscribe((res: ApiSingleResponse<ApiContent>) => {
                // Track conversion via socket whenever a transcode started
                if (media.conversionUuid)
                    this.socketService.sendVideoConversionUuid(media.conversionUuid);

                const contentId = res?.data?.contentId;
                // Before the reload below, so the refreshed list never renders the missing poster
                if (media.isPosterPending && contentId)
                    this.showPosterWhenReady(contentId, media.thumbnail);

                this.startScrape(contentId);
                this.getContentsStats();
                this.reloadContents();

                // Uploaded from a folder's Add content tile — also link it into that folder
                const folderId = this.folderIdForUpload();
                if (folderId && contentId) this.addContentToFolder(folderId, contentId);

                // Invoke the callback function to make the uploader component know that the file has been saved to the database
                // Using the markFileUpladed function
                cb(file.id, file.s3Url ?? file.url);
            });
    }

    /**
     * Links an uploaded content into a folder via `POST /api/folders/:id/contents/bulk-assign`.
     *
     * @param folderId - The folder to place the content in.
     * @param contentId - The freshly uploaded content.
     */
    private addContentToFolder(folderId: string, contentId: string): void {
        this.folderContentsService
            .bulkAssign(folderId, [contentId])
            .pipe(catchError(() => EMPTY))
            .subscribe(() => {
                this.queueFolderAddToast(folderId);

                if (this.selectedFolderId() === folderId) {
                    this.loadFolderContents(folderId);
                    this.refreshFolderDetail(folderId);
                }
            });
    }

    /**
     * Counts an upload linked into a folder and shows one "assets added" toast once the
     * batch goes quiet for {@link FOLDER_ADD_TOAST_BATCH_MS}.
     *
     * @param folderId - The folder the upload was linked into.
     */
    private queueFolderAddToast(folderId: string): void {
        this.pendingFolderAddCount++;
        if (this.folderAddToastTimer) clearTimeout(this.folderAddToastTimer);

        this.folderAddToastTimer = setTimeout(() => {
            const folderName =
                this.folders().find((f) => f.folderId === folderId)?.name ??
                this.selectedFolderDetail()?.name ??
                'folder';

            this.toastService.success(
                `Add to “${folderName}”`,
                `${this.assetsLabel(this.pendingFolderAddCount)} added`,
            );
            this.pendingFolderAddCount = 0;
            this.folderAddToastTimer = null;
        }, FOLDER_ADD_TOAST_BATCH_MS);
    }

    /**
     * Tracks the rename input and marks the typed name as awaiting validation.
     *
     * @param value - The raw text typed into the rename field.
     *
     * @remarks
     * Flips {@link isCheckingContentName} on the keystroke rather than when the request
     * fires, so Save stays blocked through the debounce window too — otherwise there's a
     * gap where an unchecked name looks valid.
     */
    protected onEditFileNameChange(value: string): void {
        const trimmed = value.trim();
        const isUnchanged =
            trimmed.toLowerCase() === this.originalContentName().trim().toLowerCase();

        this.editFileName.set(value);
        this.isDuplicateContentName.set(false);
        this.isCheckingContentName.set(!!trimmed && !isUnchanged);
    }

    /**
     * Handles saving the edited content.
     *
     * @remarks
     * Writes the new name to both `title` and `fileName`. The grid and the folder panel
     * render `title` (falling back to `fileName`), while the table renders `fileName`, so
     * updating only one of them leaves the rename invisible in half the views.
     *
     * On success the edited item is patched in place rather than refetched — a refetch here
     * would drop the active search/filters and, after "Show More", replace the grid with only
     * the last loaded page.
     */
    protected onSaveEdit(): void {
        const item = this.selectedItem();
        if (!item || this.isDuplicateContentName() || this.isCheckingContentName()) return;

        const newName: string = this.editFileName().trim();
        const isProtected: boolean = this.isContentFiller();
        const updatedData: Partial<ApiContent> = {
            title: newName,
            fileName: newName,
            isProtected, // Assuming isProtected or a similar field mapping
        };

        this.mediaLibraryService
            .updateContent(item.id, updatedData)
            .pipe(
                withLoading(this.isLoadingContents), // Or use a separate loading state
                catchError(() => EMPTY),
            )
            .subscribe(() => {
                this.showEditContentModal.set(false);
                this.applyContentEdit(item.id, newName, isProtected);
                this.getContentsStats();
            });
    }

    /**
     * Patches a renamed content in every list it's rendered from — the main grid/table and
     * the open folder's panel — so the new name shows without a refetch.
     *
     * @param contentId - The edited content's id.
     * @param name - The saved name, written to `title`, `fileName` and `name`.
     * @param isProtected - The saved filler flag.
     */
    private applyContentEdit(contentId: string, name: string, isProtected: boolean): void {
        const patch = (list: UiThumbnailContent[]): UiThumbnailContent[] =>
            list.map((content) =>
                content.id === contentId
                    ? { ...content, title: name, fileName: name, name, isProtected }
                    : content,
            );

        this.contents.update(patch);
        this.folderContentsRaw.update(patch);
    }

    /**
     * Deletes a single content through `DELETE /api/media-library/:id`.
     *
     * @param contentId - The ID of the content to delete
     *
     * @remarks
     * The record is soft deleted upstream. After deletion, it will reload the contents,
     * the contents stats, and the open folder preview panel.
     */
    private deleteContentById(contentId: string): void {
        this.mediaLibraryService
            .deleteContent(contentId)
            .pipe(
                withLoading(this.isDeletingContents),
                catchError(() => EMPTY),
            )
            .subscribe(() => {
                this.onDeleteSuccess();
            });
    }

    /**
     * Deletes several contents at once through the bulk-delete endpoint.
     *
     * @param contentIds - The IDs of the contents to delete
     *
     * @remarks
     * After deletion, it will reload the contents and contents stats
     */
    private deleteContentsById(contentIds: string[]): void {
        this.mediaLibraryService
            .deleteContents(contentIds)
            .pipe(
                withLoading(this.isDeletingContents),
                catchError(() => EMPTY),
            )
            .subscribe(() => {
                this.onDeleteSuccess();
            });
    }

    /**
     * @public
     * @description Applies "Converting..." overlay to items that are still being converted.
     * Uses data-content-id for reliable mapping between DOM elements and data items.
     */
    public applyConvertingOverlay(): void {
        if (!this.isBrowser) return;

        requestAnimationFrame(() => {
            const hostEl = this.el.nativeElement as HTMLElement;
            // Select all ntv-thumbnail-item elements
            const elements = Array.from(
                hostEl.querySelectorAll('ntv-thumbnail-item'),
            ) as HTMLElement[];
            const contentsById = new Map(this.contents().map((item) => [item.contentId, item]));

            elements.forEach((el) => {
                const contentId = el.getAttribute('data-content-id');
                if (!contentId) return;

                const dataItem = contentsById.get(contentId);
                if (!dataItem) return;

                // Ensure only videos get the overlay
                const isVideo = dataItem.type === 'video';
                if (!isVideo) {
                    el.classList.remove('conversion-pending');
                    this.removeConvertingOverlay(el);
                    return;
                }

                /**
                 * Logic for "Converting..." overlay:
                 * 1. If the item is in the socket's pending set (actively being tracked by UUID).
                 * 2. If the database flag isConverted is explicitly false and its metadata shows
                 *    a conversion was triggered (a conversion uuid, or legacy `optimizeVideo`).
                 */
                const hasConversion = hasTriggeredConversion(dataItem.metadata);

                const isPendingInSocket =
                    hasConversion && dataItem.uuid
                        ? this.pendingConversions().has(dataItem.uuid)
                        : false;

                if (
                    isConversionPending(dataItem.isConverted, hasConversion, isPendingInSocket) ||
                    this.contentIdsWaitingForPoster().has(contentId)
                ) {
                    el.classList.add('conversion-pending');
                    this.injectConvertingOverlay(el);
                } else {
                    el.classList.remove('conversion-pending');
                    this.removeConvertingOverlay(el);
                }
            });
        });
    }

    /** Markup for the injected "Converting" overlay, matching the Channel Library's */
    private readonly convertingOverlayHtml: string = `
        <div class="conversion-status-overlay conversion-status-overlay--indeterminate" data-conversion-overlay role="status" aria-live="polite" aria-label="Converting video">
            <div class="conversion-status-overlay__content">
                <span class="conversion-status-overlay__caption">Converting</span>
            </div>
            <div class="conversion-status-overlay__bar" aria-hidden="true">
                <div class="conversion-status-overlay__bar-fill"></div>
            </div>
        </div>`;

    /**
     * Injects the converting overlay into a thumbnail element if not already present.
     *
     * @param el - The `ntv-thumbnail-item` host element.
     */
    private injectConvertingOverlay(el: HTMLElement): void {
        if (el.querySelector('[data-conversion-overlay]')) return;
        el.insertAdjacentHTML('beforeend', this.convertingOverlayHtml);
    }

    /**
     * Removes the converting overlay from a thumbnail element if present.
     *
     * @param el - The `ntv-thumbnail-item` host element.
     */
    private removeConvertingOverlay(el: HTMLElement): void {
        el.querySelector('[data-conversion-overlay]')?.remove();
    }

    /**
     * @public
     * @description Reloads a specific thumbnail by contentId when conversion finishes.
     * Adds a cache buster to img/video tags to force reload from CDN.
     */
    public reloadThumbnailById(contentId: string): void {
        if (!this.isBrowser) return;

        this.ngZone.runOutsideAngular(() => {
            let attempts = 0;
            const maxAttempts = 10;

            const checkAndUpdate = () => {
                const hostEl = this.el.nativeElement as HTMLElement;
                // Find the specific element by its data-content-id attribute
                const el = hostEl.querySelector(
                    `ntv-thumbnail-item[data-content-id="${contentId}"]`,
                ) as HTMLElement;

                if (!el) {
                    attempts++;
                    if (attempts < maxAttempts) setTimeout(checkAndUpdate, 100);
                    return;
                }

                el.classList.remove('conversion-pending');
                this.removeConvertingOverlay(el);

                // Update img element with cache buster
                const img = el.querySelector('img') as HTMLImageElement;
                if (img) {
                    // Clear manual display style hidden by pantry's internal error handler
                    img.style.display = '';
                    img.style.removeProperty('display');
                    img.classList.remove('thumbnail-item__image--error');
                    img.classList.remove('thumbnail-item__video-thumbnail--error');

                    if (img.src) {
                        // Always force reload the source with a new cache buster timestamp
                        const cleanSrc = img.src.split('_reload=')[0].replace(/[&?]$/, '');
                        const separator = cleanSrc.includes('?') ? '&' : '?';
                        img.src = `${cleanSrc}${separator}_reload=${Date.now()}`;
                    }
                } else {
                    // If image is not in DOM yet (e.g. pending Angular change detection), retry
                    attempts++;
                    if (attempts < maxAttempts) setTimeout(checkAndUpdate, 100);
                }

                // Update video poster with cache buster
                const video = el.querySelector('video') as HTMLVideoElement;
                if (video && video.poster) {
                    const separator = video.poster.includes('?') ? '&' : '?';
                    video.poster = `${video.poster}${separator}_reload=${Date.now()}`;
                }
            };

            setTimeout(checkAndUpdate, 50);
        });
    }
}

/**
 * Words the uploader's success message after an AI Content Scan.
 *
 * @param count - Files uploaded.
 * @param createdNames - Advertisers created from the scan.
 * @returns The message.
 */
function uploadSuccessText(count: number, createdNames: string[]): string {
    const what = count === 1 ? 'Your content has' : `Your ${count} contents have`;
    if (!createdNames.length) return `${what} been uploaded successfully.`;
    const names =
        createdNames.length === 1
            ? `${createdNames[0]} was`
            : `${createdNames.slice(0, -1).join(', ')} and ${createdNames[createdNames.length - 1]} were`;
    const noun = createdNames.length === 1 ? 'an advertiser' : 'advertisers';
    return `${what} been uploaded and ${names} created as ${noun}.`;
}
