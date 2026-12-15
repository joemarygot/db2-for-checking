/** Angular Imports */
import { ScrollDispatcher } from '@angular/cdk/scrolling';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    OnDestroy,
    OnInit,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { rxResource, takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, EMPTY, forkJoin, map, Observable, of, switchMap } from 'rxjs';

/** Core Imports */
import {
    ApiLicense,
    DealerService,
    DeviceControlService,
    ExportService,
    HostsService,
    LicenseQueryParams,
    LicensesService,
    PlayerEventsSocketService,
    PlaylistScreensService,
    ScreensService,
    TimezoneService,
    UsersService,
} from '@core';
import { MainLayoutStore, SubNavbarService } from '@layouts/main-layout';

/** Component imports */
import {
    Button,
    Card,
    ErrorStateConfig,
    ErrorStates,
    Popover,
    TabHeader,
    Tabs,
} from '@ntv360/component-pantry';
import { EditHostModalComponent } from '../edit-host-modal/edit-host-modal.component';
import { ActivityComponent, ContentsComponent, HostAdvertisersComponent } from './tabs';

/** Local imports */
import { ApiDealerLicense, DealerLicenseQueryParams } from '@core/services/dealer/dealer.interface';
import {
    ApiHostLicenseStats,
    ApiHostLocation,
    HostStatsBucket,
} from '@core/services/hosts/hosts.interfaces';
import {
    LicenseStatusFilter,
    UpdateLicenseDto,
} from '@core/services/licenses/licenses.interfaces';
import { UILicense } from '@features';
import { DEFAULT_CHANNEL_THUMBNAIL_PATH } from '@features/channels/channels.util';
import { EditInstallDateModalComponent } from '@features/dealers/components/edit-install-date-modal/edit-install-date-modal.component';
import { EditLicenseAliasModalComponent } from '@features/dealers/components/edit-license-alias-modal/edit-license-alias-modal.component';
import {
    HostLicenseDateEdit,
    HostLicenseDateField,
    SingleHostActionResultModal,
    SingleHostDeviceAction,
    SingleHostDeviceActionRequest,
    SingleHostErrorVariant,
    SingleHostImageUploadEvent,
    SingleHostLicenseActionClick,
    SingleHostLicenseCellClick,
    SingleHostLicensePagination,
    SingleHostQuickAction,
    SingleHostQuickActionItem,
    SingleHostQuickActionOption,
    SingleHostResolvedNames,
    UIHostData,
    UIHostLicenseRow,
} from '@features/hosts/interface';
import { toPushResultModal } from '@features/playlists/utils/push-updates.util';

import {
    BusinessHoursPopoverComponent,
    ConfirmationModalComponent,
    EmptyComponent,
    FilterDropdownComponent,
    FilterOption,
    LicensePickerModalComponent,
    NtvTableCellDirective,
    StatsCardComponent,
    TablePanelComponent,
    TableToolbarButton,
    UIAssignableLicense,
    UploaderComponent,
} from '@shared';
import { SVG_ICONS } from '@shared/constants';
import { Stats, StatsData, TableColumn } from '@shared/interfaces';
import { QueryFilter } from '@shared/interfaces/filter-operator.interface';
import {
    buildBusinessHoursSchedule,
    computeTrend,
    createTrendStat,
    fetchAllBatch,
    findBusinessHoursToday,
    formatBusinessDayHours,
    formatDateMedium,
    formatDateOnly,
    Logger,
    parseBusinessHours,
    toValidDate,
    withLoading,
} from '@shared/utils';
import {
    EMPTY_STATS_BUCKET,
    HOST_TAG_COLORS,
    LICENSE_COLUMNS_TAB,
    QUICK_ACTION_OPTIONS,
    SINGLE_HOST_BACK_PATH,
    SINGLE_HOST_DEVICE_ACTION_COPY,
    SINGLE_HOST_ERROR_STATES,
    SINGLE_HOST_HOME_PATH,
    SINGLE_HOST_LICENSE_BATCH_SIZE,
    SINGLE_HOST_LICENSE_ACCENT_COLORS,
    SINGLE_HOST_LICENSE_PAGINATION,
    SINGLE_HOST_LICENSE_SEARCH_DEBOUNCE_MS,
    SINGLE_HOST_LICENSE_SEARCH_FIELDS,
    SINGLE_HOST_LICENSE_STATUS_TAGS,
    SINGLE_HOST_NO_LICENSES_TOOLTIP,
    SINGLE_HOST_STATUS_FILTER_GROUP_ID,
    SINGLE_HOST_STATUS_FILTER_OPTIONS,
    SINGLE_HOST_TABS,
    SINGLE_HOST_TYPE_FILTER_GROUP_ID,
    SINGLE_HOST_TYPE_FILTER_ID_PREFIX,
    SINGLE_HOST_UNASSIGN_HINT,
} from '../../constants';
import { toHostLicenseLabel, toRebootResultModal, toSingleHostErrorVariant } from '../../utils';

@Component({
    selector: 'app-single-host',
    imports: [
        Card,
        StatsCardComponent,
        Tabs,
        Button,
        ActivityComponent,
        ContentsComponent,
        HostAdvertisersComponent,
        FilterDropdownComponent,
        TablePanelComponent,
        NtvTableCellDirective,
        EditHostModalComponent,
        EditInstallDateModalComponent,
        EditLicenseAliasModalComponent,
        EmptyComponent,
        Popover,
        LicensePickerModalComponent,
        ConfirmationModalComponent,
        UploaderComponent,
        ErrorStates,
        BusinessHoursPopoverComponent,
    ],
    templateUrl: './single-host.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './single-host.component.scss',
})
export class SingleHostComponent implements OnInit, OnDestroy {
    /** Service in managing hosts-related API calls */
    private hostsService = inject(HostsService);

    /** Service in managing export operations */
    private exportService = inject(ExportService);

    /** Service in managing licenses-related data and API calls */
    private licensesService = inject(LicensesService);

    /** Service in managing dealer-related API calls */
    private dealerService = inject(DealerService);

    /** Injected users service for user-related API operations. */
    private usersService = inject(UsersService);

    /** Injected device control service for sending Reboot to the host's licenses. */
    private deviceControlService = inject(DeviceControlService);

    /** Injected playlist screens service for pushing Content Update to the host's licenses. */
    private playlistScreensService = inject(PlaylistScreensService);

    /** Injected player events socket, which reports each device's Content Update outcome. */
    private playerEventsSocketService = inject(PlayerEventsSocketService);

    /** Injected screens service for resolving screen type names. */
    private screensService = inject(ScreensService);

