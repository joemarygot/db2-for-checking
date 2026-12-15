import { Component, input, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChartComponent } from 'ng-apexcharts';

import { DONUT_BREAKDOWN_COLORS } from './constants';
import { DonutBreakdownComponent } from './donut-breakdown.component';
import { DonutBreakdownItem } from './interfaces';

/** Stands in for the ApexCharts component, which draws asynchronously and is not under test. */
@Component({ selector: 'apx-chart', standalone: true, template: '' })
class ChartStubComponent {
    /** Series the chart would draw. */
    public readonly series = input<number[]>();
    /** Chart options. */
    public readonly chart = input<unknown>();
    /** Slice names. */
    public readonly labels = input<string[]>();
    /** Slice colours. */
    public readonly colors = input<string[]>();
    /** Data label options. */
    public readonly dataLabels = input<unknown>();
    /** Legend options. */
    public readonly legend = input<unknown>();
    /** Plot options. */
    public readonly plotOptions = input<unknown>();
    /** Stroke options. */
    public readonly stroke = input<unknown>();
    /** Tooltip options. */
    public readonly tooltip = input<unknown>();
    /** State options. */
    public readonly states = input<unknown>();
}

const ITEMS: DonutBreakdownItem[] = [
    { key: 'hosts', label: 'Hosts', value: 29 },
    { key: 'advertisers', label: 'Advertisers', value: 4 },
    { key: 'widgets', label: 'Widgets', value: 4 },
    { key: 'others', label: 'Others', value: 8 },
];

