/** Angular Imports */
import {
    AfterViewInit,
    Component,
    DestroyRef,
    OnDestroy,
    OnInit,
    TemplateRef,
    computed,
    inject,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, forkJoin, of, tap } from 'rxjs';

/** Third Party Imports */
import { Button, ToggleButton } from '@ntv360/component-pantry';

/** Core Imports */
import {
    ApiGlobalSettings,
    SaveGlobalSettingsDto,
} from '@core/services/admin-tools/admin-tools.interfaces';
import { AdminToolsService } from '@core/services/admin-tools/admin-tools.service';
import { ApiVendor, SaveVendorDto } from '@core/services/programmatic/programmatic.interfaces';
import { ProgrammaticService } from '@core/services/programmatic/programmatic.service';

/** Layout Imports */
import { SubNavbarService } from '@layouts/main-layout/components';

/** Shared Imports */
import {
    ConfirmationModalComponent,
    PaginationInfoComponent,
    StatsCardComponent,
    TableComponent,
    TableToolbarComponent,
    ToastService,
} from '@shared/components';
import { NtvTableCellDirective } from '@shared/components/table/directives';
import { STAT_ICON_COLORS, SVG_ICONS, SVG_SPRITE_PATH } from '@shared/constants';
import { StatsData, TableToolbarButton } from '@shared/interfaces';
import { Logger, createStatItem, formatDateTime, withLoading } from '@shared/utils';

/** Feature Imports */
import { GlobalSettingsModalComponent } from '@features/tools/components/global-settings-modal/global-settings-modal.component';

/** Local Imports */
import { VendorFormModalComponent } from './components/vendor-form-modal/vendor-form-modal.component';
import {
    VENDOR_COLUMNS,
    VENDOR_PAGE_SIZE,
    VENDOR_STATUSES,
    VENDOR_TIMEZONES,
} from './constants/programmatic.constants';

/** A change waiting for confirmation. */
interface PendingChange {
    /** Dialog title. */
    title: string;
    /** Dialog message. */
    message: string;
    /** Confirm button text. */
    confirmText: string;
    /** Message shown after success. */
    success: string;
    /** Request to send. */
    request: Observable<unknown>;
}

/** Programmatic page: the ad vendors players can request ads from. */
@Component({
    selector: 'app-programmatic',
    standalone: true,
    imports: [
        Button,
        ConfirmationModalComponent,
        GlobalSettingsModalComponent,
        NtvTableCellDirective,
        PaginationInfoComponent,
        StatsCardComponent,
        TableComponent,
        TableToolbarComponent,
        ToggleButton,
        VendorFormModalComponent,
    ],
    templateUrl: './programmatic.component.html',
    styleUrl: './programmatic.component.scss',
})
export class ProgrammaticComponent implements OnInit, AfterViewInit, OnDestroy {
    private programmaticService = inject(ProgrammaticService);
    private toolsService = inject(AdminToolsService);
    private subNavbarService = inject(SubNavbarService);
    private toastService = inject(ToastService);
    private destroyRef = inject(DestroyRef);

    /** Header buttons projected into the sub-navbar. */
    private readonly subNavBarContent = viewChild<TemplateRef<unknown>>('subNavBarContent');

    /** Every vendor. */
    public vendors = signal<ApiVendor[]>([]);

    /** Global settings. */
    public settings = signal<ApiGlobalSettings | null>(null);

    /** Whether data is loading. */
    public isLoading = signal<boolean>(false);

    /** Whether a change is being saved. */
    public isSaving = signal<boolean>(false);

    /** Search text. */
    public searchTerm = signal<string>('');

    /** Status filter, or empty for all. */
    public status = signal<string>('');

    /** IANA zone for the dates, or empty for the viewer's own. */
    public timezone = signal<string>('');

    /** Ids of the ticked rows. */
    public selectedIds = signal<string[]>([]);

    /** Rows visible. */
    public limit = signal<number>(VENDOR_PAGE_SIZE);

    /** Vendor open in the form: null for a new one, undefined when closed. */
    public editing = signal<ApiVendor | null | undefined>(undefined);

    /** Whether Global Settings is open. */
    public showSettings = signal<boolean>(false);

