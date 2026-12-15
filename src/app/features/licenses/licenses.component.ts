/** Angular imports */
import { isPlatformBrowser } from '@angular/common';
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
    PLATFORM_ID,
    signal,
    TemplateRef,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, EMPTY } from 'rxjs';

/** Component imports */
import { Button, Dropdown, DropdownOption, Popover, PopoverConfig } from '@ntv360/component-pantry';
import {
    BaseQueryParams,
    ConfirmationModalComponent,
    LicenseFilterComponent,
    NtvTableCellDirective,
    ReportDateRangePickerComponent,
    SortOrder,
    StatsCardComponent,
    StatsData,
    TableComponent,
    TableFilter,
    TableToolbarButton,
    TableToolbarComponent,
} from '@shared';

/** Core imports */
import {
    ApiLicenseStats,
    AuthService,
    ExportService,
    LicensesService,
    TimezoneService,
} from '@core';
import { SubNavbarService } from '@layouts/main-layout';
import { AssignHostModalComponent, GenerateLicenseModalComponent } from './components';

/**
 * Reused as-is from the single-dealer license table, which already implements alias inline
 * editing end to end (modal, save, error state). Not dealer-specific despite its location —
 * its inputs/outputs are plain `currentAlias` / `save` / `cancel`, so it works the same here.
 */
import { EditInstallDateModalComponent } from '@features/dealers/components/edit-install-date-modal/edit-install-date-modal.component';
import { EditLicenseAliasModalComponent } from '@features/dealers/components/edit-license-alias-modal/edit-license-alias-modal.component';
import { UiDealerSelection } from '@features/media-library/interfaces';
import { FilterByUserModalComponent } from '@features/media-library/ui/filter-by-user-modal/filter-by-user-modal.component';

/** Local imports */
import { SEARCH_MIN_LENGTH, STAT_ICON_COLORS, SVG_ICONS } from '@shared/constants';
import { CopyDirective } from '@shared/directives';
import { TableColumn } from '@shared/interfaces';
import { FilterOperator, QueryFilter } from '@shared/interfaces/filter-operator.interface';
import {
    findBusinessHoursToday,
    formatBusinessDayHours,
    formatDateDisplay,
    formatDateLong,
    formatDateOnly,
    formatTimeOnly,
    mapTimezonesForDropdown,
    resolveLicenseStatusFilters,
    resolveLicenseStatusOrder,
    toValidDate,
    withLoading,
} from '@shared/utils';
import {
    LICENSE_COLUMNS,
    LICENSE_DEFAULT_SORT,
    LICENSE_EXPORT_FILE_NAME,
    LICENSE_SORT_FIELDS,
    LICENSE_STATUS_ACCENT_COLORS,
    LICENSE_STATUS_TAGS,
    TAGS_POPOVER,
    TAGS_VISIBLE_LIMIT,
} from './constants';
import {
    LicenseFilterState,
    LicenseTagsPopoverAnchor,
    UILicense,
    UILicenseTag,
} from './interfaces';
import { buildLicenseToolbarButtons, prepareLicenseExport } from './utils';

@Component({
    selector: 'app-licenses',
    standalone: true,
    imports: [
        StatsCardComponent,
        Button,
        Dropdown,
        LicenseFilterComponent,
        FilterByUserModalComponent,
        TableToolbarComponent,
        ReportDateRangePickerComponent,
        TableComponent,
        NtvTableCellDirective,
        ConfirmationModalComponent,
        GenerateLicenseModalComponent,
        AssignHostModalComponent,
        EditLicenseAliasModalComponent,
        EditInstallDateModalComponent,
        CopyDirective,
        Popover,
    ],
    templateUrl: './licenses.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './licenses.component.scss',
})
export class LicensesComponent implements OnInit, AfterViewInit, OnDestroy {
    /** Injected router, used to send the admin to a license's detail page after assigning a host. */
    private router = inject(Router);

    /** Inject platform id to check if the component is running in the browser */
    private platformId = inject(PLATFORM_ID);

    /** Injected DestroyRef for automated cleanup of RxJS subscriptions. */
    private destroyRef = inject(DestroyRef);

    /** Host element, used to scope the Tags overflow card's outside-click checks to this page. */
    private elementRef = inject(ElementRef<HTMLElement>);

    /** Injector handed to `afterNextRender` so the Tags card's dismissal listeners attach late. */
    private injector = inject(Injector);

    /** Sub-Navbar service used to programmatically project content into its view */
    protected subNavbarService = inject(SubNavbarService);

    /** Injected export service for CSV export. */
    private exportService = inject(ExportService);

    /** Injected licenses service for license-related API operations. */
    private licensesService = inject(LicensesService);

    /** Injected timezone service for fetching available timezones. */
    private timezoneService = inject(TimezoneService);

    /** Injected auth service for role-based UI checks. */
    private authService = inject(AuthService);

    /**
     * Flag indicating if the code is executing in a browser environment (vs SSR).
     * Used for platform-specific logic.
     */
    public isBrowser = isPlatformBrowser(this.platformId);

    /** Reference to the ng-template to be projected to the subnavbar on page load. Programmatic */
    protected subNavBarContent = viewChild<TemplateRef<any>>('subNavBarContent');

