import {
    afterNextRender,
    AfterViewInit,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    ElementRef,
    HostListener,
    inject,
    Injector,
    OnDestroy,
    OnInit,
    Renderer2,
    signal,
    TemplateRef,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, EMPTY, from, map, Observable, of, Subject, switchMap, throwError } from 'rxjs';

/** Component Pantry */
import {
    Button,
    Dropdown,
    DropdownOption,
    Modal,
    Tabs,
    ToggleButton,
} from '@ntv360/component-pantry';

/** Core Services */
import {
    ApiDealerInformation,
    DealerLicenseQueryParams,
    DealerService,
    ExportService,
    FilestackUploadService,
    ImpersonationService,
    LicensesService,
    TimezoneService,
    UpdateLicenseDto,
} from '@core';
import { MainLayoutStore, SubNavbarService } from '@layouts/main-layout';
import {
    BaseQueryParams,
    ConfirmationModalComponent,
    ExternalFilterChip,
    formatDateLong,
    formatDateOnly,
    formatFileNameDate,
    LicenseFilterComponent,
    mapTimezonesToShortOptions,
    NtvTableCellDirective,
    ReportDateRangePickerComponent,
    resolveLicenseStatusFilters,
    resolveLicenseStatusOrder,
    SEARCH_MIN_LENGTH,
    StatsCardComponent,
    StatsData,
    SVG_ICONS,
    TableActionsComponent,
    TableFilter,
    TablePanelComponent,
    TableToolbarButton,
    toExportColumns,
    toValidDate,
    withLoading,
    withMinimumDuration,
} from '@shared';
import { ToastService } from '@shared/components/toast/toast.service';
import { STAT_ICON_COLORS } from '@shared/constants';

import {
    SINGLE_DEALER_LICENSE_SEARCH_FIELDS,
    SINGLE_DEALER_LICENSE_STATUS_TAGS,
} from '@features/dealers/constants/single-dealer-license-table.columns';
import { AssignHostModalComponent } from '@features/licenses/components';
import { SINGLE_LICENSE_TABLE_COLUMNS } from '../../constants/dummyData.constants';
import { DEALER_LICENSE_ACTION_BY_NAME } from '../../constants/single-dealer-license-actions.constants';
import {
    SINGLE_DEALER_LICENSE_EXPORT_COLUMN_KEYS,
    SINGLE_DEALER_LICENSE_EXPORT_FILE_EXTENSION,
    SINGLE_DEALER_LICENSE_EXPORT_FILE_NAME_PREFIX,
} from '../../constants/single-dealer-license-export.constant';
import { DealerLicenseActionRequest } from '../../interfaces/dealer-license-action.interfaces';
import { DealerActivityTabComponent } from '../dealer-activity-tab/dealer-activity-tab.component';
import { DealerAdvertisersTabComponent } from '../dealer-advertisers-tab/dealer-advertisers-tab.component';
import { DealerHostsTabComponent } from '../dealer-hosts-tab/dealer-hosts-tab.component';
import { DealerImpersonateLogTabComponent } from '../dealer-impersonate-log-tab/dealer-impersonate-log-tab.component';
import { DealerProgrammaticTabComponent } from '../dealer-programmatic-tab/dealer-programmatic-tab.component';
import { DealerTerritoryTabComponent } from '../dealer-territory-tab/dealer-territory-tab.component';
import { EditDealerModalComponent } from '../edit-dealer-modal/edit-dealer-modal.component';
import { EditInstallDateModalComponent } from '../edit-install-date-modal/edit-install-date-modal.component';
import { EditLicenseAliasModalComponent } from '../edit-license-alias-modal/edit-license-alias-modal.component';
import { ImpersonateModalComponent } from '../impersonate-modal/impersonate-modal.component';
import { LicenseActionModalsComponent } from '../license-action-modals/license-action-modals.component';
import {
    DEALER_UI_LABELS,
    SINGLE_DEALER_DATE_FIELDS,
    SINGLE_DEALER_LICENSE_DEFAULT_SORT,
    SINGLE_DEALER_LICENSE_MORE_ACTIONS,
    SINGLE_DEALER_LICENSE_PAGE_SIZE,
    SINGLE_DEALER_LICENSE_SORT_FIELDS,
    SINGLE_DEALER_TAGS_POPOVER,
    SINGLE_DEALER_TAGS_VISIBLE_LIMIT,
    TABLE_PAN_CLICK_THRESHOLD,
    TABLE_PAN_IGNORED_TARGETS,
} from './single-dealer.constants';
import {
    DealerEditHydration,
    DealerEditSubmitPayload,
    SingleDealerActivationPrompt,
    SingleDealerAliasEdit,
    SingleDealerCellClickEvent,
    SingleDealerDateEdit,
    SingleDealerDateField,
    SingleDealerEditSuccess,
    SingleDealerLicenseDeletePrompt,
    SingleDealerLicenseRow,
    SingleDealerLicenseTag,
    SingleDealerTabConfig,
    SingleDealerTableRow,
    SingleDealerTagsPopoverAnchor,
    SingleDealerToolbarFilters,
    UiSingleDealer,
} from './single-dealer.interfaces';
import {
    buildDealerPatchBody,
    buildSingleDealerLicenseFilters,
    formatLicenseDate,
    isDealerPatchEmpty,
    isDefaultAvatarUrl,
    mapDealerLicenseToRow,
    mapDealerToEditHydration,
    withDealerProfilePicture,
} from './single-dealer.utils';

/**
 * How long the blocking save modal stays up at minimum. A patch that resolves in well under a
 * second would otherwise flash the modal on and straight back off, reading as a glitch rather
 * than as confirmation that the save was picked up.
 */
const MIN_SAVE_MODAL_MS: number = 2000;

@Component({
    selector: 'app-single-dealer',
    standalone: true,
    imports: [
        Button,
        ReportDateRangePickerComponent,
        Dropdown,
        Modal,
        Tabs,
        ToggleButton,
        StatsCardComponent,
        TablePanelComponent,
        TableActionsComponent,
        NtvTableCellDirective,
        LicenseFilterComponent,
        ConfirmationModalComponent,
        ImpersonateModalComponent,
        EditDealerModalComponent,
        EditInstallDateModalComponent,
        EditLicenseAliasModalComponent,
        AssignHostModalComponent,
        DealerActivityTabComponent,
        DealerAdvertisersTabComponent,
        DealerHostsTabComponent,
        DealerImpersonateLogTabComponent,
        DealerProgrammaticTabComponent,
        DealerTerritoryTabComponent,
        LicenseActionModalsComponent,
    ],
    templateUrl: './single-dealer.component.html',
    styleUrl: './single-dealer.component.scss',
    changeDetection: ChangeDetectionStrategy.Eager,
})
export class SingleDealerComponent implements OnInit, AfterViewInit, OnDestroy {
    /** ======================== Injected Services ======================== */

    /** Active route, used to read the dealer `:id` path param. */
    private route = inject(ActivatedRoute);

    /** Router used to open a license row on the single license page. */
    private router = inject(Router);

    /** Host for the action buttons projected into the sub-navbar. */
    protected subNavbarService = inject(SubNavbarService);

    /** Dealer API service for fetching the bound dealer record. */
    private dealerService = inject(DealerService);

    /** Licenses API service, used to persist inline installation-date edits. */
    private licensesService = inject(LicensesService);

    /** Orchestrator for the dealer impersonation flow. */
    private impersonationService = inject(ImpersonationService);

    /** Filestack uploader, used to store a replaced dealer avatar before the patch goes out. */
    private filestackService = inject(FilestackUploadService);

    /** Timezone API service, backing the license toolbar's timezone dropdown. */
    private timezoneService = inject(TimezoneService);

    /** Toast queue, used to report a license activation that could not be saved. */
    private toastService = inject(ToastService);

    /** Saves the exported workbook, under the name the server gave it. */
    private exportService = inject(ExportService);

    /** Destroy ref for RxJS teardown. */
    private destroyRef = inject(DestroyRef);

    /** Renderer used to hold document listeners for the duration of a table drag-pan. */
    private renderer = inject(Renderer2);

    /** Host element, used to scope the Tags overflow card's outside-click checks to this page. */
    private elementRef = inject(ElementRef<HTMLElement>);

    /** Injector handed to `afterNextRender` so the Tags card's dismissal listeners attach late. */
    private injector = inject(Injector);

    /** =========================== View Queries =========================== */

    /** Template projected into the sub-navbar, holding the Impersonate / Modify actions. */
    protected subNavBarContent = viewChild<TemplateRef<void>>('subNavBarContent');

    /**
     * The hosted `app-license-filter` instance, queried so its own wrapped
     * `app-filter-dropdown` can be forwarded to `app-table-panel`'s `filterDropdownRef` input.
     *
     * @remarks `app-table-panel`'s content query only sees a `app-filter-dropdown` declared
     * directly in this component's own template — it cannot reach the one nested one layer
     * deeper inside `app-license-filter`'s template, nor one further nested inside this page's own
     * `@if` blocks. A `viewChild` signal query reaches into conditionally-rendered content, unlike
     * a template-reference-variable hoist, so it works here even though `app-license-filter` sits
     * inside `@if (cfg.kind === 'table') { @if (cfg.showFilters) { ... } }`.
     */
    protected licenseFilterRef = viewChild(LicenseFilterComponent);

    /** Reference to the Licenses table panel, so a refresh can empty its search box. */
    private licensePanel = viewChild(TablePanelComponent);

    /** ============================= Signals ============================= */

    /**
     * Route-scoped dealer identifier captured in `ngOnInit`.
     *
     * @remarks Protected rather than private: the Assign Host modal binds it directly as its
     * `ownerId` input, since this page always has exactly one dealer in scope.
     */
    protected currentDealerId = signal<string | null>(null);

    /** True while the dealer record is being fetched. */
    public isLoading = signal(false);

    /** Raw dealer record retained for the edit modal hydration. */
    public rawDealer = signal<ApiDealerInformation | null>(null);

    /**
     * Message shown above the edit dealer form when the record could not be fetched. Also
     * dismisses the modal's loading overlay, which otherwise waits on a record that never lands.
     */
    public dealerLoadError = signal<string | null>(null);

    /**
     * Message shown above the edit dealer form when the last save failed, or null when there is
     * nothing to report. Cleared whenever the modal is opened or closed, so a retried save starts
     * from a clean form.
     */
    public dealerSaveError = signal<string | null>(null);

    /**
     * Error banner bound to the edit dealer modal: the load failure while the record is being
     * fetched, then whatever the last save reported.
     */
    public editDealerError = computed<string | null>(
        () => this.dealerLoadError() ?? this.dealerSaveError(),
    );

    /** True while a dealer edit is being uploaded and patched, driving the blocking save modal. */
    public isSavingDealer = signal(false);

    /** Mapped dealer record from `GET /api/dealers/:id`, ready for template binding. */
    public mappedDealer = signal<UiSingleDealer | null>(null);

