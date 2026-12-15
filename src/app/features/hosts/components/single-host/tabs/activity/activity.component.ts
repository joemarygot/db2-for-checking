/** Angular Imports */
import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, forkJoin, map, mergeMap, Observable, of, tap } from 'rxjs';

/** Third Party Imports */
import { Skeleton } from '@ntv360/component-pantry';

/** Core Imports */
import {
    ActivityLogFilters,
    ActivityLogsService,
    ApiActivityFeedRow,
    UsersService,
} from '@core';

/** Shared Imports */
import {
    FilterDropdownComponent,
    FilterOption,
    PaginationInfoComponent,
    TableToolbarComponent,
    TooltipDirective,
} from '@shared';
import { SEARCH_MIN_LENGTH, SVG_ICONS, SVG_SPRITE_PATH } from '@shared/constants';

/** Feature Imports */
import { ACTIVITY_LOGS_SEARCH_PLACEHOLDER } from '@features/activity-logs/constants/activity-logs.constants';
import {
    ActivityLogDetailField,
    UiActivityLog,
} from '@features/activity-logs/interfaces/activity-logs.interfaces';
import {
    collectActivityUserIds,
    mapActivityFeedRowToUi,
} from '@features/activity-logs/utils/activity-logs.util';
import { formatActivityTimestamp } from '@features/dealers/components/dealer-activity-tab/dealer-activity-tab.utils';
import {
    HOST_ACTIVITY_ACTION_MODIFIERS,
    HOST_ACTIVITY_ENTITY_TYPE,
    HOST_ACTIVITY_FILTER_GROUPS,
    HOST_ACTIVITY_HEADERS,
    HOST_ACTIVITY_NO_CHANGES,
    HOST_ACTIVITY_PAGE_SIZE,
    HOST_ACTIVITY_ROLE_MODIFIERS,
    HOST_ACTIVITY_SKELETON_ROWS,
} from '@features/hosts/constants';

@Component({
    selector: 'app-activity',
    standalone: true,
    imports: [
        FilterDropdownComponent,
        PaginationInfoComponent,
        Skeleton,
        TableToolbarComponent,
        TooltipDirective,
    ],
    templateUrl: './activity.component.html',
    styleUrl: './activity.component.scss',
})
export class ActivityComponent {
    /** Activity logs API service */
    private activityLogsService = inject(ActivityLogsService);

    /** Users API service, resolves user ids in field changes */
    private usersService = inject(UsersService);

    /** Teardown reference for subscriptions */
    private destroyRef = inject(DestroyRef);

    /** Host location id whose activity is listed */
    public hostId = input.required<string>();

    /** Path to the shared SVG sprite */
    public spritePath: string = SVG_SPRITE_PATH;

    /** Sprite icon lookup */
    public icons: typeof SVG_ICONS = SVG_ICONS;

    /** Column headers after the `#` column */
    public headers: string[] = HOST_ACTIVITY_HEADERS;

    /** Placeholder when an activity has no field changes */
    public noChangesText: string = HOST_ACTIVITY_NO_CHANGES;

    /** Search placeholder */
    public searchPlaceholder: string = ACTIVITY_LOGS_SEARCH_PLACEHOLDER;

    /** Placeholder rows shown while a page loads */
    public skeletonRows: number[] = HOST_ACTIVITY_SKELETON_ROWS;

    /** Checked Filter by options, keyed by option id */
    private filterChecked = signal<Record<string, boolean>>({});

    /** Id of the one Filter by group that is open, null when all are collapsed */
    private openFilterGroup = signal<string | null>(null);

    /** Role, Module and Action groups built from the loaded activities, one open at a time */
    public filterOptions = computed<FilterOption[]>(() => {
        const checked = this.filterChecked();
        const open = this.openFilterGroup();
        const rows = this.activities();

        return HOST_ACTIVITY_FILTER_GROUPS.map(({ id, label, field }) => ({
            id,
            label,
            expanded: open === id,
            children: [...new Set(rows.map((row) => row[field]).filter(Boolean))]
                .sort()
                .map((value) => ({
                    id: `${id}:${value}`,
                    label: value,
                    checked: !!checked[`${id}:${value}`],
                })),
        }));
    });

