import { Component, input, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GraphComponent, GraphVariant } from '@ntv360/component-pantry';

import {
    buildRiskStatusYears,
    buildSetupProgressYears,
    RISK_STATUS_SERIES,
    SETUP_PROGRESS_SERIES,
} from '../../constants';
import { DealerAnalyticsChartComponent } from './dealer-analytics-chart.component';

/** Stands in for the graph, which needs a real layout the unit test lacks. */
@Component({ selector: 'ntv-graph', template: '' })
class GraphStubComponent {
    public config = input<unknown>();
    public hideBackgroundCard = input<boolean>();
    public showSwitchGraphButton = input<boolean>();
    public showDetailedView = input<boolean>();
    public showLegend = input<boolean>();
}

/** Twelve months of setup progress counts with weekly splits. */
const SETUP_STATS = Array.from({ length: 12 }, (_, index) => ({
    month: index + 1,
    onboarding: index + 1,
    new: 0,
    active: (index + 1) * 10,
    inactive: 0,
    week: {
        '1': { onboarding: 1, new: 0, active: 2, inactive: 0 },
        '2': { onboarding: 1, new: 0, active: 2, inactive: 0 },
        '3': { onboarding: 1, new: 0, active: 2, inactive: 0 },
        '4': { onboarding: index - 2, new: 0, active: (index + 1) * 10 - 6, inactive: 0 },
    },
}));

describe('DealerAnalyticsChartComponent', () => {
    let fixture: ComponentFixture<DealerAnalyticsChartComponent>;
    let component: DealerAnalyticsChartComponent;

    /** Finds an element by its `data-testid`. */
    const q = (id: string): HTMLElement | null =>
        fixture.nativeElement.querySelector(`[data-testid="${id}"]`);

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [DealerAnalyticsChartComponent],
            providers: [provideZonelessChangeDetection()],
        })
            .overrideComponent(DealerAnalyticsChartComponent, {
                remove: { imports: [GraphComponent] },
                add: { imports: [GraphStubComponent] },
            })
            .compileComponents();

        fixture = TestBed.createComponent(DealerAnalyticsChartComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('title', 'Dealer Setup Progress Overview');
        fixture.componentRef.setInput('series', SETUP_PROGRESS_SERIES);
        fixture.componentRef.setInput('years', buildSetupProgressYears(SETUP_STATS));
        fixture.detectChanges();
        await fixture.whenStable();
    });

    it('builds the graph with the title and no subtitle', () => {
        const config = component.graphConfig();
        expect(config.header).toBe('Dealer Setup Progress Overview');
        expect(config.subHeader).toBeUndefined();
        expect(config.variant).toBe(GraphVariant.LineWithLegend);
    });

    it('plots the twelve monthly values unchanged', () => {
        const config = component.graphConfig();
        expect(config.categories?.length).toBe(12);
        expect(config.series?.[1]).toEqual({
            name: 'Active',
            data: Array.from({ length: 12 }, (_, index) => (index + 1) * 10),
        });
    });

    it('shows whole-number totals in the legend', () => {
        expect(q('dealer-analytics-chart-legend-active')?.textContent).toContain('780');
        expect(q('dealer-analytics-chart-legend-onboarding')?.textContent).toContain('78');
    });

    it('switches to four weeks when a month is picked, and back for the whole year', () => {
        component.onMonthChange({ label: 'March', value: '2' });
        expect(component.categories()).toEqual(['Week 1', 'Week 2', 'Week 3', 'Week 4']);
        expect(component.graphConfig().series?.[1].data).toEqual([2, 2, 2, 24]);

        component.onMonthChange({ label: 'Month', value: 'all' });
        expect(component.categories().length).toBe(12);
    });

    it('only offers the Month and year dropdowns', () => {
        expect(q('dealer-analytics-chart-month')).not.toBeNull();
        expect(q('dealer-analytics-chart-year')).not.toBeNull();
        expect(q('dealer-analytics-chart-type')).toBeNull();
    });

    it('draws a bar card as a bar chart without legend totals', async () => {
        fixture.componentRef.setInput('type', 'bar');
        fixture.detectChanges();
        await fixture.whenStable();
        expect(component.graphConfig().variant).toBe(GraphVariant.BarWithLegend);
        expect(fixture.nativeElement.querySelector('.analytics-chart__legend-total')).toBeNull();
    });

    it('plots zeros for a year without data', () => {
        component.onYearChange({
            label: `${new Date().getFullYear() - 1}`,
            value: `${new Date().getFullYear() - 1}`,
        });
        expect(
            component.graphConfig().series?.every((item) => item.data.every((v) => v === 0)),
        ).toBe(true);
    });

    it('fills missing months with zero and splits weekless totals into four weeks', () => {
        const years = buildRiskStatusYears([
            { month: 2, onTrack: 9, atRisk: 0, highRisk: 0, week: {} },
        ]);
        const onTrack = years[0].values['onTrack'];
        expect(onTrack.monthly.length).toBe(12);
        expect(onTrack.monthly[0]).toBe(0);
        expect(onTrack.weekly[1]).toEqual([2, 2, 2, 3]);
        expect(RISK_STATUS_SERIES.map((series) => series.label)).toEqual([
            'On Track',
            'At Risk',
            'High Risk',
        ]);
    });
});
