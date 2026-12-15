/** Angular Imports */
import { Component, computed, input, output } from '@angular/core';

/** Third Party Imports */
import { Dropdown, DropdownOption, FilterEvent, Skeleton } from '@ntv360/component-pantry';

/** Local Imports */
import {
    CHART_TYPE_OPTIONS,
    DashboardChartType,
    MONTH_KEYS,
    MONTH_OPTIONS,
} from '../../constants/dashboard.constants';
import { DashboardChartData } from '../../interfaces/dashboard.interfaces';
import { buildSmoothPath, getAxisStep } from '../../utils/growth-chart.util';

/** Width of the SVG coordinate space. */
const PLOT_WIDTH = 1000;

/** Height of the SVG coordinate space. */
const PLOT_HEIGHT = 260;

/** Growth / Downturn chart of the admin dashboard, drawn as smooth lines or grouped bars. */
@Component({
    selector: 'app-admin-growth-chart',
    standalone: true,
    imports: [Dropdown, Skeleton],
    templateUrl: './admin-growth-chart.component.html',
    styleUrl: './admin-growth-chart.component.scss',
})
export class AdminGrowthChartComponent {
    /** Card title, e.g. `Host Growth`. */
    public readonly title = input.required<string>();

    /** Line under the title describing the period. */
    public readonly description = input.required<string>();

    /** Series, categories and active total to draw. */
    public readonly data = input.required<DashboardChartData>();

    /** Selected presentation style. */
    public readonly chartType = input<DashboardChartType>('line');

    /** Selected month index, or null for the whole year. */
    public readonly selectedMonth = input<number | null>(null);

    /** Selected year. */
    public readonly selectedYear = input.required<number>();

    /** Years offered by the year dropdown. */
    public readonly yearOptions = input<DropdownOption[]>([]);

    /** Whether the series is being fetched. */
    public readonly isLoading = input<boolean>(false);

    /** Emitted when the month or year changes. */
    public readonly filterChange = output<FilterEvent>();

    /** Emitted when the presentation style changes. */
    public readonly chartTypeChange = output<DashboardChartType>();

    /** Configuration of the month dropdown. */
    protected readonly monthConfig = computed(() => ({
        options: MONTH_OPTIONS,
        value: this.selectedMonth() ?? -1,
        placeholder: 'Months',
        size: 'sm' as const,
        minWidth: '120px',
        maxWidth: '120px',
    }));

    /** Configuration of the year dropdown. */
    protected readonly yearConfig = computed(() => ({
        options: this.yearOptions(),
        value: this.yearOptions().find((option) => Number(option.value) === this.selectedYear())
            ?.value,
        placeholder: `${this.selectedYear()}`,
        size: 'sm' as const,
        minWidth: '110px',
        maxWidth: '110px',
    }));

    /** Configuration of the chart type dropdown. */
    protected readonly typeConfig = computed(() => ({
        options: CHART_TYPE_OPTIONS,
        value: this.chartType(),
        placeholder: 'Switch Graph',
        size: 'sm' as const,
        minWidth: '150px',
        maxWidth: '150px',
    }));

    /** Geometry of the plot derived from the data. */
    protected readonly plot = computed(() => {
        const { categories, cumulative, monthly } = this.data();
        const count = categories.length;
        const step = getAxisStep(Math.max(0, ...cumulative, ...monthly));
        const max = step * 3;
        const series = [
            { key: 'growth', label: 'Growth', values: cumulative },
            { key: 'downturn', label: 'Downturn', values: monthly },
        ];
        const x = (index: number): number => ((index + 0.5) / count) * PLOT_WIDTH;
        const y = (value: number): number => PLOT_HEIGHT - (value / max) * PLOT_HEIGHT;

        return {
            axisLabels: [max, step * 2, step, 0].map((value) => value.toLocaleString()),
            lines: series
                .filter((item) => item.values.length > 0)
                .map((item) => {
                    const path = buildSmoothPath(
                        item.values.map((value, index) => [x(index), y(value)]),
                    );
                    const last = x(item.values.length - 1).toFixed(1);
                    return {
                        key: item.key,
                        path,
                        area: `${path} L${last} ${PLOT_HEIGHT} L${x(0).toFixed(1)} ${PLOT_HEIGHT} Z`,
                    };
                }),
            columns: categories.map((label, index) => ({
                label,
                alignRight: index >= count / 2,
                points: series.map((item) => {
                    const value = item.values[index] ?? 0;
                    return {
                        key: item.key,
                        label: item.label,
                        value: value.toLocaleString(),
                        height: `${((value / max) * 100).toFixed(2)}%`,
                    };
                }),
            })),
        };
    });

    /**
     * Emits the selected month.
     *
     * @param option - Selected option, or null when cleared.
     */
    protected onMonthChange(option: DropdownOption | null): void {
        const index = Number(option?.value ?? -1);
        this.filterChange.emit({
            month: index >= 0 ? MONTH_KEYS[index] : 'default',
        } as FilterEvent);
    }

    /**
     * Emits the selected year.
     *
     * @param option - Selected option, or null when cleared.
     */
    protected onYearChange(option: DropdownOption | null): void {
        const value = option?.value;
        this.filterChange.emit({ year: value ? `${value}` : 'default' } as FilterEvent);
    }

    /**
     * Emits the selected presentation style.
     *
     * @param option - Selected option, or null when cleared.
     */
    protected onTypeChange(option: DropdownOption | null): void {
        this.chartTypeChange.emit(option?.value === 'bar' ? 'bar' : 'line');
    }
}
