/** Angular Imports */
import { Component, input, signal } from '@angular/core';

/** Local Imports */
import { IconComponent } from '../../shared/icon/icon.component';
import {
    BUSINESS_STATS,
    CHART_MAX,
    CHART_TICKS,
    CONNECTED_COUNT,
    FRANCHISEE_BARS,
    FRANCHISEE_STATS,
    HEALTH_ROWS,
    LATEST_BUSINESSES,
    SERVICES,
    TEMPLATE_STATS,
    TOTAL_BUSINESSES,
} from './dashboard.constants';
import {
    UIFranchiseeBar,
    UIHealthRow,
    UILatestBusiness,
    UIService,
    UIStatBox,
} from './dashboard.interfaces';

/** GBP overview: franchisees, businesses, Google connection, services and templates. */
@Component({
    selector: 'app-dashboard',
    standalone: true,
    imports: [IconComponent],
    templateUrl: './dashboard.component.html',
    styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
    /** First name used in the greeting. */
    public firstName = input.required<string>();

    /** Figures of the top franchisees card. */
    public franchiseeStats: UIStatBox[] = FRANCHISEE_STATS;

    /** Bars of the top franchisees chart. */
    public franchiseeBars: UIFranchiseeBar[] = FRANCHISEE_BARS;

    /** Tick labels of the chart axis. */
    public chartTicks: number[] = CHART_TICKS;

    /** Figures of the businesses card. */
    public businessStats: UIStatBox[] = BUSINESS_STATS;

    /** Rows of the latest businesses list. */
    public latestBusinesses: UILatestBusiness[] = LATEST_BUSINESSES;

    /** Businesses with a working Google connection. */
    public connectedCount = CONNECTED_COUNT;

    /** Width of the connection bar, in percent. */
    public connectedPercent = (CONNECTED_COUNT / TOTAL_BUSINESSES) * 100;

    /** Rows of the Google connection health card. */
    public healthRows: UIHealthRow[] = HEALTH_ROWS;

    /** Backends the dashboard depends on. */
    public services: UIService[] = SERVICES;

    /** Figures of the templates card. */
    public templateStats: UIStatBox[] = TEMPLATE_STATS;

    /** Whether the services are being checked again. */
    public isRefreshing = signal<boolean>(false);

    /**
     * Width of a chart bar.
     *
     * @param count - Businesses of the franchisee.
     * @returns Width in percent of the axis.
     */
    public barWidth(count: number): number {
        return (count / CHART_MAX) * 100;
    }

    /** Spins the refresh button briefly. The placeholder has no real check. */
    public refreshServices(): void {
        this.isRefreshing.set(true);
        setTimeout(() => this.isRefreshing.set(false), 700);
    }
}
