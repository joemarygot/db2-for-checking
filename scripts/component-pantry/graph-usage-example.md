# Graph Component Usage

The `ntv-graph` component renders a line or bar chart (powered by `ng-apexcharts`) with a custom header, custom legend, and optional month/year filters. It accepts either flat series data or a hierarchical `graphData` object (year → category → month → values) and re-renders automatically when its inputs change.

## Basic Usage

```html
<ntv-graph [config]="graphConfig" (filterChange)="onFilterChange($event)"></ntv-graph>
```

```typescript
import { GraphComponent, GraphConfig, GraphVariant, FilterEvent } from '@ntv360/component-pantry';

@Component({
  selector: 'app-dashboard',
  imports: [GraphComponent],
  template: `<ntv-graph [config]="graphConfig" (filterChange)="onFilterChange($event)" />`,
})
export class DashboardComponent {
  graphConfig: GraphConfig = {
    variant: GraphVariant.LineWithLegend,
    size: 'medium',
    header: 'Monthly Active Users',
    series: [{ name: 'Active', data: [120, 145, 160, 175, 190, 210, 230, 215, 245, 260, 280, 300] }],
  };

  onFilterChange(event: FilterEvent) {
    console.log(event);
  }
}
```

The component is standalone — import `GraphComponent` directly into your component's `imports` array.

## Inputs and Outputs

| Input                   | Type          | Default    | Description                                                                       |
| ----------------------- | ------------- | ---------- | --------------------------------------------------------------------------------- |
| `config`                | `GraphConfig` | _required_ | All graph data and display settings.                                              |
| `hideBackgroundCard`    | `boolean`     | `false`    | Removes the card shell — background, padding, shadow, border radius.              |
| `showSwitchGraphButton` | `boolean`     | `true`     | Shows the "Switch Graph" (line ↔ bar) dropdown. Filter variants only.             |
| `showDetailedView`      | `boolean`     | `true`     | Shows the Weekly/Daily toggle when a specific month is selected. See below.       |

| Output         | Type          | Description                                                                          |
| -------------- | ------------- | ------------------------------------------------------------------------------------ |
| `filterChange` | `FilterEvent` | Emitted when the month, year, or Weekly/Daily view changes.                          |

```typescript
interface FilterEvent {
  timeFrame: 'month' | 'year';
  month?: string; // 'jan'…'dec' or 'default'
  year?: string; // '2024' or 'default'
  viewType?: 'daily' | 'weekly';
}
```

Note: switching between line and bar does **not** emit `filterChange` — it only changes the rendering.

## Variants

```typescript
enum GraphVariant {
  LineWithLegend = 'line-with-legend',
  LineWithFilterLegend = 'line-with-filter-legend',
  BarWithLegend = 'bar-with-legend',
  BarWithFilterLegend = 'bar-with-filter-legend',
}
```

The variant decides two things: the initial chart type (line vs bar) and whether the filter controls render.

| Variant                    | Initial chart | Month/Year filters | Switch Graph dropdown |
| -------------------------- | ------------- | ------------------ | --------------------- |
| `line-with-legend`         | Line          | No                 | No                    |
| `bar-with-legend`          | Bar           | No                 | No                    |
| `line-with-filter-legend`  | Line          | Yes                | Yes (togglable)       |
| `bar-with-filter-legend`   | Bar           | Yes                | Yes (togglable)       |

The custom legend (colored marker + series name per series) always renders, for every variant. The ApexCharts built-in legend is permanently disabled. Defaulting to `line-with-legend` happens when `variant` is omitted.

## Configuration Options

```typescript
interface GraphConfig {
  variant?: GraphVariant; // default: LineWithLegend

  // Sizing
  size?: 'small' | 'medium' | 'large' | 'fullscreen' | 'custom';
  customSize?: {
    width?: string;
    height?: string;
    maxWidth?: string;
    maxHeight?: string;
    minWidth?: string;
    minHeight?: string;
  };

  // Header
  header?: string; // Title
  subHeader?: string; // Secondary line under the metrics
  headerMetrics?: { label: string; value: number; color?: string }[];

  // Data — supply one of these
  series?: { name: string; data: number[] }[];
  graphData?: GraphDataType; // hierarchical, preferred for filterable data

  // Appearance
  colors?: string[]; // Palette applied per series, in order

  // Filter state (see the gotcha under Detailed View)
  selectedTimeFrame?: 'month' | 'year';
  selectedMonth?: string;
  selectedYear?: string;
  timeFrames?: { monthly?: TimeFrame[]; yearly?: TimeFrame[] };
}
```

### Properties declared but not currently applied

- **`categories`** — `GraphConfig` declares an x-axis `categories` override, but the implementation never reads it. The x-axis labels always come from the data: month names extracted from `graphData` for the selected year, `Jan`–`Dec` as a fallback, `Week 1`–`Week 4` in weekly detail, or `1`–`N` in daily detail.
- **`timeFrames.monthly`** — ignored whenever `graphData` is present; month options are always regenerated from the data. `timeFrames.yearly` is honored.

