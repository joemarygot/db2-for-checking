/** Angular Imports */
import {
    afterEveryRender,
    Component,
    computed,
    ElementRef,
    inject,
    input,
    linkedSignal,
    output,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

/** Third Party Imports */
import {
    Dropdown,
    DropdownOption,
    GraphComponent,
    GraphConfig,
    GraphVariant,
    TableStateEvent,
} from '@ntv360/component-pantry';

/** Shared Imports */
import { ReportDateRangePickerComponent } from '@shared/components/report-date-range-picker/report-date-range-picker.component';

/** Core Imports */
import { ExportService } from '@core';
import {
    ApiAdvertiserContent,
    ApiAdvertiserPlayLocation,
    ApiAdvertiserProfile,
} from '@core/services/advertisers/advertisers.interface';
import { AdvertisersService } from '@core/services/advertisers/advertisers.service';

/** Shared Imports */
import {
    NameListCellComponent,
    NameListItem,
    NtvTableCellDirective,
    StatsCardComponent,
    TableComponent,
    TableToolbarComponent,
} from '@shared';
import {
    FilterDropdownComponent,
    FilterOption,
} from '@shared/components/filter-dropdown/filter-dropdown.component';
import { StatsData, TableColumn } from '@shared/interfaces';
import { computeTrend, createStatItem, formatDateOnly } from '@shared/utils';

/** Local Imports */
import {
    ADVERTISER_CHART_MONTHS,
    ADVERTISER_CHART_TYPES,
    ADVERTISER_CONTENT_PLAY_ACCENTS,
    ADVERTISER_CONTENT_PLAY_ADMIN_COLUMNS,
    ADVERTISER_CONTENT_PLAY_COLUMNS,
    ADVERTISER_CONTENT_PLAY_FILTERS,
    ADVERTISER_CONTENT_PLAY_LEGEND,
    ADVERTISER_DELIVERY_ACCENTS,
    ADVERTISER_DELIVERY_BUTTONS,
    ADVERTISER_DELIVERY_COLUMNS,
    ADVERTISER_DELIVERY_DEALER_COLUMN,
    ADVERTISER_DELIVERY_FILTERS,
    ADVERTISER_DELIVERY_LEGEND,
    ADVERTISER_DELIVERY_VIEWS,
} from '../../../../constants/advertiser-profile.constants';
import {
    AdvertiserChartType,
    AdvertiserDeliveryView,
} from '../../../../interfaces/dealer-advertisers.interfaces';
import {
    formatMonthDay,
    groupDailyPlays,
    sortTableRows,
} from '../../../../utils/dealer-advertisers.util';

/** Delivery tab: proof of where and how often the advertiser's ads played. */
@Component({
    selector: 'app-advertiser-delivery',
    standalone: true,
    imports: [
        Dropdown,
        ReportDateRangePickerComponent,
        FilterDropdownComponent,
        GraphComponent,
        NameListCellComponent,
        NtvTableCellDirective,
        RouterLink,
        StatsCardComponent,
        TableComponent,
        TableToolbarComponent,
    ],
    templateUrl: './advertiser-delivery.component.html',
    styleUrl: './advertiser-delivery.component.scss',
})
export class AdvertiserDeliveryComponent {
    /** Advertiser profile. */
    public profile = input.required<ApiAdvertiserProfile>();

    /** Days the plays cover. */
    public range = input.required<{ start: Date; end: Date }>();

    /** Whether the plays are loading. */
    public isLoading = input<boolean>(false);

    /** Emitted when another period is picked. */
    public rangeChange = output<{ start: Date; end: Date }>();

    /** Whether an admin is looking, who also sees dealers and filters by user. */
    public isAdminView = input<boolean>(false);

    /** Whether the Play count chart shows under the cards. */
    public showAnalytics = input<boolean>(false);

    /** Emitted when the table's refresh button is clicked. */
    public refresh = output<void>();

    /** Path of the shared icon sprite. */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** Writes the Excel export. */
    private exportService = inject(ExportService);

    /** The Filter by dropdown, handed to the toolbar for its chips. */
    protected filterDropdown = viewChild(FilterDropdownComponent);

    /** The toolbar, whose search box a refresh or view change empties. */
    private toolbar = viewChild(TableToolbarComponent);

    /** The card around the table. */
    private card = viewChild<ElementRef<HTMLElement>>('card');

    /** The row holding the Host and Content chips. */
    private chips = viewChild<ElementRef<HTMLElement>>('chips');

    /** The Host and Content chips. */
    protected viewOptions = ADVERTISER_DELIVERY_VIEWS;

    /** Toolbar buttons. */
    protected toolbarButtons = ADVERTISER_DELIVERY_BUTTONS;

    /** Columns of Plays by host; admins also see the dealer of each host. */
    protected hostColumns = computed<TableColumn[]>(() =>
        this.isAdminView()
            ? [
                  ADVERTISER_DELIVERY_COLUMNS[0],
                  ADVERTISER_DELIVERY_DEALER_COLUMN,
                  ...ADVERTISER_DELIVERY_COLUMNS.slice(1),
              ]
            : ADVERTISER_DELIVERY_COLUMNS,
    );

    /** Shared compact height of the Host and Content tables. */
    protected tableHeight: string = '400px';

    /** Legend of Plays by host. */
    protected hostLegend = ADVERTISER_DELIVERY_LEGEND;

    /** Row bar colours of Plays by host. */
    protected hostAccents = ADVERTISER_DELIVERY_ACCENTS;

    /** Columns of Plays by content; admins also see the hosts and dealers of each file. */
    protected contentColumns = computed<TableColumn[]>(() =>
        this.isAdminView()
            ? [
                  ...ADVERTISER_CONTENT_PLAY_COLUMNS.slice(0, 2),
                  ...ADVERTISER_CONTENT_PLAY_ADMIN_COLUMNS,
                  ...ADVERTISER_CONTENT_PLAY_COLUMNS.slice(2),
              ]
            : ADVERTISER_CONTENT_PLAY_COLUMNS,
    );

    /** Legend of Plays by content. */
    protected contentLegend = ADVERTISER_CONTENT_PLAY_LEGEND;

    /** Row bar colours of Plays by content. */
    protected contentAccents = ADVERTISER_CONTENT_PLAY_ACCENTS;

    /** Whether plays are listed by host or by content. */
    protected view = signal<AdvertiserDeliveryView>('host');

    /** Filter by options of the shown table. */
    protected filterOptions = computed<FilterOption[]>(() => {
        const isHost = this.view() === 'host';
        const base = structuredClone(
            isHost ? ADVERTISER_DELIVERY_FILTERS : ADVERTISER_CONTENT_PLAY_FILTERS,
        );
        if (!this.isAdminView()) return base;

        const { locations, content } = untracked(this.profile);
        const options = (id: string, pairs: [string, string][]): FilterOption[] =>
            [...new Map(pairs.filter(([, label]) => label)).entries()]
                .sort((a, b) => a[1].localeCompare(b[1]))
                .map(([value, label]) => ({ id, label, value }));
        const contentLocations = content.flatMap((item) => item.locations ?? []);
        const dealers: FilterOption = {
            label: 'Dealer',
            searchable: true,
            children: options(
                'dealer',
                (isHost ? locations : contentLocations).map((location) => [
                    location.dealerId ?? '',
                    location.dealerName ?? '',
                ]),
            ),
        };
        const hosts: FilterOption = {
            label: 'Host',
            searchable: true,
            children: options(
                'host',
                contentLocations.map((location) => [location.hostLocationId, location.hostName]),
            ),
        };
        return [dealers, ...(isHost ? [] : [hosts]), ...base];
    });

    /** Search text, cleared when the view changes. */
    private search = linkedSignal<AdvertiserDeliveryView, string>({
        source: this.view,
        computation: () => '',
    });

    /** Ticked filters, cleared when the view changes. */
    private filters = linkedSignal<AdvertiserDeliveryView, FilterOption[]>({
        source: this.view,
        computation: () => [],
    });

    /** Column and direction picked in the table header, cleared when the view changes. */
    private sort = linkedSignal<AdvertiserDeliveryView, TableStateEvent | null>({
        source: this.view,
        computation: () => null,
    });

    /** Placeholder of the search box. */
    protected searchPlaceholder = computed<string>(() =>
        this.view() === 'host' ? 'Search Host Name' : 'Search Content Name',
    );

    /** Today. */
    private today = new Date();

    /** Rebuilds the date picker whenever the range changes. */
    protected pickerKey = computed<string>(
        () => `${formatDateOnly(this.range().start)}_${formatDateOnly(this.range().end)}`,
    );

    /** Table heading naming the view; the date picker shows the period. */
    protected tableTitle = computed<string>(() => `Plays by ${this.view()}`);

    /** Whether the selected report covers this month through today. */
    private isMonthToDate = computed<boolean>(() => {
        const { start, end } = this.range();
        return (
            formatDateOnly(end) === formatDateOnly(this.today) &&
            start.getDate() === 1 &&
            start.getMonth() === this.today.getMonth() &&
            start.getFullYear() === this.today.getFullYear()
        );
    });

    /** Title and caption of the plays card for the picked days. */
    private playsHeading = computed<{ title: string; description: string }>(() => {
        const { start, end } = this.range();
        const isToday = formatDateOnly(end) === formatDateOnly(this.today);
        const last = isToday ? 'today' : formatMonthDay(end.toISOString());

        return {
            title: this.isMonthToDate() ? 'Plays this month' : 'Plays',
            description: `This advertiser’s ads, ${formatMonthDay(start.toISOString())} – ${last}`,
        };
    });

    /** Total locations. */
    protected locationTotal = computed<number>(() => this.profile().locations.length);

    /** Total files. */
    protected contentTotal = computed<number>(() => this.profile().content.length);

    /** Host rows after search and filters, in the picked order. */
    protected hostRows = computed(() => {
        const term = this.search().trim().toLowerCase();
        const statuses = this.picked('status');
        const bands = this.picked('delivered');
        const screens = this.picked('screens');

        const dealers = this.picked('dealer');

        const rows = this.profile()
            .locations.filter(
                (location) => !dealers.length || dealers.includes(location.dealerId ?? ''),
            )
            .map((location) => this.toHostRow(location))
            .filter(
                (row) =>
                    (!term || `${row.location} ${row.dealer}`.toLowerCase().includes(term)) &&
                    (!statuses.length || statuses.includes(row.state)) &&
                    (!bands.length || bands.includes(row.band)) &&
                    (!screens.length || screens.includes(`${row.screens}`)),
            );

        return sortTableRows(rows, this.sort());
    });

    /** Content rows after search and filters, in the picked order. */
    protected contentRows = computed(() => {
        const term = this.search().trim().toLowerCase();
        const statuses = this.picked('status');
        const bands = this.picked('delivered');
        const kinds = this.picked('kind');

        const dealers = this.picked('dealer');
        const hosts = this.picked('host');

        const rows = this.profile()
            .content.filter(
                (item) =>
                    (!dealers.length && !hosts.length) ||
                    item.locations?.some(
                        (location) =>
                            (!dealers.length || dealers.includes(location.dealerId)) &&
                            (!hosts.length || hosts.includes(location.hostLocationId)),
                    ),
            )
            .map((item) => this.toContentRow(item))
            .filter(
                (row) =>
                    (!term || row.title.toLowerCase().includes(term)) &&
                    (!statuses.length || statuses.includes(row.state)) &&
                    (!bands.length || bands.includes(row.band)) &&
                    (!kinds.length || kinds.includes(row.kind)),
            );

        return sortTableRows(rows, this.sort());
    });

    /** Keeps the chips beside the table title each time the page renders. */
    constructor() {
        afterEveryRender(() => this.placeChips());
    }

    /** Source of the chart's plays. */
    private advertisersService = inject(AdvertisersService);

    /** Group options of the chart. */
    protected chartMonths = ADVERTISER_CHART_MONTHS;

    /** Shape options of the chart. */
    protected chartTypes = ADVERTISER_CHART_TYPES;

    /** Years the chart can show, this year first. */
    protected chartYears: DropdownOption[] = Array.from({ length: 4 }, (_, back) => {
        const year = `${new Date().getFullYear() - back}`;
        return { label: year, value: year };
    });

    /** Year the chart shows; this year to begin with. */
    protected chartYear = signal<string>(`${new Date().getFullYear()}`);

    /** Days the chart covers: the picked year, up to today for this year. */
    private chartRange = computed<{ start: Date; end: Date }>(() => {
        const year = Number(this.chartYear());
        const month = this.chartMonth();
        const start = month === 'all' ? new Date(year, 0, 1) : new Date(year, Number(month), 1);
        const end = month === 'all' ? new Date(year, 11, 31) : new Date(year, Number(month) + 1, 0);
        return { start, end: end > this.today ? this.today : end };
    });

    /** Month the chart zooms into, by index; "all" shows the whole year by month. */
    protected chartMonth = signal<string>('all');

    /** Shape of the chart. */
    protected chartType = signal<AdvertiserChartType>('bar');

    /** Plays per day over the chart's days, loaded once the chart is shown. */
    private chartPlays = rxResource({
        params: () =>
            this.showAnalytics()
                ? {
                      id: this.profile().advertiser.advertiserId,
                      from: formatDateOnly(this.chartRange().start),
                      to: formatDateOnly(this.chartRange().end),
                  }
                : undefined,
        stream: ({ params }) =>
            this.advertisersService.getProfile(params.id, { from: params.from, to: params.to }),
    });

    /** Play count chart: plays over the picked days, grouped as picked. */
    protected playCountChart = computed<GraphConfig>(() => {
        const groups = groupDailyPlays(
            this.chartPlays.hasValue() ? (this.chartPlays.value().dailyPlays ?? []) : [],
            this.chartMonth() === 'all' ? 'month' : 'day',
        );
        const { start, end } = this.chartRange();
        const total = groups.reduce((sum, group) => sum + group.plays, 0);
        return {
            variant:
                this.chartType() === 'bar'
                    ? GraphVariant.BarWithLegend
                    : GraphVariant.LineWithLegend,
            size: 'custom',
            customSize: { height: '320px', maxWidth: '100%' },
            header: 'Play count',
            subHeader: `Times this advertiser’s ads played, all locations · ${formatMonthDay(start.toISOString())} – ${formatMonthDay(end.toISOString())} · ${total.toLocaleString('en-US')} plays`,
            series: [{ name: 'Plays', data: groups.map((group) => group.plays) }],
            categories: groups.map((group) => group.label),
            colors: ['#095AF3'],
        };
    });

    /** Plays, Plays Trend and Hosts cards. */
    protected statCards = computed<StatsData[]>(() => {
        const { locations, previousPeriodPlays } = this.profile();
        const plays = locations.reduce((sum, location) => sum + location.plays, 0);
        const scheduled = locations.reduce((sum, location) => sum + location.scheduled, 0);
        const delivered = scheduled ? Math.round((plays / scheduled) * 100) : 0;
        const trend = computeTrend(plays, previousPeriodPlays);
        const trendSign = !trend.value ? '' : trend.direction === 'up' ? '+' : '-';
        const playing = locations.filter((location) => location.isPlaying).length;

        return [
            createStatItem({
                ...this.playsHeading(),
                iconKey: 'play',
                iconColor: '#E73535',
                bgColor: 'rgba(231, 53, 53, 0.12)',
                total: plays.toLocaleString('en-US'),
                stats: [
                    { label: 'Play Forecast', value: scheduled.toLocaleString('en-US') },
                    {
                        label: 'Delivered',
                        value: `${delivered}%`,
                        colorClass: delivered < 95 ? 'text-warning-main' : 'text-success-main',
                    },
                ],
            }),
            createStatItem({
                title: 'Plays Trend',
                description: this.isMonthToDate()
                    ? 'Compared with the same point last month'
                    : 'Compared with the preceding period of equal length',
                iconKey: `trend-${trend.direction}`,
                iconColor: '#095AF3',
                bgColor: '#095AF31F',
                total: `${trendSign}${trend.value}%`,
                stats: [
                    {
                        label: this.isMonthToDate() ? 'Current month-to-date' : 'Current period',
                        value: plays.toLocaleString('en-US'),
                        colorClass:
                            trend.direction === 'up' ? 'text-success-main' : 'text-danger-main',
                    },
                    {
                        label: this.isMonthToDate() ? 'Previous month-to-date' : 'Previous period',
                        value: previousPeriodPlays.toLocaleString('en-US'),
                    },
                ],
            }),
            createStatItem({
                title: 'Hosts',
                description: 'Where their ads are playing',
                iconKey: 'map-folded',
                iconColor: '#3926A6',
                bgColor: '#3926A61F',
                total: locations.length,
                stats: [
                    {
                        label: 'Playing',
                        value: `${playing}`,
                        colorClass: 'text-success-main',
                    },
                    {
                        label: 'Not playing',
                        value: `${locations.length - playing}`,
                        colorClass: 'text-danger-main',
                    },
                ],
            }),
        ];
    });

    /**
     * Stores the picked chart month.
     *
     * @param option - Picked option.
     */
    protected onChartMonth(option: DropdownOption | null): void {
        if (option) this.chartMonth.set(`${option.value}`);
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
     * Stores the picked chart shape.
     *
     * @param option - Picked option.
     */
    protected onChartType(option: DropdownOption | null): void {
        if (option) this.chartType.set(option.value as AdvertiserChartType);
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
     * Orders the table by the picked column.
     *
     * @param state - Sort and filter state of the table.
     */
    protected onSortChange(state: TableStateEvent): void {
        this.sort.set(state);
    }

    /**
     * Applies the search box text.
     *
     * @param term - Search text.
     */
    protected onSearch(term: string): void {
        this.search.set(term);
    }

    /**
     * Switches between the Host and Content tables.
     *
     * @param view - Picked view.
     */
    protected setView(view: AdvertiserDeliveryView): void {
        if (view === this.view()) return;
        this.toolbar()?.clearSearch();
        this.view.set(view);
    }

    /**
     * Exports the shown rows.
     *
     * @param action - Toolbar button name.
     */
    protected onToolbarAction(action: string): void {
        if (action !== 'Export') return;
        const isHost = this.view() === 'host';
        this.exportService.exportToExcel(
            isHost ? this.hostRows() : this.contentRows(),
            isHost ? 'Plays by host' : 'Plays by content',
            isHost ? this.hostColumns() : this.contentColumns(),
        );
    }

    /** Clears the search, filters and sort, as the refresh button does on Hosts, and reloads. */
    protected onTableReset(): void {
        this.toolbar()?.clearSearch();
        this.search.set('');
        this.filterDropdown()?.onClearAll();
        this.sort.set(null);
        this.refresh.emit();
    }

    /**
     * Shows the days picked on the calendar.
     *
     * @param range - Picked start and end.
     */
    protected onDates(range: { start: Date; end: Date }): void {
        if (!range?.start || !range.end) return;
        const end = new Date(range.end);
        const next = { start: new Date(range.start), end: end > this.today ? this.today : end };
        const key = `${formatDateOnly(next.start)}_${formatDateOnly(next.end)}`;
        if (key !== this.pickerKey()) this.rangeChange.emit(next);
    }

    /**
     * Moves the chips beside the table title, because the shared table's header has no slot for
     * them. While the table shows no title, such as during loading, they sit at the top of the card.
     */
    private placeChips(): void {
        const card = this.card()?.nativeElement;
        const chips = this.chips()?.nativeElement;
        if (!card || !chips) return;
        const title = card.querySelector('.table-title');
        if (title) {
            if (title.nextElementSibling !== chips) title.after(chips);
        } else if (chips.parentElement !== card) {
            card.prepend(chips);
        }
    }

    /**
     * Lists the ticked values of one filter.
     *
     * @param id - Filter id.
     * @returns The ticked values.
     */
    private picked(id: string): string[] {
        return this.filters()
            .flatMap((group) => group.children ?? [group])
            .filter((option) => option.id === id)
            .map((option) => option.value ?? '');
    }

    /**
     * Works out the delivered share of a row.
     *
     * @param plays - Plays delivered.
     * @param scheduled - Plays scheduled.
     * @returns The percentage and its filter band.
     */
    private delivery(plays: number, scheduled: number): { percent: number; band: string } {
        const percent = scheduled ? Math.round((plays / scheduled) * 100) : 0;
        return { percent, band: percent >= 95 ? 'high' : percent >= 80 ? 'mid' : 'low' };
    }

    /**
     * Maps a location to a table row.
     *
     * @param location - Location record.
     * @returns The row.
     */
    private toHostRow(location: ApiAdvertiserPlayLocation) {
        return {
            id: location.hostLocationId,
            location: location.hostName,
            dealer: location.dealerName || '—',
            screens: location.screens,
            plays: location.plays,
            scheduled: location.scheduled,
            ...this.delivery(location.plays, location.scheduled),
            state: location.isPlaying ? 'playing' : 'down',
            status: location.isPlaying ? 'Playing' : 'Not playing',
        };
    }

    /**
     * Maps a file to a table row.
     *
     * @param item - File record.
     * @returns The row.
     */
    private toContentRow(item: ApiAdvertiserContent) {
        const down = item.isScheduled ? item.downLocationCount : 0;
        const locations = item.locations ?? [];
        const hosts: NameListItem[] = locations.map((location) => ({ name: location.hostName }));
        const dealers: NameListItem[] = [
            ...new Set(locations.map((location) => location.dealerName)),
        ].map((name) => ({ name }));
        return {
            hosts,
            dealers,
            hostNames: hosts.map((host) => host.name).join(', ') || '—',
            dealerNames: dealers.map((dealer) => dealer.name).join(', ') || '—',
            id: item.contentId,
            title: item.title,
            thumbnail: item.thumbnailUrl,
            kind: item.kind === 'video' ? 'Video' : 'Image',
            playlists: item.playlists.length,
            plays: item.plays,
            scheduled: item.scheduled,
            ...this.delivery(item.plays, item.scheduled),
            state: !item.isScheduled ? 'idle' : down ? 'down' : 'playing',
            status: !item.isScheduled
                ? 'Not in a playlist'
                : down
                  ? `Not playing at ${down}`
                  : 'Playing',
        };
    }
}
