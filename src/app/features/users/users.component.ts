/** Third party imports */
import { DatePipe } from '@angular/common';
import {
    AfterViewInit,
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    OnInit,
    signal,
    TemplateRef,
    untracked,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, debounceTime, EMPTY, finalize, forkJoin, of, Subject } from 'rxjs';

/** Component imports */
import {
    ButtonComponent,
    ClientTypeName,
    FilterOperator,
    NtvTableCellDirective,
    PaginationInfoComponent,
    SortOrder,
    StatsCardComponent,
    StatsData,
    TableComponent,
    TableFilter,
    ToolbarAction,
} from '@shared';
import { FilterOption } from '@shared/components/filter-dropdown/filter-dropdown.component';
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
import { UserAppToolbarComponent } from './shared';

/** Local imports */
import {
    ApiPagination,
    ApiRole,
    ApiUser,
    ApiUsersAggregatedResponse,
    ApiUsersStats,
    AuthService,
    ExportService,
    SharedService,
    UsersService,
} from '@core';
import { SubNavbarService } from '@layouts/main-layout/components/sub-navbar/sub-navbar.service';
import { ToggleButton } from '@ntv360/component-pantry';
import { ToastService } from '@shared/components/toast/toast.service';
import { computeTrend, createTrendStat, searchHandler, withLoading } from '@shared/utils';
import {
    USERS_CONTROLS_BUTTONS,
    USERS_FILTER_NOTIFICATION_ID,
    USERS_FILTER_ROLE_ID,
    USERS_FILTER_STATUS_ID,
    USERS_STATS_CARDS,
    USERS_STATS_CUSTOM_COLORS,
    USERS_TABLE_COLUMNS,
} from './constants';
import { UiTableUser } from './interfaces';
import {
    extractCreatedByUserId,
    formatCreatedByResolvedName,
    getCreatedByDisplayLabel,
} from './users.utils';

@Component({
    selector: 'app-users',
    imports: [
        StatsCardComponent,
        ButtonComponent,
        TableComponent,
        NtvTableCellDirective,
        DatePipe,
        ConfirmationModalComponent,
        UserAppToolbarComponent,
        ToggleButton,
        PaginationInfoComponent,
    ],
    templateUrl: './users.component.html',
    styleUrl: './users.component.scss',
})
export class UsersComponent implements OnInit, AfterViewInit {
    /** Canonical stats keys from API response grouped by card type. */
    private readonly statsKeys = {
        superAdmin: ['superAdmin'],
        dealer: ['dealer'],
        dealerAdmin: ['dealerAdmin'],
    };

    /**
     * Local cache for resolved role names keyed by roleId.
     * Prevents duplicate role-detail requests for the same role.
     */
    private readonly roleNameByRoleId = new Map<string, string>();

    /**
     * Local cache for resolved creator names keyed by userId.
     * Prevents duplicate user-by-id requests for the same creator.
     */
    private readonly createdByNameByUserId = new Map<string, string>();

    /**
     * Layout constants
     */
    protected usersStats = signal<StatsData[]>(
        USERS_STATS_CARDS.map((card) => ({
            title: card.title,
            description: card.description,
            total: '',
            stats: [],
        })),
    );

    protected controlsButtons = USERS_CONTROLS_BUTTONS;
    protected usersTableColumns = USERS_TABLE_COLUMNS;

    /**
     * Loading indicator specifically for search requests triggered
     * from the users toolbar search input.
     *
     * Used to display the main table loader while searching
     * and while clearing the current search keyword.
     */
    protected isSearchingUsers = signal<boolean>(false);

    /**
     * Whether this is the first page load
     */
    private isInitialLoad = true;

    /**
     * Inject router service for navigation
     */
    private router = inject(Router);

    /**
     * Inject destroy ref to destroy subscriptions and trigger cancellation callbacks
     */
    private destroyRef = inject(DestroyRef);

    /**
     * Inject users service for users-related API calls
     */
    private usersService = inject(UsersService);

    /**
     * Inject auth service for role-based UI visibility.
     */
    private authService = inject(AuthService);

    /**
     * Inject shared service for shared API calls
     */
    private sharedService = inject(SharedService);

    /**
     * Inject sub-navbar service to programamtically project content into its view
     */
    private subNavbarService = inject(SubNavbarService);

    /** Shows confirmation toasts. */
    private toastService = inject(ToastService);

    /**
     * Inject service to perform export
     */
    private exportService = inject(ExportService);

    /**
     * Authenticated user traits shape used for role-based UI visibility.
     */
    private readonly currentUserTraits = this.authService.getUserTraits<{
        data?: { roleName?: string };
    }>();