    /**
     * The hosted `app-license-filter` instance, queried so its own wrapped
     * `app-filter-dropdown` can be forwarded to `app-table-toolbar`'s `filterDropdownRef` input.
     *
     * @remarks `app-table-toolbar`'s content query only sees a `app-filter-dropdown` declared
     * directly in this component's own template — it cannot reach the one nested one layer
     * deeper inside `app-license-filter`'s template. This `viewChild` plus
     * `LicenseFilterComponent.filterDropdownRef` bridges that gap so the active-filter chips row
     * and its Clear-all button work again.
     */
    protected licenseFilterRef = viewChild(LicenseFilterComponent);

    /** The rendered licenses table, read for the columns it currently shows. */
    private licenseTable = viewChild(TableComponent);

    /** Configuration for table columns based on LICENSE_COLUMNS; the Dealer column is hidden from dealer users. */
    public licenseColumns = computed<TableColumn[]>(() =>
        this.isDealer()
            ? LICENSE_COLUMNS.filter((column) => column.field !== 'dealer')
            : LICENSE_COLUMNS,
    );

    /** Reference to the SVG icon constant map. */
    public icons = SVG_ICONS;

    /** Relative path to the SVG sprite asset. */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Number of tags rendered in the Tags cell before the rest collapse behind a "+N" badge. */
    public readonly tagsVisibleLimit = TAGS_VISIBLE_LIMIT;

    /** Whether the current user has a Dealer role (hides admin-only actions like Generate License). */
    public isDealer = computed(() => {
        const traits = this.authService.userTraits() as { data?: { roleName?: string } } | null;
        const role = traits?.data?.roleName;
        return role === 'Dealer' || role === 'Dealer Admin';
    });

    /** Export is admin-only; hidden from dealer-scoped users, and until the role resolves so it never flashes. */
    private canExport = computed<boolean>(() => !this.authService.isDealerScoped());

    /** Internal signal storing the raw license data fetched from the API. */
    private licenseData = signal<UILicense[]>([]);

    /** Total number of licenses matching the current filters, as reported by the API. */
    public totalCount = signal<number>(0);

    /** Current page number requested from the licenses API. */
    protected page = signal<number>(1);

    /** Number of rows requested per page from the licenses API. */
    protected limit = signal<number>(15);

    /** Whether the in-flight request is a "Show More" append rather than a fresh page load. */
    private isLoadMore = false;

    /** Whether a "Show More" request is currently in flight. */
    public isShowMoreLoading = signal<boolean>(false);

    /**
     * Signal to manually trigger a refresh of the license data stream.
     * Incrementing this value will cause the reactive stream to refetch data.
     */
    private refreshTrigger = signal<number>(0);

    /** Sort last emitted by the table header, or `null` while none has been picked. */
    private tableState = signal<TableFilter | null>(null);

    /** Computed signal for statistics card data. */
    public statsData = signal<StatsData[]>([]);

    /** Whether the stats cards are still loading their initial data. */
    public isStatsLoading = signal(true);

    /** Signal for the currently selected date range filter. */
    public selectedDateRange = signal<{ start: Date; end: Date } | null>(null);

    /** Signal for the currently selected timezone ID filter. */
    public selectedTimezoneId = signal<number | null>(null);

    /** Signal for the current search query string. */
    public searchTerm = signal<string>('');

    /**
     * Computed signal representing the licenses to be displayed in the table.
     * Currently a direct pass-through of licenseData as server-side filtering is preferred.
     */
    public filteredLicenseData = computed<UILicense[]>(() => this.licenseData());

    /** Signal tracking the collection of rows currently selected in the table. */
    public selectedRows = signal<UILicense[]>([]);

    /**
     * IANA timezone name keyed by the id the host location carries, populated from the same
     * fetch that fills the timezone dropdown.
     *
     * @remarks The license payload only names the host's zone by id, so the business-hours
     * tooltip resolves "today" through this map rather than the viewer's clock.
     */
    private timezoneNameById = signal<Record<number, string>>({});

    /**
     * Stable popover config for the business-hours tooltip the Host cell's clock opens.
     *
     * @remarks Teleports to the body so the panel escapes the table's scroll container, and stays
     * on `manual` so hover on the clock alone drives it.
     */
    public readonly businessHoursPopoverConfig: PopoverConfig = {
        placement: 'right',
        arrow: false,
        offset: 10,
        trigger: 'manual',
        closeOnClickOutside: false,
        closeOnEscape: false,
        maxWidth: '280px',
    };

    /**
     * The license id whose Tags overflow card is open, or null while none is.
     *
     * @remarks A single id rather than a map: the card is a floating overlay pinned to one
     * trigger, so a second row opening has to close the first. By id rather than index so the
     * open card survives a re-sort or a Show More.
     */
    public activeTagsRowId = signal<string | null>(null);

    /** Viewport coordinates of the open Tags overflow card. */
    public tagsPopoverAnchor = signal<LicenseTagsPopoverAnchor | null>(null);

    /** Tears down the listeners that dismiss the Tags overflow card. */
    private detachTagsPopoverDismissal: (() => void) | null = null;

    /**
     * License ids whose screenshot failed to load, so the cell swaps to the placeholder.
     *
     * @remarks Keyed by license id rather than URL — a row keeps its entry across re-renders,
     * so a dead thumbnail is not re-requested on every table update.
     */
    public brokenScreenshots = signal<Record<string, boolean>>({});

    /** Temporarily holds the license count generated to be displayed in the modal */
    protected generateLicenseData = signal<{ dealerName: string; licenseCount: number }>({
        dealerName: '',
        licenseCount: 0,
    });