    /** Injected timezone service for resolving the host's timezone name. */
    private timezoneService = inject(TimezoneService);

    /** Injected sub-navbar service for hiding the date range on this page. */
    private subNavbarService = inject(SubNavbarService);

    /** Injected activated route for reading the host id. */
    private route = inject(ActivatedRoute);

    /** Sends the error states' Go Back button to the hosts list. */
    private router = inject(Router);

    /** Injected DestroyRef for automated cleanup of RxJS subscriptions. */
    private destroyRef = inject(DestroyRef);

    /** Injected scroll dispatcher for closing the quick action popover on scroll. */
    private scrollDispatcher: ScrollDispatcher = inject(ScrollDispatcher);

    /** Column definitions for the license table. */
    protected readonly licenseColumns: TableColumn[] = LICENSE_COLUMNS_TAB;

    /** Tab headers; License is the default. */
    protected readonly tabs: TabHeader[] = SINGLE_HOST_TABS;

    /** Items in the gear icon's quick action menu. */
    protected readonly quickActionOptions: readonly SingleHostQuickActionOption[] =
        QUICK_ACTION_OPTIONS;

    /** Copy for each fullscreen error state. */
    protected readonly errorStates: Record<SingleHostErrorVariant, ErrorStateConfig> =
        SINGLE_HOST_ERROR_STATES;

    /** Page the 404 error state's Go Home button opens. */
    protected readonly homePath: string = SINGLE_HOST_HOME_PATH;

    /** Sprite symbol ids keyed by icon name. */
    protected icons: typeof SVG_ICONS = SVG_ICONS;

    /** Path to the shared SVG sprite. */
    protected spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Chip colors cycled across the header tags. */
    protected readonly tagColors: string[] = HOST_TAG_COLORS;

    /** View Child for the quick action popover */
    protected quickActionPopover = viewChild<Popover>('quickActionPopover');

    /** The host data to be displayed. */
    protected hostData = signal<UIHostData | null>(null);

    /** Raw API host data passed to the edit modal for pre-filling the form. */
    protected rawHostData = signal<ApiHostLocation | null>(null);

    /** Whether the host details are loading. */
    protected isLoading = signal<boolean>(true);

    /** Error state shown in place of the page when the host fails to load; null once it loads. */
    protected readonly loadErrorVariant = signal<SingleHostErrorVariant | null>(null);

    /** Whether the uploader for replacing the profile image is open. */
    protected showHostImageUploader = signal<boolean>(false);

    /** Whether a replaced profile image is uploading. */
    protected isHostImageSaving = signal<boolean>(false);

    /** Error shown under the profile image, or null when none. */
    protected hostImageError = signal<string | null>(null);

    /** Index of the selected tab. */
    protected activeTab = signal<number>(0);

    /** Legend shown beside the License Data table title. */
    protected readonly licenseStatusTags = SINGLE_HOST_LICENSE_STATUS_TAGS;

    /** Row rail colour per license status. */
    protected readonly licenseStatusColors = SINGLE_HOST_LICENSE_ACCENT_COLORS;

    /** Whether the Edit Host modal is open. */
    protected isEditModalVisible = signal<boolean>(false);

    /** Licenses loaded into the table so far, across Show More pages. */
    private licenseData = signal<UILicense[]>([]);

    /** Screen type names keyed by screen type id, for the Type column. */
    private screenTypeNames = signal<Record<string, string>>({});

    /** Rows checked in the license table, used by Export, Content Update and Reboot. */
    private selectedRows = signal<UIHostLicenseRow[]>([]);

    /** Whether the first page of licenses is loading. */
    protected isLicensesLoading = signal<boolean>(true);

    /** Licenses on the host from the last unsearched response; null until one arrives. */
    private readonly hostLicenseTotal = signal<number | null>(null);

    /** Page and page size requested from the licenses API, and the host's license total. */
    protected readonly pagination = signal<SingleHostLicensePagination>({
        ...SINGLE_HOST_LICENSE_PAGINATION,
    });

    /** Page requested from the licenses API; settles on its own so a new total doesn't refetch. */
    private readonly page = computed<number>(() => this.pagination().page);

    /** License rows requested per page. */
    private readonly limit = computed<number>(() => this.pagination().limit);

    /** Whether the in-flight request is a Show More append rather than a fresh load. */
    private isLoadMore: boolean = false;

    /** Whether a Show More page is loading, driving the table's overlay spinner. */
    private isShowMoreLoading = signal<boolean>(false);

    /** Current License tab search text. */
    private searchTerm = signal<string>('');

    /** Whether a search is waiting on its results, driving the table's overlay spinner. */
    private readonly isSearching = signal<boolean>(false);

    /** Bumped to refetch the licenses. */
    private refreshTrigger = signal<number>(0);

    /** This host's license stats from the API, or null until loaded (or when the fetch fails). */
    private hostStats = signal<ApiHostLicenseStats | null>(null);

    /** Whether the stat cards are loading. */
    protected isStatsLoading = signal<boolean>(true);

    /** Bumped to refetch the stat cards alone, without resetting the table. */
    private statsRefreshTrigger = signal<number>(0);

    /** The date cell being edited, or null when the date modal is closed. */
    protected editingDateCell = signal<HostLicenseDateEdit | null>(null);

    /** License row whose alias is open in the edit-alias modal; null keeps it closed. */
    protected editingAliasRow = signal<UIHostLicenseRow | null>(null);

    /** Whether an alias save is in flight. */
    protected isSavingAlias = signal<boolean>(false);

    /** Error shown in the edit-alias modal after a failed save. */
    protected aliasSaveError = signal<string | null>(null);

    /** Whether a date edit is saving. */
    protected isSavingDate = signal<boolean>(false);

    /** Error shown in the date modal, or null when none. */
    protected dateSaveError = signal<string | null>(null);

    /** Whether the Assign License modal is open. */
    protected isAssignModalVisible = signal<boolean>(false);

    /** Unassigned licenses listed in the Assign License modal. */
    protected assignableLicenses = signal<UIAssignableLicense[]>([]);

    /** Whether the unassigned licenses are loading. */
    protected isAssignableLoading = signal<boolean>(false);

    /** Whether an assign request is in flight. */
    protected isAssigning = signal<boolean>(false);

    /** Error shown in the Assign License modal, or null when none. */
    protected assignError = signal<string | null>(null);

    /** Whether the "License assignment successful!" confirmation is showing. */
    protected showAssignSuccessModal = signal<boolean>(false);