describe('DonutBreakdownComponent', () => {
    let fixture: ComponentFixture<DonutBreakdownComponent>;

    const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

    const text = (testId: string): string[] =>
        Array.from(root().querySelectorAll(`[data-testid="${testId}"]`)).map((el) =>
            (el.textContent ?? '').trim(),
        );

    const setInputs = async (inputs: Record<string, unknown>): Promise<void> => {
        for (const [name, value] of Object.entries(inputs)) {
            fixture.componentRef.setInput(name, value);
        }
        await fixture.whenStable();
    };

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [DonutBreakdownComponent],
            providers: [provideZonelessChangeDetection()],
        })
            .overrideComponent(DonutBreakdownComponent, {
                remove: { imports: [ChartComponent] },
                add: { imports: [ChartStubComponent] },
            })
            .compileComponents();

        fixture = TestBed.createComponent(DonutBreakdownComponent);
        fixture.componentRef.setInput('items', ITEMS);
        await fixture.whenStable();
    });

    it('lists a legend row for every item, in order', () => {
        expect(text('donut-breakdown-label')).toEqual([
            'Hosts',
            'Advertisers',
            'Widgets',
            'Others',
        ]);
        expect(text('donut-breakdown-value')).toEqual(['29', '4', '4', '8']);
    });

    it("works out each row's share of the total", () => {
        expect(text('donut-breakdown-percent')).toEqual(['64%', '9%', '9%', '18%']);
    });

    it('keeps the requested decimal places in the percent column', async () => {
        await setInputs({ percentDigits: 1 });

        expect(text('donut-breakdown-percent')[0]).toBe('64.4%');
    });

    it('shows the formatted total in the centre until a centre value is given', async () => {
        expect(text('donut-breakdown-center-value')).toEqual(['45']);

        await setInputs({ centerValue: 'Main Zone' });

        expect(text('donut-breakdown-center-value')).toEqual(['Main Zone']);
    });

    it('shows the centre caption only when one is given', async () => {
        expect(text('donut-breakdown-center-label')).toEqual([]);

        await setInputs({ centerLabel: 'Total Assets' });

        expect(text('donut-breakdown-center-label')).toEqual(['Total Assets']);
    });

    it('formats values, the total and the percent base through the value formatter', async () => {
        await setInputs({ valueFormatter: (value: number) => `${value} sec` });

        expect(text('donut-breakdown-value')[0]).toBe('29 sec');
        expect(text('donut-breakdown-center-value')).toEqual(['45 sec']);
    });

    it('hides the header row until there is a title or a note', async () => {
        expect(root().querySelector('[data-testid="donut-breakdown-header"]')).toBeNull();

        await setInputs({ title: 'Assets Breakdown', headerNote: 'All Zones' });

        expect(text('donut-breakdown-title')).toEqual(['Assets Breakdown']);
        expect(text('donut-breakdown-note')).toEqual(['All Zones']);
    });

    it('drops the value column when it is switched off', async () => {
        await setInputs({ showValue: false });

        expect(text('donut-breakdown-value')).toEqual([]);
        expect(text('donut-breakdown-percent').length).toBe(4);
        const legend = root().querySelector<HTMLElement>('[data-testid="donut-breakdown-legend"]')!;
        expect(legend.style.gridTemplateColumns).toBe('auto minmax(0px, 1fr) auto');
    });

    it('drops the percent column when it is switched off', async () => {
        await setInputs({ showPercent: false });

        expect(text('donut-breakdown-percent')).toEqual([]);
        expect(text('donut-breakdown-value').length).toBe(4);
    });

    it.each(['top', 'right', 'bottom', 'left'] as const)(
        'lays the legend out on the %s side through a modifier class',
        async (position) => {
            await setInputs({ legendPosition: position });

            const body = root().querySelector('[data-testid="donut-breakdown-body"]')!;
            expect(body.classList).toContain(`donut-breakdown__body--${position}`);
        },
    );

    it("uses an item's own colour and falls back to the palette for the rest", async () => {
        await setInputs({
            items: [
                { key: 'a', label: 'A', value: 1, color: 'rgb(1, 2, 3)' },
                { key: 'b', label: 'B', value: 1 },
            ],
        });

        const markers = Array.from(
            root().querySelectorAll<HTMLElement>('[data-testid="donut-breakdown-marker"]'),
        );
        expect(markers[0].style.backgroundColor).toBe('rgb(1, 2, 3)');
        expect(markers[1].style.backgroundColor).not.toBe('');
        expect(DONUT_BREAKDOWN_COLORS[1]).toBeTruthy();
    });

    it('shows 0% for every row and draws a single ring while every value is zero', async () => {
        await setInputs({ items: ITEMS.map((item) => ({ ...item, value: 0 })) });

        expect(text('donut-breakdown-percent')).toEqual(['0%', '0%', '0%', '0%']);
        expect(text('donut-breakdown-center-value')).toEqual(['0']);
        expect(text('donut-breakdown-label').length).toBe(4);
    });

    it('shows no rows for an empty list', async () => {
        await setInputs({ items: [] });

        expect(text('donut-breakdown-row')).toEqual([]);
    });

    it('highlights the hovered row and dims the others, then restores them on leave', async () => {
        const rows = Array.from(
            root().querySelectorAll<HTMLElement>('[data-testid="donut-breakdown-row"]'),
        );

        rows[1].dispatchEvent(new MouseEvent('mouseenter'));
        await fixture.whenStable();

        expect(rows[1].classList).toContain('donut-breakdown__row--hovered');
        expect(rows[1].classList).not.toContain('donut-breakdown__row--dimmed');
        expect(rows[0].classList).toContain('donut-breakdown__row--dimmed');
        expect(rows[3].classList).toContain('donut-breakdown__row--dimmed');

        rows[1].dispatchEvent(new MouseEvent('mouseleave'));
        await fixture.whenStable();

        rows.forEach((row) => {
            expect(row.classList).not.toContain('donut-breakdown__row--hovered');
            expect(row.classList).not.toContain('donut-breakdown__row--dimmed');
        });
    });

    it('[NTV-562 AC5] hovering a legend row highlights it and dims the rest', async () => {
        const rows = Array.from(
            root().querySelectorAll<HTMLElement>('[data-testid="donut-breakdown-row"]'),
        );

        rows[2].dispatchEvent(new MouseEvent('mouseenter'));
        await fixture.whenStable();

        expect(rows[2].classList).toContain('donut-breakdown__row--hovered');
        [0, 1, 3].forEach((i) =>
            expect(rows[i].classList).toContain('donut-breakdown__row--dimmed'),
        );
    });

    it("[NTV-562 AC5] hovering a legend row shows that category's value in the centre", async () => {
        const rows = Array.from(
            root().querySelectorAll<HTMLElement>('[data-testid="donut-breakdown-row"]'),
        );

        rows[3].dispatchEvent(new MouseEvent('mouseenter'));
        await fixture.whenStable();

        expect(text('donut-breakdown-center-value')).toEqual(['8']);
    });

    it('[NTV-562 AC5] leaving the legend row puts the total back in the centre', async () => {
        const rows = Array.from(
            root().querySelectorAll<HTMLElement>('[data-testid="donut-breakdown-row"]'),
        );

        rows[3].dispatchEvent(new MouseEvent('mouseenter'));
        await fixture.whenStable();
        rows[3].dispatchEvent(new MouseEvent('mouseleave'));
        await fixture.whenStable();

        expect(text('donut-breakdown-center-value')).toEqual(['45']);
        rows.forEach((row) => expect(row.classList).not.toContain('donut-breakdown__row--dimmed'));
    });
});