    /** Change waiting for confirmation. */
    public pendingChange = signal<PendingChange | null>(null);

    /** Table columns. */
    public readonly columns = VENDOR_COLUMNS;

    /** Status choices. */
    public readonly statuses = VENDOR_STATUSES;

    /** Timezone choices. */
    public readonly timezones = VENDOR_TIMEZONES;

    /** Path of the SVG sprite. */
    public readonly spritePath = SVG_SPRITE_PATH;

    /** Overview cards. */
    public statCards = computed<StatsData[]>(() => {
        const vendors = this.vendors();
        const settings = this.settings();
        const active = vendors.filter((vendor) => vendor.isActive).length;
        const now = new Date();
        const addedThisMonth = vendors.filter((vendor) => {
            const created = new Date(vendor.createdAt);
            return (
                created.getFullYear() === now.getFullYear() && created.getMonth() === now.getMonth()
            );
        }).length;
        const stat = (label: string, value: string) => ({
            label,
            value,
            colorClass: 'text-accent-main',
        });

        return [
            createStatItem({
                ...STAT_ICON_COLORS.accent,
                title: 'Total Vendors',
                description: 'Ad sources players can request ads from',
                iconKey: 'list-lines',
                total: vendors.length,
                stats: [
                    stat('Active', `${active}`),
                    stat('Inactive', `${vendors.length - active}`),
                    stat('Added this Month', `${addedThisMonth}`),
                ],
            }),
            createStatItem({
                ...STAT_ICON_COLORS.information,
                title: 'Global Settings',
                description: settings
                    ? `Last updated ${formatDateTime(settings.updatedAt)}`
                    : 'Loading',
                iconKey: SVG_ICONS.clockRegular,
                total: 0,
                stats: [
                    stat('Vistar Network ID', settings?.vistarNetworkId || 'Not set'),
                    stat('Vistar API Key', settings?.hasApiKey ? 'Saved' : 'Not set'),
                ],
            }),
        ];
    });

    /** Vendors matching the search and status, formatted for the table. */
    public filteredRows = computed(() => {
        const term = this.searchTerm().trim().toLowerCase();
        const zone = this.timezone() || undefined;
        const format = new Intl.DateTimeFormat('en-US', {
            month: '2-digit',
            day: '2-digit',
            year: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            timeZone: zone,
        });

        return this.vendors()
            .filter(
                (vendor) =>
                    (!this.status() || vendor.status === this.status()) &&
                    `${vendor.name} ${vendor.vendorKey} ${vendor.apiUrl}`
                        .toLowerCase()
                        .includes(term),
            )
            .map((vendor) => ({
                ...vendor,
                id: vendor.vendorId,
                date: format.format(new Date(vendor.createdAt)).replace(',', ''),
            }));
    });

    /** Rows shown. */
    public rows = computed(() => this.filteredRows().slice(0, this.limit()));

    /** Vendor keys used by vendors other than the one being edited. */
    public takenKeys = computed<string[]>(() =>
        this.vendors()
            .filter((vendor) => vendor.vendorId !== this.editing()?.vendorId)
            .map((vendor) => vendor.vendorKey),
    );

    /** Buttons beside the search field. */
    public toolbarButtons = computed<TableToolbarButton[]>(() => [
        { buttonName: 'Bulk Delete', icon: 'trash', disabled: this.selectedIds().length === 0 },
    ]);

    public ngOnInit(): void {
        this.loadData();
    }

    public ngAfterViewInit(): void {
        this.subNavbarService.setContent(this.subNavBarContent()!);
    }

    public ngOnDestroy(): void {
        this.subNavbarService.clearContent();
    }