    /** Loaded activities left after the checked Role, Module and Action options */
    public visibleActivities = computed<UiActivityLog[]>(() => {
        const checked = this.filterChecked();
        return this.activities().filter((row) =>
            HOST_ACTIVITY_FILTER_GROUPS.every(({ id, field }) => {
                const picked = Object.keys(checked).filter(
                    (key) => checked[key] && key.startsWith(`${id}:`),
                );
                return !picked.length || picked.includes(`${id}:${row[field]}`);
            }),
        );
    });

    /** Search term sent to the API */
    private searchTerm = signal<string>('');

    /** Search and filters sent with every page */
    private filters = computed<ActivityLogFilters>(() => ({
        search: this.searchTerm() || undefined,
    }));

    /** Cursor of the page to load, null for the first page */
    private cursor = signal<string | null>(null);

    /** Whether the in-flight request appends to the loaded rows */
    private isLoadMore: boolean = false;

    /** Feed rows loaded so far, newest first */
    private feedRows = signal<ApiActivityFeedRow[]>([]);

    /** Full names keyed by user id, filled as user id fields resolve */
    private userNames = signal<Record<string, string>>({});

    /** Table rows, with user id fields shown as full names */
    public activities = computed<UiActivityLog[]>(() =>
        this.feedRows().map((row) => mapActivityFeedRowToUi(row, this.userNames())),
    );

    /** Cursor of the next page, null on the last page */
    public nextCursor = signal<string | null>(null);

    /** Total matching activities from the API, null when it sends none */
    private totalCount = signal<number | null>(null);

    /** Y in "Showing X of Y items"; estimated from loaded rows when the API sends no total */
    public displayTotal = computed<number>(
        () =>
            this.totalCount() ??
            this.activities().length + (this.nextCursor() ? HOST_ACTIVITY_PAGE_SIZE : 0),
    );

    /** Whether the first page is loading, after a search or filter change too */
    public isLoading = signal<boolean>(true);

    /** Whether a Show More request is in flight */
    public isPageLoading = signal<boolean>(false);

    /** Id of the expanded row, null when all are collapsed */
    public expandedId = signal<string | null>(null);

    constructor() {
        this.initFeedStream();
    }

    /**
     * Expands the clicked row, or collapses it when already open.
     *
     * @param id - Row id
     */
    public toggleRow(id: string): void {
        this.expandedId.update((current) => (current === id ? null : id));
    }

    /**
     * Applies a search; terms under the minimum length clear it.
     *
     * @param term - Debounced search string
     */
    public onSearch(term: string): void {
        const trimmed = term.trim();
        const next = trimmed.length >= SEARCH_MIN_LENGTH ? trimmed : '';
        if (next === this.searchTerm()) return;

        this.resetPaging();
        this.searchTerm.set(next);
    }

    /**
     * Stores the checked Role, Module and Action options.
     *
     * @param groups - Filter by groups with their checked children.
     */
    public onFilterChange(groups: FilterOption[]): void {
        const checked: Record<string, boolean> = {};
        for (const group of groups) {
            for (const child of group.children ?? []) {
                if (child.id && child.checked) checked[child.id] = true;
            }
        }
        this.filterChecked.set(checked);
    }

    /**
     * Opens the toggled Filter by group and closes the others.
     *
     * @param node - The group that was toggled.
     */
    public onFilterExpandToggle(node: FilterOption): void {
        this.openFilterGroup.set(node.expanded ? (node.id ?? null) : null);
    }

    /** Loads the next page and appends it */
    public onShowMore(): void {
        const next = this.nextCursor();
        if (!next || this.isPageLoading()) return;

        this.isLoadMore = true;
        this.isPageLoading.set(true);
        this.cursor.set(next);
    }