    /** Signal for tracking the global loading state of the license data. */
    public isLoading = signal<boolean>(true);

    /** Current state of checked filters from the LicenseFilterComponent. */
    public currentLicenseFilters = signal<Record<string, boolean>>({});

    /** ========================= Modal states ========================= */

    /** Signal for showing the bulk delete confirmation modal. */
    public showDeleteModal = signal(false);

    /** Signal for showing the single license delete confirmation modal. */
    public showSingleDeleteModal = signal(false);

    /** The license currently targeted for single deletion. */
    public licenseToDelete = signal<UILicense | null>(null);

    /** Signal for showing the bulk deletion success notification modal. */
    public showSuccessModal = signal(false);

    /** Signal for showing the single license deletion success notification modal. */
    public showSingleDeleteSuccessModal = signal(false);

    /** Signal for showing the generate license modal. */
    public showGenerateModal = signal(false);

    /** Signal for showing the generate license success notification modal. */
    public showGenerateSuccessModal = signal(false);

    /** Signal for showing the "No Host Assigned" confirmation modal. */
    public showNoHostModal = signal<boolean>(false);

    /** The license the "No Host Assigned" modal was opened for. */
    public licenseWithoutHost = signal<UILicense | null>(null);

    /** Signal for showing the Assign Host modal. */
    public showAssignHostModal = signal(false);

    /** Indicates whether delete license operation is underway */
    protected isDeletingLicense = signal<boolean>(false);

    /** Indicates whether the bulk delete request is underway, shown on the confirmation modal. */
    protected isBulkDeleting = signal<boolean>(false);

    /**
     * The license row currently open in the alias edit modal, or `null` when it's closed.
     * Doubles as the modal's visibility flag, matching the `@if (editingAliasCell(); as editing)`
     * pattern the single-dealer license table uses for the same modal.
     */
    public editingAliasCell = signal<UILicense | null>(null);

    /** True while an alias save is in flight; disables the modal's actions. */
    public isSavingAlias = signal(false);

    /** Error message shown in the alias modal when a save fails, so the user can retry. */
    public aliasSaveError = signal<string | null>(null);

    /** Confirmation shown after an alias save succeeds. */
    public showAliasSuccessModal = signal(false);

    /** The license row open in the installation date modal, or `null` when it's closed. */
    public editingDateRow = signal<UILicense | null>(null);

    /** True while an installation date save is in flight. */
    public isSavingDate = signal(false);

    /** Error shown in the date modal when a save fails. */
    public dateSaveError = signal<string | null>(null);

    /** Confirmation shown after an installation date save succeeds. */
    public showDateSuccessModal = signal(false);

    /** Stored installation date of the row being edited, seeding the picker. */
    public editingDateCurrent = computed<Date | null>(() =>
        toValidDate(this.editingDateRow()?.installDateRaw),
    );

    /** Request date of the row being edited; the installation date may not fall before it. */
    public editingDateMin = computed<Date | null>(() =>
        toValidDate(this.editingDateRow()?.installRequestDateRaw),
    );

    /** Message shown when the picked date falls before the request date. */
    public editingDateBoundsMessage = computed<string>(() => {
        const min = this.editingDateMin();
        return min
            ? `Installation Date cannot be earlier than the Installation Request Date (${formatDateDisplay(min)}).`
            : '';
    });

    /** ======================== End of modal states ==================== */

    /**
     * Computed list of toolbar buttons configured based on the current selection state.
     * Dynamically adjusts button variants and visibility.
     *
     */
    public toolbarButtons = computed<TableToolbarButton[]>(() =>
        buildLicenseToolbarButtons(
            this.selectedRows().length,
            this.canExport(),
            this.filteredLicenseData().length > 0,
        ),
    );

    /** Legend shown beside the table title. */
    public readonly licenseStatusTags = LICENSE_STATUS_TAGS;

    /** Row rail colour per license status. */
    public readonly licenseStatusColors = LICENSE_STATUS_ACCENT_COLORS;

    /** Id of the user whose licenses are shown, or null for every user. */
    public selectedUserId = signal<string | null>(null);

    /** Id of the host whose licenses are shown, or null for every host. */
    public selectedHostId = signal<string | null>(null);

    /** Whether the Filter by User modal is open. */
    public showUserFilterModal = signal<boolean>(false);

    /** Dealer picked in the Filter by User modal; kept so the modal reopens with it. */
    public userFilterSelection = signal<UiDealerSelection>({
        selectedDealer: [],
        selectedHost: [],
        selectedAdvertiser: [],
    });

    /** Configuration object for the timezone dropdown, including options and placeholder. */
    public timezoneConfig = signal({
        options: [] as { label: string; value: number }[],
        placeholder: 'Timezone',
        fullWidth: false,
    });

    /** Initializes the license component's reactive license data stream. */
    constructor() {
        this.initLicensesStream();
    }

    /** Load license stats and map to UI format */
    ngOnInit(): void {
        this.getLicensesStats();
        this.initTagsPopoverDismissal();
    }

    /** Project generate license button on page view init  */
    ngAfterViewInit(): void {
        if (this.subNavBarContent()) {
            this.subNavbarService.setContent(this.subNavBarContent()!);
        }
    }

    /**
     * Clears the projected button on component destroy to reset the state, and drops any
     * Tags-card listeners still held.
     */
    ngOnDestroy(): void {
        this.subNavbarService.clearContent();
        this.closeTagsPopover();
        this.detachTagsPopoverDismissal?.();
    }

