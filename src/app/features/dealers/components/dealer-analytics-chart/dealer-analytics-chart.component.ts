/** Angular Imports */
import { Component, computed, input, signal } from '@angular/core';

/** Third Party Imports */
import {
    Dropdown,
    DropdownOption,
    GraphComponent,
    GraphConfig,
    GraphVariant,
    Skeleton,
} from '@ntv360/component-pantry';

/** Local Imports */
import {
    DEALER_ANALYTICS_CHART_HEIGHT,
    DEALER_ANALYTICS_MONTH_LABELS,
    DEALER_ANALYTICS_MONTH_OPTIONS,
    DEALER_ANALYTICS_YEAR_COUNT,
} from '../../constants';
import {
    DealerAnalyticsChartType,
    DealerAnalyticsSeries,
    DealerAnalyticsYear,
} from '../../interfaces';

/** Month dropdown value meaning the whole year. */
const WHOLE_YEAR = 'all';

/** X-axis labels while one month is picked. */
const WEEK_LABELS: string[] = ['Week 1', 'Week 2', 'Week 3', 'Week 4'];

/**
 * Chart card of the Dealers analytics panel: title, legend, and Month and year dropdowns.
 */
@Component({
    selector: 'app-dealer-analytics-chart',
    standalone: true,
    imports: [Dropdown, GraphComponent, Skeleton],
    templateUrl: './dealer-analytics-chart.component.html',
    styleUrl: './dealer-analytics-chart.component.scss',
})
export class DealerAnalyticsChartComponent {
    /** Card title. */
    public readonly title = input.required<string>();

    /** Chart type the card draws. */
    public readonly type = input<DealerAnalyticsChartType>('line');

    /** Series to plot, in legend order. */
    public readonly series = input.required<DealerAnalyticsSeries[]>();

    /** Values per year. */
    public readonly years = input<DealerAnalyticsYear[]>([]);

    /** Whether the values are being fetched. */
    public readonly isLoading = input<boolean>(false);

    /** Month dropdown options. */
    public readonly monthOptions = DEALER_ANALYTICS_MONTH_OPTIONS;

    /** Height of the graph. */
    public readonly chartHeight = DEALER_ANALYTICS_CHART_HEIGHT;

    /** Picked month index as text, or `all` for the whole year. */
    public readonly selectedMonth = signal<string>(WHOLE_YEAR);

    /** Picked year as text; this year to begin with. */
    public readonly selectedYear = signal<string>(`${new Date().getFullYear()}`);

    /** Year dropdown options: this year and the three before it. */
    public readonly yearOptions: DropdownOption[] = Array.from(
        { length: DEALER_ANALYTICS_YEAR_COUNT },
        (_, back) => {
            const year = `${new Date().getFullYear() - back}`;
            return { label: year, value: year };
        },
    );

    /** X-axis labels: months for the whole year, weeks for a single month. */
    public readonly categories = computed<string[]>(() =>
        this.selectedMonth() === WHOLE_YEAR ? DEALER_ANALYTICS_MONTH_LABELS : WEEK_LABELS,
    );

    /** Each series' values for the picked year and month; zero where there is no data. */
    public readonly seriesValues = computed(() => {
        const year = Number(this.selectedYear());
        const values = this.years().find((entry) => entry.year === year)?.values ?? {};
        const month = this.selectedMonth();
        return this.series().map((item) => {
            const entry = values[item.key];
            const data =
                month === WHOLE_YEAR
                    ? (entry?.monthly ?? [])
                    : (entry?.weekly[Number(month)] ?? []);
            return {
                name: item.label,
                data: this.categories().map((_, index) => data[index] ?? 0),
            };
        });
    });

    /**
     * Legend entries with each series' total for the period on screen. Worked out here from the
     * real values: the graph's own legend adds up the bars after it lifts small ones to stay
     * visible, which would print totals like `222.95` for whole counts.
     */
    public readonly legendItems = computed(() =>
        this.series().map((item, index) => ({
            key: item.key,
            label: item.label,
            color: item.color,
            total: (this.seriesValues()[index]?.data ?? [])
                .reduce((sum, value) => sum + value, 0)
                .toLocaleString(),
        })),
    );

    /** Graph configuration. */
    public readonly graphConfig = computed<GraphConfig>(() => ({
        variant: this.type() === 'bar' ? GraphVariant.BarWithLegend : GraphVariant.LineWithLegend,
        size: 'custom',
        customSize: { height: this.chartHeight, maxWidth: '100%' },
        header: this.title(),
        series: this.seriesValues(),
        categories: this.categories(),
        colors: this.series().map((item) => item.color),
    }));

    /**
     * Applies the month picked in the month dropdown.
     *
     * @param option - The selected option, or null when cleared.
     */
    public onMonthChange(option: DropdownOption | null): void {
        this.selectedMonth.set(option ? `${option.value}` : WHOLE_YEAR);
    }

    /**
     * Applies the year picked in the year dropdown.
     *
     * @param option - The selected option, or null when cleared.
     */
    public onYearChange(option: DropdownOption | null): void {
        if (option) this.selectedYear.set(`${option.value}`);
    }
}
