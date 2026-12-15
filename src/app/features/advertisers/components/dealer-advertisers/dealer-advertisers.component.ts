/** Angular Imports */
import {
    AfterViewInit,
    Component,
    computed,
    DestroyRef,
    inject,
    OnDestroy,
    signal,
    TemplateRef,
    untracked,
    viewChild,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';

/** Third Party Imports */
import {
    Button,
    Dropdown,
    DropdownOption,
    GraphComponent,
    GraphConfig,
    GraphVariant,
    Skeleton,
    TableStateEvent,
} from '@ntv360/component-pantry';

/** Core Imports */
import { AuthService, ExportService } from '@core';
import { ApiAdvertiser, ApiCategoryShare } from '@core/services/advertisers/advertisers.interface';
import { AdvertisersService } from '@core/services/advertisers/advertisers.service';

/** Shared Imports */
import {
    ButtonComponent,
    NameListCellComponent,
    NtvTableCellDirective,
    StatsCardComponent,
    TableComponent,
    TableToolbarComponent,
    ToastService,
} from '@shared';
import {
    FilterDropdownComponent,
    FilterOption,
} from '@shared/components/filter-dropdown/filter-dropdown.component';
import { LeaderboardComponent } from '@shared/components/leaderboard/leaderboard.component';
import { LeaderboardItem } from '@shared/components/leaderboard/leaderboard.interfaces';
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
import { STAT_ICON_COLORS } from '@shared/constants';
import { SVG_ICONS } from '@shared/constants/svg-icons.constants';
import { StatsData, TableColumn } from '@shared/interfaces';
import {
    buildWeeklyTrendStats,
    buildWeekTrendStats,
    createStatItem,
    withLoading,
} from '@shared/utils';

/** Layout Imports */
import { SubNavbarService } from '@layouts/main-layout/components/sub-navbar/sub-navbar.service';

/** Feature Imports */
import { DealerMediaStore } from '@features/media-library/services/dealer-media.store';

/** Local Imports */
import { ADVERTISER_CHART_MONTHS } from '../../constants/advertiser-profile.constants';
import {
    DEALER_ADVERTISER_ACCENTS,
    DEALER_ADVERTISER_ACTIONS,
    DEALER_ADVERTISER_DEALERS_COLUMN,
    DEALER_ADVERTISER_LEGEND,
    DEALER_ADVERTISER_LIST_COLUMNS,
    DEALER_ADVERTISER_PLAY_STATES,
    DEALER_ADVERTISER_STATUSES,
    DEALER_ADVERTISERS_LIMIT,
    DEALER_ADVERTISERS_SEARCH_PLACEHOLDER,
    DEALER_ADVERTISERS_TOOLBAR_BUTTONS,
} from '../../constants/dealer-advertisers.constants';
import { DealerAdvertiserListRow } from '../../interfaces/dealer-advertisers.interfaces';
import {
    formatAdvertiserDate,
    sortTableRows,
    toAdvertiserRow,
    weeksSince,
} from '../../utils/dealer-advertisers.util';
import {
    AdvertiserFormModalComponent,
    AdvertiserFormValue,
} from '../advertiser-form-modal/advertiser-form-modal.component';
import { AdvertiserWebsiteWizardComponent } from '../advertiser-website-wizard/advertiser-website-wizard.component';
import { ProspectRequestModalComponent } from '../prospect-request-modal/prospect-request-modal.component';

/** The dealer's book of business: which advertisers need attention and what can be sold. */
@Component({
    selector: 'app-dealer-advertisers',
    standalone: true,
    imports: [
        AdvertiserFormModalComponent,
        ButtonComponent,
        ConfirmationModalComponent,
        AdvertiserWebsiteWizardComponent,
        FilterDropdownComponent,
        NameListCellComponent,
        NtvTableCellDirective,
        ProspectRequestModalComponent,
        RouterLink,
        Button,
        Dropdown,
        GraphComponent,
        LeaderboardComponent,
        Skeleton,
        StatsCardComponent,
        TableComponent,
        TableToolbarComponent,
    ],
    providers: [DealerMediaStore],
    templateUrl: './dealer-advertisers.component.html',
    styleUrl: './dealer-advertisers.component.scss',
})
export class DealerAdvertisersComponent implements AfterViewInit, OnDestroy {
    /** Source of the advertisers. */
    private advertisersService = inject(AdvertisersService);

    /** Id of the signed-in dealer. */
    private authService = inject(AuthService);

    /** Writes the Excel export. */
    private exportService = inject(ExportService);

    /** Success and error messages. */
    private toastService = inject(ToastService);

    /** Projects the create button into the title bar. */
    private subNavbarService = inject(SubNavbarService);

    /** Ends subscriptions with the component. */
    private destroyRef = inject(DestroyRef);

    /** Title bar content. */
    private subNavBarContent = viewChild<TemplateRef<unknown>>('subNavBarContent');

    /** Ad upload flow that can create an advertiser from detected details. */

    /** The Filter by dropdown, handed to the toolbar for its chips. */
    protected filterDropdown = viewChild(FilterDropdownComponent);

    /** The toolbar, whose search box a refresh empties. */
    private toolbar = viewChild(TableToolbarComponent);

    /** Table legend. */
    protected legend = DEALER_ADVERTISER_LEGEND;

    /** Row bar colours. */
    protected accents = DEALER_ADVERTISER_ACCENTS;

    /** Search placeholder. */
    protected searchPlaceholder = DEALER_ADVERTISERS_SEARCH_PLACEHOLDER;

    /** Toolbar buttons. */
    protected toolbarButtons = DEALER_ADVERTISERS_TOOLBAR_BUTTONS;

    /** Formats table dates. */
    protected formatDate = formatAdvertiserDate;

    /** Whether an admin is looking, who also sees and assigns dealers. */
    protected isAdminView = computed<boolean>(
        () => this.authService.isRoleReady() && !this.authService.isDealerScoped(),
    );

    /**
     * Table columns. The Prospect Analysis action is dropped when the service was not availed,
     * and admins get it as a direct Analyze action instead of a request.
     */
    protected columns = computed<TableColumn[]>(() => {
        const hasProspect = this.allRows().some((row) => row.hasProspectAnalyzer);
        const isAdmin = this.isAdminView();
        const columns = DEALER_ADVERTISER_LIST_COLUMNS.map((column) => {
            if (!column.actions) return column;
            const actions = column.actions
                .filter(
                    (action) => hasProspect || action.name !== DEALER_ADVERTISER_ACTIONS.prospect,
                )
                .map((action) =>
                    isAdmin && action.name === DEALER_ADVERTISER_ACTIONS.prospect
                        ? {
                              ...action,
                              name: DEALER_ADVERTISER_ACTIONS.analyze,
                              disabledWhenEmpty: undefined,
                              disabledTooltip: undefined,
                          }
                        : action,
                );
            return { ...column, actions };
        });
        if (!this.isAdminView()) return columns;
        const at = columns.findIndex((column) => column.field === 'createdAt');
        return [...columns.slice(0, at), DEALER_ADVERTISER_DEALERS_COLUMN, ...columns.slice(at)];
    });

    /** Search text. */
    private search = signal<string>('');

    /** Ticked regions, states, categories, statuses and play states. */
    private filters = signal<FilterOption[]>([]);

    /** Column and direction picked in the table header. */
    private sort = signal<TableStateEvent | null>(null);

    /** Whether a create or edit is saving. */
    protected isSaving = signal<boolean>(false);

    /** Whether the create-from-website flow is open. */
    protected isCreateWizardOpen = signal<boolean>(false);

    /** Advertiser being edited. */
    protected editing = signal<ApiAdvertiser | null>(null);

    /** Advertiser a Prospect Analysis is being requested for. */
    protected prospecting = signal<DealerAdvertiserListRow | null>(null);

    /** Advertiser awaiting delete confirmation. */
    protected deleting = signal<DealerAdvertiserListRow | null>(null);

    /** Every advertiser. */
    private advertisers = rxResource<ApiAdvertiser[], void>({
        stream: () =>
            this.advertisersService
                .getAll({
                    page: 1,
                    limit: DEALER_ADVERTISERS_LIMIT,
                    sortBy: 'createdAt',
                    sortOrder: 'DESC',
                })
                .pipe(map((response) => response.data)),
    });

    /** Whether the first load is running. */
    protected isLoading = computed<boolean>(
        () => !this.advertisers.hasValue() && this.advertisers.isLoading(),
    );

    /** Whether the table is loading, on first load and on refresh. */
    protected isTableLoading = computed<boolean>(() => this.advertisers.isLoading());

    /** Every advertiser as a row. */
    private allRows = computed<DealerAdvertiserListRow[]>(() =>
        this.advertisers.hasValue() ? this.advertisers.value().map(toAdvertiserRow) : [],
    );

    /** Total number of advertisers. */
    protected totalCount = computed<number>(() => this.allRows().length);

    /** Rows after search and filters, in the picked order. */
    protected rows = computed<DealerAdvertiserListRow[]>(() => {
        const term = this.search().trim().toLowerCase();
        const picked = this.filters().flatMap((group) => group.children ?? [group]);
        const valuesOf = (id: string): string[] =>
            picked.filter((option) => option.id === id).map((option) => option.value ?? '');
        const regions = valuesOf('region');
        const states = valuesOf('state');
        const categories = valuesOf('category');
        const statuses = valuesOf('status');
        const plays = valuesOf('play');
        const dealers = valuesOf('dealer');

        const matches = this.allRows().filter(
            (row) =>
                (!regions.length || regions.includes(row.region)) &&
                (!states.length || states.includes(row.state)) &&
                (!categories.length || categories.includes(row.category)) &&
                (!statuses.length || statuses.includes(row.status)) &&
                (!plays.length || plays.includes(row.playState)) &&
                (!dealers.length || row.dealers.some((dealer) => dealers.includes(dealer.name))) &&
                (!term ||
                    [
                        row.name,
                        row.category,
                        row.city,
                        row.state,
                        row.phone,
                        row.website,
                        row.dealerNames,
                    ]
                        .join(' ')
                        .toLowerCase()
                        .includes(term)),
        );

        return sortTableRows(matches, this.sort());
    });

    /** Filter by options built from the loaded advertisers. */
    protected filterOptions = computed<FilterOption[]>(() => {
        const picked = untracked(this.filters).flatMap((group) => group.children ?? [group]);
        const isPicked = (id: string, value: string): boolean =>
            picked.some((option) => option.id === id && option.value === value);
        const group = (
            label: string,
            id: string,
            values: string[],
            searchable = false,
        ): FilterOption => ({
            label,
            searchable,
            children: [
                ...new Set([
                    ...values,
                    ...picked
                        .filter((option) => option.id === id)
                        .map((option) => option.value ?? ''),
                ]),
            ]
                .filter((value) => value !== '—')
                .sort()
                .map((value) => ({ id, label: value, value, checked: isPicked(id, value) })),
        });

        const fixed = (label: string, options: FilterOption[]): FilterOption => ({
            label,
            children: options.map((option) => ({
                ...option,
                checked: isPicked(option.id ?? '', option.value ?? ''),
            })),
        });

        const dealerGroup = this.isAdminView()
            ? [
                  group(
                      'Dealer',
                      'dealer',
                      this.allRows().flatMap((row) => row.dealers.map((dealer) => dealer.name)),
                      true,
                  ),
              ]
            : [];

        return [
            group(
                'Region',
                'region',
                this.allRows().map((row) => row.region),
            ),
            group(
                'State',
                'state',
                this.allRows().map((row) => row.state),
            ),
            group(
                'Category',
                'category',
                this.allRows().map((row) => row.category),
            ),
            fixed('Status', DEALER_ADVERTISER_STATUSES),
            fixed('Playing', DEALER_ADVERTISER_PLAY_STATES),
            ...dealerGroup,
        ];
    });

    /** The three summary cards. */
    protected statCards = computed<StatsData[]>(() => {
        const rows = this.allRows();
        const count = (test: (row: DealerAdvertiserListRow) => boolean): string =>
            `${rows.filter(test).length}`;
        const addedWeeksAgo = (weeks: number): number =>
            rows.filter((row) => weeksSince(row.createdAt) === weeks).length;
        const totalPlays = rows.reduce((sum, row) => sum + row.plays, 0);
        const stat = (label: string, value: string, colorClass: string) => ({
            label,
            value,
            colorClass,
        });

        const notPlaying = createStatItem({
            title: 'Advertisers Not Playing',
            description: 'Their ads aren’t playing at one or more hosts',
            iconKey: 'circle-exclamation',
            ...STAT_ICON_COLORS.danger,
            total: count((row) => row.downCount > 0),
            stats: [
                stat(
                    'Hosts affected',
                    `${rows.reduce((sum, row) => sum + row.downCount, 0)}`,
                    'text-danger-main',
                ),
            ],
        });

        const total = createStatItem({
            title: 'Total Advertisers',
            description: this.isAdminView()
                ? 'All registered advertisers'
                : 'All your registered advertisers',
            iconKey: 'ads',
            ...STAT_ICON_COLORS.infoAlert,
            total: rows.length,
            stats: buildWeeklyTrendStats(
                {
                    thisWeek: addedWeeksAgo(0),
                    lastWeek: addedWeeksAgo(1),
                    twoWeeksAgo: addedWeeksAgo(2),
                },
                true,
            ),
        });

        if (this.isAdminView()) {
            return [
                createStatItem({
                    title: 'Total Advertisers',
                    description: 'All registered advertisers',
                    iconKey: 'ads',
                    ...STAT_ICON_COLORS.infoAlert,
                    total: rows.length,
                    stats: [
                        stat(
                            'Active',
                            count((row) => row.status === 'Active'),
                            'text-success-main',
                        ),
                        stat(
                            'Inactive',
                            count((row) => row.status !== 'Active'),
                            'text-danger-main',
                        ),
                    ],
                }),
                createStatItem({
                    title: 'New Advertiser Registered',
                    description: 'Weekly advertiser registration comparison',
                    iconKey: 'ads',
                    ...STAT_ICON_COLORS.information,
                    total: addedWeeksAgo(0),
                    stats: buildWeekTrendStats({
                        label: 'This Week',
                        current: addedWeeksAgo(0),
                        previous: addedWeeksAgo(1),
                    }),
                }),
                notPlaying,
            ];
        }

        return [
            total,
            createStatItem({
                title: 'Plays This Month',
                description: 'Ad plays across all your advertisers',
                iconKey: 'play',
                ...STAT_ICON_COLORS.information,
                total: totalPlays.toLocaleString('en-US'),
                stats: [
                    stat(
                        'Advertisers with plays',
                        count((row) => row.plays > 0),
                        'text-information-main',
                    ),
                    stat(
                        'Average per advertiser',
                        (rows.length ? Math.round(totalPlays / rows.length) : 0).toLocaleString(
                            'en-US',
                        ),
                        'text-information-main',
                    ),
                ],
            }),
            notPlaying,
        ];
    });

    /** Whether the analytics toggle and panel are shown; dealers see their own advertisers only. */
    protected canShowAnalytics = computed<boolean>(() => this.authService.isRoleReady());

    /** Path of the icon sprite. */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon names of the sprite. */
    protected icons = SVG_ICONS;

    /** Whether the analytics panel is open. */
    protected showAnalytics = signal<boolean>(false);

    /** Whether the panel has been opened once, which starts the first load. */
    private analyticsOpened = signal<boolean>(false);

    /** Years the chart can show, this year first. */
    protected chartYears: DropdownOption[] = Array.from({ length: 4 }, (_, back) => {
        const year = `${new Date().getFullYear() - back}`;
        return { label: year, value: year };
    });

    /** Year the chart shows; this year to begin with. */
    protected chartYear = signal<string>(`${new Date().getFullYear()}`);

    /** Months the chart can zoom into. */
    protected chartMonths = ADVERTISER_CHART_MONTHS;

    /** Month the chart zooms into, by index; "all" shows the whole year by month. */
    protected chartMonth = signal<string>(`${new Date().getMonth()}`);

    /** Dealer an admin narrows the chart to; "all" shows every advertiser. */
    protected chartDealer = signal<string>('all');

    /** Dealers an admin can narrow the chart to, from the assigned dealers of the list. */
    protected chartDealers = computed<DropdownOption[]>(() => {
        const dealers = new Map<string, string>();
        (this.advertisers.value() ?? []).forEach((advertiser) => {
            if (advertiser.dealer) {
                dealers.set(advertiser.dealer.dealerId, advertiser.dealer.businessName);
            }
        });
        return [
            { label: 'All dealers', value: 'all' },
            ...[...dealers.entries()]
                .sort((a, b) => a[1].localeCompare(b[1]))
                .map(([value, label]) => ({ label, value })),
        ];
    });

    /** Expected vs actual plays and category shares; loads once the panel is first opened. */
    protected analytics = rxResource({
        params: () => {
            if (!this.analyticsOpened()) return undefined;
            const picked = this.chartDealer();
            const dealerId = this.isAdminView()
                ? picked === 'all'
                    ? undefined
                    : picked
                : (this.authService.getUserId() ?? undefined);
            return {
                year: Number(this.chartYear()),
                month: this.chartMonth() === 'all' ? undefined : Number(this.chartMonth()),
                dealerId,
            };
        },
        stream: ({ params }) => this.advertisersService.getAnalytics(params),
    });

    /** Whether the chart has data to draw. */
    protected hasChartData = computed<boolean>(() => this.analytics.hasValue());

    /** General categories with their share and number of advertisers, most first. */
    protected categoryShares = computed<ApiCategoryShare[]>(
        () => this.analytics.value()?.categories ?? [],
    );

    /** Categories shaped for the leaderboard: the advertiser count and a bar for the share. */
    protected categoryItems = computed<LeaderboardItem[]>(() =>
        this.categoryShares().map((item) => ({
            id: item.generalCategory,
            name: item.generalCategory,
            percent: item.sharePercent,
            value: item.advertiserCount,
            label: item.advertiserCount === 1 ? 'Advertiser' : 'Advertisers',
        })),
    );

    /** Chosen period as text: a year, or a month and year. */
    protected periodLabel = computed<string>(() => {
        const month = this.chartMonth();
        if (month === 'all') return this.chartYear();
        const name = this.chartMonths.find((option) => `${option.value}` === month)?.label;
        return `${name ?? ''} ${this.chartYear()}`.trim();
    });

    /** Ad plays vs threshold chart: actual plays and expected plays per month or per day. */
    protected thresholdChart = computed<GraphConfig>(() => {
        const points = this.analytics.value()?.points ?? [];
        const summary = this.analytics.value()?.summary;
        return {
            variant: GraphVariant.LineWithLegend,
            size: 'custom',
            customSize: { height: '360px', maxWidth: '100%' },
            header: 'Ad Plays vs Threshold',
            subHeader: `${summary?.advertiserCount ?? 0} advertisers, ${this.periodLabel()}`,
            series: [
                { name: 'Actual plays', data: points.map((point) => point.plays) },
                { name: 'Threshold', data: points.map((point) => point.threshold) },
            ],
            categories: points.map((point) => point.label),
            colors: ['#095AF3', '#8A8F9C'],
        };
    });

    /** Opens or closes the analytics panel; the first opening loads the figures. */
    protected toggleAnalytics(): void {
        this.showAnalytics.update((open) => !open);
        if (this.showAnalytics()) this.analyticsOpened.set(true);
    }

    /**
     * Stores the picked chart year.
     *
     * @param option - Picked option.
     */
    protected onChartYear(option: DropdownOption | null): void {
        if (option) this.chartYear.set(`${option.value}`);
    }

    /**
     * Stores the picked chart month.
     *
     * @param option - Picked option.
     */
    protected onChartMonth(option: DropdownOption | null): void {
        if (option) this.chartMonth.set(`${option.value}`);
    }

    /**
     * Stores the dealer an admin narrows the chart to.
     *
     * @param option - Picked option.
     */
    protected onChartDealer(option: DropdownOption | null): void {
        if (option) this.chartDealer.set(`${option.value}`);
    }

    /** Puts the create button in the title bar. */
    public ngAfterViewInit(): void {
        const content = this.subNavBarContent();
        if (content) this.subNavbarService.setContent(content);
    }

    /** Clears the title bar. */
    public ngOnDestroy(): void {
        this.subNavbarService.clearContent();
    }

    /**
     * Orders the table by the picked column.
     *
     * @param state - Sort and filter state of the table.
     */
    protected onSortChange(state: TableStateEvent): void {
        this.sort.set(state);
    }

    /** Clears the search, filters and sort, then loads the advertisers again, as Hosts does. */
    protected onTableReset(): void {
        this.toolbar()?.clearSearch();
        this.search.set('');
        this.filterDropdown()?.onClearAll();
        this.sort.set(null);
        this.advertisers.reload();
    }

    /**
     * Applies the search box text.
     *
     * @param term - Typed text.
     */
    protected onSearch(term: string): void {
        this.search.set(term);
    }

    /**
     * Applies the ticked filters.
     *
     * @param checked - Ticked groups with their ticked options.
     */
    protected onFilterChange(checked: FilterOption[]): void {
        this.filters.set(checked);
    }

    /**
     * Exports the listed advertisers.
     *
     * @param action - Toolbar button name.
     */
    protected onToolbarAction(action: string): void {
        if (action !== 'Export') return;
        this.exportService.exportToExcel(
            this.rows().map((row) => ({
                ...row,
                createdAt: formatAdvertiserDate(row.createdAt),
            })),
            'Advertisers',
            this.columns().filter((column) => column.field !== 'actions'),
        );
    }

    /**
     * Runs the clicked row action.
     *
     * @param event - Action name and its row.
     */
    protected onRowAction(event: { action: string; row: DealerAdvertiserListRow }): void {
        const { action, row } = event;
        if (action === DEALER_ADVERTISER_ACTIONS.prospect) {
            this.prospecting.set(row);
        } else if (action === DEALER_ADVERTISER_ACTIONS.analyze) {
            this.toastService.info(
                'The Prospect Analyzer is not connected in this prototype.',
                DEALER_ADVERTISER_ACTIONS.analyze,
            );
        } else if (action === DEALER_ADVERTISER_ACTIONS.edit) {
            this.editing.set(
                this.advertisers.value()?.find((item) => item.advertiserId === row.id) ?? null,
            );
        } else if (action === DEALER_ADVERTISER_ACTIONS.delete) {
            this.deleting.set(row);
        }
    }

    /**
     * Creates an advertiser for the signed-in dealer.
     *
     * @param value - Form values.
     */
    protected create(value: AdvertiserFormValue): void {
        const ownerId = this.authService.getUserTraits()?.data?.userId ?? '';
        this.isSaving.set(true);
        this.advertisersService
            .create({
                ...value,
                ownerId,
                latitude: value.latitude ? Number(value.latitude) : undefined,
                longitude: value.longitude ? Number(value.longitude) : undefined,
            })
            .pipe(withLoading(this.isSaving), takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (advertiser) => {
                    this.isCreateWizardOpen.set(false);
                    this.toastService.success(
                        'Upload an ad to start playing it.',
                        `${advertiser.businessName} created`,
                    );
                    this.advertisers.reload();
                },
                error: () => this.toastService.error('The advertiser could not be created'),
            });
    }

    /**
     * Saves the edited advertiser.
     *
     * @param value - Form values.
     */
    protected save(value: AdvertiserFormValue): void {
        const advertiser = this.editing();
        if (!advertiser) return;
        const {
            businessName,
            category,
            address,
            city,
            dealerId,
            email,
            latitude,
            logoUrl,
            longitude,
            phone,
            region,
            socialLinks,
            state,
            website,
            zip,
        } = value;
        this.isSaving.set(true);
        this.advertisersService
            .update(advertiser.advertiserId, {
                businessName,
                category,
                address,
                city,
                dealerId,
                email,
                latitude: latitude ? Number(latitude) : undefined,
                logoUrl,
                longitude: longitude ? Number(longitude) : undefined,
                phone,
                region,
                socialLinks,
                state,
                website,
                zip,
            })
            .pipe(withLoading(this.isSaving), takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: () => {
                    this.editing.set(null);
                    this.toastService.success(`${businessName} updated`);
                    this.advertisers.reload();
                },
                error: () => this.toastService.error('The changes could not be saved'),
            });
    }

    /**
     * Sends a Prospect Analysis request to marketing.
     *
     * @param note - Note for marketing.
     */
    protected sendProspectRequest(note: string): void {
        const row = this.prospecting();
        if (!row) return;
        this.advertisersService
            .requestProspectAnalysis(row.id, { note })
            .pipe(withLoading(this.isSaving), takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: () => {
                    this.prospecting.set(null);
                    this.toastService.success(
                        'Our marketing team will run it.',
                        `Prospect Analysis requested for ${row.name}`,
                    );
                    this.advertisers.reload();
                },
                error: () => this.toastService.error('The request could not be sent'),
            });
    }

    /** Deletes the confirmed advertiser. */
    protected confirmDelete(): void {
        const row = this.deleting();
        if (!row) return;
        this.deleting.set(null);
        this.advertisersService
            .delete(row.id)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: () => {
                    this.toastService.success(`${row.name} deleted`);
                    this.advertisers.reload();
                },
                error: () => this.toastService.error('The advertiser could not be deleted'),
            });
    }
}