    /** Handler for selection changes emitted by the LicenseFilterComponent. */
    public onLicenseFiltersChanged(checkedMap: Record<string, boolean>): void {
        this.isLoading.set(true);
        this.isLoadMore = false;
        this.page.set(1);
        this.currentLicenseFilters.set(checkedMap);
    }

    /** Opens the generate license modal when the "Generate License" button is clicked. */
    public onAddLicense(): void {
        this.showGenerateModal.set(true);
    }

    /**
     * Handles the `generate` event emitted by the generate license modal.
     * Calls the licenses API with the selected dealer and count, then on success:
     * closes the modal, shows the success confirmation, and refreshes the license list.
     *
     * @param form - The submitted form containing the dealer ID and license count.
     */
    public onLicenseGenerated(form: {
        dealerId: string | null;
        count: number | null;
        dealerName: string | null;
    }): void {
        if (!form.dealerId || !form.count || !form.dealerName) return;
        this.generateLicenseData.set({ dealerName: form.dealerName, licenseCount: form.count });
        this.licensesService
            .generateLicenses({ licenseCount: form.count, ownerId: form.dealerId })
            .subscribe({
                next: () => {
                    this.showGenerateModal.set(false);
                    this.showGenerateSuccessModal.set(true);
                },
            });
    }

    /**
     * Closes the generate success modal and refreshes the license list so the
     * newly generated licenses appear.
     *
     * Refreshes the license stats
     */
    public onGenerateSuccessModalClose(): void {
        this.showGenerateSuccessModal.set(false);
        this.licenseData.set([]);
        this.getAllLicenses();
        this.getLicensesStats();
    }

    /** Opens the Filter by User modal. */
    public onOpenUserFilterModal(): void {
        this.showUserFilterModal.set(true);
    }

    /**
     * Applies the dealer picked in the Filter by User modal.
     *
     * @param filters - The ids emitted by the modal.
     */
    public onUserFilter(filters: { ownerId: string | null; hostId: string | null }): void {
        this.userFilterSelection.update((selection) => ({ ...selection }));
        this.selectedUserId.set(filters.ownerId);
        this.selectedHostId.set(filters.hostId);
    }

    /** Clears the Filter by User selection. */
    public onClearUserFilter(): void {
        this.userFilterSelection.set({
            selectedDealer: [],
            selectedHost: [],
            selectedAdvertiser: [],
        });
        this.selectedUserId.set(null);
        this.selectedHostId.set(null);
    }

    /** Handles the timezone selection change. */
    public onTimezoneChange(event: DropdownOption | null): void {
        const value = event?.value;
        this.selectedTimezoneId.set(value !== undefined && value !== null ? Number(value) : null);
    }

    /**
     * Handles date range picker changes and triggers filtered API calls.
     * When no valid start date is provided, resets the filter and reloads all licenses.
     * When a valid range is provided, fetches licenses filtered by `installDate`.
     *
     * @param dates - The selected date range with `start` and `end` dates, or `null` to reset.
     */
    public onDatesChange(dates: { start: Date; end: Date } | null): void {
        if (!dates?.start) {
            this.selectedDateRange.set(null);
            return;
        }

        const normalizedRange = {
            start: dates.start,
            end: dates.end ?? dates.start,
        };
        this.selectedDateRange.set(normalizedRange);
    }

    /**
     * Handles search input value changes and triggers a filtered data fetch.
     *
     * @remarks Anything shorter than {@link SEARCH_MIN_LENGTH} is sent as no search at all, so
     * backspacing under the threshold restores the unfiltered list rather than leaving the last
     * result on screen. A term that resolves to what is already applied returns early: without
     * that, deleting the fourth character of a four-character search would raise the overlay for a
     * refetch the stream drops as a duplicate, leaving it spinning over rows that never change.
     *
     * @remarks Raises the overlay rather than {@link isLoading}: the rows on screen are still the
     * right rows until the narrower set arrives, and swapping them for the skeleton on every
     * keystroke-run makes the table flash.
     *
     * @param term - The debounced search string from the search input.
     */
    public onSearch(term: string): void {
        const trimmed = term.trim();
        const next = trimmed.length >= SEARCH_MIN_LENGTH ? trimmed : '';

        if (next === this.searchTerm()) return;

        this.isShowMoreLoading.set(true);
        this.isLoadMore = false;
        this.page.set(1);
        this.searchTerm.set(next);
    }

    /**
     * Handles a sort picked from the table header.
     *
     * @remarks Sorting is server-side, so this resets to page 1 and refetches. Emissions
     * repeating the current column and direction are ignored.
     *
     * @param event - The table state emitted by `app-table`.
     */
    public onTableStateChange(event: TableFilter): void {
        const current = this.tableState();
        const unchanged = current
            ? current.sortField === event.sortField && current.sortOrder === event.sortOrder
            : !event.sortField;

        if (unchanged) return;

        this.isLoading.set(true);
        this.isLoadMore = false;
        this.page.set(1);
        this.tableState.set(event);
    }

    /**
     * Handles generic action click events from the data table.
     * Triggers when the user clicks on an action button in the table toolbar.
     *
     * @param event - The action event containing action name and row data.
     */
    public onActionClick(event: { action: string; row: UILicense }): void {
        switch (event.action) {
            case 'delete':
                this.handleDeleteAction(event.row);
                break;
        }
    }