    /** Whether the Unassign License modal is open. */
    protected readonly isUnassignModalVisible = signal<boolean>(false);

    /** Error shown in the Unassign License modal, or null when none. */
    protected readonly unassignError = signal<string | null>(null);

    /** Whether the "License unassignment successful!" confirmation is showing. */
    protected readonly showUnassignSuccessModal = signal<boolean>(false);

    /** Ids sent to the unassign resource; undefined keeps it idle. */
    private readonly unassignPayload = signal<string[] | undefined>(undefined);

    /** Device action awaiting confirmation, or null when its confirmation is closed. */
    protected readonly pendingDeviceAction = signal<SingleHostDeviceAction | null>(null);

    /** Confirmed device action sent to the device action resource; undefined keeps it idle. */
    private readonly deviceActionRequest = signal<SingleHostDeviceActionRequest | undefined>(
        undefined,
    );

    /** Result modal shown once a quick action settles; null keeps it closed. */
    protected readonly actionResultModal = signal<SingleHostActionResultModal | null>(null);

    /** Id of the host whose licenses are listed, set once the route id is read. */
    private licenseHostId = signal<string>('');

    /** Checked state of the License tab's Filter by options, keyed by option id. */
    private licenseFilterChecked = signal<Record<string, boolean>>({});

    /** Expanded state of the License tab's Filter by groups, keyed by group id. */
    private licenseFilterExpanded = signal<Record<string, boolean>>({});

    /** The License tab's Filter by dropdown, forwarded to the toolbar for its chips row. */
    protected licenseFilterDropdown = viewChild(FilterDropdownComponent);

    /** Status and Type groups of the Filter by dropdown, with the checked and expanded state. */
    protected licenseFilterTree = computed<FilterOption[]>(() => {
        const checked = this.licenseFilterChecked();
        const expanded = this.licenseFilterExpanded();
        const typeOptions = Object.entries(this.screenTypeNames()).map(([id, name]) => ({
            id: `${SINGLE_HOST_TYPE_FILTER_ID_PREFIX}${id}`,
            label: name,
        }));

        return [
            {
                id: SINGLE_HOST_STATUS_FILTER_GROUP_ID,
                label: 'Status',
                children: SINGLE_HOST_STATUS_FILTER_OPTIONS.map((option) => ({
                    id: option.id,
                    label: option.label,
                })),
            },
            {
                id: SINGLE_HOST_TYPE_FILTER_GROUP_ID,
                label: 'Type',
                children: typeOptions,
            },
        ].map((group) => ({
            ...group,
            expanded: expanded[group.id] ?? false,
            children: group.children.map((child) => ({ ...child, checked: !!checked[child.id] })),
        }));
    });

    /** `licenseStatus` values of the checked Status options, or null when none is checked. */
    private selectedLicenseStatuses = computed<LicenseStatusFilter[] | null>(() => {
        const checked = this.licenseFilterChecked();
        const statuses = SINGLE_HOST_STATUS_FILTER_OPTIONS.filter(
            (option) => checked[option.id],
        ).map((option) => option.value);
        return statuses.length ? statuses : null;
    });

    /** Stream of the license filters sent with every request: this host plus the checked Types. */
    private licenseFilters$: Observable<QueryFilter> = toObservable(
        computed((): QueryFilter => {
            const checked = this.licenseFilterChecked();
            const typeIds = Object.keys(checked)
                .filter((id) => checked[id] && id.startsWith(SINGLE_HOST_TYPE_FILTER_ID_PREFIX))
                .map((id) => id.slice(SINGLE_HOST_TYPE_FILTER_ID_PREFIX.length));
            const filters: QueryFilter = { hostLocationId: { _eq: this.licenseHostId() } };
            if (typeIds.length) filters['screen.screenTypeId'] = { _in: typeIds };
            return filters;
        }),
    );

    /** Stream of {@link selectedLicenseStatuses}. */
    private licenseStatus$: Observable<LicenseStatusFilter[] | null> = toObservable(
        this.selectedLicenseStatuses,
    );

    /** Stream of {@link searchTerm}. */
    private searchTerm$: Observable<string> = toObservable(this.searchTerm);

    /** Stream of {@link refreshTrigger}. */
    private refresh$: Observable<number> = toObservable(this.refreshTrigger);

    /** Stream of {@link statsRefreshTrigger}. */
    private statsRefresh$: Observable<number> = toObservable(this.statsRefreshTrigger);

    /** Stream of {@link page}. */
    private page$: Observable<number> = toObservable(this.page);

    /** Stream of {@link limit}. */
    private limit$: Observable<number> = toObservable(this.limit);

    /** Table rows with the Type name, empty-cell placeholders and formatted install dates resolved. */
    protected licenseRows = computed<UIHostLicenseRow[]>(() => {
        const names = this.screenTypeNames();

        return this.licenseData().map((license) => ({
            ...license,
            type: (license.screenTypeId ? names[license.screenTypeId] : undefined) ?? '—',
            internetType: license.internetType || '—',
            macAddress: license.macAddress || '—',
            installationDate: formatDateMedium(license.installDateRaw),
            installRequestDate: formatDateMedium(license.installRequestDateRaw),
        }));
    });

    /** Whether the table's overlay spinner shows, for a Show More page or a search. */
    protected readonly isTableOverlayLoading = computed<boolean>(
        () => this.isShowMoreLoading() || this.isSearching(),
    );

    /** Buttons shown in the license table toolbar. */
    protected toolbarButtons = computed<TableToolbarButton[]>(() => {
        return [
            {
                buttonName: 'Export',
                icon: 'export',
                variant: 'accent',
            },
            {
                buttonName: 'Unassign',
                icon: SVG_ICONS['quickUnassign'],
                variant: 'secondary',
                disabled: this.selectedRows().length === 0,
            },
        ];
    });

    /** Hint beside the Filter by button. */
    protected readonly unassignHint: string = SINGLE_HOST_UNASSIGN_HINT;