    /**
     * Content reference to project into the sub-navbar component
     */
    protected subNavBarContent = viewChild<TemplateRef<any>>('subNavBarContent');

    /** Users shown in the table. */
    protected usersData = signal<UiTableUser[]>([]);

    /**
     * Holds the client-types options for filter by dropdown
     */
    protected filterByOptions = signal<FilterOption[]>([]);

    /**
     * Holds the selected user data, either for editing or for deleting
     */
    protected selectedUser = signal<UiTableUser | null>(null);

    /**
     * The debounced search keyword used to filter users by name or email.
     */
    protected searchKey = signal<string>('');

    /**
     * Filter parameters for querying users
     * Uses filter operators to build query conditions
     */
    private filterParams = signal<Record<string, FilterOperator>>({});

    /**
     * Field to sort by
     */
    private sortBy = signal<string | undefined>(undefined);

    /**
     * Sort order (ASC or DESC)
     */
    private sortOrder = signal<SortOrder | undefined>(undefined);

    /**
     * Pagination configuration for the users module.
     * Controls the current page, page size limit
     */
    protected pagination = signal<ApiPagination>({
        hasNextPage: true,
        hasPreviousPage: false,
        limit: 15,
        page: 1,
        totalCount: 0,
        totalPages: 0,
    });

    /**
     * Whether to show delete confirmation modal
     */
    protected showDeleteConfirmationModal = signal<boolean>(false);

    /**
     * Subject to handle debounced table state changes (filters, pagination)
     */
    private tableStateSubject = new Subject<TableFilter>();

    /** ================================ Loading Indicators ========================= */

    /**
     * Loading indicator both for loading and searching users
     */
    protected isLoadingUsers = signal<boolean>(false);

    /**
     * Loading indicator for fetching user client types.
     * Kept separate so table loading state is not affected.
     */
    protected isLoadingUserClientTypes = signal<boolean>(false);

    /**
     * Loading indicator for users stats cards.
     */
    protected isLoadingUserStats = signal<boolean>(false);

    /**
     * Loading indicator for filtering users using the table column filters
     */
    protected isColumnFiltering = signal<boolean>(false);

    /**
     * Loading indicator while resolving role names from role IDs.
     */
    protected isResolvingRoles = signal<boolean>(false);

    /**
     * Loading indicator while resolving created-by names from creator user IDs.
     */
    protected isResolvingCreatedBy = signal<boolean>(false);

    /**
     * Loading indicator for deleting users
     */
    protected isDeletingUsers = signal<boolean>(false);

    /**
     * Loading indicator for pagination append ("Show More") requests.
     */
    protected isPaginating = signal<boolean>(false);

    /**
     * Tracks pagination ("Show More") requests so loading uses overlay mode.
     */
    private isPaginationRequest = signal<boolean>(false);

    /**
     * Reactive users total count
     */
    protected totalUsersCount = computed(() => this.pagination()?.totalCount ?? 0);

    /**
     * Controls New User button visibility.
     * Hidden when current authenticated role is Dealer.
     */
    protected showNewUserButton = computed(
        () => (this.currentUserTraits?.data?.roleName ?? '') !== 'Dealer',
    );

    /**
     * Row navigation to `/users/:id` is enabled only for Super Admins (matches route guard).
     */
    protected canNavigateToUserDetails = computed(
        () => this.currentUserTraits?.data?.roleName === ClientTypeName.SUPER_ADMIN,
    );

    /**
     * Resolves users table height.
     * Uses auto height during active search and when row count is within page limit
     * so the table hugs content instead of reserving empty space.
     */
    protected usersTableHeight = computed(() => {
        const isSearching = !!this.searchKey();
        const isWithinPageLimit = this.totalUsersCount() <= this.pagination().limit;

        return isSearching || isWithinPageLimit ? 'auto' : '780px';
    });

    /**
     * Trigger for loading users.
     * Only triggers when filter parameters, page, or limit changes.
     * Prevents infinite loop when pagination metadata is updated.
     */
    private loadTrigger = computed(
        () => ({
            filterParams: this.filterParams(),
            page: this.pagination().page,
            limit: this.pagination().limit,
            sortBy: this.sortBy(),
            sortOrder: this.sortOrder(),
        }),
        {
            equal: (a, b) => JSON.stringify(a) === JSON.stringify(b),
        },
    );