    /**
     * Handles cell click events from the table, specifically for columns with `hasRedirect: true`.
     * Opens the single license detailed page in a new window/tab.
     *
     * @param event - The cell click event details.
     */
    public onCellClick(event: {
        field: string;
        value: string | number | undefined;
        row: UILicense;
    }): void {
        if (!event.row.host) {
            this.licenseWithoutHost.set(event.row);
            this.showNoHostModal.set(true);
            return;
        }

        if (event.row.id) window.open(`/licenses/${event.row.id}`, '_blank');
    }

    /** Closes the "No Host Assigned" modal, leaving the licenses table untouched. */
    public closeNoHostModal(): void {
        this.showNoHostModal.set(false);
        this.licenseWithoutHost.set(null);
    }

    /**
     * Closes the "No Host Assigned" modal and opens the Assign Host modal for the
     * license it was raised for.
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
                error: () => {
                    this.closeAssignHostModal();
                },
            });
    }

    /**
     * Opens the alias modal for a license row.
     *
     * @remarks Mirrors `single-dealer.component.ts`'s `onEditAliasClick` — same modal, same
     * `update()` call, just keyed off the row itself rather than a separate edit-target shape.
     *
     * @param row - The license row whose pencil icon was clicked.
     */
    public onEditAliasClick(row: UILicense): void {
        this.aliasSaveError.set(null);
        this.editingAliasCell.set(row);
    }

    /**
     * Closes the alias modal, discarding any unsaved text.
     *
     * @remarks Ignored while a save is in flight, so a background request can't be abandoned
     * mid-flight.
     */
    public closeAliasModal(): void {
        if (this.isSavingAlias()) return;
        this.editingAliasCell.set(null);
        this.aliasSaveError.set(null);
    }

    /**
     * Persists the edited alias, then writes it back into the row shown in the table.
     *
     * @remarks The row is only updated after the request succeeds, so a failure leaves the cell
     * showing the previously stored alias and the modal open with its error.
     *
     * @param alias - The trimmed alias entered in the modal.
     */
    public onAliasSave(alias: string): void {
        const editing = this.editingAliasCell();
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
            .subscribe({
                next: () => {
                    const licenseId = editing.id;
                    this.licenseData.update((rows) =>
                        rows.map((row) => (row.id === licenseId ? { ...row, alias } : row)),
                    );
                    this.isSavingAlias.set(false);
                    this.editingAliasCell.set(null);
                    this.showAliasSuccessModal.set(true);
                },
            });
    }

    /** Closes the alias-saved success confirmation. */
    public closeAliasSuccessModal(): void {
        this.showAliasSuccessModal.set(false);
    }

    /**
     * Opens the installation date modal for a license row.
     *
     * @param row - The license row whose pencil icon was clicked.
     */
    public onEditDateClick(row: UILicense): void {
        this.dateSaveError.set(null);
        this.editingDateRow.set(row);
    }

    /** Closes the installation date modal unless a save is in flight. */
    public closeDateModal(): void {
        if (this.isSavingDate()) return;
        this.editingDateRow.set(null);
        this.dateSaveError.set(null);
    }

    /**
     * Saves the picked installation date, then writes it back into the row.
     *
     * @param date - The date picked in the modal.
     */
    public onDateSave(date: Date): void {
        const editing = this.editingDateRow();
        if (!editing?.id || this.isSavingDate()) return;

        const isoDate = formatDateOnly(date);
        this.isSavingDate.set(true);
        this.dateSaveError.set(null);
        this.licensesService
            .update(editing.id, { installDate: isoDate })
            .pipe(
                catchError(() => {
                    this.dateSaveError.set('We could not save this date. Please try again.');
                    this.isSavingDate.set(false);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    const licenseId = editing.id;
                    this.licenseData.update((rows) =>
                        rows.map((row) =>
                            row.id === licenseId
                                ? {
                                      ...row,
                                      installationDate: formatDateDisplay(date),
                                      installDateRaw: isoDate,
                                  }
                                : row,
                        ),
                    );
                    this.isSavingDate.set(false);
                    this.editingDateRow.set(null);
                    this.showDateSuccessModal.set(true);
                },
            });
    }

    /** Closes the date-saved success confirmation. */
    public closeDateSuccessModal(): void {
        this.showDateSuccessModal.set(false);
    }

    /**
     * Handles row selection change events from the table.
     * Updates the `selectedRows` signal to enable/disable toolbar actions.
     *
     * @param selectedRows - The array of currently selected rows.
     */
    public onSelectionChange(selectedRows: UILicense[]): void {
        this.selectedRows.set(selectedRows);
    }

    /**
     * The tags a row's cell paints chips for: the first {@link tagsVisibleLimit}, always. The rest
     * live in the overflow card, so the row never grows a second line.
     *
     * @param row - The license row being rendered.
     * @returns The tags to paint chips for.
     */
    public visibleTags(row: UILicense): UILicenseTag[] {
        return (row.tags ?? []).slice(0, this.tagsVisibleLimit);
    }

    /**
     * How many of a row's tags sit behind the "+N" chip.
     *
     * @param row - The license row being rendered.
     * @returns The hidden tag count, or 0 when every tag already fits.
     */
    public hiddenTagCount(row: UILicense): number {
        return Math.max((row.tags?.length ?? 0) - this.tagsVisibleLimit, 0);
    }