    /** License Status, License Usage Trend and Newly Activated cards, from the host stats API. */
    protected statsData = computed<StatsData[]>(() => {
        const stats = this.hostStats();
        const online = stats?.statusCount.online ?? 0;
        const offline = stats?.statusCount.offline ?? 0;
        const usage = stats?.usageTrend ?? EMPTY_STATS_BUCKET;
        const activated = stats?.newlyActivated ?? EMPTY_STATS_BUCKET;

        return [
            {
                title: 'License Status',
                description: 'Overview of all active, inactive, and unassigned licenses.',
                iconKey: this.icons['barcode'],
                customColor: { iconColor: '#3ADB30', bgColor: 'rgba(58, 219, 48, 0.12)' },
                total: (online + offline).toString(),
                stats: [
                    { label: 'Online', value: online.toString(), colorClass: 'text-success-main' },
                    { label: 'Offline', value: offline.toString(), colorClass: 'text-danger-main' },
                ],
            },
            {
                title: 'License Usage Trend',
                description: 'Tracks license usage growth or decline compared to last week.',
                iconKey: this.icons['trendUp'],
                customColor: { iconColor: '#095AF3', bgColor: 'rgba(9, 90, 243, 0.12)' },
                total: usage.overall.toString(),
                stats: this.buildTrendStats(usage),
            },
            {
                title: 'Newly Activated',
                description: 'Licenses connected to a screen this week.',
                iconKey: this.icons['arrowRotate'],
                customColor: { iconColor: '#26A69A', bgColor: 'rgba(38, 166, 154, 0.12)' },
                total: activated.thisWeek.toString(),
                stats: this.buildTrendStats(activated),
            },
        ];
    });

    /** Licenses listed in the Unassign License modal. */
    protected readonly unassignableLicenses = computed<UIAssignableLicense[]>(() =>
        this.hostLicensesResource.hasValue() ? this.hostLicensesResource.value() : [],
    );

    /** Whether the Unassign License modal's licenses are loading. */
    protected readonly isUnassignableLoading = computed<boolean>(() =>
        this.hostLicensesResource.isLoading(),
    );

    /** Whether an unassign request is in flight. */
    protected readonly isUnassigning = computed<boolean>(() => this.unassignResource.isLoading());

    /** Whether a Content Update or Reboot is in flight. */
    protected readonly isSendingDeviceAction = computed<boolean>(() =>
        this.deviceActionResource.isLoading(),
    );

    /** Licenses a device action reaches: the checked rows, or every license on the host. */
    private readonly deviceActionLicenseCount = computed<number>(
        () =>
            this.selectedRows().length || (this.hostLicenseTotal() ?? this.pagination().totalCount),
    );

    /** Whether the host is known to have no licenses at all, regardless of the search. */
    private readonly hasNoLicenses = computed<boolean>(() => this.hostLicenseTotal() === 0);

    /** Gear menu items, with the license actions disabled while the host has no licenses. */
    protected readonly quickActionItems = computed<SingleHostQuickActionItem[]>(() => {
        const hasNoLicenses = this.hasNoLicenses();

        return this.quickActionOptions.map((option) => ({
            ...option,
            disabledReason:
                option.requiresLicenses && hasNoLicenses ? SINGLE_HOST_NO_LICENSES_TOOLTIP : null,
        }));
    });

    /** Title of the open device action confirmation. */
    protected readonly deviceActionTitle = computed<string>(() => {
        const action = this.pendingDeviceAction();
        return action ? SINGLE_HOST_DEVICE_ACTION_COPY[action].title : '';
    });

    /** Body of the open device action confirmation, with the license count filled in. */
    protected readonly deviceActionMessage = computed<string>(() => {
        const action = this.pendingDeviceAction();
        if (!action) return '';
        return SINGLE_HOST_DEVICE_ACTION_COPY[action].message.replace(
            '{count}',
            toHostLicenseLabel(this.deviceActionLicenseCount()),
        );
    });

    /** Confirm label of the open device action confirmation. */
    protected readonly deviceActionConfirmText = computed<string>(() => {
        const action = this.pendingDeviceAction();
        return action ? SINGLE_HOST_DEVICE_ACTION_COPY[action].confirmText : '';
    });

    /** Hides the quick action popover on scroll and settles the unassign and device action resources. */
    constructor() {
        this.scrollDispatcher
            .scrolled()
            .pipe(takeUntilDestroyed())
            .subscribe(() => {
                this.quickActionPopover()?.hide();
            });

        effect(() => {
            if (this.unassignResource.hasValue()) untracked(() => this.onUnassignCompleted());
        });

        effect(() => {
            const error = this.unassignResource.error();
            if (error) untracked(() => this.onUnassignFailed());
        });

        effect(() => {
            if (!this.deviceActionResource.hasValue()) return;
            const result = this.deviceActionResource.value();
            untracked(() => this.onDeviceActionCompleted(result));
        });

        effect(() => {
            const error = this.deviceActionResource.error();
            if (error) untracked(() => this.onDeviceActionFailed());
        });
    }

    /** Hides the sub-navbar date range and starts the host, licenses and screen type fetches. */
    public ngOnInit(): void {
        this.subNavbarService.setHideDate(true);

        const id = this.route.snapshot.paramMap.get('id');
        if (id) {
            this.initHostData(id);
            this.initLicensesStream(id);
        }

        this.initScreenTypes();
    }

    /** Clears the breadcrumb and restores the sub-navbar date range. */
    public ngOnDestroy(): void {
        MainLayoutStore.clearBreadcrumb();
        this.subNavbarService.setHideDate(false);
    }

    /** Returns to the hosts list from an error state. */
    protected onErrorGoBack(): void {
        this.router.navigateByUrl(SINGLE_HOST_BACK_PATH);
    }

    /** Clears the 500 error state and loads the host again. */
    protected onErrorRetry(): void {
        const id = this.route.snapshot.paramMap.get('id');
        if (!id) return;
        this.loadErrorVariant.set(null);
        this.initHostData(id);
    }

    /** Falls back to the default image when the host's logo fails to load, unless it already shows it. */
    protected onHostImageError(): void {
        this.hostData.update((host) =>
            host && host.image !== DEFAULT_CHANNEL_THUMBNAIL_PATH
                ? { ...host, image: DEFAULT_CHANNEL_THUMBNAIL_PATH }
                : host,
        );
    }

    /** Swaps the header's profile image.
     * @param image - The image URL to show
     */
    private setHostImage(image: string): void {
        this.hostData.update((host) => (host ? { ...host, image } : host));
    }

    /** Closes the Edit Host modal and reloads the header so it shows what was saved.
     * @param host - The host as the API returned it after the update
     */
    protected onHostUpdated(host: ApiHostLocation): void {
        this.isEditModalVisible.set(false);
        this.initHostData(host.hostLocationId);
    }

    /** Switches the active tab.
     * @param index - The selected tab index
     */
    protected onTabChange(index: number): void {
        this.activeTab.set(index);
    }

    /** Tracks the rows checked in the license table.
     * @param selectedRows - The currently checked rows
     */
    protected onSelectionChange(selectedRows: UIHostLicenseRow[]): void {
        this.selectedRows.set(selectedRows);
    }

