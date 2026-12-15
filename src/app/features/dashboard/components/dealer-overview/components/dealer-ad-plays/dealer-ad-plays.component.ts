/** Angular Imports */
import { Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

/** Third Party Imports */
import { Dropdown, DropdownOption, Skeleton, Tabs } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiDealerAdPlays } from '@core/services/dashboard/dealer-dashboard.interfaces';
import { DealerDashboardService } from '@core/services/dashboard/dealer-dashboard.service';

/** Shared Imports */
import { ReportDateRangePickerComponent } from '@shared/components/report-date-range-picker/report-date-range-picker.component';
import { formatDateOnly } from '@shared/utils';

/** Local Imports */
import {
    OVERVIEW_AD_COMPARISONS,
    OVERVIEW_AD_PERIODS,
    OVERVIEW_AD_TABS,
    OVERVIEW_SPRITE_PATH,
} from '../../constants/dealer-overview.constants';
import { DealerAdPeriod, DealerDateRange } from '../../interfaces/dealer-overview.interfaces';
import { buildAdChart, formatPlayTime, periodRange } from '../../utils/ad-plays.util';

/** Ad plays card: how often each advertiser's ads play over a period. */
@Component({
    selector: 'app-dealer-ad-plays',
    standalone: true,
    imports: [Dropdown, ReportDateRangePickerComponent, RouterLink, Skeleton, Tabs],
    templateUrl: './dealer-ad-plays.component.html',
    styleUrl: './dealer-ad-plays.component.scss',
})
export class DealerAdPlaysComponent {
    /** Source of the plays. */
    private dealerDashboardService = inject(DealerDashboardService);

    /** Total advertisers on the dealer's network. */
    public advertiserTotal = input<number | null>(null);

    /** Path of the shared icon sprite. */
    protected spritePath = OVERVIEW_SPRITE_PATH;

    /** Sort tabs. */
    protected tabs = OVERVIEW_AD_TABS;

    /** Today. */
    private today = new Date();

    /** Selected period. */
    protected period = signal<DealerAdPeriod>('week');

    /** Days shown. */
    protected range = signal<DealerDateRange>(periodRange('week', this.today));

    /** Selected sort tab. */
    protected tabIndex = signal<number>(0);

    /** Plays of the selected range. */
    private plays = rxResource<ApiDealerAdPlays, DealerDateRange>({
        params: () => this.range(),
        stream: ({ params }) =>
            this.dealerDashboardService.getAdPlays({
                from: formatDateOnly(params.start),
                to: formatDateOnly(params.end),
            }),
    });

    /** Whether the plays are loading. */
    protected isLoading = computed<boolean>(() => this.plays.isLoading());

    /** Period dropdown settings. */
    protected periodConfig = computed(() => ({
        options: OVERVIEW_AD_PERIODS,
        value: this.period(),
        size: 'md' as const,
        minWidth: '170px',
        maxWidth: '170px',
    }));

    /** What the period is compared with. */
    protected comparison = computed<string>(() => OVERVIEW_AD_COMPARISONS[this.period()]);

    /** The three figures above the chart. */
    protected totals = computed(() => {
        const value = this.plays.hasValue() ? this.plays.value() : null;
        const total = value?.advertisers.reduce((sum, row) => sum + row.plays, 0) ?? 0;
        const previous = value?.advertisers.reduce((sum, row) => sum + row.previousPlays, 0) ?? 0;
        const percent = previous ? Math.round(((total - previous) / previous) * 100) : 0;

        return {
            plays: value ? total.toLocaleString('en-US') : '—',
            change: `${percent > 0 ? '+' : ''}${percent}%`,
            isDown: percent < 0,
            advertisers: this.advertiserTotal() ?? value?.advertisers.length ?? '—',
            newAdvertisers: value?.newAdvertisers ?? 0,
            playTime: value ? formatPlayTime(value.playSeconds) : '—',
        };
    });

    /** The bar chart. */
    protected chart = computed(() =>
        buildAdChart(
            this.plays.hasValue() ? this.plays.value().advertisers : [],
            this.tabIndex() === 1,
            this.comparison(),
        ),
    );

    /**
     * Shows a preset period; `custom` keeps the current days.
     *
     * @param option - Selected option, or null when cleared.
     */
    protected onPeriodChange(option: DropdownOption | null): void {
        const period = (option?.value ?? 'week') as DealerAdPeriod;
        this.period.set(period);
        if (period !== 'custom') this.range.set(periodRange(period, this.today));
    }

    /**
     * Shows the days picked on the calendar.
     *
     * @param range - Picked start and end.
     */
    protected onDates(range: DealerDateRange): void {
        if (!range?.start || !range.end) return;
        const next = { start: new Date(range.start), end: new Date(range.end) };
        const isSame =
            formatDateOnly(next.start) === formatDateOnly(this.range().start) &&
            formatDateOnly(next.end) === formatDateOnly(this.range().end);
        if (isSame) return;
        this.period.set('custom');
        this.range.set(next);
    }
}