    /**
     * Whether the header status pill reads as active, driving its green/grey colouring.
     *
     * @remarks
     * Matched against the label rather than `status.statusId` because the header already renders
     * {@link UiSingleDealer.statusLabel}; anything the API does not label `Active` is coloured as
     * inactive so an unmapped status never reads as a healthy account.
     */
    public isDealerActive = computed<boolean>(
        () => (this.mappedDealer()?.statusLabel ?? '').trim().toLowerCase() === 'active',
    );

    /**
     * Resolved avatar URL: `user.profilePicture` → `clientInformation.logoUrl` → null (placeholder).
     *
     * @remarks The stock `default_profile.png` silhouette is treated as no picture at all, since
     * dealers created without an upload have it stored as a real URL and would otherwise render a
     * second, different-looking placeholder next to the sprite one.
     */
    public profileImageUrl = computed<string | null>(() => {
        const api = this.rawDealer();
        const imageUrl = api?.user?.profilePicture || api?.clientInformation?.logoUrl || null;
        return imageUrl && !isDefaultAvatarUrl(imageUrl) ? imageUrl : null;
    });

    /**
     * Avatar URL that failed to load, recorded by {@link onProfileImageError}.
     *
     * @remarks Stores the URL rather than a boolean so a later dealer edit that uploads a new
     * avatar is attempted again instead of staying stuck on the placeholder.
     */
    private brokenProfileImageUrl = signal<string | null>(null);

    /**
     * Avatar URL actually bound to the header `<img>`; null once the resolved URL is known to be
     * unreachable, which drops the template through to the placeholder icon.
     */
    public displayProfileImageUrl = computed<string | null>(() => {
        const imageUrl = this.profileImageUrl();
        return imageUrl && imageUrl === this.brokenProfileImageUrl() ? null : imageUrl;
    });

    /**
     * Hydration payload for `<app-edit-dealer-modal [dealer]>`.
     *
     * Falls back to an all-empty payload while {@link rawDealer} is `null`
     * (initial mount, pre-fetch, or when the dealer lookup returns no record).
     *
     * @returns A fully-populated {@link DealerEditHydration} when a dealer
     * record is loaded; otherwise an empty payload.
     */
    public dealerHydration = computed<DealerEditHydration>(() =>
        mapDealerToEditHydration(this.rawDealer()),
    );

    /** Controls visibility of the impersonate confirmation modal. */
    public isImpersonateModalOpen = signal(false);

    /**
     * Dealer waiting on the second impersonation check ("Dealer is Active"), or null while that
     * check is closed.
     */
    public pendingImpersonation = signal<
        import('../impersonate-modal/impersonate-modal.component').ImpersonateDealerInfo | null
    >(null);

    /** Title of the second impersonation check, naming the dealer's status. */
    public impersonateStatusTitle = computed(() => {
        const status = this.pendingImpersonation()?.status?.trim() || 'Active';
        return `Dealer is ${status.charAt(0).toUpperCase()}${status.slice(1).toLowerCase()}`;
    });

    /**
     * Payload bound to `<app-impersonate-modal [dealer]>`. Derived from the
     * fetched dealer record so the modal renders real business name, alias,
     * address and avatar instead of placeholder copy.
     */
    public impersonateInfo = computed<
        import('../impersonate-modal/impersonate-modal.component').ImpersonateDealerInfo
    >(() => {
        const api = this.rawDealer();
        const mapped = this.mappedDealer();
        const ci = api?.clientInformation;
        return {
            dealerId: this.currentDealerId() ?? '',
            businessName: ci?.businessName ?? mapped?.businessName ?? 'Dealer',
            status: mapped?.statusLabel ?? 'Active',
            dealerAlias: ci?.alias ?? mapped?.dealerAlias ?? '',
            address: mapped?.locationLine ?? '',
            activeHosts: api?.hosts?.active ?? 0,
            licenses: api?.licenses?.total ?? 0,
            imageUrl: this.displayProfileImageUrl() ?? undefined,
        };
    });

    /** Controls visibility of the edit dealer modal. */
    public isEditDealerModalOpen = signal(false);

    /**
     * The license date cell currently open for editing, or null when the modal is closed.
     *
     * @remarks Editing happens in a modal rather than inline because the pantry picker drops its
     * calendar with `absolute top-full`, which the table's clipped, scrolling cell would cut off.
     */
    public editingDateCell = signal<SingleDealerDateEdit | null>(null);

    /** True while an installation-date update is in flight. */
    public isSavingDate = signal(false);

    /** Message shown in the date modal when the update failed. */
    public dateSaveError = signal<string | null>(null);

    /**
     * The license row whose Activate toggle is awaiting confirmation, or null when no toggle is
     * pending.
     */
    public pendingActivation = signal<SingleDealerActivationPrompt | null>(null);

    /** True while an activation state update is in flight, driving the modal's spinner. */
    public isSavingActivation = signal(false);

    /**
     * The license row whose Delete icon is awaiting confirmation, or null when no delete is
     * pending.
     */
    public pendingLicenseDelete = signal<SingleDealerLicenseDeletePrompt | null>(null);

    /** True while a license delete is in flight, driving the modal's spinner. */
    public isDeletingLicense = signal(false);

    /** True while the bulk delete confirmation is open. */
    public showBulkDeleteModal = signal(false);

    /** True while a bulk license delete is in flight, driving the modal's spinner. */
    public isBulkDeletingLicenses = signal(false);

    /** True while the licenses export is being generated; blocks repeat clicks. */
    public isExportingLicenses = signal<boolean>(false);

    /** Whether the licenses export failed and the retry prompt is up. */
    public showExportErrorModal = signal<boolean>(false);

    /**
     * The license row the "No Host Assigned" modal was opened for, or null when it's closed.
     *
     * @remarks Doubles as the Assign Host modal's target once the admin confirms, same as
     * `licenseWithoutHost` on the Licenses page (NTV-416).
     */
    public licenseWithoutHost = signal<SingleDealerLicenseRow | null>(null);

    /** Signal for showing the "No Host Assigned" confirmation modal. */
    public showNoHostModal = signal(false);

    /** Signal for showing the Assign Host modal. */
    public showAssignHostModal = signal(false);

    /** The three-dot menu action being confirmed or run, or null when no action modal is open. */
    public licenseActionRequest = signal<DealerLicenseActionRequest | null>(null);

    /** The license alias cell currently open for editing, or null when the modal is closed. */
    public editingAliasCell = signal<SingleDealerAliasEdit | null>(null);

    /** True while an alias update is in flight. */
    public isSavingAlias = signal(false);

    /** Message shown in the alias modal when the update failed. */
    public aliasSaveError = signal<string | null>(null);

    /**
     * Title and message for the acknowledgement shown after an edit saves, or null when there is
     * nothing to acknowledge.
     *
     * @remarks One signal serves the dealer edit, the license alias, the activation toggle, the
     * license delete and both date edits — each closes its own modal before handing off, so only
     * one acknowledgement is ever up at a time.
     */
    public editSuccess = signal<SingleDealerEditSuccess | null>(null);

    /**
     * Stats cards rendered above the tabs, derived from the fetched dealer record's
     * `licenses` / `hosts` / `advertisers` blocks.
     *
     * @remarks Counts read as `'—'` until a record lands (or if the fetch failed), which
     * {@link formatStatValue} keeps distinct from a real `0`.
     */
    public statsData = computed<StatsData[]>(() => {
        const api = this.rawDealer();
        const licenses = api?.licenses;
        const hosts = api?.hosts;
        const advertisers = api?.advertisers;

        return [
            {
                title: 'Licenses',
                description: 'Licenses Overview',
                iconKey: 'licenses',
                customColor: STAT_ICON_COLORS.danger,
                total: this.formatStatValue(licenses?.total),
                stats: [
                    {
                        label: 'Active',
                        value: this.formatStatValue(licenses?.active),
                        colorClass: 'text-green-600',
                    },
                    {
                        label: 'Inactive',
                        value: this.formatStatValue(licenses?.inactive),
                        colorClass: 'text-red-main',
                    },
                    // TODO: `licenses.lan` / `licenses.wifi` come back as 0 for every dealer, so
                    // both read as a placeholder until the API populates them. Swap the literals
                    // back to `this.formatStatValue(licenses?.lan / .wifi)` once it does.
                    // TODO: No LAN/ethernet glyph exists in the sprite yet, so this stat is label-only.
                    {
                        label: 'LAN',
                        value: '—',
                        colorClass: 'text-primary-main',
                    },
                    {
                        label: 'WiFi',
                        value: '—',
                        colorClass: 'text-primary-main',
                        iconKey: SVG_ICONS['wifi'],
                    },
                ],
            },
            {
                title: 'Hosts',
                description: 'Hosts Overview',
                iconKey: 'host',
                customColor: STAT_ICON_COLORS.information,
                total: this.formatStatValue(hosts?.total),
                stats: [
                    {
                        label: 'Active',
                        value: this.formatStatValue(hosts?.active),
                        colorClass: 'text-green-600',
                    },
                    {
                        label: 'Inactive',
                        value: this.formatStatValue(hosts?.inactive),
                        colorClass: 'text-red-main',
                    },
                ],
            },
            {
                title: 'Advertisers',
                description: 'Advertisers Overview',
                iconKey: 'ads',
                customColor: STAT_ICON_COLORS.warning,
                total: this.formatStatValue(advertisers?.total),
                stats: [
                    {
                        label: 'Active',
                        value: this.formatStatValue(advertisers?.active),
                        colorClass: 'text-green-600',
                    },
                    {
                        label: 'Inactive',
                        value: this.formatStatValue(advertisers?.inactive),
                        colorClass: 'text-red-main',
                    },
                ],
            },
        ];
    });

    /** Signal to track selected rows in the active tab's table. */
    public selectedRows = signal<SingleDealerTableRow[]>([]);

    /**
     * The ids of the selected license rows, which Bulk Delete sends to `POST /api/licenses/bulk-delete`.
     *
     * @remarks Narrows on `licenseKey` the way {@link promptLicenseDelete} does: every tab emits onto
     * the one `selectionChange` output, so rows that are not licenses are dropped rather than sent to
     * the license endpoint.
     */
    public selectedLicenseIds = computed<string[]>(() =>
        this.selectedRows()
            .filter((row): row is SingleDealerLicenseRow => 'licenseKey' in row && !!row.id)
            .map((row) => row.id),
    );

    /** True while the dealer's licenses are being fetched. */
    public isLicensesLoading = signal(false);

    /**
     * True while a re-sort or a Show More page is in flight, driving the table's overlay spinner.
     *
     * @remarks Kept separate from {@link isLicensesLoading} so these refreshes render the
     * lightweight overlay instead of the skeleton — the rows the user was reading stay on screen
     * while the reordered page lands, matching how the dealer list handles its own sorts.
     */
    public isLicensesOverlayLoading = signal(false);

