/** Angular Imports */
import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

/** Third Party Imports */
import { Dropdown, DropdownOption, Skeleton } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiDealerNetworkGrowth } from '@core/services/dashboard/dealer-dashboard.interfaces';
import { DealerDashboardService } from '@core/services/dashboard/dealer-dashboard.service';

/** Local Imports */
import { DashboardChartType } from '../../../../constants/dashboard.constants';
import { buildSmoothPath, getAxisStep } from '../../../../utils/growth-chart.util';
import { OVERVIEW_CHART_TYPES, OVERVIEW_MONTHS } from '../../constants/dealer-overview.constants';

/** Width of the SVG coordinate space. */
const PLOT_WIDTH = 1000;

/** Height of the SVG coordinate space. */
const PLOT_HEIGHT = 260;

/** Network Growth card: hosts and advertisers over a year or the weeks of a month. */
@Component({
    selector: 'app-dealer-network-chart',
    standalone: true,
    imports: [Dropdown, Skeleton],
    templateUrl: './dealer-network-chart.component.html',
    styleUrl: './dealer-network-chart.component.scss',
})
export class DealerNetworkChartComponent {
    /** Source of the growth points. */
    private dealerDashboardService = inject(DealerDashboardService);

    /** Selected year. */
    private year = signal<number>(new Date().getFullYear());

    /** Selected month 1 to 12, or 0 for the whole year. */
    private month = signal<number>(0);

    /** Selected presentation. */
    protected chartType = signal<DashboardChartType>('line');

    /** Growth points of the selected period. */
    private growth = rxResource<ApiDealerNetworkGrowth, { year: number; month: number }>({
        params: () => ({ year: this.year(), month: this.month() }),
        stream: ({ params }) =>
            this.dealerDashboardService.getNetworkGrowth({
                year: params.year,
                ...(params.month ? { month: params.month } : {}),
            }),
    });

    /** Whether the points are loading. */
    protected isLoading = computed<boolean>(() => this.growth.isLoading());

    /** Month dropdown settings. */
    protected monthConfig = computed(() => {
        const lastMonth = this.growth.hasValue() ? this.growth.value().lastMonth : 12;
        return {
            options: [
                { label: 'All months', value: 0 },
                ...OVERVIEW_MONTHS.slice(0, lastMonth).map((label, index) => ({
                    label,
                    value: index + 1,
                })),
            ],
            value: this.month(),
            size: 'sm' as const,
            minWidth: '130px',
            maxWidth: '130px',
        };
    });

    /** Year dropdown settings. */
    protected yearConfig = computed(() => {
        const years = this.growth.hasValue() ? this.growth.value().years : [this.year()];
        return {
            options: years.map((year) => ({ label: `${year}`, value: year })),
            value: this.year(),
            size: 'sm' as const,
            minWidth: '96px',
            maxWidth: '96px',
        };
    });

    /** Chart type dropdown settings. */
    protected typeConfig = computed(() => ({
        options: OVERVIEW_CHART_TYPES,
        value: this.chartType(),
        size: 'sm' as const,
        minWidth: '130px',
        maxWidth: '130px',
    }));

    /** Geometry of the plot. */
    protected plot = computed(() => {
        const points = this.growth.hasValue() ? this.growth.value().points : [];
        const count = points.length || 1;
        const step = getAxisStep(
            Math.max(0, ...points.flatMap((point) => [point.hosts, point.advertisers])),
        );
        const max = step * 3;
        const series = [
            { key: 'hosts', label: 'Hosts', values: points.map((point) => point.hosts) },
            {
                key: 'advertisers',
                label: 'Advertisers',
                values: points.map((point) => point.advertisers),
            },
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
            columns: points.map((point, index) => ({
                label: point.label,
                title: point.title,
                alignRight: index >= count / 2,
                values: series.map((item) => ({
                    key: item.key,
                    label: item.label,
                    value: item.values[index],
                    height: `${((item.values[index] / max) * 100).toFixed(2)}%`,
                })),
            })),
        };
    });

    /**
     * Shows another month, or the whole year.
     *
     * @param option - Selected option, or null when cleared.
     */
    protected onMonthChange(option: DropdownOption | null): void {
        this.month.set(Number(option?.value ?? 0));
    }

    /**
     * Shows another year, starting from all of its months.
     *
     * @param option - Selected option, or null when cleared.
     */
    protected onYearChange(option: DropdownOption | null): void {
        if (!option) return;
        this.month.set(0);
        this.year.set(Number(option.value));
    }

    /**
     * Switches between lines and bars.
     *
     * @param option - Selected option, or null when cleared.
     */
    protected onTypeChange(option: DropdownOption | null): void {
        this.chartType.set(option?.value === 'bar' ? 'bar' : 'line');
    }
}
