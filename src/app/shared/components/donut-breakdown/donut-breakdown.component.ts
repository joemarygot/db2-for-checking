/** Angular Imports */
import {
    Component,
    DestroyRef,
    ElementRef,
    afterNextRender,
    computed,
    effect,
    inject,
    input,
    signal,
    viewChild,
} from '@angular/core';

/** Third Party Imports */
import {
    ApexChart,
    ApexDataLabels,
    ApexLegend,
    ApexPlotOptions,
    ApexStates,
    ApexStroke,
    ApexTooltip,
    ChartComponent,
} from 'ng-apexcharts';

/** Local Imports */
import {
    DONUT_BREAKDOWN_COLORS,
    DONUT_BREAKDOWN_DEFAULT_HOLE_SIZE,
    DONUT_BREAKDOWN_DEFAULT_SIZE,
    DONUT_BREAKDOWN_EMPTY_COLOR,
} from './constants';
import { formatDonutPercent, formatDonutValue } from './donut-breakdown.util';
import { DonutBreakdownItem, DonutLegendPosition, DonutLegendRow } from './interfaces';

/** Donut chart whose legend lists label, value and percent columns and can sit on any side of it. */
@Component({
    selector: 'app-donut-breakdown',
    standalone: true,
    imports: [ChartComponent],
    templateUrl: './donut-breakdown.component.html',
    styleUrl: './donut-breakdown.component.scss',
})
export class DonutBreakdownComponent {
    /** Host element, searched for the drawn slices. */
    private elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

    /** Tears down the slice listeners. */
    private destroyRef = inject(DestroyRef);

    /** Chart component, whose rendered slices are highlighted. */
    private readonly chartComponent = viewChild(ChartComponent);

    /** Index of the slice or legend row under the pointer; `null` when none is. */
    protected readonly hoveredIndex = signal<number | null>(null);

    /** Slices of the donut, one legend row each. */
    public readonly items = input.required<readonly DonutBreakdownItem[]>();

    /** Heading of the card; empty hides the header row unless a header note is set. */
    public readonly title = input<string>('');

    /** Text at the end of the header row, e.g. the zone the numbers cover. */
    public readonly headerNote = input<string>('');

    /** Text in the donut's centre; `null` shows the formatted total instead. */
    public readonly centerValue = input<string | null>(null);

    /** Caption under the centre text; empty hides it. */
    public readonly centerLabel = input<string>('');

    /** Side of the donut the legend sits on. */
    public readonly legendPosition = input<DonutLegendPosition>('right');

    /** Whether the legend shows a value column. */
    public readonly showValue = input<boolean>(true);

    /** Whether the legend shows a percent column. */
    public readonly showPercent = input<boolean>(true);

    /** Decimal places of the percent column. */
    public readonly percentDigits = input<number>(0);

    /** Turns a slice value, or the total, into the text shown in the legend, the tooltip and the centre. */
    public readonly valueFormatter = input<(value: number) => string>(formatDonutValue);

    /** Slice colours handed out in order to items that bring none of their own. */
    public readonly colors = input<readonly string[]>(DONUT_BREAKDOWN_COLORS);

    /** Diameter of the donut, in pixels. */
    public readonly chartSize = input<number>(DONUT_BREAKDOWN_DEFAULT_SIZE);

    /** Size of the donut's hole as a percentage of its radius. */
    public readonly holeSize = input<number>(DONUT_BREAKDOWN_DEFAULT_HOLE_SIZE);

    /** Data labels drawn on the slices, switched off because the legend carries the numbers. */
    protected readonly dataLabels: ApexDataLabels = { enabled: false };

    /** Built-in ApexCharts legend, switched off in favour of the custom one. */
    protected readonly legend: ApexLegend = { show: false };

    /** Gap between slices, none so the ring reads as one piece. */
    protected readonly stroke: ApexStroke = { width: 0 };