    /**
     * The license rows currently on screen: one page per Show More, in the order the API returned
     * them.
     *
     * @remarks Sorting and paging are both served by `GET /api/dealers/:id/licenses`, so this holds
     * exactly what came back rather than a locally reordered set. Row edits (alias, install dates,
     * activation) write back here so a saved value shows without a refetch.
     */
    public licenseData = signal<SingleDealerLicenseRow[]>([]);

    /**
     * The Licenses table's live header sort state, or null before the user picks a column.
     *
     * @remarks Stored as the table emitted it so the next emission can be compared against it
     * directly; {@link SINGLE_DEALER_LICENSE_SORT_FIELDS} resolves the column to the API's `sortBy`
     * path at request time.
     */
    private licenseTableState = signal<TableFilter | null>(null);

    /**
     * The dealer's full license count, read from the response's pagination meta.
     *
     * @remarks Drives the footer count and whether Show More is offered, so it is the size of the
     * whole set rather than of the pages loaded so far.
     */
    public licenseTotalCount = signal<number>(0);

    /** The last page fetched; the next Show More asks for the one after it. */
    private licensePage = signal(1);

    /**
     * The search term the Licenses table is currently narrowed by, or `''` when it is not.
     *
     * @remarks Only ever holds a term of at least {@link SEARCH_MIN_LENGTH} characters — see
     * {@link onSearch}. Read by {@link buildLicenseParams} on every request so a Show More page
     * carries the same term as the page above it.
     */
    private licenseSearchTerm = signal('');

    /**
     * Toolbar buttons rendered above the active tab's table.
     *
     * @remarks Colors go through the config rather than a `::ng-deep` rule: the toolbar renders both
     * buttons from one loop, so there is no per-button selector to target them with.
     *
     * @remarks Bulk Delete is a `ghost` carrying a custom fill — the variant's own
     * `primary-50`/`primary-300` pair is a shade too light on both counts. Export keeps `secondary`
     * as it comes (white, accent-red border) and only restates its label color, which the toolbar
     * otherwise forces to `primary-300` for that variant.
     */
    public toolbarButtons = computed<TableToolbarButton[]>(() => [
        {
            buttonName: 'Bulk Delete',
            icon: 'delete',
            variant: this.selectedLicenseIds().length > 1 ? 'danger' : 'secondary',
            disabled: this.selectedLicenseIds().length <= 1,
        },
        this.isExportingLicenses()
            ? {
                  buttonName: 'Exporting...',
                  icon: 'export',
                  variant: 'secondary',
                  disabled: true,
              }
            : {
                  buttonName: 'Export',
                  icon: 'export',
                  variant: 'secondary',
              },
    ]);

    /**
     * Options for the license toolbar's timezone dropdown, read from `GET /api/timezones`.
     *
     * @remarks Empty until the fetch lands, and left empty if it fails — the dropdown then reads as
     * having nothing to pick rather than offering options the license query cannot use.
     */
    public timezoneOptions = signal<{ label: string; value: number }[]>([]);

    /** The timezone picked in the toolbar, or null when none is. */
    public selectedTimezone = signal<DropdownOption | null>(null);

    /**
     * The picked timezone's id, which the license refetch narrows `hostLocation.timezoneId` to.
     *
     * @remarks Also bound back to the dropdown, so clearing the toolbar chip empties the trigger
     * rather than leaving it showing a filter that is no longer applied.
     */
    public selectedTimezoneId = computed<number | null>(() => {
        const value = this.selectedTimezone()?.value;
        return value === undefined || value === null ? null : Number(value);
    });

    /** Dropdown config for timezone filter. */
    public timezoneConfig = computed(() => ({
        options: this.timezoneOptions(),
        placeholder: 'Timezone',
        fullWidth: false,
    }));

    /**
     * The picked timezone as a toolbar chip, so it reads alongside the filter dropdown's own chips.
     *
     * @remarks Empty on a tab that hides the filters, matching the chips the filter dropdown
     * contributes — that dropdown sits inside the same `@if`, so its chips go with it.
     */
    public timezoneChips = computed<ExternalFilterChip[]>(() => {
        const cfg = this.currentTabConfig();
        const selected = this.selectedTimezone();
        if (!selected || cfg.kind !== 'table' || !cfg.showFilters) {
            return [];
        }
        return [
            {
                label: selected.label,
                groupLabel: 'Timezone',
                onRemove: () => this.onTimezoneChange(null),
            },
        ];
    });

    /**
     * The creation-date window picked in the toolbar, or null when the picker is empty.
     *
     * @remarks Narrows the licenses on `createdAt` — see
     * {@link buildSingleDealerLicenseFilters}. Held as the picked `Date`s rather than as the
     * serialized bounds so the range reads the same whichever request rebuilds it.
     */
    public selectedDateRange = signal<{ start: Date; end: Date } | null>(null);

    /**
     * Filter tree bound to the license toolbar's "Filter by" dropdown.
     *
     * @remarks Dynamically built from the static base tree plus the two version groups, which are
     * populated once the API responds. Empty groups are omitted rather than rendered as expandable
     * headers with nothing inside — mirrors the licenses page pattern.
     * Current state of checked filters from the LicenseFilterComponent.
     */
    public currentLicenseFilters = signal<Record<string, boolean>>({});

    /** True while the table body is being dragged, driving the grabbing cursor. */
    public isPanning = signal(false);

    /** Active tab index. */
    public activeTab = signal<number>(0);

    /** Config entry for the currently active tab. */
    public currentTabConfig = computed<SingleDealerTabConfig>(
        () => this.tabConfigs[this.activeTab()],
    );

    /**
     * Whether the active tab's table should render its skeleton. Tabs without a `loading`
     * signal (the dummy-data tabs) never do.
     */
    public isCurrentTabLoading = computed<boolean>(() => {
        const cfg = this.currentTabConfig();
        return cfg.kind === 'table' ? (cfg.loading?.() ?? false) : false;
    });

    /** Whether the active tab's table should show its overlay spinner. */
    public isCurrentTabOverlay = computed<boolean>(() => {
        const cfg = this.currentTabConfig();
        return cfg.kind === 'table' ? (cfg.overlay?.() ?? false) : false;
    });

    /**
     * Row count reported to the active tab's table footer. Tabs without a paginated `total` fall
     * back to their own row count, so their footer reads "N out of N" instead of "0 out of 0".
     */
    public currentTabTotal = computed<number>(() => {
        const cfg = this.currentTabConfig();
        if (cfg.kind !== 'table') {
            return 0;
        }
        return cfg.total?.() ?? cfg.data().length;
    });

    /** ========================== Class Members ========================== */

    /** Path to the global SVG sprite. */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon key map for `<use href>` references. */
    public icons = SVG_ICONS;

    /** User-facing copy for the license delete confirmation and the acknowledgement after it. */
    public labels = DEALER_UI_LABELS;

    /** Column definitions for the license table. */
    public licenseColumns = SINGLE_LICENSE_TABLE_COLUMNS;

    /** Overflow license actions rendered in the Actions cell's ellipsis popover. */
    public licenseMoreActions = SINGLE_DEALER_LICENSE_MORE_ACTIONS;

    /** Tags rendered in a Tags cell before the rest collapse behind the "+N MORE" chip. */
    public readonly tagsVisibleLimit = SINGLE_DEALER_TAGS_VISIBLE_LIMIT;

    /** Page limit for pagination */
    protected readonly pageLimit = SINGLE_DEALER_LICENSE_PAGE_SIZE;

    /**
     * License ids whose screenshot failed to load.
     *
     * @remarks Set from the `<img>`'s own error event, which is the only signal that a URL is
     * dead — the row carries one either way. Kept per row rather than reset on re-render so a
     * broken thumbnail does not retry, and keyed by id so it survives a re-sort or a Show More.
     */
    public brokenScreenshots = signal<Record<string, boolean>>({});

    /**
     * The license id whose Tags overflow card is open, or null while none is.
     *
     * @remarks A single id rather than a map: the card is a floating overlay pinned to one
     * trigger, so a second row opening has to close the first. By id rather than index so the
     * open card survives a re-sort or a Show More.
     */
    public activeTagsRowId = signal<string | null>(null);

    /** Viewport coordinates of the open Tags overflow card. */
    public tagsPopoverAnchor = signal<SingleDealerTagsPopoverAnchor | null>(null);

    /** Tears down the listeners that dismiss the Tags overflow card. */
    private detachTagsPopoverDismissal: (() => void) | null = null;

    /**
     * Fetch requests for the Licenses tab. Each emission cancels whatever is still in flight, so a
     * second header click while the first is loading cannot land its rows on top of the newer sort.
     */
    private licenseRequest$ = new Subject<{ page: number; append: boolean; overlay: boolean }>();

    /**
     * Fingerprint of the last license request sent, so a toolbar pick that leaves the query
     * unchanged skips the refetch.
     *
     * @remarks Taken from the whole request via {@link licenseRequestFingerprint}, not from the
     * filter tree alone. The request carries `licenseStatus` and `orderByLicenseStatus` beside
     * `filters`, and a guard watching only `filters` went blind to the entire License Status group
     * once those moved out of it — every tick left `filters` at `{}` and was dropped as a no-op.
     * Fingerprinting what actually reaches the endpoint covers anything added to the query later
     * without this needing to know about it.
     *
     * @remarks Empty until the first request, so the initial load always goes out.
     */
    private appliedLicenseRequest = '';

    /** Grab origin and starting scroll offsets of the pan in progress, or null when idle. */
    private panOrigin: {
        box: HTMLElement;
        pointerX: number;
        pointerY: number;
        scrollLeft: number;
        scrollTop: number;
    } | null = null;

    /**
     * Whether the pan that just ended travelled far enough to count as a drag, in which case the
     * click it is about to produce is swallowed rather than treated as a cell click.
     */
    private panMovedCell = false;

    /** Teardown handles for the document listeners held for the duration of a drag. */
    private panListeners: (() => void)[] = [];

    /**
     * Per-tab table configuration. Drives a single `<app-table-panel>` block
     * in the template; switch by {@link activeTab} index.
     */
    public tabConfigs: SingleDealerTabConfig[] = [
        {
            kind: 'table',
            label: 'Licenses',
            tableTitle: 'Licenses Data',
            tableTags: SINGLE_DEALER_LICENSE_STATUS_TAGS,
            columns: this.licenseColumns,
            data: this.licenseData,
            placeholder: 'Search License Alias, Host Name, Anydesk, MAC or Tag',
            showFilters: true,
            filterEnabled: true,
            loading: this.isLicensesLoading,
            overlay: this.isLicensesOverlayLoading,
            total: this.licenseTotalCount,
        },
        {
            kind: 'hosts',
            label: 'Hosts',
        },
        {
            kind: 'advertisers',
            label: 'Advertisers',
        },
        {
            kind: 'activity',
            label: 'Activity',
        },
        {
            kind: 'impersonate',
            label: 'Impersonate Log',
        },
        {
            kind: 'programmatic',
            label: 'Programmatic',
        },
        {
            kind: 'territory',
            label: 'Territory',
        },
    ];