    constructor() {
        /**
         * Search users based on debounced searchKey
         *
         * @remarks
         * Put it here as per convention since on every searchKey change, we need to re-trigger the searching
         * so we need to cancel the previous request so the latest searchKey will be the only one that will be processed
         *
         * @see {@link https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal} - not really angular but the behind the scene as to why
         */
        searchHandler(
            this.searchKey,
            (searchKey) => {
                const currentPagination = this.getTablePaginationParams();

                return this.usersService
                    .getAll({
                        ...currentPagination,
                        search: searchKey,
                        filters: this.filterParams(),
                    })
                    .pipe(withLoading(this.isSearchingUsers));
            },
            this.destroyRef,
            {
                next: (data) => {
                    this.updateUsersTable(data, false);
                },
                onEmpty: () => {},
                error: () => {},
            },
        );

        this.destroyRef.onDestroy(() => {
            this.subNavbarService.clearContent();
        });

        /**
         * Debounce table filter changes to prevent excessive API calls while typing
         */
        this.tableStateSubject
            .pipe(debounceTime(1000), takeUntilDestroyed(this.destroyRef))
            .subscribe((event) => {
                this.filterParams.update((prev) => {
                    let filters: Record<string, FilterOperator> = {};

                    // Preserve external filters
                    this.preserveState(prev, filters);

                    // Apply table column filters
                    filters = this.applyTableFilters(event.filters, filters);

                    return filters;
                });

                this.pagination.update((prev) => ({
                    ...prev,
                    page: event.page,
                    limit: event.pageSize,
                }));

                this.sortBy.set(event.sortField || undefined);
                this.sortOrder.set(event.sortOrder || undefined);
            });

        /**
         * Effect to load users and re-run when filterParams or pagination changes
         */
        effect(() => {
            const trigger = this.loadTrigger();
            untracked(() => {
                const isPaginationRequest = this.isPaginationRequest();
                let requestTrigger: 'initial' | 'pagination' | 'filter';
                if (this.isInitialLoad) {
                    requestTrigger = 'initial';
                    this.isInitialLoad = false;
                } else if (isPaginationRequest) requestTrigger = 'pagination';
                else requestTrigger = 'filter';

                if (isPaginationRequest) this.isPaginationRequest.set(false);

                this.loadUsers(
                    { page: trigger.page, limit: trigger.limit },
                    trigger.filterParams,
                    requestTrigger,
                    { sortBy: trigger.sortBy, sortOrder: trigger.sortOrder },
                );
            });
        });
    }

    /**
     * Fetch user client types on init
     */
    /**
     * @public
     * @description Initializes users page supporting data.
     * @returns void
     */
    public ngOnInit(): void {
        this.loadUserClientTypes();
        this.loadUserStats();
    }

    /**
     * Project the content into the sub-navbar component after view initializes
     */
    /**
     * @public
     * @description Projects toolbar content into sub-navbar after view initialization.
     * @returns void
     */
    public ngAfterViewInit(): void {
        if (this.subNavBarContent()) {
            this.subNavbarService.setContent(this.subNavBarContent()!);
        }
    }

    /**
     * On talble toolbar action  click (the button or controls above the table)
     * @param {ToolbarAction} name The name of the event
     */
    protected onToolbarAction(name: ToolbarAction): void {
        switch (name) {
            case ToolbarAction.EXPORT:
                this.exportUsersData();
                break;
            default:
                break;
        }
    }

    /**
     * Handles cell click — navigates to single-user details for Super Admins only.
     *
     * @returns void
     */
    protected onCellClick(cellData: { field: string; value: string; row: UiTableUser }): void {
        if (!this.canNavigateToUserDetails()) return;

        this.router.navigate(['/users', cellData.row.id], {
            state: { userData: cellData.row },
        });
    }

    /**
     * Handles table state changes (filtering, sorting, pagination)
     * Maps the table filters to the API filter parameters
     * @param {any} event The table state event
     */
    protected onTableStateChange(event: TableFilter): void {
        const currentFilters = this.filterParams();
        let nextFilters: Record<string, FilterOperator> = {};

        this.preserveState(currentFilters, nextFilters);

        // Apply table column filters
        nextFilters = this.applyTableFilters(event.filters, nextFilters);

        // Determine if filters have changed to decide whether to debounce
        const filtersChanged = JSON.stringify(nextFilters) !== JSON.stringify(currentFilters);
        const sortChanged =
            event.sortField !== this.sortBy() || event.sortOrder !== this.sortOrder();

        if (filtersChanged) this.tableStateSubject.next(event);
        else if (sortChanged) {
            this.sortBy.set(event.sortField || undefined);
            this.sortOrder.set(event.sortOrder || undefined);
            this.pagination.update((prev) => ({
                ...prev,
                page: event.page,
                limit: event.pageSize,
            }));
        } else {
            // No actual change — reset column filtering if it was set by a stale re-emission
            if (this.isColumnFiltering()) this.isColumnFiltering.set(false);

            this.pagination.update((prev) => ({
                ...prev,
                page: event.page,
                limit: event.pageSize,
            }));
        }
    }