    /** Opens the clicked license's page in a new tab.
     * @param event - The clicked cell's field, value and row
     */
    protected onCellClick(event: SingleHostLicenseCellClick): void {
        if (event.row.id) {
            const url = `/licenses/${event.row.id}`;
            window.open(url, '_blank');
        }
    }

    /** Logs a row action click; the row actions are not wired yet.
     * @param event - The action name and its row
     */
    protected onActionClick(event: SingleHostLicenseActionClick): void {
        Logger.info('SingleHostComponent', 'Action clicked:', event.action, event.row);
    }

    /**  Handles a toolbar button click; Export downloads the checked rows, or all loaded rows.
     * @param action - The clicked button's name
     */
    protected onToolbarAction(action: string): void {
        if (action === 'Export') {
            const dataToExport =
                this.selectedRows().length > 0 ? this.selectedRows() : this.licenseRows();

            this.exportService.exportToExcel(dataToExport, 'Licenses', this.licenseColumns);
            return;
        }

        if (action === 'Unassign') {
            this.onUnassignLicenses(this.selectedRows().map((row) => row.id));
        }
    }

    /** Opens the edit-alias modal for a license row.
     * @param row - The row whose alias pencil was clicked
     */
    protected onEditAliasClick(row: UIHostLicenseRow): void {
        this.aliasSaveError.set(null);
        this.editingAliasRow.set(row);
    }

    /** Closes the edit-alias modal, unless a save is in flight. */
    protected closeAliasModal(): void {
        if (this.isSavingAlias()) return;

        this.editingAliasRow.set(null);
        this.aliasSaveError.set(null);
    }