    /** Tab labels passed to `<ntv-tabs>`. Derived from {@link tabConfigs}. */
    public tabs = this.tabConfigs.map((c) => ({ label: c.label }));

    /** `tab` query param value of each tab, by index, e.g. `impersonate-log`. */
    private tabQueryValues: string[] = this.tabConfigs.map((c) =>
        c.label.toLowerCase().replace(/\s+/g, '-'),
    );

    /** ========================= Lifecycle Hooks ========================= */

    constructor() {
        this.initLicensesStream();
        this.syncTabWithQueryParam();
    }

    /**
     * Pulls the dealer `:id` route param, seeds the sub-navbar breadcrumb and kicks off
     * the initial fetch.
     *
     * @returns void
     */
    public ngOnInit(): void {
        const id = this.route.snapshot.paramMap.get('id');
        if (!id) {
            return;
        }
        this.currentDealerId.set(id);
        MainLayoutStore.setBreadcrumb('Fetching...');
        this.fetchDealer(id);
        this.fetchTimezones();
        this.loadLicenses(1, false);
        this.initTagsPopoverDismissal();
    }

    /**
     * Projects the action buttons into the sub-navbar once the view exists.
     *
     * @returns void
     */
    public ngAfterViewInit(): void {
        if (this.subNavBarContent()) {
            this.subNavbarService.setContent(this.subNavBarContent()!);
        }
    }

    /**
     * Clears the sub-navbar breadcrumb and projected content so neither leaks into
     * the next page, and drops any drag-pan or Tags-card listeners still held.
     *
     * @returns void
     */
    public ngOnDestroy(): void {
        MainLayoutStore.clearBreadcrumb();
        this.subNavbarService.clearContent();
        this.endTablePan();
        this.closeTagsPopover();
        this.detachTagsPopoverDismissal?.();
    }

    // ── Methods ────────────────────────────────────────────────────────────────

    /**
     * Handles `(error)` from the header avatar `<img>` — marks the current URL as broken so
     * {@link displayProfileImageUrl} falls back to the placeholder icon.
     */
    public onProfileImageError(): void {
        this.brokenProfileImageUrl.set(this.profileImageUrl());
    }

    /** Opens the impersonate confirmation modal. */
    public openImpersonateModal(): void {
        this.isImpersonateModalOpen.set(true);
    }

    /** Closes the impersonate confirmation modal. */
    public closeImpersonateModal(): void {
        this.isImpersonateModalOpen.set(false);
    }

    /** Opens the edit dealer modal, dropping whatever the previous save reported. */
    public openEditDealerModal(): void {
        this.dealerSaveError.set(null);
        this.isEditDealerModalOpen.set(true);
    }

    /** Closes the edit dealer modal. */
    public closeEditDealerModal(): void {
        this.dealerSaveError.set(null);
        this.isEditDealerModalOpen.set(false);
    }

    /**
     * Handles toolbar action click events.
     *
     * @remarks Bulk Delete only opens the confirmation when licenses are actually selected — the
     * button is disabled on an empty selection, and the guard covers the click landing anyway.
     *
     * @param action - Identifier of the clicked toolbar button.
     */
    public onToolbarAction(action: string): void {
        if (action === 'Bulk Delete') {
            if (this.selectedLicenseIds().length === 0) {
                return;
            }
            this.showBulkDeleteModal.set(true);
            return;
        }

        if (action === 'Export') {
            if (this.activeTab() === 0) this.exportLicenses();
            return;
        }
    }