    /**
     * Whether a row's Screenshot cell should show the image instead of the placeholder.
     *
     * @param row - The license row being rendered.
     * @returns True when the license carries a screenshot that has not failed to load.
     */
    public hasScreenshot(row: UILicense): boolean {
        return !!row.screenshot && !this.brokenScreenshots()[row.id];
    }

    /**
     * Records that a row's screenshot could not be loaded, swapping the cell to the placeholder.
     *
     * @param rowId - The license id of the row whose image errored.
     */
    public onScreenshotError(rowId: string): void {
        this.brokenScreenshots.update((broken) => ({ ...broken, [rowId]: true }));
    }

    /**
     * Today's date at the host, as the business-hours tooltip's subtitle.
     *
     * @param {UILicense} row - The license row being rendered.
     * @returns {string} The date in the host's zone (e.g. `"June 23, 2026"`), falling back to the
     * viewer's zone when the host's is unknown.
     */
    public businessHoursDate(row: UILicense): string {
        return formatDateLong(new Date(), this.hostTimezoneName(row));
    }

    /**
     * The host's opening window for today.
     *
     * @param {UILicense} row - The license row being rendered.
     * @returns {string} The day's hours (e.g. `"6:30 AM - 9:00 PM"`), `"Closed"` on a day the host
     * is shut, or the empty placeholder when the host carries no business hours.
     */
    public businessHoursToday(row: UILicense): string {
        const today = findBusinessHoursToday(row.businessHours ?? [], this.hostTimezoneName(row));
        return today ? formatBusinessDayHours(today) : '—';
    }