## Data Structures

Supply **either** `series` **or** `graphData` — not both. If both are set, `series` is rendered raw (no 48-value grouping, no month slicing) while the filter dropdowns are still built from `graphData`, so the chart stops responding to the filters.

### Hierarchical `graphData` (preferred)

```typescript
interface GraphDataType {
  [year: string]: {
    [category: string]: {
      [month in 'jan' | 'feb' | ... | 'dec']?: number[];
    };
  };
}
```

```typescript
graphConfig: GraphConfig = {
  variant: GraphVariant.LineWithFilterLegend,
  size: 'large',
  header: 'Attendance Trends',
  graphData: {
    '2024': {
      active: { jan: [120, 135, 118, 142], feb: [138, 145, 130, 155] },
      inactive: { jan: [30, 25, 28, 22], feb: [28, 30, 26, 24] },
    },
    '2025': {
      active: { jan: [180, 190, 175, 200] },
      inactive: { jan: [20, 18, 22, 15] },
    },
  },
  colors: ['#8DCB2C', '#FF6B35'],
};
```

How it is read:

- Each **category** key becomes one series. The series name is the key with its first letter capitalized (`active` → `Active`).
- Each **month** array holds either 4 weekly values or one value per day.
- **Yearly view** — each month renders as the sum of its array. Months absent from the data are absent from the x-axis.
- **Weekly detail** — arrays of 4 or fewer are used as-is (padded with zeros); arrays longer than 4 are aggregated into 4 buckets of 7 days, with the last bucket absorbing the remainder.
- **Daily detail** — values are used one per day and padded with zeros to the real day count of that month/year.
- The year dropdown lists the keys of `graphData`. Month options are the union of months present across all categories for the selected year, in calendar order.

### Flat `series`

```typescript
series: [{ name: 'Revenue', data: [/* 48 numbers */] }];
```

`series` has one special rule: an array of exactly **48** values is treated as 4 weeks × 12 months. In yearly view it is grouped into 12 monthly sums; when a month is selected in weekly detail, that month's 4-value slice is shown.

Any other length is passed straight through and then padded with zeros or trimmed to the number of x-axis categories (12 in yearly view). So a plain 12-value array is the simplest way to render one point per month:

```typescript
series: [{ name: 'Active', data: [120, 145, 160, 175, 190, 210, 230, 215, 245, 260, 280, 300] }];
```

Use `graphData` instead of `series` if you want month/year filtering to actually re-slice the data.

## Header

```typescript
{
  header: 'System Performance',
  headerMetrics: [
    { label: 'Peak', value: 98, color: '#8DCB2C' },
    { label: 'Avg', value: 82, color: '#008FFB' },
  ],
  subHeader: 'Real-time metrics',
}
```

- The header block renders only when at least one of `header`, `headerMetrics`, or `subHeader` is set.
- **`headerMetrics.value` must be a number.** It is rendered through Angular's `number: '1.0-0'` pipe, so it is displayed rounded with thousands separators and no decimals (`3.75` → `4`). Passing a non-numeric string such as `'Product A'` or `'$780,000'` throws an `InvalidPipeArgument` error at runtime — pre-format nothing, pass the raw number.
- `color` styles the value only; the label is always grey. Default value color is `#666666`.
- Metrics are static — the component never recomputes them on filter change. Recalculate them yourself in `filterChange` if they should follow the selection.

## Filters

For the two `*-with-filter-legend` variants, the header renders inline dropdowns (not a popover): **Month**, **Year**, and — unless `showSwitchGraphButton` is `false` — **Switch Graph**.

- Both Month and Year include a `'default'` placeholder option. Selecting Month = `default` returns to the yearly view.
- Year = `default` resolves to the current year when it exists in `graphData`, otherwise to the closest available year.
- Switch Graph offers `Line Chart` / `Bar Chart` and animates the transition.

## Detailed View (Weekly / Daily)

When the time frame is `month` **and** a real month is selected (not `'default'`), a Weekly/Daily toggle appears above the chart, next to the filters. `showDetailedView` is an additional gate on top of that condition — set it to `false` to force-hide the toggle even while a month is selected.

```html
<ntv-graph [config]="graphConfig" [showDetailedView]="false" (filterChange)="onFilterChange($event)" />
```

- **Weekly** — x-axis is `Week 1`–`Week 4`.
- **Daily** — x-axis is `1`–`N` for the real number of days in the selected month and year.

Toggling emits `filterChange` with the updated `viewType`.

> **Gotcha:** the active month resolves as `config.selectedMonth || internalSelectedMonth`. Because `'default'` is a truthy string, setting `selectedMonth: 'default'` in your config permanently wins over the internal signal that the Month dropdown updates — the chart freezes on the yearly view and the detail toggle becomes unreachable. The same applies to `selectedTimeFrame` and `selectedYear`. Omit all three unless you intend to drive the filter state entirely yourself.

## Sizing

### Size presets

Presets set the chart height; the width always fills the container.