    /**
     * Downloads every license of the dealer that matches the table's search, filters, timezone,
     * date range and sort, as an XLSX file — not only the rows loaded through Show More.
     *
     * Only the current visible columns in the table is shown in the exported file
     */
    protected exportLicenses(): void {
        const dealerId = this.currentDealerId();
        if (!dealerId || this.isExportingLicenses()) return;

        const fields = this.licensePanel()
            ?.exportColumns()
            .map((column) => column.field);
        const fileName = `${SINGLE_DEALER_LICENSE_EXPORT_FILE_NAME_PREFIX}${formatFileNameDate()}`;

        this.dealerService
            .exportDealerLicenses(dealerId, {
                ...this.buildLicenseQuery(),
                columns: toExportColumns(fields ?? [], SINGLE_DEALER_LICENSE_EXPORT_COLUMN_KEYS),
                fileName,
            })
            .pipe(
                withLoading(this.isExportingLicenses),
                catchError(() => {
                    this.showExportErrorModal.set(true);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (response) =>
                    this.exportService.saveAttachment(
                        response,
                        `${fileName}${SINGLE_DEALER_LICENSE_EXPORT_FILE_EXTENSION}`,
                    ),
            });
    }

    /** Closes the export failure prompt and asks for the export again. */
    protected onRetryLicenseExport(): void {
        this.showExportErrorModal.set(false);
        this.exportLicenses();
    }

    /** Dismisses the export failure prompt. */
    protected closeExportErrorModal(): void {
        this.showExportErrorModal.set(false);
    }

    /**
     * Dismisses the bulk delete confirmation, leaving the selection where it is.
     *
     * @remarks Ignored while the delete is in flight, matching {@link closeLicenseDeleteModal}.
     *
     * @returns void
     */
    public closeBulkDeleteModal(): void {
        if (this.isBulkDeletingLicenses()) {
            return;
        }
        this.showBulkDeleteModal.set(false);
    }

    /**
     * Narrows the Licenses table to a search term, from the active tab's toolbar.
     *
     * @remarks Anything shorter than {@link SEARCH_MIN_LENGTH} is applied as no search at all, so
     * backspacing under the threshold restores the unfiltered list rather than leaving the last
     * result on screen under an input that no longer describes it. A term resolving to the one
     * already applied returns early rather than refetching the same page.
     *
     * @remarks Goes straight to {@link loadLicenses} rather than through
     * {@link refetchNarrowedLicenses}, whose guard compares the filter tree alone and would drop
     * every search as a no-op.
     *
     * @param searchTerm - Debounced value typed into the toolbar search bar.
     * @returns void
     */
    public onSearch(searchTerm: string): void {
        const trimmed = searchTerm.trim();
        const next = trimmed.length >= SEARCH_MIN_LENGTH ? trimmed : '';

        if (next === this.licenseSearchTerm()) return;

        this.licenseSearchTerm.set(next);
        this.loadLicenses(1, false, true);
    }

    /** Handles filter selection changes emitted by LicenseFilterComponent. */
    public onFilterSelectionChange(checkedMap: Record<string, boolean>): void {
        this.currentLicenseFilters.set(checkedMap);
        this.refetchNarrowedLicenses();
    }

    /**
     * Refetches the licenses the toolbar currently narrows to.
     *
     * @remarks Always goes back to page 1: the rows the user was looking at are not the rows the
     * narrowed set puts on top. A change that leaves the request identical is dropped rather than
     * refetched, which is what lets the filter tree, the timezone dropdown and the date picker
     * share this path without any of them refetching over another's no-op.
     *
     * @remarks The comparison is against {@link appliedLicenseRequest}, recorded by
     * {@link loadLicenses} on every request from any path — so a pick made after a sort or a
     * search is measured against what was actually last sent, not against a filter-only snapshot.
     *
     * @returns void
     */
    private refetchNarrowedLicenses(): void {
        if (this.licenseRequestFingerprint() === this.appliedLicenseRequest) {
            return;
        }

        this.loadLicenses(1, false);
    }

    /**
     * Collects the toolbar narrowing that lives outside the filter tree.
     *
     * @returns The picked timezone and creation-date window.
     */
    private toolbarFilters(): SingleDealerToolbarFilters {
        return {
            timezoneId: this.selectedTimezoneId(),
            dateRange: this.selectedDateRange(),
        };
    }

    /**
     * Applies a timezone pick to the license table.
     *
     * @remarks Narrows on the host location's timezone, since a license has none of its own — see
     * {@link buildSingleDealerLicenseFilters}. Reached from the dropdown and from the toolbar chip's
     * remove button, which passes null.
     *
     * @param event - Selected timezone option, or null when cleared.
     * @returns void
     */
    public onTimezoneChange(event: DropdownOption | null): void {
        this.selectedTimezone.set(event);
        this.refetchNarrowedLicenses();
    }

    /**
     * Applies a picked creation-date window to the license table.
     *
     * @remarks Only fires once both ends are picked — the single-variant picker emits a complete
     * range or nothing — so a half-finished pick never refetches.
     *
     * @param dates - Selected range with `start` / `end`, or null when cleared.
     * @returns void
     */
    public onDatesChange(dates: { start: Date; end: Date } | null): void {
        this.selectedDateRange.set(dates);
        this.refetchNarrowedLicenses();
    }

    /**
     * Starts a drag-pan when the press lands on plain table body space.
     *
     * @remarks Bails on anything the user could be pressing on purpose — controls, links, the header
     * row — and on a table that has nothing to scroll, so a press there behaves exactly as it did
     * before. `preventDefault` suppresses the native text selection a drag across cells would
     * otherwise paint.
     *
     * @remarks The move and release listeners are attached to the document only for the life of the
     * drag: on `document` so a pointer that runs past the table keeps panning, and only while
     * dragging so an idle pointer crossing the rows is not billed for it. Registered through
     * `Renderer2` rather than as template bindings, which under zoneless change detection would
     * schedule a tick per mouse move — costly with a table full of always-checked row components.
     *
     * @param event - The `mousedown` that may begin a pan.
     * @returns void
     */
    public onTablePanStart(event: MouseEvent): void {
        this.panMovedCell = false;
        const target = event.target as HTMLElement | null;
        if (event.button !== 0 || !target || target.closest(TABLE_PAN_IGNORED_TARGETS)) {
            return;
        }
        const box = target.closest<HTMLElement>('.table-wrapper');
        if (!box || box.scrollWidth <= box.clientWidth) {
            return;
        }
        event.preventDefault();
        this.panOrigin = {
            box,
            pointerX: event.clientX,
            pointerY: event.clientY,
            scrollLeft: box.scrollLeft,
            scrollTop: box.scrollTop,
        };
        this.isPanning.set(true);
        this.panListeners = [
            this.renderer.listen('document', 'mousemove', (move: MouseEvent) => this.panTo(move)),
            this.renderer.listen('document', 'mouseup', () => this.endTablePan()),
            this.renderer.listen('document', 'mouseleave', () => this.endTablePan()),
        ];
    }

    /**
     * Scrolls the table body by how far the pointer has travelled since the grab.
     *
     * @remarks Both axes follow the pointer, so the drag doubles as a way down a long page of rows.
     * Writes straight to the scroll box, which needs no change detection of its own.
     *
     * @param event - The `mousemove` carrying the current pointer position.
     * @returns void
     */
    private panTo(event: MouseEvent): void {
        const origin = this.panOrigin;
        if (!origin) {
            return;
        }
        const deltaX = event.clientX - origin.pointerX;
        const deltaY = event.clientY - origin.pointerY;
        origin.box.scrollLeft = origin.scrollLeft - deltaX;
        origin.box.scrollTop = origin.scrollTop - deltaY;
        if (Math.abs(deltaX) + Math.abs(deltaY) > TABLE_PAN_CLICK_THRESHOLD) {
            this.panMovedCell = true;
        }
    }

    /**
     * Ends the pan and drops its document listeners.
     *
     * @returns void
     */
    private endTablePan(): void {
        if (!this.panOrigin) {
            return;
        }
        this.panOrigin = null;
        this.panListeners.forEach((unlisten) => unlisten());
        this.panListeners = [];
        this.isPanning.set(false);
    }

    /**
     * Handles cell click events from the active tab's table.
     *
     * @remarks Only the License Key column navigates: it opens the row's license on the single
     * license page in a new tab, so the dealer's loaded license pages stay put behind it. Every
     * other redirectable cell is left to the log until it has a destination.
     *
     * @param event - Cell-click payload from the table.
     */
    public onCellClick(event: SingleDealerCellClickEvent): void {
        // A drag that finishes over a redirectable cell still fires its click; that is a pan, not a
        // request to open the license.
        if (this.panMovedCell) {
            this.panMovedCell = false;
            return;
        }
        if (event.field !== 'licenseKey') {
            return;
        }
        const row = event.row;
        if (!row?.id || !('hostLocationId' in row)) {
            return;
        }
        // No host on the license yet: same "No Host Assigned" -> Assign Host flow as the
        // Licenses page (NTV-416), rather than opening the license page straight away.
        if (!row.hostLocationId) {
            this.licenseWithoutHost.set(row);
            this.showNoHostModal.set(true);
            return;
        }
        const url = this.router.serializeUrl(this.router.createUrlTree(['/licenses', row.id]));
        window.open(url, '_blank', 'noopener');
    }

    /** Closes the "No Host Assigned" modal, leaving the licenses table untouched. */
    public closeNoHostModal(): void {
        this.showNoHostModal.set(false);
        this.licenseWithoutHost.set(null);
    }

    /**
     * Closes the "No Host Assigned" modal and opens the Assign Host modal for the license it
     * was raised for.
     */
    public onConfirmAssignHost(): void {
        this.showNoHostModal.set(false);
        this.showAssignHostModal.set(true);
    }

    /** Closes the Assign Host modal without assigning a host. */
    public closeAssignHostModal(): void {
        this.showAssignHostModal.set(false);
        this.licenseWithoutHost.set(null);
    }

    /**
     * Assigns the chosen host to the license, then opens that license's detail page.
     *
     * @remarks Mirrors `licenses.component.ts`'s `onAssignHost` — same service call, same
     * post-assign redirect — so the two pages read as one implementation rather than a copy.
     *
     * @param hostLocationId - The host location selected in the Assign Host modal.
     */
    public onAssignHost(hostLocationId: string): void {
        const license = this.licenseWithoutHost();
        if (!license?.id) return;

        this.licensesService
            .update(license.id, { hostLocationId })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: () => {
                    this.closeAssignHostModal();
                    this.router.navigate(['/licenses', license.id]);
                },
                error: (err: unknown) => {
                    this.closeAssignHostModal();
                },
            });
    }

    /**
     * Handles row action clicks from the active tab's table.
     *
     * @remarks Covers both affordances in the license Actions cell: the inline Delete icon, which
     * opens the confirmation modal, and the ellipsis popover items, which the table re-emits from
     * `TableActionService` onto the same output. Screenshot, Reboot Pi and Reboot Player open the
     * license action modal flow.
     *
     * @param event - The action name paired with the row it was fired from.
     * @returns void
     */
    public onActionClick(event: { action: string; row: SingleDealerTableRow }): void {
        if (event.action === 'delete') {
            this.promptLicenseDelete(event.row);
            return;
        }

        const licenseAction = DEALER_LICENSE_ACTION_BY_NAME[event.action];
        if (licenseAction) {
            this.licenseActionRequest.set({ action: licenseAction, licenseId: event.row.id });
        }
    }

    /**
     * Whether a row's Screenshot cell should show the fallback icon instead of an image.
     *
     * @param row - The license row being rendered.
     * @returns True when the license carries no screenshot, or its screenshot failed to load.
     */
    public hasScreenshot(row: SingleDealerLicenseRow): boolean {
        return !!row.screenshot && !this.brokenScreenshots()[row.id];
    }

    /**
     * Records that a row's screenshot could not be loaded, swapping the cell to the fallback icon.
     *
     * @param rowId - The license id of the row whose image errored.
     * @returns void
     */
    public onScreenshotError(rowId: string): void {
        this.brokenScreenshots.update((broken) => ({ ...broken, [rowId]: true }));
    }

    /**
     * The tags a row's cell paints chips for: the first {@link tagsVisibleLimit}, always. The rest
     * live in the overflow card, so the row never grows a second line.
     *
     * @param row - The license row being rendered.
     * @returns The tags to paint chips for.
     */
    public visibleTags(row: SingleDealerLicenseRow): SingleDealerLicenseTag[] {
        return row.tags.slice(0, this.tagsVisibleLimit);
    }

    /**
     * How many of a row's tags sit behind the "+N" chip.
     *
     * @param row - The license row being rendered.
     * @returns The hidden tag count, or 0 when every tag already fits.
     */
    public hiddenTagCount(row: SingleDealerLicenseRow): number {
        return Math.max(row.tags.length - this.tagsVisibleLimit, 0);
    }

    /**
     * Opens the Tags overflow card for a row, or closes it when that row's card is already open.
     *
     * @remarks Stops propagation because the cell click behind it opens the license, which is not
     * what reaching for the chip asks for.
     *
     * @param event - The click on the "+N" chip.
     * @param rowId - The license id of the row to toggle.
     * @returns void
     */
    public onToggleTags(event: MouseEvent, rowId: string): void {
        event.preventDefault();
        event.stopPropagation();

        if (this.activeTagsRowId() === rowId) {
            this.closeTagsPopover();
            return;
        }

        const anchor = this.resolveTagsPopoverAnchor(event.currentTarget as HTMLElement | null);
        if (!anchor) return;

        this.tagsPopoverAnchor.set(anchor);
        this.activeTagsRowId.set(rowId);
    }

    /**
     * Closes the Tags overflow card.
     *
     * @returns void
     */
    public closeTagsPopover(): void {
        this.activeTagsRowId.set(null);
        this.tagsPopoverAnchor.set(null);
    }

    /**
     * Dismisses the Tags card on a click outside it.
     *
     * @param event - The document click.
     * @returns void
     */
    @HostListener('document:click', ['$event'])
    public onDocumentClick(event: MouseEvent): void {
        if (!this.activeTagsRowId()) return;

        const target = event.target as HTMLElement;
        const host = this.elementRef.nativeElement;
        const popover = host.querySelector('.tags-popover');
        const trigger = host.querySelector('.tags-overflow__trigger[aria-expanded="true"]');

        if (popover?.contains(target) || trigger?.contains(target)) return;

        this.closeTagsPopover();
    }

    /**
     * Attaches the listeners that dismiss the Tags card on scroll or resize.
     *
     * @remarks The card is pinned to viewport coordinates taken when it opened, so it would
     * otherwise hang where its trigger used to be. The scrollport is pantry's `.table-wrapper`,
     * not the window, and scroll events do not bubble — hence the capture-phase listener on
     * `document`. Raw listeners rather than `Renderer2`, which cannot register for capture.
     *
     * @returns void
     */
    private initTagsPopoverDismissal(): void {
        afterNextRender(
            () => {
                // The card's own chip list scrolls, and that scroll is caught here too — so it
                // is exempt, or the list would dismiss itself on the first wheel tick.
                const dismissOnScroll = (event: Event): void => {
                    if (!this.activeTagsRowId()) return;

                    const target = event.target;
                    const popover = this.elementRef.nativeElement.querySelector('.tags-popover');
                    if (target instanceof Node && popover?.contains(target)) return;

                    this.closeTagsPopover();
                };

                const dismissOnResize = (): void => {
                    if (this.activeTagsRowId()) this.closeTagsPopover();
                };

                document.addEventListener('scroll', dismissOnScroll, true);
                window.addEventListener('resize', dismissOnResize);

                this.detachTagsPopoverDismissal = (): void => {
                    document.removeEventListener('scroll', dismissOnScroll, true);
                    window.removeEventListener('resize', dismissOnResize);
                };
            },
            { injector: this.injector },
        );
    }

    /**
     * Measures the trigger and returns the viewport coordinates the Tags card should be pinned to.
     *
     * @remarks Flips the card above its trigger when there is no room below, and keeps it clear of
     * the right edge — the Tags column sits near the left, but the table pans sideways.
     *
     * @param trigger - The "+N" chip the card hangs off.
     * @returns The card's anchor, or null when there is nothing to measure (SSR).
     */
    private resolveTagsPopoverAnchor(
        trigger: HTMLElement | null,
    ): SingleDealerTagsPopoverAnchor | null {
        if (!trigger || typeof window === 'undefined') return null;

        const rect = trigger.getBoundingClientRect();
        const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
        const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
        const { maxWidth, maxHeight, gap, viewportMargin } = SINGLE_DEALER_TAGS_POPOVER;

        const spaceBelow = viewportHeight - rect.bottom;
        const opensUpward = spaceBelow < maxHeight + gap && rect.top > spaceBelow;
        const rightmostLeft = viewportWidth - maxWidth - viewportMargin;

        return {
            left: Math.max(viewportMargin, Math.min(rect.left, rightmostLeft)),
            top: opensUpward ? null : rect.bottom + gap,
            bottom: opensUpward ? viewportHeight - rect.top + gap : null,
            placement: opensUpward ? 'top' : 'bottom',
        };
    }

    /**
     * Handles the Activate toggle: activating saves right away, deactivating opens the confirmation
     * after reading device-info to learn whether a player is still paired.
     *
     * @param checked - The state the toggle would move to.
     * @param row - The license row the toggle belongs to.
     */
    public onActivateToggle(checked: boolean, row: SingleDealerLicenseRow): void {
        if (checked) {
            this.saveActivation({
                licenseId: row.id,
                licenseKey: row.licenseKey,
                nextState: true,
                isPaired: false,
            });
            return;
        }

        this.licensesService
            .getLicenseDeviceInfo(row.id)
            .pipe(
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((deviceInfo) => {
                this.pendingActivation.set({
                    licenseId: row.id,
                    licenseKey: row.licenseKey,
                    nextState: false,
                    isPaired: (deviceInfo?.serialKey ?? '').trim().length > 0,
                });
            });
    }

    /**
     * Dismisses the activation modal, leaving the row — and so the toggle — untouched.
     *
     * @remarks Ignored while the save is in flight, matching {@link closeDateModal}: the modal
     * cannot be dismissed out from under the request that is about to write to its row.
     *
     * @returns void
     */
    public closeActivationModal(): void {
        if (this.isSavingActivation()) {
            return;
        }
        this.pendingActivation.set(null);
    }

    /**
     * Dismisses the delete confirmation, leaving the license where it is.
     *
     * @remarks Ignored while the delete is in flight, matching {@link closeActivationModal}: the
     * modal cannot be dismissed out from under the request that is about to remove its row.
     *
     * @returns void
     */
    public closeLicenseDeleteModal(): void {
        if (this.isDeletingLicense()) {
            return;
        }
        this.pendingLicenseDelete.set(null);
    }

    /**
     * Opens the date modal for one of the editable license date cells.
     *
     * @remarks Bounds enforce the one rule between the two columns — the request date must not run
     * past the installation date. Editing either side constrains against the other's stored value,
     * so the pair cannot be driven out of order from whichever cell is opened. A row missing the
     * other date is unbounded, since there is nothing to compare against yet.
     *
     * @param row - The license row whose date was clicked.
     * @param field - Which of the two date columns to edit.
     * @returns void
     */
    public onEditDateClick(row: SingleDealerLicenseRow, field: SingleDealerDateField): void {
        const isInstallDate = field === 'installationDate';
        const counterpart = toValidDate(
            isInstallDate ? row.installRequestDateRaw : row.installDateRaw,
        );

        this.dateSaveError.set(null);
        this.editingDateCell.set({
            licenseId: row.id,
            field,
            label: SINGLE_DEALER_DATE_FIELDS[field].label,
            currentDate: toValidDate(row[SINGLE_DEALER_DATE_FIELDS[field].raw]),
            minDate: isInstallDate ? counterpart : null,
            maxDate: isInstallDate ? null : counterpart,
            boundsMessage: counterpart
                ? isInstallDate
                    ? `Installation Date cannot be earlier than the Installation Request Date (${formatLicenseDate(row.installRequestDateRaw)}).`
                    : `Installation Request Date cannot be later than the Installation Date (${formatLicenseDate(row.installDateRaw)}).`
                : '',
        });
    }

    /**
     * Closes the date modal, discarding any unsaved pick.
     *
     * @remarks Ignored while a save is in flight so the modal cannot be dismissed out from under
     * the request that is about to write to its row.
     *
     * @returns void
     */
    public closeDateModal(): void {
        if (this.isSavingDate()) {
            return;
        }
        this.editingDateCell.set(null);
        this.dateSaveError.set(null);
    }

    /**
     * Opens the alias modal for a license row.
     *
     * @param row - The license row whose alias was clicked.
     * @returns void
     */
    public onEditAliasClick(row: SingleDealerLicenseRow): void {
        this.aliasSaveError.set(null);
        this.editingAliasCell.set({
            licenseId: row.id,
            currentAlias: row.aliasRaw ?? '',
        });
    }

    /**
     * Closes the alias modal, discarding any unsaved text.
     *
     * @remarks Ignored while a save is in flight, matching {@link closeDateModal}.
     *
     * @returns void
     */
    public closeAliasModal(): void {
        if (this.isSavingAlias()) {
            return;
        }
        this.editingAliasCell.set(null);
        this.aliasSaveError.set(null);
    }

    /**
     * Dismisses the acknowledgement shown after an edit saves, reloading the page when the edit
     * asked for it.
     *
     * @remarks Only the dealer edit sets {@link SingleDealerEditSuccess.reloadOnClose} — see the
     * flag's own note for why the inline license edits do not.
     *
     * @returns void
     */
    public closeEditSuccessModal(): void {
        const shouldReload = this.editSuccess()?.reloadOnClose ?? false;
        this.editSuccess.set(null);

        if (shouldReload) {
            window.location.reload();
        }
    }

    /**
     * Handles selection change events from the active tab's table.
     *
     * @param selectedRows - Currently selected rows in the active table.
     */
    public onSelectionChange(selectedRows: SingleDealerTableRow[]): void {
        this.selectedRows.set(selectedRows);
    }

    /**
     * Loads the next page of licenses when the table's Show More button is clicked.
     *
     * @remarks Only the Licenses tab paginates; the other tabs still render static data, so a
     * request from them is ignored. Guards on the loaded count against the total so a click at the
     * end of the list cannot page past it, and on the in-flight flags so a double click fires once
     * rather than asking for the same page twice.
     *
     * @returns void
     */
    public onLicensesShowMore(): void {
        if (
            this.activeTab() !== 0 ||
            this.isLicensesLoading() ||
            this.isLicensesOverlayLoading() ||
            this.licenseData().length >= this.licenseTotalCount()
        ) {
            return;
        }
        this.loadLicenses(this.licensePage() + 1, true);
    }

    /**
     * Refetches the license table when a column header sort changes.
     *
     * @remarks The order is the API's, not the browser's: the table holds one page at a time, so an
     * order computed over the fifteen rows on screen would describe that page rather than the
     * dealer's licenses. Every accepted change goes back to page 1 — the rows the user was looking
     * at are not the rows the new order puts on top.
     *
     * @remarks Only the Licenses tab has sortable columns, but every tab shares the one table, so a
     * stray emission from another tab is dropped rather than refetching over rows that are not on
     * screen. Emissions that leave the sort unchanged are dropped too, since the table re-emits its
     * state for reasons other than a header click; the state is still stored so
     * {@link buildLicenseParams} always reads the live sort.
     *
     * @param event - The sort state emitted by the table.
     * @returns void
     */
    public onLicenseTableStateChange(event: TableFilter): void {
        if (this.activeTab() !== 0) return;

        if (event.refreshTriggered) {
            this.licenseTableState.set(event);
            return;
        }

        const current = this.licenseTableState();
        const isSameSort = current
            ? current.sortField === event.sortField && current.sortOrder === event.sortOrder
            : !event.sortField;

        this.licenseTableState.set(event);

        if (isSameSort) return;
        this.loadLicenses(1, false);
    }

    /** Resets the table data back into its unfiltered/unsearched state, loads the fresh and unfiltered licenses data
     * Resets column visibility, clears the search bar, clears timezone, daterange selected,
     *
     * @remarks The date picker is bound to {@link selectedDateRange}, so emptying that signal
     * clears the picker too.
     */
    public onLicenseTableReset(): void {
        if (this.activeTab() !== 0) return;

        this.licenseSearchTerm.set('');
        this.licenseTableState.set(null);
        this.currentLicenseFilters.set({});
        this.selectedTimezone.set(null);
        this.selectedDateRange.set(null);

        this.licensePanel()?.clearSearch();
        this.licenseFilterRef()?.reset();

        this.loadLicenses(1, false, true);
    }

    /**
     * Handles tab change events.
     *
     * @param index - The index of the selected tab.
     */
    public onTabChange(index: number): void {
        this.activeTab.set(index);

        this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { tab: index === 0 ? null : this.tabQueryValues[index] },
            queryParamsHandling: 'merge',
            replaceUrl: true,
        });
    }

    /**
     * Keeps the active tab in sync with the `tab` query param, so a reload, a deep link or the
     * browser back/forward buttons land on the tab it names instead of always Licenses.
     */
    private syncTabWithQueryParam(): void {
        this.route.queryParamMap
            .pipe(
                map((params) => this.tabQueryValues.indexOf(params.get('tab') ?? '')),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((index) => this.activeTab.set(Math.max(index, 0)));
    }

    /**
     * Renders a stat count for a stats card.
     *
     * @remarks Deliberately not `value || '—'`: a genuine `0` is a meaningful count here and must
     * render as `0`, so only `undefined` (no record loaded) falls back to the placeholder. Plain
     * `String()` rather than `toLocaleString()` so the server and client render identical text
     * under SSR hydration.
     *
     * @param value - Count from the dealer record, or `undefined` when no record is loaded.
     * @returns The count as a string, or the em-dash placeholder.
     */
    private formatStatValue(value: number | undefined): string {
        return value === undefined ? '—' : String(value);
    }

    /**
     * Writes a saved date back into its license row, refreshing both the displayed cell and the
     * raw value the modal reads when reopened.
     *
     * @param licenseId - The row to update.
     * @param field - Which date column was edited.
     * @param isoDate - The saved date as `YYYY-MM-DD`.
     * @returns void
     */
    private applyLicenseDate(
        licenseId: string,
        field: SingleDealerDateField,
        isoDate: string,
    ): void {
        const display = formatLicenseDate(isoDate);
        this.licenseData.update((rows) =>
            rows.map((row) => {
                if (row.id !== licenseId) {
                    return row;
                }
                return field === 'installationDate'
                    ? { ...row, installationDate: display, installDateRaw: isoDate }
                    : { ...row, installationRequestDate: display, installRequestDateRaw: isoDate };
            }),
        );
    }

    /**
     * Writes a saved alias back into its license row, refreshing both the displayed cell and the
     * raw value the modal reads when reopened.
     *
     * @param licenseId - The row to update.
     * @param alias - The saved alias.
     * @returns void
     */
    private applyLicenseAlias(licenseId: string, alias: string): void {
        this.licenseData.update((rows) =>
            rows.map((row) =>
                row.id === licenseId ? { ...row, alias: alias || '—', aliasRaw: alias } : row,
            ),
        );
    }

    /**
     * Writes a saved activation state back into its license row, so the toggle stays where the user
     * put it without a refetch.
     *
     * @param licenseId - The row to update.
     * @param isActivated - The saved state.
     * @returns void
     */
    private applyLicenseActivation(licenseId: string, isActivated: boolean): void {
        this.licenseData.update((rows) =>
            rows.map((row) => (row.id === licenseId ? { ...row, activate: isActivated } : row)),
        );
    }

    /**
     * Opens the delete confirmation for the row the Delete icon was fired from.
     *
     * @remarks Narrows on `licenseKey`, which only the license row carries: every tab emits onto the
     * one `actionClick` output, so a delete fired from rows that are not licenses is logged and
     * dropped rather than prompting to delete a license the row does not name.
     *
     * @param row - The row the action was fired from.
     * @returns void
     */
    private promptLicenseDelete(row: SingleDealerTableRow): void {
        if (!('licenseKey' in row) || !row.id) {
            return;
        }
        this.pendingLicenseDelete.set({ licenseId: row.id, licenseKey: row.licenseKey });
    }

    /**
     * Refetches the Licenses tab from page 1 after a delete, clearing the deleted row from the
     * selection first.
     *
     * @remarks A refetch rather than a local splice: the deleted license shifts every page boundary
     * after it, so the pages already loaded stop describing the list — and the total the footer and
     * the Show More gate read comes back from the response rather than being guessed at here.
     *
     * @remarks The rows on screen stay put under the table's overlay spinner while the fresh page
     * lands: {@link initLicensesStream} picks the overlay over the skeleton whenever the table still
     * holds rows, so the delete reads as a refresh rather than as the tab loading from empty.
     *
     * @param licenseId - The license that was deleted.
     * @returns void
     */
    private refreshLicensesAfterDelete(licenseId: string): void {
        this.selectedRows.update((rows) => rows.filter((row) => row.id !== licenseId));
        this.loadLicenses(1, false);
    }

    /**
     * Maps an `ApiDealerInformation` record into the UI shape consumed by the header.
     *
     * @param api - Raw dealer record returned by `GET /api/dealers/:id`.
     * @returns UI-ready dealer fields with em-dash fallbacks.
     */
    private mapDealerToUi(api: ApiDealerInformation): UiSingleDealer {
        const ci = api.clientInformation;
        const cityState = [ci?.city, ci?.state].filter(Boolean).join(', ');
        const locationLine = [cityState, ci?.region].filter(Boolean).join(' ') || '—';
        const dealerSinceRaw = ci?.dateActivated ?? ci?.createdAt;

        return {
            businessName: ci?.businessName ?? '—',
            dealerAlias: ci?.alias ?? '—',
            statusLabel: api.status?.statusLabel ?? '—',
            locationLine,
            dealerSinceDisplay: dealerSinceRaw ? formatDateLong(dealerSinceRaw) : '—',
        };
    }

    /** ============================ API Calls ============================ */

    /**
     * Fetches the dealer record and hydrates {@link mappedDealer}.
     *
     * @remarks Reads `GET /api/dealers/:id`, which returns the record already unwrapped by
     * {@link DealerService.getDealerById} and nests the account under `user` — unlike the flat
     * `GET /api/users/:id` shape this previously used. It also carries the aggregated
     * `licenses` / `hosts` / `advertisers` blocks and `riskStatus`.
     *
     * @param dealerId - The `:id` route param.
     * @returns void
     */
    private fetchDealer(dealerId: string): void {
        this.isLoading.set(true);
        this.dealerLoadError.set(null);
        this.dealerService
            .getDealerById(dealerId)
            .pipe(
                catchError((err: unknown) => {
                    this.dealerLoadError.set(
                        'We could not load this dealer. Please refresh and try again.',
                    );
                    MainLayoutStore.setBreadcrumb(dealerId);
                    this.isLoading.set(false);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (raw) => {
                    if (!raw) {
                        this.dealerLoadError.set('This dealer record is no longer available.');
                    }
                    this.rawDealer.set(raw ?? null);
                    this.mappedDealer.set(raw ? this.mapDealerToUi(raw) : null);
                    MainLayoutStore.setBreadcrumb(raw?.clientInformation?.businessName || dealerId);
                    this.isLoading.set(false);
                },
            });
    }

    /**
     * Fills the toolbar's timezone dropdown from `GET /api/timezones`.
     *
     * @remarks The options have to come from the API rather than a literal list: their values are the
     * `timezoneId`s the license query narrows on, so a hardcoded id would filter against whatever
     * record happened to hold it. The service caches the response for the session, so the other pages
     * that read the same list do not each pay for it.
     *
     * @remarks A failed fetch leaves the dropdown empty and the table unfiltered — the licenses load
     * independently of it.
     *
     * @returns void
     */
    private fetchTimezones(): void {
        this.timezoneService
            .getAll()
            .pipe(
                catchError((err: unknown) => {
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (response) => {
                    this.timezoneOptions.set(mapTimezonesToShortOptions(response.data ?? []));
                },
            });
    }

    /**
     * Wires the Licenses tab to `GET /api/dealers/:id/licenses`, one page per request.
     *
     * @remarks `switchMap` is what makes the header sorts safe to click repeatedly: each request
     * cancels the one before it, so neither a stale page of rows nor its loading flag can outlive
     * the sort that replaced it.
     *
     * @remarks `catchError` sits on the inner request rather than the outer stream, so a failed
     * fetch does not tear down the subscription and leave every later sort inert. A failed reload
     * empties the table rather than leaving rows the active sort no longer describes; a failed
     * Show More leaves the pages already loaded alone. The page itself stays usable either way —
     * the dealer record loads independently.
     *
     * @returns void
     */
    private initLicensesStream(): void {
        this.licenseRequest$
            .pipe(
                switchMap(({ page, append, overlay }) => {
                    const dealerId = this.currentDealerId();
                    if (!dealerId) {
                        return EMPTY;
                    }

                    // TODO: temporary sort tracing — remove once the header sorts are confirmed
                    // working.

                    // The skeleton is only for a table with nothing in it yet; a re-sort or a
                    // Show More keeps its rows and covers them with the overlay instead.
                    const loading =
                        overlay || append || this.licenseData().length > 0
                            ? this.isLicensesOverlayLoading
                            : this.isLicensesLoading;

                    return this.dealerService
                        .getDealerLicenses(dealerId, this.buildLicenseParams(page))
                        .pipe(
                            withLoading(loading),
                            map((response) => ({ response, page, append })),
                            catchError((err: unknown) => {
                                if (!append) {
                                    this.licenseData.set([]);
                                    this.licenseTotalCount.set(0);
                                    this.licensePage.set(1);
                                }
                                return EMPTY;
                            }),
                        );
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: ({ response, page, append }) => {
                    const rows = response.data.map(mapDealerLicenseToRow);

                    // TODO: temporary sort tracing — remove once the header sorts are confirmed
                    // working. Samples the sorted column so an API that accepted the request but
                    // ignored `sortBy` is distinguishable from one that reordered the rows.
                    const sortField = this.licenseTableState()?.sortField;

                    this.licenseData.update((current) => (append ? [...current, ...rows] : rows));
                    this.licenseTotalCount.set(
                        response.meta?.pagination?.totalCount ?? rows.length,
                    );
                    this.licensePage.set(page);
                },
            });
    }

    /**
     * Asks {@link initLicensesStream} for a page of the dealer's licenses.
     *
     * @remarks Records the request's fingerprint as it goes, which is what
     * {@link refetchNarrowedLicenses} measures the next toolbar pick against. Recording it here
     * rather than in that guard keeps every path — initial load, sort, search, delete refresh,
     * Show More — contributing to the same baseline.
     *
     * @param page - The 1-indexed page to fetch.
     * @param append - Whether the rows extend the table (Show More) or replace it (re-sort).
     * @param overlay - Forces the overlay over the skeleton even with no rows on screen. Set for
     * search, where a keystroke-run must never blank the table it is narrowing.
     * @returns void
     */
    private loadLicenses(page: number, append: boolean, overlay = false): void {
        this.appliedLicenseRequest = this.licenseRequestFingerprint();
        this.licenseRequest$.next({ page, append, overlay });
    }

    /**
     * Serializes the license query as it currently stands, for the no-op guard to compare against.
     *
     * @remarks `page` is dropped: a Show More asks for different rows of the same query, so paging
     * must not read as a narrowing change. Everything else `buildLicenseParams` produces is kept —
     * `filters`, `licenseStatus`, `orderByLicenseStatus`, `search`, `sortBy` / `sortOrder` — so any
     * one of them changing counts, and any param added to the request later is covered for free.
     *
     * @returns The current request as a comparable string.
     */
    private licenseRequestFingerprint(): string {
        return JSON.stringify({ ...this.buildLicenseParams(1), page: undefined });
    }

    /**
     * Builds the query params for one page of the dealer's licenses.
     *
     * @remarks Resolves the sorted column through {@link SINGLE_DEALER_LICENSE_SORT_FIELDS}, since
     * the table's `field` names its cell rather than the payload path the API orders by. A column
     * with no entry there — and the initial load, which has no column picked — falls back to
     * {@link SINGLE_DEALER_LICENSE_DEFAULT_SORT} rather than sending a `sortBy` the API would
     * reject.
     *
     * @remarks Filters are rebuilt from the live tree and timezone pick on every request rather than
     * stored, so a Show More page carries the same narrowing as the page above it — and so the
     * relative date ranges (Offline, Recent Installs) resolve against the clock at request time.
     *
     * @param page - The 1-indexed page to fetch.
     * @returns Params for `GET /api/dealers/:id/licenses`.
     */
    private buildLicenseParams(page: number): DealerLicenseQueryParams {
        return { page, limit: SINGLE_DEALER_LICENSE_PAGE_SIZE, ...this.buildLicenseQuery() };
    }

    /**
     * Everything the licenses table narrows and orders its rows by — sort, filters, license status
     * and search — without the paging. Shared by the table's requests and the export, so the file
     * holds the rows the table would list.
     *
     * @returns The dealer licenses query minus `page` and `limit`.
     */
    private buildLicenseQuery(): DealerLicenseQueryParams {
        const state = this.licenseTableState();
        const sortBy = state?.sortField
            ? SINGLE_DEALER_LICENSE_SORT_FIELDS[state.sortField]
            : undefined;
        const filters = buildSingleDealerLicenseFilters(
            this.currentLicenseFilters(),
            this.toolbarFilters(),
        );
        const licenseStatus = resolveLicenseStatusFilters(this.currentLicenseFilters());
        const orderByLicenseStatus = resolveLicenseStatusOrder(this.currentLicenseFilters());
        const search = this.licenseSearchTerm();

        return {
            sortBy: sortBy ?? SINGLE_DEALER_LICENSE_DEFAULT_SORT.field,
            sortOrder: sortBy
                ? state?.sortOrder === 'desc'
                    ? 'desc'
                    : 'asc'
                : SINGLE_DEALER_LICENSE_DEFAULT_SORT.order,
            // The dealer-licenses endpoint takes plain values beside the date operators, a mix the
            // shared `filters` union does not describe; `buildQueryParams` only serializes it.
            ...(Object.keys(filters).length > 0
                ? { filters: filters as BaseQueryParams['filters'] }
                : {}),
            ...(licenseStatus ? { licenseStatus } : {}),
            ...(orderByLicenseStatus ? { orderByLicenseStatus } : {}),
            ...(search
                ? { search, searchFields: SINGLE_DEALER_LICENSE_SEARCH_FIELDS.join(',') }
                : {}),
        };
    }

    /**
     * Persists the edit dealer modal's changes through `PATCH /api/dealers/:userId`, then hands off
     * to the acknowledgement whose dismissal reloads the page onto the saved record.
     *
     * @remarks Account fields go out in the `user` block and business fields in
     * `clientInformation`, each carrying only what changed against {@link dealerHydration} — the
     * endpoint is partial by contract. A submission that turns out to carry nothing just closes the
     * modal rather than sending an empty patch.
     *
     * @remarks A replaced avatar is uploaded to Filestack first and its CDN url rides along as
     * `user.profilePicture`, so the patch only fires once the image is stored. `withLoading` sits
     * on the outer chain, covering the upload as well as the patch.
     *
     * @remarks A failure leaves the modal open with its banner and the edits intact, so the save
     * can be retried without retyping. On success the page is not patched in place — the
     * acknowledgement reloads it, which `patchDealer` clearing the dealer cache makes safe to do.
     *
     * @param payload - Normalized form values emitted by the modal.
     * @returns void
     */
    public onUpdateDealer(payload: DealerEditSubmitPayload): void {
        if (this.isSavingDealer()) {
            return;
        }

        const userId = payload.userId || this.currentDealerId();
        if (!userId) {
            return;
        }

        const patchBody = buildDealerPatchBody(payload, this.dealerHydration());
        const profileImage = payload.profileImageFile ?? null;

        if (!profileImage && isDealerPatchEmpty(patchBody)) {
            this.closeEditDealerModal();
            return;
        }

        this.dealerSaveError.set(null);

        const uploadedUrl$: Observable<string | null> = profileImage
            ? from(this.filestackService.uploadFile(profileImage)).pipe(map((urls) => urls.cdnUrl))
            : of(null);

        uploadedUrl$
            .pipe(
                switchMap((profilePicture) =>
                    this.dealerService.patchDealer(
                        userId,
                        withDealerProfilePicture(patchBody, userId, profilePicture),
                    ),
                ),
                withMinimumDuration(MIN_SAVE_MODAL_MS),
                withLoading(this.isSavingDealer),
                catchError((err: unknown) => {
                    this.dealerSaveError.set(
                        `We could not update ${payload.businessName || 'this dealer'}. Please try again.`,
                    );
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.closeEditDealerModal();
                    this.editSuccess.set({
                        title: 'Dealer Updated',
                        message: `${payload.businessName || 'This dealer'} has been successfully updated.`,
                        reloadOnClose: true,
                    });
                },
            });
    }

    /**
     * Handles `(confirm)` from `<app-impersonate-modal>`: closes it and asks the second check,
     * "Dealer is Active", before the session starts.
     *
     * @param info - Dealer payload emitted by the modal.
     */
    public onImpersonateConfirm(
        info: import('../impersonate-modal/impersonate-modal.component').ImpersonateDealerInfo,
    ): void {
        this.isImpersonateModalOpen.set(false);
        this.pendingImpersonation.set(info);
    }

    /** Closes the "Dealer is Active" check without impersonating. */
    public cancelImpersonation(): void {
        this.pendingImpersonation.set(null);
    }

    /** Starts the impersonation once the "Dealer is Active" check is confirmed. */
    public proceedImpersonation(): void {
        const info = this.pendingImpersonation();
        this.pendingImpersonation.set(null);
        if (!info) return;
        const dealerId = info.dealerId || this.currentDealerId();
        if (!dealerId) {
            return;
        }
        this.impersonationService
            .start({
                dealerId,
                dealerName: info.businessName,
                dealerAlias: info.dealerAlias,
            })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe();
    }

    /**
     * Persists the confirmed activation state through `PATCH /api/licenses/:id`, then writes it back
     * into the table.
     *
     * @remarks Goes out as `isActivated` — the license field the toggle reflects — and only that
     * field, since the endpoint is partial by contract. Deactivating a license still paired to a
     * player goes through {@link deactivateAndUnlink} instead, which also disconnects the device.
     *
     * @remarks The row is updated only after the request succeeds, so a failure needs no rollback:
     * the toggle springs back to the stored state on its own. That failure is reported through a
     * toast rather than inside the modal, which has no error slot and closes either way.
     *
     * @returns void
     */
    public onActivationConfirm(): void {
        const pending = this.pendingActivation();
        if (!pending) {
            return;
        }
        this.saveActivation(pending);
    }

    /** Saves the license's activation state, then shows the success modal or an error toast.
     * @param pending - The license and the state it moves to.
     */
    private saveActivation(pending: SingleDealerActivationPrompt): void {
        if (this.isSavingActivation()) {
            return;
        }
        const verb = pending.nextState ? 'activate' : 'deactivate';
        const unlinksDevice = pending.isPaired && !pending.nextState;
        const request$: Observable<unknown> = unlinksDevice
            ? this.deactivateAndUnlink(pending.licenseId)
            : this.licensesService.update(pending.licenseId, { isActivated: pending.nextState });

        request$
            .pipe(
                withLoading(this.isSavingActivation),
                catchError(() => {
                    this.pendingActivation.set(null);
                    this.toastService.error(
                        `We could not ${verb} license ${pending.licenseKey}. Please try again.`,
                        `Could not ${verb} license`,
                    );
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.applyLicenseActivation(pending.licenseId, pending.nextState);
                    this.pendingActivation.set(null);
                    this.editSuccess.set({
                        title: pending.nextState ? 'License Activated' : 'License Deactivated',
                        message: unlinksDevice
                            ? `License ${pending.licenseKey} has been deactivated and unlinked from its player device.`
                            : `License ${pending.licenseKey} has been successfully ${verb}d.`,
                    });
                },
            });
    }

    /**
     * Deactivates a license still paired to a player as one transaction: the inactive state is saved
     * first, then the device is unlinked. If the unlink fails, the saved state is put back to active.
     *
     * @remarks The calls run in sequence rather than in parallel, so a device is only unlinked once
     * the license is already saved as inactive. The rollback re-throws the unlink error, so the
     * caller reports it like any other failed deactivation.
     *
     * @param licenseId - The license to deactivate and unlink.
     * @returns Observable that completes once the device is unlinked, or errors after the rollback.
     */
    private deactivateAndUnlink(licenseId: string): Observable<unknown> {
        return this.licensesService
            .update(licenseId, { isActivated: false })
            .pipe(
                switchMap(() =>
                    this.licensesService
                        .sendDeviceControlCommand('unlinkLicense', [licenseId])
                        .pipe(
                            catchError((unlinkErr: unknown) =>
                                this.licensesService
                                    .update(licenseId, { isActivated: true })
                                    .pipe(switchMap(() => throwError(() => unlinkErr))),
                            ),
                        ),
                ),
            );
    }

    /**
     * Deletes the confirmed license through `DELETE /api/licenses/:id`, then refreshes the table.
     *
     * @remarks The refresh goes out as soon as the delete lands rather than when the
     * acknowledgement is dismissed, so the rows behind the modal are never the pre-delete ones.
     *
     * @remarks A failure is reported through a toast rather than inside the modal, which has no
     * error slot and closes either way — the handling {@link onActivationConfirm} gives its own.
     *
     * @returns void
     */
    public onLicenseDeleteConfirm(): void {
        const pending = this.pendingLicenseDelete();
        if (!pending || this.isDeletingLicense()) {
            return;
        }

        this.licensesService
            .delete(pending.licenseId)
            .pipe(
                withLoading(this.isDeletingLicense),
                catchError((err: unknown) => {
                    this.pendingLicenseDelete.set(null);
                    this.toastService.error(
                        `We could not delete license ${pending.licenseKey}. Please try again.`,
                        'Could not delete license',
                    );
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.refreshLicensesAfterDelete(pending.licenseId);
                    this.pendingLicenseDelete.set(null);
                    this.editSuccess.set({
                        title: DEALER_UI_LABELS.LICENSE_DELETE_SUCCESS_TITLE,
                        message: DEALER_UI_LABELS.LICENSE_DELETE_SUCCESS_MESSAGE,
                    });
                },
            });
    }

    /**
     * Deletes every selected license through `POST /api/licenses/bulk-delete`, then refreshes the
     * table from page 1.
     *
     * @remarks Mirrors {@link onLicenseDeleteConfirm}: the refresh goes out as soon as the delete
     * lands rather than when the acknowledgement is dismissed, and a failure is reported through a
     * toast since the confirmation modal has no error slot.
     *
     * @returns void
     */
    public onBulkLicenseDeleteConfirm(): void {
        const licenseIds = this.selectedLicenseIds();
        if (licenseIds.length === 0 || this.isBulkDeletingLicenses()) {
            return;
        }

        this.licensesService
            .bulkDelete(licenseIds)
            .pipe(
                withLoading(this.isBulkDeletingLicenses),
                catchError((err: unknown) => {
                    this.showBulkDeleteModal.set(false);
                    this.toastService.error(
                        `We could not delete the ${licenseIds.length} selected licenses. Please try again.`,
                        'Could not delete licenses',
                    );
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.showBulkDeleteModal.set(false);
                    this.selectedRows.set([]);
                    this.loadLicenses(1, false);
                    this.editSuccess.set({
                        title: DEALER_UI_LABELS.LICENSE_BULK_DELETE_SUCCESS_TITLE,
                        message: DEALER_UI_LABELS.LICENSE_BULK_DELETE_SUCCESS_MESSAGE,
                    });
                },
            });
    }

    /**
     * Persists the picked installation date, then writes it back into the table.
     *
     * @remarks The row is updated only after the request succeeds, so a failure leaves the cell
     * showing the stored value and the modal open with its error — nothing to roll back. The date
     * goes out as `YYYY-MM-DD`, matching how the create-host installation step sends it.
     *
     * @param date - The date chosen in the modal.
     * @returns void
     */
    public onDateSave(date: Date): void {
        const editing = this.editingDateCell();
        if (!editing || this.isSavingDate()) {
            return;
        }
        const isoDate = formatDateOnly(date);
        const payload: UpdateLicenseDto = {
            [SINGLE_DEALER_DATE_FIELDS[editing.field].dto]: isoDate,
        };

        this.isSavingDate.set(true);
        this.dateSaveError.set(null);
        this.licensesService
            .update(editing.licenseId, payload)
            .pipe(
                catchError((err: unknown) => {
                    this.dateSaveError.set('We could not save this date. Please try again.');
                    this.isSavingDate.set(false);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.applyLicenseDate(editing.licenseId, editing.field, isoDate);
                    this.isSavingDate.set(false);
                    this.editingDateCell.set(null);
                    this.editSuccess.set({
                        title: `${editing.label} Updated`,
                        message: `The ${editing.label.toLowerCase()} has been successfully updated.`,
                    });
                },
            });
    }

    /**
     * Persists the edited alias, then writes it back into the table.
     *
     * @remarks Like the date save, the row is updated only after the request succeeds, so a
     * failure leaves the cell showing the stored alias and the modal open with its error.
     *
     * @param alias - The trimmed alias entered in the modal.
     * @returns void
     */
    public onAliasSave(alias: string): void {
        const editing = this.editingAliasCell();
        if (!editing || this.isSavingAlias()) {
            return;
        }

        this.isSavingAlias.set(true);
        this.aliasSaveError.set(null);
        this.licensesService
            .update(editing.licenseId, { alias })
            .pipe(
                catchError((err: unknown) => {
                    this.aliasSaveError.set('We could not save this alias. Please try again.');
                    this.isSavingAlias.set(false);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.applyLicenseAlias(editing.licenseId, alias);
                    this.isSavingAlias.set(false);
                    this.editingAliasCell.set(null);
                    this.editSuccess.set({
                        title: 'License Alias Updated',
                        message: 'The license alias has been successfully updated.',
                    });
                },
            });
    }
}