    /**
     * On search change, triggers after a the set debounce time in the table toolbar component
     * @param {string} value The value of the search input
     */
    protected onSearchValueChange(value: string): void {
        this.isSearchingUsers.set(true);
        const searchValue = value.trim();

        this.pagination.update((prev) => ({
            ...prev,
            page: 1,
        }));

        this.searchKey.set(searchValue);

        if (!searchValue) {
            this.loadUsers(
                { page: 1, limit: this.pagination().limit },
                this.filterParams(),
                'search',
                { sortBy: this.sortBy(), sortOrder: this.sortOrder() },
            );
        }
    }

    /**
     * Handles applying date range filter on querying users
     *
     * @param {{start: Date, end: Date}} dates selected in the date range picker
     */
    protected onDatesChange(dates: { start: Date; end: Date }): void {
        this.isLoadingUsers.set(true);
        this.pagination.update((prev) => ({
            ...prev,
            page: 1,
        }));

        this.filterParams.update((filters) => {
            const updatedFilters = { ...filters };

            if (dates?.start && dates?.end) {
                updatedFilters['createdAt'] = {
                    _gte: dates.start.toISOString(),
                    _lte: dates.end.toISOString(),
                };
            } else {
                delete updatedFilters['createdAt'];
            }

            return updatedFilters;
        });
    }

    /**
     * Handles filter by option change — maps the checked Role / Status leaves to API filters
     *
     * @param {FilterOption[]} options The checked options, grouped under Role / Status
     */
    protected onFilterByOptionSelected(options: FilterOption[]): void {
        const leaves: FilterOption[] = options.flatMap((group) => group.children ?? [group]);
        const roleIds: string[] = leaves
            .filter((leaf) => leaf.checked && leaf.id === USERS_FILTER_ROLE_ID && leaf.value)
            .map((leaf) => leaf.value as string);
        const status = leaves.find((leaf) => leaf.checked && leaf.id === USERS_FILTER_STATUS_ID);
        const notification = leaves.find(
            (leaf) => leaf.checked && leaf.id === USERS_FILTER_NOTIFICATION_ID,
        );

        this.isLoadingUsers.set(true);
        this.pagination.update((prev) => ({
            ...prev,
            page: 1,
        }));

        this.filterParams.update((filters) => {
            const updatedFilters = { ...filters };
            if (roleIds.length)
                updatedFilters['userClientAssignments.clientTypeId'] = { _in: roleIds };
            else delete updatedFilters['userClientAssignments.clientTypeId'];

            // Never-verified accounts carry `null`, so Unverified is "not true" rather than false
            if (status)
                updatedFilters['emailVerified'] =
                    status.value === 'verified' ? { _eq: true } : { _ne: true };
            else delete updatedFilters['emailVerified'];

            if (notification)
                updatedFilters['userSettings.allowEmail'] = {
                    _eq: notification.value === 'on',
                };
            else delete updatedFilters['userSettings.allowEmail'];

            return updatedFilters;
        });
    }

    /**
     * Handles users table actions click
     *
     * @description
     * Performs certain operation based the emitted event, such as `Lock`, `Screenshot`, `Delete`
     *
     */
    protected onActionClick(event: { action: string; row: UiTableUser }): void {
        const { action, row } = event;
        switch (action) {
            case 'Lock':
                break;
            case 'Screenshot':
                break;
            case 'Delete':
                this.selectedUser.set(row);
                this.showDeleteConfirmationModal.set(true);
                break;
            default:
                break;
        }
    }

    /**
     * Handles enabling notification
     * @param {boolean} enable Whether to enable/disable email notification
     * @param {UiTableUser} row The user row data
     */
    protected enableNotification(enable: boolean, row: UiTableUser): void {
        this.usersData.update((users) =>
            users.map((user) =>
                user.id === row.id ? { ...user, enableEmailNotification: enable } : user,
            ),
        );
        this.toastService.success(
            `Email notifications turned ${enable ? 'on' : 'off'} for ${row.name}`,
        );
    }