    /**
     * Resolves a row's host timezone name from its id.
     *
     * @param {UILicense} row - The license row being rendered.
     * @returns {string | null} The IANA name, or `null` while the timezone list is still loading
     * or the host carries no zone.
     */
    private hostTimezoneName(row: UILicense): string | null {
        const id = row.hostTimezoneId;
        return id != null ? (this.timezoneNameById()[id] ?? null) : null;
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
     * `document`.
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
     * Measures a "+N" chip and resolves the viewport coordinates its card is pinned to.
     *
     * @remarks Flips above the trigger when the card would not fit below it, and keeps the card
     * clear of the viewport's edges by the margin in {@link TAGS_POPOVER}.
     *
     * @param trigger - The "+N" chip the card hangs from.
     * @returns The anchor, or null on the server or when the chip could not be measured.
     */
    private resolveTagsPopoverAnchor(trigger: HTMLElement | null): LicenseTagsPopoverAnchor | null {
        if (!trigger || !isPlatformBrowser(this.platformId)) return null;

        const rect = trigger.getBoundingClientRect();
        const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
        const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
        const { maxWidth, maxHeight, gap, viewportMargin } = TAGS_POPOVER;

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
     * Handles global toolbar events (Bulk Delete, Export, etc.).
     *
     * @param action - The unique identifier of the action clicked.
     */
    public onToolbarAction(action: string): void {
        if (action === 'Bulk Delete') {
            const selectedIds = this.selectedRows()
                .map((row) => row.id)
                .filter(Boolean);
            if (selectedIds.length > 0) {
                this.showDeleteModal.set(true);
            }
        } else if (action === 'Export') {
            this.exportLicenses();
        }
    }

    /** Downloads the ticked licenses, or every license the table shows, as an xlsx.*/
    private exportLicenses(): void {
        if (!this.canExport()) return;

        const licenseExport = prepareLicenseExport(
            this.selectedRows(),
            this.filteredLicenseData(),
            this.licenseTable()?.exportColumns() ?? this.licenseColumns(),
        );
        if (!licenseExport) return;

        this.exportService.exportToExcel(
            licenseExport.rows,
            LICENSE_EXPORT_FILE_NAME,
            licenseExport.columns,
        );
    }

    /** Closes the single license delete confirmation modal. */
    public closeSingleDeleteModal(): void {
        this.showSingleDeleteModal.set(false);
        this.licenseToDelete.set(null);
    }

    /** Confirms and executes the deletion of a single license. */
    public onConfirmSingleDelete(): void {
        const license = this.licenseToDelete();
        if (!license?.id) return;

        this.licensesService
            .delete(license.id)
            .pipe(withLoading(this.isDeletingLicense), takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: () => {
                    this.selectedRows.update((rows) => rows.filter((row) => row.id !== license.id));
                    this.closeSingleDeleteModal();
                    this.showSingleDeleteSuccessModal.set(true);
                },
                error: () => this.isDeletingLicense.set(false),
            });
    }

    /** Closes the bulk delete confirmation modal. */
    public closeDeleteModal(): void {
        this.showDeleteModal.set(false);
    }

    /** On successful single delete license modal close
     * It refetches the licenses, keeping the active search and filters, and updates the stats.
     */
    protected onSingleDeleteSuccessModalClose(): void {
        this.showSingleDeleteSuccessModal.set(false);
        this.getAllLicenses();
        this.getLicensesStats();
    }

    /** On successful bulk delete license modal close
     * It refetches the licenses, keeping the active search and filters, and updates the stats.
     */
    protected onBulkDeleteSuccessModalClose(): void {
        this.showSuccessModal.set(false);
        this.getAllLicenses();
        this.getLicensesStats();
    }

    /** Executes the bulk deletion of all currently selected licenses.
     * Shows a loading state on the confirmation modal while it runs, then the success modal.
     * The table is refreshed only when the success modal is closed.
     */
    public onConfirmBulkDelete(): void {
        if (this.isBulkDeleting()) return;

        const selectedIds = this.selectedRows()
            .map((row) => row.id)
            .filter(Boolean);
        if (selectedIds.length === 0) return;

        this.licensesService
            .bulkDelete(selectedIds)
            .pipe(
                withLoading(this.isBulkDeleting),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.showDeleteModal.set(false);
                    this.showSuccessModal.set(true);
                    this.selectedRows.set([]);
                },
            });
    }

    /** Requests the next page of licenses and appends it to the currently loaded rows. */
    public onShowMore(): void {
        if (this.licenseData().length < this.totalCount()) {
            this.isLoading.set(true);
            this.isLoadMore = true;
            this.isShowMoreLoading.set(true);
            this.page.update((p) => p + 1);
        }
    }

    /**
     * Opens the single license delete confirmation modal for the given row.
     *
     * @param row - The license row targeted for deletion.
     */
    private handleDeleteAction(row: UILicense): void {
        this.licenseToDelete.set(row);
        this.showSingleDeleteModal.set(true);
    }

    /**
     * Translates local UI filter states into standardized API query filters.
     *
     * @remarks The tree's License Status group is deliberately absent here — the API narrows on it
     * through its own `licenseStatus` param, which owns what each status means (notably the
     * `offline_*` windows this used to approximate with client-side date maths). See
     * {@link resolveLicenseStatusFilters}. Same for "Order by License Status", which orders rather
     * than narrows — see {@link resolveLicenseStatusOrder}.
     *
     * @returns A standardized filter object for the API.
     */
    private buildFiltersFromCheckboxState(): Record<string, FilterOperator | QueryFilter> {
        const filters: Record<string, FilterOperator | QueryFilter> = {};
        const map = this.currentLicenseFilters();

        // 1. Player UI / Server Versions
        const selectedPlayerUiVersions = Object.keys(map)
            .filter((key) => key.startsWith('player-ui-') && map[key])
            .map((key) => key.replace('player-ui-', ''));

        if (selectedPlayerUiVersions.length > 0) {
            filters['playerInfo.uiVersion'] = { _in: selectedPlayerUiVersions };
        }

        const selectedPlayerServerVersions = Object.keys(map)
            .filter((key) => key.startsWith('player-server-') && map[key])
            .map((key) => key.replace('player-server-', ''));

        if (selectedPlayerServerVersions.length > 0) {
            filters['playerInfo.serverVersion'] = { _in: selectedPlayerServerVersions };
        }

        return filters;
    }

    /**
     * Fetches all available timezones from the {@link TimezoneService}.
     * Transforms the raw API response into a label-value format suitable for the dropdown.
     * Automatically unsubscribes when the component is destroyed using `takeUntilDestroyed`.
     */
    private getTimezones(): void {
        this.timezoneService
            .getAll()
            .pipe(
                withLoading(this.isLoading),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (response) => {
                    this.timezoneConfig.update((config) => ({
                        ...config,
                        options: mapTimezonesForDropdown(response.data),
                    }));
                    this.timezoneNameById.set(
                        Object.fromEntries(
                            response.data.map((timezone) => [
                                timezone.timezoneId,
                                timezone.timezoneName,
                            ]),
                        ),
                    );
                },
            });
    }

    /**
     * Initializes the central reactive stream for fetching license data.
     *
     * This method orchestrates multiple signal-to-observable conversions to create a unified data stream.
     * It reacts to changes in:
     * - `searchTerm`: The current search query.
     * - `refreshTrigger`: Manual refresh increments-based trigger.
     * - `selectedTimezoneId`: The selected timezone filter ID.
     * - `filters$`: A computed composite filter state (date range, checkbox tree, etc.).
     *
     * The stream is piped through `takeUntilDestroyed` for automatic cleanup and updates the
     * `licenseData` and `isLoading` signals upon successful data retrieval.
     */
    private initLicensesStream(): void {
        const searchTerm$ = toObservable(this.searchTerm);
        const refreshTrigger$ = toObservable(this.refreshTrigger);
        const timezoneId$ = toObservable(this.selectedTimezoneId);
        const page$ = toObservable(this.page);
        const limit$ = toObservable(this.limit);

        const sort$ = toObservable(
            computed((): Pick<BaseQueryParams, 'sortBy' | 'sortOrder'> => {
                const state = this.tableState();
                const sortBy = state?.sortField ? LICENSE_SORT_FIELDS[state.sortField] : undefined;

                if (!sortBy) {
                    return {
                        sortBy: LICENSE_DEFAULT_SORT.field,
                        sortOrder: LICENSE_DEFAULT_SORT.order,
                    };
                }

                return {
                    sortBy,
                    sortOrder: state?.sortOrder === SortOrder.DESC ? 'desc' : 'asc',
                };
            }),
        );

        const filters$ = toObservable(
            computed((): QueryFilter => {
                const state: LicenseFilterState = {
                    dateRange: this.selectedDateRange(),
                    timezoneId: this.selectedTimezoneId(),
                    checkboxState: this.currentLicenseFilters(),
                };
                const apiFilters = this.prepareFilters(state);
                const userId = this.selectedUserId();
                const hostId = this.selectedHostId();
                if (userId) apiFilters['ownerId'] = { _eq: userId };
                if (hostId) apiFilters['hostLocationId'] = { _eq: hostId };
                return apiFilters;
            }),
        );

        const licenseStatus$ = toObservable(
            computed(() => resolveLicenseStatusFilters(this.currentLicenseFilters()) ?? null),
        );

        const orderByLicenseStatus$ = toObservable(
            computed(() => resolveLicenseStatusOrder(this.currentLicenseFilters()) ?? null),
        );

        this.licensesService
            .getLicensesStream({
                searchTerm$,
                refreshTrigger$,
                filters$,
                timezoneId$,
                page$,
                limit$,
                sort$,
                licenseStatus$,
                orderByLicenseStatus$,
                searchDebounceMs: 0, // 0 since toolbar already debounces the value, defaulting to 500
            })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (response) => {
                    if (this.isLoadMore) {
                        this.licenseData.update((existing) => [...existing, ...response.data]);
                    } else {
                        this.licenseData.set(response.data);
                    }
                    this.isLoadMore = false;
                    this.isShowMoreLoading.set(false);
                    this.totalCount.set(response.total);
                    this.isLoading.set(false);
                },
                error: () => {
                    this.isLoadMore = false;
                    this.isShowMoreLoading.set(false);
                    this.isLoading.set(false);
                },
            });
    }

    /**
     * Maps the current reactive UI state into a composite filter object for the data stream.
     *
     * @param filters - The source filter states (date range, timezone, checkbox tree).
     * @returns A formatted filter object for the backend request.
     */
    private prepareFilters(filters: LicenseFilterState): QueryFilter {
        const apiFilters: QueryFilter = {};

        // 2. Date Range
        if (filters.dateRange) {
            apiFilters['installDate'] = {
                _gte: formatDateOnly(filters.dateRange.start),
                _lte: formatDateOnly(filters.dateRange.end),
            };
        }

        // 3. Checkbox filters from "Filter by" dropdown
        const checkboxFilters = this.buildFiltersFromCheckboxState();
        for (const [key, value] of Object.entries(checkboxFilters)) {
            if (apiFilters[key]) {
                apiFilters[key] = { ...apiFilters[key], ...value };
            } else {
                apiFilters[key] = value;
            }
        }

        return apiFilters;
    }

    /**
     * Triggers a manual refresh of the license data by updating the refresh signal.
     * Use this when data needs to be reloaded without filter changes (e.g., after deletion).
     * Resets page number to 1 to keep the result fresh, but also retain any search and filters applied
     * to still narrow down the result
     */
    private getAllLicenses(): void {
        this.isLoading.set(true);
        this.isLoadMore = false;
        this.page.set(1);
        this.refreshTrigger.update((v) => v + 1);
    }

    /**
     * Fetches license statistics from the API and populates the stats dashboard cards.
     * Automatically unsubscribes when the component is destroyed via `takeUntilDestroyed`.
     */
    private getLicensesStats(): void {
        this.licensesService
            .getStats()
            .pipe(withLoading(this.isStatsLoading), takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (response) => {
                    this.statsData.set(this.mappedLicenseStats(response));
                },
                error: () => this.statsData.set([]),
            });
    }

    /**
     * Transforms raw `ApiLicenseStats` into the `StatsData[]` shape expected by the stats cards.
     * Produces three cards: total license counts broken down by type, Player UI version info,
     * and Player Server version info.
     *
     * @param stats - The raw stats object returned by the licenses API.
     * @returns An array of `StatsData` objects ready to be rendered by `app-stats-card`.
     */
    private mappedLicenseStats(stats: ApiLicenseStats): StatsData[] {
        return [
            {
                title: 'Total License(s)',
                description: 'Total number of licenses.',
                iconKey: 'dealers',
                customColor: STAT_ICON_COLORS.accent,
                total: stats.totalLicenses.overall.toString(),
                stats: [
                    {
                        label: 'Ad',
                        value: stats.totalAds.overall.toString(),
                        colorClass: 'text-orange-400',
                    },
                    {
                        label: 'Menu',
                        value: stats.totalMenu.overall.toString(),
                        colorClass: 'text-blue-500',
                    },
                    {
                        label: 'Closed',
                        value: stats.totalClosed.overall.toString(),
                        colorClass: 'text-red-500',
                    },
                ],
            },
            {
                title: 'Player UI v2.0.0',
                description: stats.playerUi.appDescription,
                iconKey: 'dealers',
                customColor: STAT_ICON_COLORS.information,
                stats: [
                    {
                        label: 'Current Version',
                        value: stats.playerUi.currentVersion,
                    },
                    {
                        label: 'Date Created',
                        value: formatDateLong(stats.playerUi.dateCreated),
                    },
                    {
                        label: 'Time Posted',
                        value: stats.playerUi.dateCreated
                            ? formatTimeOnly(stats.playerUi.dateCreated)
                            : '--',
                    },
                ],
            },
            {
                title: 'Player Servers',
                description: stats.playerServer.appDescription,
                iconKey: 'dealers',
                customColor: STAT_ICON_COLORS.infoAlert,
                stats: [
                    {
                        label: 'Current Version',
                        value: stats.playerServer.currentVersion,
                    },
                    {
                        label: 'Date Created',
                        value: formatDateLong(stats.playerServer.dateCreated),
                    },
                    {
                        label: 'Time Posted',
                        value: stats.playerServer.dateCreated
                            ? formatTimeOnly(stats.playerServer.dateCreated)
                            : '--',
                    },
                ],
            },
        ];
    }
}