| `size`       | Height  | Notes                                        |
| ------------ | ------- | -------------------------------------------- |
| `small`      | 400px   | Also applies a compact CSS class.             |
| `medium`     | 500px   | Default choice for most pages.               |
| `large`      | 490px   | Intended for dashboards; use with metrics.   |
| `fullscreen` | 600px   | Applies the fullscreen CSS class.            |
| `custom`     | —       | Driven entirely by `customSize`.             |

With no `size` and no `customSize`, the chart falls back to 400px.

### Custom size

```typescript
graphConfig: GraphConfig = {
  variant: GraphVariant.LineWithLegend,
  size: 'custom',
  header: 'Compact Trend',
  customSize: { width: '100%', height: '240px' },
  series: [{ name: 'Sessions', data: [10, 30, 20, 50, 40, 60] }],
};
```

`customSize` is applied directly to the chart container and overrides the preset height. Supplying it also enables readability tuning scaled around a 400px baseline: axis label font size, line stroke width, marker hover size, and tighter grid padding (tighter still at ≤220px height or ≤320px width).

## Colors

`colors` maps to series in order and is reused by both the chart and the custom legend. When omitted, the default palette is used:

```
#A9DA5C  #095AF3  #FFAE00  #F6284E  #FFAE00  #C99EEF
```

If you have more series than colors, ApexCharts cycles the palette.

## Usage Examples

### Dashboard graph with metrics

```typescript
graphConfig: GraphConfig = {
  variant: GraphVariant.BarWithLegend,
  size: 'large',
  header: 'Department Performance',
  headerMetrics: [
    { label: 'Total Sales', value: 221000 },
    { label: 'Total Profit', value: 107000 },
  ],
  series: [
    { name: 'Sales', data: [850, 920, 880, 1200, 1100, 1350, 1280, 1400, 1320, 1500, 1450, 1600] },
    { name: 'Marketing', data: [450, 520, 480, 650, 600, 750, 720, 800, 760, 850, 820, 900] },
  ],
  colors: ['#10B981', '#3B82F6'],
};
```

### Loading `graphData` from an API

```typescript
export class SalesGraphComponent implements OnInit {
  graphConfig = signal<GraphConfig>({
    variant: GraphVariant.LineWithFilterLegend,
    size: 'large',
    header: 'Sales Performance',
    graphData: {},
    colors: ['#10B981', '#3B82F6'],
  });

  constructor(private dataService: DataService) {}

  ngOnInit() {
    this.dataService.getPerformanceData().subscribe((response) => {
      this.graphConfig.update((config) => ({
        ...config,
        graphData: this.toGraphData(response.rows),
      }));
    });
  }

  // rows: { year: string; category: string; month: MonthKey; values: number[] }[]
  private toGraphData(rows: ApiRow[]): GraphDataType {
    return rows.reduce<GraphDataType>((acc, row) => {
      acc[row.year] ??= {};
      acc[row.year][row.category] ??= {};
      acc[row.year][row.category][row.month] = row.values;
      return acc;
    }, {});
  }
}
```

Replace the whole `config` object (or use a signal, as above) rather than mutating nested properties — the component reads `config` as a signal input and only recomputes when the reference changes.

### Reacting to filter changes

```typescript
onFilterChange(event: FilterEvent) {
  const { timeFrame, month, year, viewType } = event;

  const heading =
    timeFrame === 'month' && month !== 'default'
      ? `${getFullMonthName(month!)} ${year} — ${viewType === 'daily' ? 'Daily' : 'Weekly'}`
      : `${year} — Monthly Overview`;

  this.graphConfig.update((config) => ({ ...config, header: heading }));
}
```

`getFullMonthName` is exported from the library alongside `MONTH_KEYS`, `MONTH_CATEGORIES`, `WEEK_CATEGORIES`, and `DEFAULT_GRAPH_COLORS`.

### Embedded graph without the card shell

```html
<ntv-graph
  [config]="graphConfig"
  [hideBackgroundCard]="true"
  [showSwitchGraphButton]="false"
/>
```

Useful when the graph sits inside a panel that already provides its own background and padding.

## Behavior Notes

- The y-axis starts at `0`, rounds labels to whole numbers, and uses a nice scale. Data labels and the chart toolbar are disabled; zooming is off.
- The tooltip is custom-rendered and switches format between the yearly and detail views.
- The chart re-renders on parent and window resize, and drops to a bottom-aligned layout with non-horizontal bars below a 768px breakpoint.
- The chart's own background is white, independent of `hideBackgroundCard`.

## Best Practices

- Prefer `graphData` whenever the user should be able to filter by month or year; `series` is for static, single-period charts.
- Pass raw numbers in `headerMetrics` and let the component format them.
- Use `large` when the header carries metrics, so the title row and chart both have room; `small`/`medium` for tighter layouts.
- Don't set `selectedMonth`, `selectedYear`, or `selectedTimeFrame` unless you are fully controlling filter state externally.
- Keep series counts within the palette size, or supply an explicit `colors` array so each series stays visually distinct.