    /** Slice states, with the pressed look turned off since slices do nothing on click. */
    protected readonly states: ApexStates = { active: { filter: { type: 'none' } } };

    /** Sum of every slice value, with negative values counted as zero. */
    protected readonly total = computed<number>(() =>
        this.items().reduce((sum, item) => sum + Math.max(item.value, 0), 0),
    );

    /** Whether there is nothing to draw, so a grey ring stands in for the slices. */
    protected readonly isEmpty = computed<boolean>(() => this.total() <= 0);

    /** Colour of every slice: the item's own, else the next one from the palette. */
    private readonly sliceColors = computed<string[]>(() => {
        const palette = this.colors();
        return this.items().map((item, index) => item.color ?? palette[index % palette.length]);
    });

    /** Series the chart draws; a single full slice while empty. */
    protected readonly series = computed<number[]>(() =>
        this.isEmpty() ? [1] : this.items().map((item) => Math.max(item.value, 0)),
    );

    /** Slice names the chart tooltip shows. */
    protected readonly labels = computed<string[]>(() =>
        this.isEmpty() ? [''] : this.items().map((item) => item.label),
    );

    /** Colours the chart draws its slices in. */
    protected readonly chartColors = computed<string[]>(() =>
        this.isEmpty() ? [DONUT_BREAKDOWN_EMPTY_COLOR] : this.sliceColors(),
    );

    /** ApexCharts chart options: a donut of the set diameter with no padding of its own. */
    protected readonly chart = computed<ApexChart>(() => ({
        type: 'donut',
        width: this.chartSize(),
        height: this.chartSize(),
        sparkline: { enabled: true },
    }));

    /** ApexCharts plot options: the hole size, with the built-in centre labels off. */
    protected readonly plotOptions = computed<ApexPlotOptions>(() => ({
        pie: {
            expandOnClick: false,
            donut: { size: `${this.holeSize()}%`, labels: { show: false } },
        },
    }));

    /** ApexCharts tooltip, formatting its value the same way as the legend and hidden while empty. */
    protected readonly tooltip = computed<ApexTooltip>(() => ({
        enabled: !this.isEmpty(),
        y: { formatter: (value: number): string => this.valueFormatter()(value) },
    }));

    /** Text shown in the donut's centre: the hovered slice's value, else the centre value or the total. */
    protected readonly centerText = computed<string>(() => {
        const hovered = this.isEmpty() ? null : this.hoveredIndex();
        const item = hovered === null ? undefined : this.items()[hovered];
        if (item) return this.valueFormatter()(Math.max(item.value, 0));

        return this.centerValue() ?? this.valueFormatter()(this.total());
    });

    /** Legend rows with their values formatted and their shares worked out. */
    protected readonly legendRows = computed<DonutLegendRow[]>(() => {
        const colors = this.sliceColors();
        const format = this.valueFormatter();
        const digits = this.percentDigits();
        const total = this.total();

        return this.items().map((item, index) => ({
            key: item.key,
            label: item.label,
            color: colors[index],
            value: format(item.value),
            percent: formatDonutPercent(Math.max(item.value, 0), total, digits),
        }));
    });

    /** CSS grid columns of the legend: marker, label, then the value and percent columns that are shown. */
    protected readonly legendColumns = computed<string>(() =>
        [
            'auto',
            'minmax(0, 1fr)',
            this.showValue() ? 'auto' : null,
            this.showPercent() ? 'auto' : null,
        ]
            .filter((column): column is string => column !== null)
            .join(' '),
    );

    /** Restyles the slices as soon as the hovered one changes. */
    private readonly hoverEffect = effect(() => {
        this.hoveredIndex();
        this.applyHighlight();
    });

    /** Rebinds the slice listeners once ApexCharts has redrawn after the data or the chart changes. */
    private readonly redrawEffect = effect(() => {
        this.series();
        this.chartComponent();
        this.scheduleRebind();
    });

