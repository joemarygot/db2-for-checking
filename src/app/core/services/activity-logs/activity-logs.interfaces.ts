/** Angular Imports */
import { Observable } from 'rxjs';

/** Actor of an activity feed row */
export interface ApiActivityFeedActor {
    /** Actor taxonomy, e.g. `user` or `system` */
    type?: string;
    /** Display name */
    name?: string;
    /** Role label at the time of the event */
    role?: string;
    /** Actor reference id */
    ref?: string;
}

/** Record an activity feed row acted on */
export interface ApiActivityFeedTarget {
    /** Entity slug of the affected record */
    type?: string;
    /** UUID of the affected record */
    uuid?: string;
    /** Display name of the affected record */
    name?: string;
}

/** Organization that owns the affected record */
export interface ApiActivityFeedOrganization {
    /** Organization id */
    id?: string;
    /** Organization display name */
    name?: string;
}

/** Related record that received a copy of the event */
export interface ApiActivityFeedRelated {
    /** Entity slug of the related record */
    type: string;
    /** UUID of the related record */
    uuid: string;
    /** Display name of the related record */
    name?: string;
}

/** Full details of an event; `changed` maps a field label to its previous and new value */
export interface ApiActivityFeedDetails {
    /** Changed fields as `{ label: [previous, next] }` */
    changed?: Record<string, [unknown, unknown]>;
    /** Any other detail the write path recorded */
    [key: string]: unknown;
}

/** One row of GET /api/activity-logs/feed */
export interface ApiActivityFeedRow {
    /** Event UUID */
    eventId: string;
    /** Display log id, e.g. `AL-0178` */
    logId: string;
    /** Item kind */
    itemType: string;
    /** Event time, ISO-8601 UTC */
    time: string;
    /** Activity code, e.g. `hosts_update` */
    activityCode: string;
    /** Action badge label, e.g. `Update` */
    action?: string;
    /** UI module label, e.g. `Hosts` */
    module?: string;
    /** Outcome status, `success` or `failure` */
    status?: string;
    /** Transport the event arrived on */
    transport?: string;
    /** Route template that emitted the event */
    route?: string;
    /** Request correlation id */
    correlationId?: string;
    /** Request latency in milliseconds */
    latencyMs?: number;
    /** Who performed the action */
    actor: ApiActivityFeedActor;
    /** What the action affected */
    target: ApiActivityFeedTarget;
    /** Organization of the affected record */
    organization: ApiActivityFeedOrganization;
    /** Caller IP address */
    ip?: string;
    /** Parsed device label */
    device?: string;
    /** Related records */
    related?: ApiActivityFeedRelated[];
    /** Full event details */
    details?: ApiActivityFeedDetails;
}

/** Cursor pagination metadata of the activity feed */
export interface ApiActivityFeedMeta {
    /** Requested page size */
    limit: number;
    /** Cursor for the next page, absent on the last page */
    nextCursor?: string;
    /** Total matching activities, when the API returns it */
    totalCount?: number;
    /** Response-wrapper pagination, which may carry the cursor and total instead */
    pagination?: { nextCursor?: string; totalCount?: number };
}

/** One page of GET /api/activity-logs/feed */
export interface ApiActivityFeedPage {
    /** Feed rows */
    data: ApiActivityFeedRow[];
    /** Pagination metadata */
    meta: ApiActivityFeedMeta;
}

/** Count of one KPI period against its comparison period */
export interface ApiActivityKpiBucket {
    /** Count for the current period */
    count: number;
    /** Count for the comparison period */
    previous: number;
    /** Percentage change versus the comparison period */
    changePct: number;
}

/** Response of GET /api/activity-logs/kpi */
export interface ApiActivityKpi {
    /** IANA timezone the day buckets are keyed in */
    timezone: string;
    /** Activities today versus yesterday */
    today: ApiActivityKpiBucket;
    /** Activities this week versus last week */
    week: ApiActivityKpiBucket;
    /** Distinct active users today versus yesterday */
    activeUsersToday: ApiActivityKpiBucket;
}

/** Activity code and its description */
export interface ApiActivityCode {
    /** Activity code */
    code: string;
    /** Human-readable description */
    description?: string;
}

/** Supported filter values of the activity feed */
export interface ApiActivityLogMeta {
    /** Entity slugs the entity feed accepts */
    entityTypes: string[];
    /** UI module labels */
    modules: string[];
    /** Action badge labels */
    actions: string[];
    /** Actor taxonomy values */
    actorTypes: string[];
    /** Outcome statuses */
    statuses: string[];
    /** Transports */
    transports: string[];
    /** Activity code dictionary */
    activityCodes: ApiActivityCode[];
}

/** Response of GET /api/activity-logs/meta */
export interface ApiActivityLogMetaResponse {
    /** Supported filter values */
    data: ApiActivityLogMeta;
}

/** Filters shared by the activity feed and its export */
export interface ActivityLogFilters {
    /** Module label */
    module?: string;
    /** Action label */
    action?: string;
    /** Free-text search */
    search?: string;
    /** Inclusive lower time bound, ISO-8601 */
    from?: string;
    /** Inclusive upper time bound, ISO-8601 */
    to?: string;
    /** Time ordering */
    sort?: 'asc' | 'desc';
}

/** Query params of GET /api/activity-logs/feed */
export interface ActivityLogQueryParams extends ActivityLogFilters {
    /** Page size, max 200 */
    limit?: number;
    /** Cursor from the previous page */
    cursor?: string;
}

/** Streams that drive the activity feed */
export interface ActivityFeedStreamConfig {
    /** Current filters */
    filters$: Observable<ActivityLogFilters>;
    /** Cursor of the page to load, null for the first page */
    cursor$: Observable<string | null>;
    /** Emits to reload the current query */
    refreshTrigger$: Observable<number>;
    /** Page size */
    limit: number;
}

/** Entity slug GET /api/activity-logs/entity/{type}/{uuid} accepts */
export type ActivityLogEntityType =
    'contents' | 'host_location' | 'licenses' | 'playlists' | 'screen' | 'user';

/** Streams that drive the activity feed of one record */
export interface ActivityEntityFeedStreamConfig {
    /** Entity slug of the record */
    type: ActivityLogEntityType;
    /** UUID of the record */
    uuid$: Observable<string>;
    /** Cursor of the page to load, null for the first page */
    cursor$: Observable<string | null>;
    /** Fixed filters sent with every page */
    filters?: ActivityLogFilters;
    /** User-picked filters that restart the feed when they change */
    filters$?: Observable<ActivityLogFilters>;
    /** Page size */
    limit: number;
}

/** Cache type of the activity-logs service */
export type ActivityLogsCacheType = ApiActivityLogMeta;