    /** Saves the edited alias, then shows it in the row.
     * @param alias - The trimmed alias entered in the modal
     */
    protected onAliasSave(alias: string): void {
        const editing = this.editingAliasRow();
        if (!editing?.id || this.isSavingAlias()) return;

        this.isSavingAlias.set(true);
        this.aliasSaveError.set(null);
        this.licensesService
            .update(editing.id, { alias })
            .pipe(
                catchError(() => {
                    this.aliasSaveError.set('We could not save this alias. Please try again.');
                    this.isSavingAlias.set(false);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.licenseData.update((rows) =>
                    rows.map((row) => (row.id === editing.id ? { ...row, alias } : row)),
                );
                this.isSavingAlias.set(false);
                this.editingAliasRow.set(null);
            });
    }

    /** Opens the screen a license drives on its own page.
     * @param row - The license row whose Screen link was clicked
     */
    protected onScreenClick(row: UIHostLicenseRow): void {
        if (row.screenId) this.router.navigate(['/screens', row.screenId]);
    }

    /** Reads the checked options back from the Filter by dropdown and refetches the first page.
     * @param options - The full option tree after the change.
     */
    protected onLicenseFilterChange(options: FilterOption[]): void {
        const checked: Record<string, boolean> = {};
        for (const group of options) {
            for (const child of group.children ?? []) {
                if (child.id && child.checked) checked[child.id] = true;
            }
        }

        this.isLoadMore = false;
        this.isSearching.set(true);
        this.rewindPagination();
        this.licenseFilterChecked.set(checked);
    }

    /** Stores a Filter by group's expanded state after the dropdown toggles it.
     * @param node - The group whose expanded state changed.
     */
    protected onLicenseFilterExpandToggle(node: FilterOption): void {
        if (!node.id) return;
        this.licenseFilterExpanded.update((map) => ({ ...map, [node.id!]: !!node.expanded }));
    }

    /** Resets to the first page and searches licenses by key or alias, behind the overlay.
     * @param term - The search text
     */
    protected onSearch(term: string): void {
        const searchText = term.trim();
        if (searchText === this.searchTerm()) return;

        this.isLoadMore = false;
        this.isSearching.set(true);
        this.rewindPagination();
        this.searchTerm.set(searchText);
    }

    /** Requests the next page of licenses and appends it to the loaded rows.*/
    protected onShowMore(): void {
        if (this.licenseData().length >= this.pagination().totalCount) return;

        this.isLoadMore = true;
        this.isShowMoreLoading.set(true);
        this.pagination.update((pagination) => ({ ...pagination, page: pagination.page + 1 }));
    }

    /**  Resets to the first page and refetches the licenses and stat cards. */
    private refreshLicenses(): void {
        this.isLoadMore = false;
        this.rewindPagination();
        this.refreshTrigger.update((v) => v + 1);
        this.statsRefreshTrigger.update((v) => v + 1);
    }

    /** Moves the license table back to the first page, keeping its page size and total. */
    private rewindPagination(): void {
        this.pagination.update((pagination) => ({ ...pagination, page: 1 }));
    }

    /** Clears the license cache and refetches the table and stat cards behind the skeleton. */
    private reloadLicenses(): void {
        this.licensesService.clearCache();
        this.isLicensesLoading.set(true);
        this.refreshLicenses();
    }

    /** Runs the gear menu action: Reload refetches the table, the rest open their modal.
     * @param value - The selected option's value
     */
    protected onQuickAction(value: SingleHostQuickAction): void {
        if (this.isQuickActionDisabled(value)) return;

        switch (value) {
            case 'reload':
                this.reloadLicenses();
                return;
            case 'unassign-license':
                this.openUnassignModal();
                return;
            case 'content-update':
            case 'reboot':
                this.openDeviceActionConfirm(value);
                return;
            default:
                Logger.info('SingleHostComponent', 'Quick action not available yet:', value);
        }
    }

    /** Whether a gear menu action is disabled, e.g. a license action on a host with none.
     * @param value - The action to check
     * @returns True when the action's menu item is disabled
     */
    private isQuickActionDisabled(value: SingleHostQuickAction): boolean {
        return this.quickActionItems().some(
            (item) => item.value === value && item.disabledReason !== null,
        );
    }

    /** Opens the Unassign License modal with no error left from a previous attempt.*/
    private openUnassignModal(): void {
        this.unassignError.set(null);
        this.isUnassignModalVisible.set(true);
    }

    /** Closes the Unassign License modal, unless an unassign is in flight. */
    protected closeUnassignModal(): void {
        if (this.isUnassigning()) return;

        this.isUnassignModalVisible.set(false);
        this.unassignError.set(null);
    }

    /**  Dismisses the unassignment success confirmation. */
    protected onUnassignSuccessClose(): void {
        this.showUnassignSuccessModal.set(false);
    }

    /** Closes the modal, disarms the unassign and refetches the table on success. */
    private onUnassignCompleted(): void {
        this.unassignPayload.set(undefined);
        this.selectedRows.set([]);
        this.licensesService.clearCache();
        this.refreshLicenses();
        this.isUnassignModalVisible.set(false);
        this.showUnassignSuccessModal.set(true);
    }

    /** Shows the error and reloads both lists, since some licenses may have been unassigned. */
    private onUnassignFailed(): void {
        this.unassignPayload.set(undefined);
        this.licensesService.clearCache();
        this.refreshLicenses();
        this.hostLicensesResource.reload();
        this.unassignError.set('Some licenses could not be unassigned. Please try again.');
    }

    /** Opens the confirmation for a device action, or reports that the host has no licenses.
     * @param action - Content Update or Reboot
     */
    private openDeviceActionConfirm(action: SingleHostDeviceAction): void {
        if (this.deviceActionLicenseCount() === 0) {
            this.actionResultModal.set({
                type: 'error',
                title: SINGLE_HOST_DEVICE_ACTION_COPY[action].emptyTitle,
                message: SINGLE_HOST_DEVICE_ACTION_COPY[action].emptyMessage,
            });
            return;
        }

        this.pendingDeviceAction.set(action);
    }

    /** Closes the device action confirmation, unless the action is in flight. */
    protected closeDeviceActionConfirm(): void {
        if (this.isSendingDeviceAction()) return;
        this.pendingDeviceAction.set(null);
    }

    /**
     * @private
     * @description Closes the confirmation, disarms the action and shows its result.
     * @param result - Result modal resolved for the action
     */
    private onDeviceActionCompleted(result: SingleHostActionResultModal): void {
        this.deviceActionRequest.set(undefined);
        this.pendingDeviceAction.set(null);
        this.actionResultModal.set(result);
    }

    /**  Logs the failure, disarms the action and shows the error result.
     * @param error - Error raised by the action
     */
    private onDeviceActionFailed(): void {
        const action = this.deviceActionRequest()?.action ?? this.pendingDeviceAction();
        this.deviceActionRequest.set(undefined);
        this.pendingDeviceAction.set(null);
        if (!action) return;
        this.actionResultModal.set({
            type: 'error',
            title: SINGLE_HOST_DEVICE_ACTION_COPY[action].failedTitle,
            message: SINGLE_HOST_DEVICE_ACTION_COPY[action].failedMessage,
        });
    }

    /** Opens the Assign License modal and loads the unassigned licenses. */
    protected openAssignModal(): void {
        this.assignError.set(null);
        this.isAssignModalVisible.set(true);
        this.loadAssignableLicenses();
    }

    /** Closes the Assign License modal, unless an assign is in flight. */
    protected closeAssignModal(): void {
        if (this.isAssigning()) return;

        this.isAssignModalVisible.set(false);
        this.assignError.set(null);
    }

    /** Dismisses the assignment success confirmation along with the Assign License modal. */
    protected onAssignSuccessClose(): void {
        this.showAssignSuccessModal.set(false);
        this.closeAssignModal();
    }

    /** Opens the date modal for a row's date; Install Request can't fall after Installation.
     * @param row - The row being edited
     * @param field - Which date column triggered the edit
     */
    protected onEditDateClick(row: UIHostLicenseRow, field: HostLicenseDateField): void {
        const isInstallDate = field === 'installationDate';
        const counterpart = toValidDate(
            isInstallDate ? row.installRequestDateRaw : row.installDateRaw,
        );
        const counterpartLabel = isInstallDate ? row.installRequestDate : row.installationDate;

        this.dateSaveError.set(null);
        this.editingDateCell.set({
            licenseId: row.id,
            field,
            label: isInstallDate ? 'Installation Date' : 'Install Request Date',
            currentDate: toValidDate(
                isInstallDate ? row.installDateRaw : row.installRequestDateRaw,
            ),
            minDate: isInstallDate ? counterpart : null,
            maxDate: isInstallDate ? null : counterpart,
            boundsMessage: counterpart
                ? isInstallDate
                    ? `Installation Date cannot be earlier than the Install Request Date (${counterpartLabel}).`
                    : `Install Request Date cannot be later than the Installation Date (${counterpartLabel}).`
                : '',
        });
    }

    /** Closes the date modal, unless a save is in flight. */
    protected closeDateModal(): void {
        if (this.isSavingDate()) return;

        this.editingDateCell.set(null);
        this.dateSaveError.set(null);
    }

    /**  Maps the API host and its resolved names to the header's view model.
     * @param host - The raw host location
     * @param resolved - Dealer, creator and timezone names resolved alongside it
     * @returns The header data
     */
    private mappedHostData(host: ApiHostLocation, resolved: SingleHostResolvedNames): UIHostData {
        const week = parseBusinessHours(host.businessHours);
        const today = findBusinessHoursToday(week, resolved.timezoneName);

        return {
            id: { label: 'ID', value: host.hostLocationId },
            name: { label: 'Name', value: host.hostLocationName },
            image: host.logo || DEFAULT_CHANNEL_THUMBNAIL_PATH,
            status: host.statusId === 1 ? 'Active' : 'Inactive',
            assignedDealer: { label: 'Assigned Dealer', value: resolved.dealerName ?? '—' },
            createdBy: { label: 'Created by', value: resolved.createdByName ?? '—' },
            address: {
                label: 'Address',
                value: `${host.addressLine1}, ${host.city}, ${host.state} ${host.zip}`,
            },
            businessHours: {
                label: 'Business Hours',
                value: today ? `${today.day} - ${formatBusinessDayHours(today)}` : '—',
                schedule: buildBusinessHoursSchedule(week, resolved.timezoneName),
            },
            category: { label: 'Category', value: host.category || '—' },
            notes: { label: 'Notes', value: host.notes?.trim() || 'N/A' },
            tags: { label: 'Tags', value: host.tags ?? [] },
        };
    }

    /** Builds the Last Week and This Week percentage deltas for a trend card.
     * @param bucket - Counts for this week, last week and two weeks ago
     * @returns The two trend stats
     */
    private buildTrendStats({ thisWeek, lastWeek, twoWeeksAgo }: HostStatsBucket): Stats[] {
        const thisWeekTrend = computeTrend(thisWeek, lastWeek);
        const lastWeekTrend = computeTrend(lastWeek, twoWeeksAgo);

        return [
            createTrendStat('Last Week', String(lastWeekTrend.value), lastWeekTrend.direction),
            createTrendStat('This Week', String(thisWeekTrend.value), thisWeekTrend.direction),
        ];
    }

    /** Maps licenses to the Assign or Unassign License modal's list items.
     * @param licenses - The licenses to list
     * @returns Items labeled by alias, falling back to the license key
     */
    private mapAssignableLicenses(
        licenses: Pick<ApiLicense, 'licenseId' | 'alias' | 'licenseKey'>[],
    ): UIAssignableLicense[] {
        return licenses.map((license) => ({
            id: license.licenseId ?? '',
            label: license.alias?.trim() || license.licenseKey || '—',
        }));
    }

    /** Licenses on this host, listed in the Unassign License modal while it is open. */
    private readonly hostLicensesResource = rxResource<UIAssignableLicense[], string | undefined>({
        params: () =>
            this.isUnassignModalVisible() ? this.rawHostData()?.hostLocationId : undefined,
        stream: ({ params }) =>
            this.fetchHostLicenses(params).pipe(
                map((licenses) => this.mapAssignableLicenses(licenses)),
            ),
    });

    /** Clears the host from each license in {@link unassignPayload}. */
    private readonly unassignResource = rxResource<ApiLicense[], string[] | undefined>({
        params: () => this.unassignPayload(),
        stream: ({ params }) =>
            forkJoin(params.map((id) => this.licensesService.update(id, { hostLocationId: null }))),
    });

    /** Sends the confirmed Content Update or Reboot and resolves its result modal. */
    private readonly deviceActionResource = rxResource<
        SingleHostActionResultModal,
        SingleHostDeviceActionRequest | undefined
    >({
        params: () => this.deviceActionRequest(),
        stream: ({ params }) => this.sendDeviceAction(params),
    });

    /** Loads the host with its dealer, creator and timezone names, and sets the breadcrumb.
     * @param id - The host location id from the route
     */
    private initHostData(id: string): void {
        MainLayoutStore.setBreadcrumb('Fetching...');

        this.hostsService
            .getHostById(id)
            .pipe(
                switchMap((host) =>
                    forkJoin({
                        createdByName: this.resolveUserName(host.createdBy),
                        dealerName: this.resolveDealerName(host.ownerId),
                        timezoneName: this.timezoneService.getById(host.timezoneId).pipe(
                            map((res) => res.data.timezoneName),
                            catchError(() => of(null)),
                        ),
                    }).pipe(map((resolved) => ({ host, ...resolved }))),
                ),
                withLoading(this.isLoading),
                catchError((error: unknown) => {
                    Logger.error('SingleHostComponent', 'Error fetching host data:', error);
                    this.loadErrorVariant.set(toSingleHostErrorVariant(error));
                    return of(null);
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((result) => {
                if (!result) {
                    MainLayoutStore.setBreadcrumb(id);
                    return;
                }

                const mapped = this.mappedHostData(result.host, result);
                this.hostData.set(mapped);
                this.rawHostData.set(result.host);
                MainLayoutStore.setBreadcrumb(result.host.hostLocationName || id);
            });
    }

    /** Resolves a user id to a full name.
     * @param userId - The user id to look up
     * @returns The trimmed full name, or null when missing or the lookup fails
     */
    private resolveUserName(userId: string): Observable<string | null> {
        if (!userId) return of(null);

        return this.usersService.getUserById(userId).pipe(
            map((res) => `${res.data.firstName ?? ''} ${res.data.lastName ?? ''}`.trim() || null),
            catchError(() => of(null)),
        );
    }

    /** Resolves a dealer id to the dealer's business name.
     * @param dealerId - The dealer id to look up
     * @returns The trimmed business name, or null when missing or the lookup fails
     */
    private resolveDealerName(dealerId: string): Observable<string | null> {
        if (!dealerId) return of(null);

        return this.dealerService.getDealerById(dealerId).pipe(
            map((dealer) => dealer.clientInformation?.businessName?.trim() || null),
            catchError(() => of(null)),
        );
    }

    /** Loads screen type names for the Type column. */
    private initScreenTypes(): void {
        this.screensService
            .getScreenTypes()
            .pipe(
                catchError((err: unknown) => {
                    Logger.error('SingleHostComponent', 'Error fetching screen types:', err);
                    return of([]);
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((types) => {
                this.screenTypeNames.set(
                    Object.fromEntries(types.map((type) => [type.screenTypeId, type.name])),
                );
            });
    }

    /** Subscribes the paginated table stream and the stat card fetch for this host.
     * @param id - The host location id to filter licenses by
     */
    private initLicensesStream(id: string): void {
        this.licenseHostId.set(id);

        this.licensesService
            .getLicensesStream({
                searchTerm$: this.searchTerm$,
                refreshTrigger$: this.refresh$,
                filters$: this.licenseFilters$,
                licenseStatus$: this.licenseStatus$,
                page$: this.page$,
                limit$: this.limit$,
                searchFields: SINGLE_HOST_LICENSE_SEARCH_FIELDS,
                searchDebounceMs: SINGLE_HOST_LICENSE_SEARCH_DEBOUNCE_MS,
            })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((response) => {
                if (this.isLoadMore) {
                    this.licenseData.update((existing) => [...existing, ...response.data]);
                } else {
                    this.licenseData.set(response.data);
                }
                this.isLoadMore = false;
                this.isShowMoreLoading.set(false);
                this.isSearching.set(false);
                this.pagination.update((pagination) => ({
                    ...pagination,
                    totalCount: response.total,
                }));
                this.isLicensesLoading.set(false);
                if (!this.searchTerm()) this.hostLicenseTotal.set(response.total);
            });

        this.statsRefresh$
            .pipe(
                switchMap(() =>
                    this.hostsService.getStatsById(id).pipe(
                        withLoading(this.isStatsLoading),
                        catchError((err: unknown) => {
                            Logger.error('SingleHostComponent', 'Error fetching host stats:', err);
                            return of(null);
                        }),
                    ),
                ),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((stats) => this.hostStats.set(stats));
    }

    /** Shows the uploaded image right away, then saves it as the host's logo, restoring the old one on failure.
     * @param event - The uploaded file and the uploader's own completion callback
     */
    protected onHostImageUploadSuccess(event: SingleHostImageUploadEvent): void {
        const logo = event.file.s3Url ?? event.file.url;
        const host = this.hostData();
        const hostId = this.rawHostData()?.hostLocationId;

        event.cb(event.file.id, logo);
        this.showHostImageUploader.set(false);
        if (!host || !hostId) return;

        const previousImage = host.image;
        this.hostImageError.set(null);
        this.setHostImage(logo);

        this.hostsService
            .update(hostId, { logo })
            .pipe(
                withLoading(this.isHostImageSaving),
                catchError((err: unknown) => {
                    Logger.error('SingleHostComponent', 'host image update failed:', err);
                    this.setHostImage(previousImage);
                    this.hostImageError.set('We could not update the image. Please try again.');
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.rawHostData.update((raw) => (raw ? { ...raw, logo } : raw));
            });
    }

    /** Loads the dealer's licenses that have no host yet. */
    private loadAssignableLicenses(): void {
        const ownerId = this.rawHostData()?.ownerId;
        if (!ownerId) {
            this.assignableLicenses.set([]);
            return;
        }

        fetchAllBatch(
            (params: DealerLicenseQueryParams) =>
                this.dealerService.getDealerLicenses(ownerId, params),
            {},
            { pageSize: 100 },
        )
            .pipe(
                withLoading(this.isAssignableLoading),
                catchError((err: unknown) => {
                    Logger.error('SingleHostComponent', 'Error fetching unassigned licenses:', err);
                    return of<ApiDealerLicense[]>([]);
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((licenses) => {
                this.assignableLicenses.set(
                    this.mapAssignableLicenses(licenses.filter((l) => !l.hostLocationId)),
                );
            });
    }

    /** Assigns the checked licenses to this host; a partial failure reloads both lists.
     * @param ids - The license ids checked in the Assign License modal
     */
    protected onAssignLicenses(ids: string[]): void {
        const hostLocationId = this.rawHostData()?.hostLocationId;
        if (!hostLocationId || ids.length === 0 || this.isAssigning()) return;

        this.isAssigning.set(true);
        this.assignError.set(null);
        forkJoin(ids.map((id) => this.licensesService.update(id, { hostLocationId })))
            .pipe(
                catchError((err: unknown) => {
                    Logger.error('SingleHostComponent', 'license assignment failed:', err);
                    this.licensesService.clearCache();
                    this.refreshLicenses();
                    this.isAssigning.set(false);
                    this.assignError.set('Some licenses could not be assigned. Please try again.');
                    this.loadAssignableLicenses();
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.licensesService.clearCache();
                this.refreshLicenses();
                this.isAssigning.set(false);
                this.showAssignSuccessModal.set(true);
            });
    }

    /**
     * @protected
     * @description Saves the edited date and updates the table and stat cards in place.
     * @param date - The date picked in the modal
     */
    protected onDateSave(date: Date): void {
        const editing = this.editingDateCell();
        if (!editing || this.isSavingDate()) return;

        const isInstallDate = editing.field === 'installationDate';
        const isoDate = formatDateOnly(date);
        const payload: UpdateLicenseDto = isInstallDate
            ? { installDate: isoDate }
            : { installRequestDate: isoDate };

        this.isSavingDate.set(true);
        this.dateSaveError.set(null);
        this.licensesService
            .update(editing.licenseId, payload)
            .pipe(
                catchError((err: unknown) => {
                    Logger.error('SingleHostComponent', 'license date update failed:', err);
                    this.dateSaveError.set('We could not save this date. Please try again.');
                    this.isSavingDate.set(false);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    // A bare `YYYY-MM-DD` parses as UTC midnight, which renders as the previous
                    // day west of Greenwich; the explicit time keeps it on local midnight.
                    const raw = `${isoDate}T00:00:00`;
                    const applyDate = (rows: UILicense[]): UILicense[] =>
                        rows.map((row) =>
                            row.id !== editing.licenseId
                                ? row
                                : isInstallDate
                                  ? { ...row, installDateRaw: raw }
                                  : { ...row, installRequestDateRaw: raw },
                        );
                    this.licensesService.clearCache();
                    this.licenseData.update(applyDate);
                    this.statsRefreshTrigger.update((v) => v + 1);
                    this.isSavingDate.set(false);
                    this.editingDateCell.set(null);
                },
            });
    }

    /**
     * @protected
     * @description Arms the unassign resource with the licenses checked in the Unassign License modal.
     * @param ids - The license ids to unassign from this host
     */
    protected onUnassignLicenses(ids: string[]): void {
        if (!ids.length || this.isUnassigning()) return;

        this.unassignError.set(null);
        this.unassignPayload.set(ids);
    }

    /**
     * @protected
     * @description Arms the device action resource with the confirmed action and its target licenses.
     */
    protected onConfirmDeviceAction(): void {
        const action = this.pendingDeviceAction();
        const hostLocationId = this.rawHostData()?.hostLocationId;
        if (!action || !hostLocationId || this.isSendingDeviceAction()) return;

        const selectedIds = this.selectedRows().map((row) => row.id);
        if (action === 'content-update') this.playerEventsSocketService.connect();

        this.deviceActionRequest.set({
            action,
            hostLocationId,
            licenseIds: selectedIds.length ? selectedIds : null,
        });
    }

    /**
     * @private
     * @description Resolves the target licenses, then sends Content Update or Reboot to them.
     * @param request - The confirmed action and its targets
     * @returns Observable emitting the result modal for the action
     */
    private sendDeviceAction(
        request: SingleHostDeviceActionRequest,
    ): Observable<SingleHostActionResultModal> {
        const licenseIds$ = request.licenseIds
            ? of(request.licenseIds)
            : this.fetchHostLicenses(request.hostLocationId).pipe(
                  map((licenses) =>
                      licenses.flatMap((license) => (license.licenseId ? [license.licenseId] : [])),
                  ),
              );

        return licenseIds$.pipe(
            switchMap((licenseIds): Observable<SingleHostActionResultModal> => {
                const copy = SINGLE_HOST_DEVICE_ACTION_COPY[request.action];
                if (!licenseIds.length)
                    return of({
                        type: 'error',
                        title: copy.emptyTitle,
                        message: copy.emptyMessage,
                    });

                if (request.action === 'content-update')
                    return this.playlistScreensService
                        .pushContentUpdate(licenseIds)
                        .pipe(map((result) => toPushResultModal(result)));

                return this.deviceControlService
                    .trigger('reboot', licenseIds)
                    .pipe(map((receipt) => toRebootResultModal(licenseIds.length, receipt)));
            }),
        );
    }

    /**
     * @private
     * @description Fetches every license assigned to a host, across all pages.
     * @param hostLocationId - The host whose licenses to fetch
     * @returns Observable emitting the host's licenses
     */
    private fetchHostLicenses(hostLocationId: string): Observable<ApiLicense[]> {
        return fetchAllBatch(
            (params: LicenseQueryParams) => this.licensesService.getAll(params),
            { filters: { hostLocationId: { _eq: hostLocationId } } },
            { pageSize: SINGLE_HOST_LICENSE_BATCH_SIZE },
        );
    }
}