    constructor() {
        afterNextRender(() => this.bindSliceListeners());
        this.destroyRef.onDestroy(() => this.clearTimers());
    }

    /** Pending timers of the slice listener binding and the highlight pass. */
    private timers = new Set<ReturnType<typeof setTimeout>>();

    /** Slice the last highlight pass emphasised, so an unchanged state skips the style writes. */
    private appliedIndex: number | null = null;

    /** Modifier class that lays the legend out on its side of the donut. */
    protected readonly bodyModifier = computed<string>(
        () => `donut-breakdown__body--${this.legendPosition()}`,
    );

    /**
     * Marks a legend row, or a slice, as hovered or no longer hovered.
     *
     * @param index - Position of the row or slice.
     * @param isHovering - Whether the pointer is over it.
     */
    public onItemHover(index: number, isHovering: boolean): void {
        this.hoveredIndex.set(isHovering ? index : null);
    }

    /**
     * Tells whether a legend row is the hovered one.
     *
     * @param index - Position of the row.
     * @returns Whether the row is hovered.
     */
    public isHovered(index: number): boolean {
        return this.hoveredIndex() === index;
    }

    /**
     * Tells whether a legend row is dimmed because another one is hovered.
     *
     * @param index - Position of the row.
     * @returns Whether the row is dimmed.
     */
    public isDimmed(index: number): boolean {
        const hovered = this.hoveredIndex();
        return hovered !== null && hovered !== index;
    }

    /** Queues a rebind of the slice listeners, replacing one still pending, once ApexCharts has redrawn. */
    private scheduleRebind(): void {
        this.clearTimers();

        const timer = setTimeout(() => {
            this.timers.delete(timer);
            this.bindSliceListeners();
            this.appliedIndex = null;
            this.applyHighlight();
        }, 250);
        this.timers.add(timer);
    }

    /** Clears every pending timer. */
    private clearTimers(): void {
        this.timers.forEach((timer) => clearTimeout(timer));
        this.timers.clear();
    }

    /** Lists the slices ApexCharts has drawn. */
    private slices(): SVGPathElement[] {
        return Array.from(
            this.elementRef.nativeElement.querySelectorAll<SVGPathElement>(
                'path.apexcharts-pie-area',
            ),
        );
    }

    /** Makes each drawn slice report hover, once per slice element. */
    private bindSliceListeners(): void {
        if (this.isEmpty()) return;
        this.slices().forEach((slice, index) => {
            if (slice.dataset['hoverBound']) return;
            slice.dataset['hoverBound'] = 'true';
            slice.style.cursor = 'default';
            slice.addEventListener('mouseenter', () => this.onItemHover(index, true));
            slice.addEventListener('mouseleave', () => this.onItemHover(index, false));
        });
    }

    /** Dims every slice but the hovered one, which is brightened, glowed and outlined in its own colour. */
    private applyHighlight(): void {
        const hovered = this.isEmpty() ? null : this.hoveredIndex();
        if (hovered === this.appliedIndex) return;
        this.appliedIndex = hovered;

        this.slices().forEach((slice, index) => {
            slice.style.transition =
                'opacity 150ms ease, filter 150ms ease, stroke-width 150ms ease';
            if (hovered === null) {
                slice.style.opacity = '';
                slice.style.filter = '';
                slice.style.stroke = '';
                slice.style.strokeWidth = '';
            } else if (index === hovered) {
                slice.style.opacity = '1';
                slice.style.filter = 'brightness(1.1) drop-shadow(0 0 6px rgba(0, 0, 0, 0.28))';
                slice.style.stroke = slice.getAttribute('fill') ?? '';
                slice.style.strokeWidth = '6';
            } else {
                slice.style.opacity = '0.35';
                slice.style.filter = 'brightness(0.75)';
                slice.style.stroke = '';
                slice.style.strokeWidth = '';
            }
        });
    }
}