    /**
     * Preserves external filter states (e.g., date ranges, client types)
     * by migrating them from the previous filter object into the newly constructed one.
     *
     * This prevents internal table state changes (like applying or clearing column filters)
     * from inadvertently wiping out filters applied by external UI controls.
     *
     * @param {Record<string, FilterOperator>} prevFilters - The active filter parameters before the change.
     * @param {Record<string, FilterOperator>} newFilters - The incoming filter parameters being constructed.
     * @returns {void} Mutates the `newFilters` object in place by appending the preserved filter keys.
     */
    private preserveState(
        prevFilters: Record<string, FilterOperator>,
        newFilters: Record<string, FilterOperator>,
    ): void {
        if (prevFilters['createdAt']) newFilters['createdAt'] = prevFilters['createdAt'];

        if (prevFilters['emailVerified'])
            newFilters['emailVerified'] = prevFilters['emailVerified'];

        if (prevFilters['userSettings.allowEmail']) {
            newFilters['userSettings.allowEmail'] = prevFilters['userSettings.allowEmail'];
        }

        if (prevFilters['userClientAssignments.clientTypeId']) {
            newFilters['userClientAssignments.clientTypeId'] =
                prevFilters['userClientAssignments.clientTypeId'];
        }
    }

    /**
     * Applies filters from the table component to the filter object for filtering users
     * @param {Record<string, string>} filters - The filters from the table component
     * @param {Record<string, FilterOperator>} nextFilters - The filter object to apply the filters to
     * @returns {Record<string, FilterOperator>} The filter object with the filters applied
     */
    private applyTableFilters(
        filters: Record<string, string>,
        nextFilters: Record<string, FilterOperator>,
    ): Record<string, FilterOperator> {
        Object.entries(filters).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== '') {
                nextFilters[key] = { _ilike: value };
            }
        });

        return nextFilters;
    }

    /**
     * Handles closing delete confirmation modal.
     * Closes the modal and clears the selectedUser
     */
    protected closeModal(): void {
        this.showDeleteConfirmationModal.set(false);
        this.selectedUser.set(null);
    }

    /**
     * Handles triggering next page request by updating pagination via showMoreRequeseted output
     */
    protected onShowMoreRequested(): void {
        this.isPaginationRequest.set(true);
        this.pagination.update((pagination) => ({
            ...pagination,
            page: pagination.page + 1,
        }));
    }

    /**
     * Handles confirming deleting user.
     * Deletes the selectedUser after confirming and hides the delete confirmation modal and clears the selectedUser
     */
    protected onConfirmDelete(): void {
        const selectedUser = this.selectedUser();
        if (selectedUser) this.deleteUser(selectedUser);
    }

    /**
     * Maps API response to the UI requirements
     * @param {ApiUsersAggregatedResponse} data The aggregated data from multiple endpoints
     */
    private mapDataToUI(data: ApiUsersAggregatedResponse, append = false): void {
        const { users } = data;

        const mappedUsers: UiTableUser[] = users.data.map((user: ApiUser) => {
            const contact = user.contactNumber;
            const sanitizedContact =
                !contact || contact === 'null' || contact === 'undefined' ? '--' : contact;

            return {
                id: user.userId,
                name: `${user.firstName} ${user.lastName}`,
                contactNumber: sanitizedContact,
                emailAddress: user.emailAddress,
                role: user.userClientAssignments?.[0]?.roleName || '--',
                clientType: user.userClientAssignments?.[0]?.clientTypeName,
                businessName: user.clientInformation?.businessName || '--',
                enableEmailNotification: user.userSettings?.allowEmail ?? false,
                status: user.emailVerified ? 'Verified' : 'Unverified',
                createdAt: user.createdAt ? new Date(user.createdAt) : 'N/A',
                createdBy: getCreatedByDisplayLabel(user, this.createdByNameByUserId),
            };
        });

        if (append) {
            this.usersData.update((usersData: UiTableUser[]) => {
                return [...usersData, ...mappedUsers];
            });
        } else {
            this.usersData.set(mappedUsers);
        }

        this.resolveAndApplyUserRoles(users.data);
        this.resolveAndApplyCreatedBy(users.data);
    }

    /**
     * Resolve role names using role IDs from user client assignments
     * and apply them to the currently displayed users table rows.
     *
     * @param {ApiUser[]} users The raw users from API response
     * @returns {void}
     */
    private resolveAndApplyUserRoles(users: ApiUser[]): void {
        const roleIdByUserId = new Map<string, string>();

        users.forEach((user) => {
            const roleId = this.extractRoleId(user);
            if (roleId) {
                roleIdByUserId.set(user.userId, roleId);
            }
        });

        const uniqueRoleIds = [...new Set(roleIdByUserId.values())];

        if (uniqueRoleIds.length === 0) {
            return;
        }

        // Apply already-cached role names immediately.
        this.usersData.update((existingUsers) =>
            existingUsers.map((userRow) => {
                const roleId = roleIdByUserId.get(userRow.id);
                if (!roleId) {
                    return userRow;
                }

                const cachedRoleName = this.roleNameByRoleId.get(roleId);
                if (!cachedRoleName) {
                    return userRow;
                }

                return {
                    ...userRow,
                    role: cachedRoleName,
                };
            }),
        );

        const missingRoleIds = uniqueRoleIds.filter((roleId) => !this.roleNameByRoleId.has(roleId));

        if (missingRoleIds.length === 0) {
            return;
        }

        this.isResolvingRoles.set(true);

        forkJoin(
            missingRoleIds.map((roleId) =>
                this.usersService.getRoleById(roleId).pipe(
                    catchError(() => {
                        return of({
                            data: {
                                roleId,
                                roleCode: '',
                                roleName: 'N/A',
                            } as ApiRole,
                        });
                    }),
                ),
            ),
        )
            .pipe(
                finalize(() => this.isResolvingRoles.set(false)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((roleResponses) => {
                roleResponses.forEach((response) => {
                    const roleData = response.data as ApiRole | undefined;
                    if (roleData?.roleId) {
                        this.roleNameByRoleId.set(roleData.roleId, roleData.roleName ?? 'N/A');
                    }
                });

                this.usersData.update((existingUsers) =>
                    existingUsers.map((userRow) => {
                        const roleId = roleIdByUserId.get(userRow.id);
                        if (!roleId) {
                            return userRow;
                        }

                        return {
                            ...userRow,
                            role: this.roleNameByRoleId.get(roleId) ?? 'N/A',
                        };
                    }),
                );
            });
    }

    /**
     * Resolves creator names using the `createdBy` user IDs and applies them to table rows.
     *
     * @param {ApiUser[]} users The raw users from API response
     * @returns {void}
     */
    private resolveAndApplyCreatedBy(users: ApiUser[]): void {
        const createdByUserIdByUserId = new Map<string, string>();

        users.forEach((user) => {
            const creatorUserId = extractCreatedByUserId(user);
            if (creatorUserId) {
                createdByUserIdByUserId.set(user.userId, creatorUserId);
            }
        });

        const uniqueCreatorIds = [...new Set(createdByUserIdByUserId.values())];

        if (uniqueCreatorIds.length === 0) return;

        // Apply already-cached creator names immediately.
        this.usersData.update((existingUsers) =>
            existingUsers.map((userRow) => {
                const creatorId = createdByUserIdByUserId.get(userRow.id);
                if (!creatorId) return userRow;

                const cachedCreatorName = this.createdByNameByUserId.get(creatorId);
                if (!cachedCreatorName) return userRow;

                return {
                    ...userRow,
                    createdBy: cachedCreatorName,
                };
            }),
        );

        const missingCreatorIds = uniqueCreatorIds.filter(
            (creatorId) => !this.createdByNameByUserId.has(creatorId),
        );

        if (missingCreatorIds.length === 0) return;

        this.isResolvingCreatedBy.set(true);

        forkJoin(
            missingCreatorIds.map((creatorId) =>
                this.usersService.getUserById(creatorId).pipe(
                    catchError(() => {
                        return of({
                            data: {
                                userId: creatorId,
                                firstName: 'N/A',
                                lastName: '',
                            } as ApiUser,
                        });
                    }),
                ),
            ),
        )
            .pipe(
                finalize(() => this.isResolvingCreatedBy.set(false)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((creatorResponses) => {
                creatorResponses.forEach((response) => {
                    const creatorData = response.data as ApiUser | undefined;
                    if (!creatorData?.userId) return;

                    const fullName = formatCreatedByResolvedName(
                        creatorData.firstName,
                        creatorData.lastName,
                    );
                    this.createdByNameByUserId.set(creatorData.userId, fullName);
                });

                this.usersData.update((existingUsers) =>
                    existingUsers.map((userRow) => {
                        const creatorId = createdByUserIdByUserId.get(userRow.id);
                        if (!creatorId) return userRow;

                        return {
                            ...userRow,
                            createdBy: this.createdByNameByUserId.get(creatorId) ?? 'N/A',
                        };
                    }),
                );
            });
    }

    /**
     * Extracts the role ID from a user client assignment.
     *
     * @param {ApiUser} user The user entity with optional assignments
     * @returns {string | null} The role ID, if available
     */
    private extractRoleId(user: ApiUser): string | null {
        const roleIdValue = user.userClientAssignments?.[0]?.roleId;

        if (!roleIdValue) return null;

        return typeof roleIdValue === 'string' ? roleIdValue : null;
    }

    /**
     * Updates users table rows and pagination metadata from the latest API response.
     *
     * @param {ApiUsersAggregatedResponse['users']} usersResponse The users API response payload
     * @param {boolean} append Whether to append rows to existing records
     * @returns {void}
     */
    private updateUsersTable(
        usersResponse: ApiUsersAggregatedResponse['users'],
        append: boolean,
    ): void {
        const latestPagination = usersResponse.meta.pagination;
        const currentPagination = this.pagination();

        if (JSON.stringify(latestPagination) !== JSON.stringify(currentPagination)) {
            this.pagination.set(latestPagination);
        }

        this.mapDataToUI({ users: usersResponse }, append);
    }

    /**
     * Returns safe pagination params for users list requests.
     * Ensures only page/limit are sent to the API.
     *
     * @returns {{ page: number; limit: number }} Normalized list pagination params
     */
    private getTablePaginationParams(): { page: number; limit: number } {
        const currentPagination = this.pagination();
        return {
            page: currentPagination.page,
            limit: currentPagination.limit,
        };
    }

    /**
     * Loads users stats cards data from API and maps counts as whole numbers.
     *
     * @returns {void}
     */
    private loadUserStats(): void {
        this.usersService
            .getStats()
            .pipe(
                withLoading(this.isLoadingUserStats),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((response) => {
                this.usersStats.set(this.mapStatsData(response.data));
            });
    }

    /**
     * Maps API users stats payload into stats cards values.
     *
     * @param {ApiUsersStats} apiStats Users stats payload from API
     * @returns {StatsData[]} Stats card data with whole-number totals
     */
    private mapStatsData(apiStats: ApiUsersStats): StatsData[] {
        const totalStats = this.resolveStatsBucket(apiStats, ['all']);
        const superAdminStats = this.resolveStatsBucket(apiStats, this.statsKeys.superAdmin);
        const dealerStats = this.resolveStatsBucket(apiStats, this.statsKeys.dealer);
        const dealerAdminStats = this.resolveStatsBucket(apiStats, this.statsKeys.dealerAdmin);

        return USERS_STATS_CARDS.map((card) => {
            switch (card.title) {
                case 'Total Users':
                    return this.buildWeeklyStatsCard(
                        card,
                        'users',
                        USERS_STATS_CUSTOM_COLORS['totalUsers'],
                        totalStats,
                    );
                case 'Super Admins':
                    return this.buildWeeklyStatsCard(
                        card,
                        'shield',
                        USERS_STATS_CUSTOM_COLORS['superAdmins'],
                        superAdminStats,
                    );
                case 'Dealers Admin':
                    return this.buildWeeklyStatsCard(
                        card,
                        'user-plus',
                        USERS_STATS_CUSTOM_COLORS['dealerAdmins'],
                        dealerAdminStats,
                    );
                case 'Dealers':
                    return this.buildWeeklyStatsCard(
                        card,
                        'buildings',
                        USERS_STATS_CUSTOM_COLORS['dealers'],
                        dealerStats,
                    );
                default:
                    return card as StatsData;
            }
        });
    }

    /**
     * Helper to build the standard "Weekly" stats cards: Last Week vs the week before and
     * This Week vs last week, as percentage trend pills.
     *
     * @param card Base card configuration
     * @param iconKey Icon sprite key
     * @param customColor Hex color
     * @param bucket The resolved stats bucket
     * @returns {StatsData} Fully formed stats card
     */
    private buildWeeklyStatsCard(
        card: { readonly title: string; readonly description: string },
        iconKey: string,
        customColor: { iconColor: string; bgColor: string },
        bucket: { overall: number; thisWeek: number; lastWeek: number; twoWeeksAgo: number },
    ): StatsData {
        const lastWeekTrend = computeTrend(bucket.lastWeek, bucket.twoWeeksAgo);
        const thisWeekTrend = computeTrend(bucket.thisWeek, bucket.lastWeek);

        return {
            ...card,
            iconKey,
            customColor,
            total: String(bucket.overall),
            stats: [
                createTrendStat('Last Week', String(lastWeekTrend.value), lastWeekTrend.direction),
                createTrendStat('This Week', String(thisWeekTrend.value), thisWeekTrend.direction),
            ],
        };
    }

    /**
     * Resolves a stats bucket from one of the provided keys.
     *
     * @param {ApiUsersStats} stats Stats payload
     * @param {string[]} keys Candidate keys to check in order
     * @returns {{ thisWeek: number; lastWeek: number; twoWeeksAgo: number; overall: number }} Normalized bucket
     */
    private resolveStatsBucket(
        stats: ApiUsersStats,
        keys: string[],
    ): { thisWeek: number; lastWeek: number; twoWeeksAgo: number; overall: number } {
        for (const key of keys) {
            const bucket = stats[key];
            if (bucket) {
                return {
                    thisWeek: bucket.thisWeek ?? 0,
                    lastWeek: bucket.lastWeek ?? 0,
                    twoWeeksAgo: bucket.twoWeeksAgo ?? 0,
                    overall: bucket.overall ?? 0,
                };
            }
        }

        return {
            thisWeek: 0,
            lastWeek: 0,
            twoWeeksAgo: 0,
            overall: 0,
        };
    }

    /**
     * Create new user on a new page
     */
    protected onCreateNewUser(): void {
        this.router.navigate(['/users', 'create']);
    }

    /**
     * Export users data
     */
    private exportUsersData(): void {
        this.toastService.info(`Exporting ${this.usersData().length} users to Excel…`);
        this.exportService.exportToCsv(this.usersData(), 'users');
    }

    /** ======================== Utilities ============================ */

    /** Confirmation text shown in the delete dialog for the selected user. */
    protected resolveDeleteMessage(): string {
        const user = this.selectedUser();
        if (!user) return '';
        return `Are you sure you want to delete “${user.name}”? They will lose access to NTV360. This action cannot be undone.`;
    }

    /** ================================= API CALLS ================================ */

    /**
     * Load paginated users, set loading signal, and maps API response to the UI requirement
     *
     * @returns {void}
     */
    private loadUsers(
        pagination: { limit: number; page: number },
        filter: Record<string, FilterOperator>,
        trigger: 'initial' | 'pagination' | 'filter' | 'search' = 'initial',
        sort?: { sortBy?: string; sortOrder?: SortOrder },
    ): void {
        const loading =
            trigger === 'initial'
                ? this.isLoadingUsers
                : trigger === 'pagination'
                  ? this.isPaginating
                  : trigger === 'search'
                    ? this.isSearchingUsers
                    : this.isColumnFiltering;

        forkJoin({
            users: this.usersService.getAll({
                ...pagination,
                filters: filter,
                search: this.searchKey(),
                sortBy: sort?.sortBy,
                sortOrder: sort?.sortOrder,
            }),
        })
            .pipe(
                withLoading(loading),
                finalize(() => {
                    this.isLoadingUsers.set(false);
                    this.isColumnFiltering.set(false);
                    this.isSearchingUsers.set(false);
                    this.isPaginating.set(false);
                }),
                catchError(() => EMPTY),

                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (data: ApiUsersAggregatedResponse) => {
                    this.updateUsersTable(data.users, pagination.page > 1);
                },
            });
    }

    /**
     * Retrieves all user client types for the filter by user dropdown
     */
    private loadUserClientTypes(): void {
        this.sharedService
            .getAllClientTypes()
            .pipe(
                withLoading(this.isLoadingUserClientTypes),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (data) => {
                    this.filterByOptions.set(
                        data.data.map((clientType) => ({ label: clientType.clientTypeName })),
                    );
                },
            });
    }

    /**
     * Deletes a user, then reloads the list and confirms with a toast.
     *
     * @param user - The user row to delete.
     */
    private deleteUser(user: UiTableUser): void {
        this.usersService
            .delete(user.id)
            .pipe(
                withLoading(this.isDeletingUsers),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.showDeleteConfirmationModal.set(false);
                    this.selectedUser.set(null);
                    this.toastService.success(`${user.name} was deleted`);
                    this.reloadUsersAfterDelete();
                    this.loadUserStats();
                },
            });
    }

    /**
     * Reloads the users table after delete operations.
     * Resets to first page so table data is replaced (not appended).
     *
     * @returns {void}
     */
    private reloadUsersAfterDelete(): void {
        const currentPagination = this.pagination();

        if (currentPagination.page !== 1) {
            // Let the existing effect handle reloading when pagination changes.
            this.pagination.set({
                ...currentPagination,
                page: 1,
            });
            return;
        }

        // If already on first page, trigger a direct refresh.
        this.loadUsers(
            {
                page: currentPagination.page,
                limit: currentPagination.limit,
            },
            this.filterParams(),
            'initial',
        );
    }
}