    /**
     * Resolves the role tag modifier class.
     *
     * @param role - User role
     * @returns BEM modifier class
     */
    public roleClass(role: string): string {
        return `activity__tag--${HOST_ACTIVITY_ROLE_MODIFIERS[role] ?? 'default'}`;
    }

    /**
     * Resolves the action tag modifier class.
     *
     * @param action - Activity action
     * @returns BEM modifier class
     */
    public actionClass(action: string): string {
        return `activity__tag--${HOST_ACTIVITY_ACTION_MODIFIERS[action] ?? 'default'}`;
    }

    /**
     * Builds the Event section fields of an expanded row.
     *
     * @param activity - Activity row
     * @returns Label and value pairs
     */
    public eventFields(activity: UiActivityLog): ActivityLogDetailField[] {
        const { logId, module, target } = activity.details;
        return [
            { label: 'Log ID', value: logId },
            { label: 'Timestamp', value: formatActivityTimestamp(activity.createdAt) },
            { label: 'Module', value: module },
            { label: 'Target', value: target },
        ];
    }

    /**
     * Builds the Session section fields of an expanded row.
     *
     * @param activity - Activity row
     * @returns Label and value pairs
     */
    public sessionFields(activity: UiActivityLog): ActivityLogDetailField[] {
        const { ipAddress, device } = activity.details;
        return [
            { label: 'User', value: activity.user },
            { label: 'Role', value: activity.role },
            { label: 'IP Address', value: ipAddress },
            { label: 'Device', value: device },
        ];
    }

    /** Shows the skeleton and reloads from the first page with any open row collapsed */
    private resetPaging(): void {
        this.isLoadMore = false;
        this.isLoading.set(true);
        this.expandedId.set(null);
        this.cursor.set(null);
    }

    /**
     * Fetches the full names of user ids in the rows' field changes not resolved yet.
     *
     * @param rows - Feed rows of the loaded page
     * @returns The id and full name pairs, or nothing when every id is already resolved
     */
    private fetchUserNames(rows: ApiActivityFeedRow[]): Observable<[string, string][]> {
        const known = this.userNames();
        const ids = collectActivityUserIds(rows).filter((id) => !(id in known));
        if (!ids.length) return EMPTY;

        return forkJoin(ids.map((id) => this.fetchUserName(id)));
    }

    /**
     * Fetches a user's full name, falling back to the id when it fails or is blank.
     *
     * @param id - User id
     * @returns The id and full name pair
     */
    private fetchUserName(id: string): Observable<[string, string]> {
        return this.usersService.getUserById(id).pipe(
            map(({ data }): [string, string] => [
                id,
                `${data?.firstName ?? ''} ${data?.lastName ?? ''}`.trim() || id,
            ]),
            catchError(() => of<[string, string]>([id, id])),
        );
    }

    /** Subscribes to the host's activity feed that fills the table */
    private initFeedStream(): void {
        this.activityLogsService
            .getEntityFeedStream({
                type: HOST_ACTIVITY_ENTITY_TYPE,
                uuid$: toObservable(this.hostId),
                cursor$: toObservable(this.cursor),
                filters$: toObservable(this.filters),
                filters: { sort: 'desc' },
                limit: HOST_ACTIVITY_PAGE_SIZE,
            })
            .pipe(
                tap((page) => {
                    this.feedRows.update((rows) =>
                        this.isLoadMore ? [...rows, ...page.data] : page.data,
                    );
                    this.nextCursor.set(
                        page.meta?.nextCursor ?? page.meta?.pagination?.nextCursor ?? null,
                    );
                    this.totalCount.set(
                        page.meta?.pagination?.totalCount ?? page.meta?.totalCount ?? null,
                    );
                    this.isLoadMore = false;
                    this.isPageLoading.set(false);
                    this.isLoading.set(false);
                }),
                mergeMap((page) => this.fetchUserNames(page.data)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((entries) =>
                this.userNames.update((names) => ({ ...names, ...Object.fromEntries(entries) })),
            );
    }
}
