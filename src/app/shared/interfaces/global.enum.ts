/**
 * This file contains all global enums and types/interfaces used across the application
 *
 * This allows to easily change values later on without needing to change everything file by file
 */

export enum SortOrder {
    ASC = 'asc',
    DESC = 'desc',
}

export enum ViewType {
    GRID = 'grid',
    LIST = 'list',
}
/**
 * List of filter params used for filtering contents
 */
export enum FilterParams {
    CREATED_AT = 'createdAt',
    TITLE = 'title',
    SORT_BY = 'sortBy',
    SORT_ORDER = 'sortOrder',
}

export enum DeleteType {
    SINGLE = 'single',
    BULK = 'bulk',
}

/** Common actions */
export enum Actions {
    DELETE = 'delete',
    /**
     * Backs the playlists table's "Push Updates to All Licenses" 3-dot menu item.
     * The value must stay in sync with that item's `TableAction.name` (lower-cased) since
     * `app-table` matches on the action's display name — see
     * {@link TECH_MAGIC_PLAYLIST_COLUMNS}.
     */
    PUSH_UPDATES = 'push updates to all licenses',
    EDIT = 'edit',
    CLONE = 'clone',
    VIEW = 'view',
    DOWNLOAD = 'download',
}

/**
 * Represents the available client type codes, which define the role of a client in the system.
 */
export enum ClientTypeCode {
    /** A dealer client. */
    DEALER = 'dealer',
    /** An advertiser client. */
    ADVERTISER = 'advertiser',
    /** A sub-dealer client, typically under a dealer. */
    SUB_DEALER = 'sub_dealer',
    /** A dealer with administrative privileges. */
    DEALER_ADMIN = 'dealer_admin',
    /** A super administrator with the highest level of access. */
    SUPER_ADMIN = 'super_admin',
    /** A standard user client. */
    USER = 'user',
    /** A host client. */
    HOST = 'host',
}

/**
 * Represents the available client type names, which define the role of a client in the system.
 */
export enum ClientTypeName {
    DEALER = 'Dealer',
    SUPER_ADMIN = 'Super Admin',
    USER = 'User',
    HOST = 'Host',
    ADVERTISER = 'Advertiser',
    SUB_DEALER = 'Sub Dealer',
    DEALER_ADMIN = 'Dealer Admin',
}

/** Every module of the dashboard and its sub modules (list page, single page and create flows). */
export enum AppModule {
    DASHBOARD = 'Dashboard',
    PROFILE_SETTINGS = 'Profile Settings',
    DEALERS = 'Dealers',
    SINGLE_DEALER = 'Single Dealer',
    LICENSES = 'Licenses',
    SINGLE_LICENSE = 'Single License',
    HOSTS = 'Hosts',
    SCREENS = 'Screens',
    SINGLE_SCREEN = 'Single Screen',
    CREATE_SCREEN = 'Create Screen',
    ADVERTISERS = 'Advertisers',
    SINGLE_ADVERTISER = 'Single Advertiser',
    CREATE_ADVERTISER = 'Create Advertiser',
    LOCATOR = 'Locator',
    INSTALLATIONS = 'Installations',
    TEMPLATES = 'Templates',
    CHANNEL_LIBRARY = 'Channel Library',
    SINGLE_CHANNEL_LIBRARY = 'Single Channel Library',
    CHANNELS = 'Channels',
    SINGLE_CHANNEL = 'Single Channel',
    CREATE_CHANNEL = 'Create Channel',
    CREATE_COLLECTION = 'Create Collection',
    MEDIA_LIBRARY = 'Media Library',
    SINGLE_MEDIA_LIBRARY = 'Single Media Library',
    PLAYLISTS = 'Playlists',
    SINGLE_PLAYLIST = 'Single Playlist',
    CREATE_PLAYLIST = 'Create Playlist',
    USERS = 'Users',
    SINGLE_USER = 'Single User',
    CREATE_USER = 'Create User',
    ACTIVITY_LOGS = 'Activity Logs',
}

/** Table cell click generic payload */
export interface TableCellClickPayload<TValue = any, TRow = any> {
    /** The column field key */
    field: string;
    /** The cell value */
    value: TValue;
    /** The row data */
    row: TRow;
}

/**
 * Table state payload for filtering, pagination, and sorting.
 * When `filter: true` is set on a table column configuration/constant
 *
 * @property filters - Column filters as key-value pairs.
 * @property page - Current page index.
 * @property pageSize - Number of rows per page.
 * @property sortField - Field used for sorting.
 * @property sortOrder - Sort direction.
 */
export interface TableFilter {
    filters: Record<string, string>;
    page: number;
    pageSize: number;
    sortField: string;
    sortOrder: SortOrder;
    /**
     * This is just a flag that allows the consuming component to prevent duplicate requests
     * Since, tableStateChange (emitted by the table componnet) are also used as data source for automatic refetch through effect
     * This flag is auto-set to `true` when user clicks the refresh button, you just have to
     * watch for this flag
     */
    refreshTriggered?: boolean;
}

/**
 * User account status
 */
export enum AcountStatus {
    ACTIVE = 1,
    INACTIVE = 0,
}

/**
 * Default avatar user profile s3 link.
 * This will be set as the default profileUrl if no upload was initiated to prevent duplicate uploads on filestack/s3 for the same default
 * avatar image
 */
export const DEFAULT_USER_AVATAR =
    'https://n-compass-filestack.s3.us-east-2.amazonaws.com/default_profile.png';

/** Shared SVG sprite asset path used by icon templates. */
export const ICONS_SPRITE_PATH = 'assets/icons/icons-sprite.svg';

/** BFF route that serves a resized, cached WebP copy of a media bucket image */
export const MEDIA_THUMBNAIL_ROUTE: string = '/api/media/thumbnail';

/**
 * This serves as the default oultine button configuration while the ntv-button does not support it directly
 * yet. We can also use the "danger" variant with a little ng-deep to override the border works fine too.
 */
export const DEFAULT_OUTLINE_BTN_CONFIG = {
    variant: 'outline' as const,
    color: 'custom' as const,
    customColor: '#D10334' as const,
    textColor: '#D10334' as const,
};

/** Pagination limits. Differs accross different pages */
export enum PaginationLimit {
    DEFAULT = 15,
    MEDIUM = 20,
    LARGE = 40,
    XLARGE = 60,
}

/** Debounce delays in milliseconds */
export enum Debounce {
    MS_100 = 100,
    MS_200 = 200,
    MS_250 = 250,
    MS_300 = 300,
    MS_400 = 400,
    MS_500 = 500,
}