    /** Loads vendors and settings. */
    public loadData(): void {
        forkJoin({
            vendors: this.programmaticService.getVendors(),
            settings: this.toolsService.getSettings(),
        })
            .pipe(
                withLoading(this.isLoading),
                catchError((err: unknown) => {
                    Logger.error('ProgrammaticComponent', 'Error loading vendors:', err);
                    this.toastService.error('Vendors could not be loaded. Please try again.');
                    return of(null);
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((result) => {
                if (!result) return;
                this.vendors.set(result.vendors);
                this.settings.set(result.settings);
                this.selectedIds.set([]);
            });
    }

    /**
     * Applies the search text.
     *
     * @param term - Typed text.
     */
    public onSearch(term: string): void {
        this.searchTerm.set(term);
        this.selectedIds.set([]);
        this.limit.set(VENDOR_PAGE_SIZE);
    }

    /**
     * Applies the status filter.
     *
     * @param event - Change event of the status list.
     */
    public onStatus(event: Event): void {
        this.status.set((event.target as HTMLSelectElement).value);
        this.selectedIds.set([]);
        this.limit.set(VENDOR_PAGE_SIZE);
    }

    /**
     * Applies the timezone.
     *
     * @param event - Change event of the timezone list.
     */
    public onTimezone(event: Event): void {
        this.timezone.set((event.target as HTMLSelectElement).value);
    }

    /**
     * Records the ticked rows.
     *
     * @param rows - Selected table rows.
     */
    public onSelection(rows: Array<{ id: string }>): void {
        this.selectedIds.set(rows.map((row) => row.id));
    }

    /** Shows more vendors. */
    public showMore(): void {
        this.limit.update((limit) => limit + VENDOR_PAGE_SIZE);
    }

    /**
     * Opens a vendor in the form.
     *
     * @param vendorId - Vendor to edit.
     */
    public edit(vendorId: string): void {
        this.editing.set(this.vendors().find((vendor) => vendor.vendorId === vendorId));
    }

    /**
     * Creates or updates the vendor in the form.
     *
     * @param data - Form value.
     */
    public saveVendor(data: SaveVendorDto): void {
        const vendorId = this.editing()?.vendorId;
        this.send(
            this.programmaticService.save(data, vendorId),
            vendorId ? 'Vendor updated' : 'Vendor added',
            () => this.editing.set(undefined),
        );
    }

    /**
     * Saves Global Settings.
     *
     * @param data - Form value.
     */
    public saveSettings(data: SaveGlobalSettingsDto): void {
        this.send(this.toolsService.saveSettings(data), 'Global settings saved', () =>
            this.showSettings.set(false),
        );
    }

    /**
     * Asks to turn a vendor on or off.
     *
     * @param vendor - Vendor row.
     */
    public askToggle(vendor: ApiVendor): void {
        const enable = !vendor.isActive;
        this.pendingChange.set({
            title: enable ? 'Enable Vendor?' : 'Disable Vendor?',
            message: `Are you sure you want to ${enable ? 'enable' : 'disable'} ${vendor.name} on all dealer hosts?`,
            confirmText: 'Continue',
            success: enable ? 'Vendor enabled' : 'Vendor disabled',
            request: this.programmaticService.setActive(vendor.vendorId, enable),
        });
    }

    /**
     * Asks to delete vendors.
     *
     * @param ids - Vendors to delete.
     */
    public askDelete(ids: string[]): void {
        if (ids.length === 0) return;
        const many = ids.length > 1;
        this.pendingChange.set({
            title: many ? 'Delete Vendors?' : 'Delete Vendor?',
            message: `Are you sure you want to delete ${many ? `these ${ids.length} vendors` : 'this vendor'}? This cannot be undone.`,
            confirmText: 'Delete',
            success: many ? 'Vendors deleted' : 'Vendor deleted',
            request: this.programmaticService.delete(ids),
        });
    }

    /** Sends the confirmed change. */
    public confirmChange(): void {
        const change = this.pendingChange();
        if (!change) return;
        this.send(change.request, change.success, () => this.pendingChange.set(null));
    }

    /**
     * Sends a change, then reloads the page data.
     *
     * @param request - Change to send.
     * @param message - Success message.
     * @param done - Closes whatever started the change.
     */
    private send(request: Observable<unknown>, message: string, done: () => void): void {
        request
            .pipe(
                withLoading(this.isSaving),
                tap(() => {
                    done();
                    this.toastService.success(message);
                    this.loadData();
                }),
                catchError((err: unknown) => {
                    Logger.error('ProgrammaticComponent', 'Error saving vendor change:', err);
                    this.toastService.error('The change could not be saved. Please try again.');
                    return of(null);
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe();
    }
}
