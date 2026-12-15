# Date Range Picker Component - Consumer Guide

A composite range selector that wraps `ntv-date-picker` into a single start-and-end control. It owns its own
start/end state internally and emits the complete range as `{ start, end }` once both dates are set.

## Install and Import

```typescript
import { DateRangePicker } from '@ntv360/component-pantry';

@Component({
  selector: 'app-example',
  imports: [DateRangePicker],
  template: `
    <ntv-date-range-picker
      (dates)="onDatesSelected($event)"
      (cleared)="onCleared()"
    />
  `,
})
export class ExampleComponent {
  selectedRange = signal<{ start: Date; end: Date } | null>(null);

  onDatesSelected(range: { start: Date; end: Date }) {
    this.selectedRange.set(range);
  }

  onCleared() {
    this.selectedRange.set(null);
  }
}
```

## Basic Usage

```html
<ntv-date-range-picker
  (dates)="onDatesSelected($event)"
  (cleared)="onCleared()"
/>
```

## With Variant and Trigger Controls

```html
<ntv-date-range-picker
  variant="double"
  triggerVariant="legend"
  [canSelectPrevDates]="false"
  (dates)="onDatesSelected($event)"
  (cleared)="onCleared()"
/>
```

```typescript
export class MyComponent {
  selectedRange = signal<{ start: Date; end: Date } | null>(null);

  onDatesSelected(range: { start: Date; end: Date }) {
    this.selectedRange.set(range);
    console.log('Start:', range.start, 'End:', range.end);
  }

  onCleared() {
    this.selectedRange.set(null);
  }
}
```

## Inputs

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `variant` | `'single' \| 'double'` | `'double'` | Calendar layout: one picker that handles both dates, or two side-by-side pickers |
| `triggerVariant` | `'regular' \| 'legend'` | `'legend'` | Trigger input style. **Only applies to `variant="double"`** — the single variant always uses the `date-range-single` trigger |
| `canSelectPrevDates` | `boolean` | `true` | Allow selecting past dates. Forwarded to both underlying pickers |

> There are no inputs for a pre-selected range. The component holds start/end internally, so a range cannot be
> seeded from the template — see [Programmatic Access](#programmatic-access) if you need to set or reset it in code.

## Outputs

| Output | Type | Description |
|--------|------|-------------|
| `dates` | `{ start: Date; end: Date }` | Emits whenever a complete start+end range exists |
| `cleared` | `void` | Emits when the user clears a date (keeps consumer state in sync) |

## Variants

### Double (default)

Two pickers separated by an `→` glyph — one for start, one for end. Each field shows a clear (×) button overlaid on
its trigger, but only while that field has a value.

```html
<ntv-date-range-picker variant="double" />
```

**Selection rules**

- Start and end are picked independently; the order does not matter.
- In the **end** picker, every date on or before the selected start is disabled — the end must be strictly after the start.
- In the **start** picker, every date after the selected end is disabled. The end date itself stays clickable; picking
  it as the start clears the end so the user must re-pick.
- Picking a new start while a still-valid end exists (new start is before it) keeps the end and re-emits `dates`.

### Single

One picker that handles both dates from a single trigger, showing **Start Date** and **End Date** spans that can be
clicked to choose which field is being edited.

```html
<ntv-date-range-picker variant="single" />
```

**Selection rules**

- The calendar opens into start or end mode depending on current state; clicking either span switches the active
  field, even while the calendar is open.
- While editing the start, dates after the current end are disabled; while editing the end, dates before the current
  start are disabled — an invalid range can never be clicked.
- Picking an end that lands before the start clears the start and returns to start mode.
- The popover closes automatically the first time a range is completed, and stays open when re-editing a range that
  already had both values.

Full trigger, hover, and drill-down behavior for this variant lives in the
[Date Picker consumer guide](../date-picker/date-picker-usage-example.md).

## When `dates` Fires

`dates` only ever emits with both values present — there is no partial emission.

| Action | `dates` | `cleared` |
|--------|---------|-----------|
| First date picked, other still empty | — | — |
| Second date picked (range complete) | ✅ | — |
| New start picked, existing end still valid | ✅ | — |
| New start equal to the existing end (end auto-cleared) | — | — |
| Re-editing one side of a complete range | ✅ | — |
| Clear (×) on either field, or single-variant clear | — | ✅ |

Note the fourth row: the end date is dropped silently, so a consumer holding the previously emitted range keeps a
value the picker no longer shows. Treat any `dates`/`cleared` pair as the only source of truth.

## Clearing

Always bind `(cleared)` and reset your state there. `cleared` carries no payload, and in the double variant clearing
one field leaves the *other* field's value in place inside the component — reset both sides in your handler so the
consumer and picker cannot drift apart.

```html
<ntv-date-range-picker
  (dates)="range.set($event)"
  (cleared)="range.set(null)"
/>
```

## Examples

### Restrict to Future Dates Only

```html
<ntv-date-range-picker
  [canSelectPrevDates]="false"
  (dates)="onDatesSelected($event)"
/>
```

### Booking Form

```typescript
export class BookingComponent {
  checkIn = signal<Date | null>(null);
  checkOut = signal<Date | null>(null);

  onDatesSelected(range: { start: Date; end: Date }) {
    this.checkIn.set(range.start);
    this.checkOut.set(range.end);
  }

  onCleared() {
    this.checkIn.set(null);
    this.checkOut.set(null);
  }
}
```

```html
<ntv-date-range-picker
  variant="double"
  triggerVariant="regular"
  (dates)="onDatesSelected($event)"
  (cleared)="onCleared()"
/>

@if (checkIn() && checkOut()) {
  <p>Check-in: {{ checkIn() | date }} — Check-out: {{ checkOut() | date }}</p>
}
```

### Compact Single-Trigger Filter

```html
<ntv-date-range-picker
  variant="single"
  [canSelectPrevDates]="true"
  (dates)="applyDateFilter($event)"
  (cleared)="clearDateFilter()"
/>
```

## Programmatic Access

The internal state and clear handlers are public, so a view reference can read or reset the range when the template
alone is not enough.

```typescript
export class ReportsComponent {
  private rangePicker = viewChild.required(DateRangePicker);

  resetRange() {
    this.rangePicker().clearStartDate();
    this.rangePicker().clearEndDate();
  }

  currentStart() {
    return this.rangePicker().startDate();
  }
}
```

| Member | Type | Description |
|--------|------|-------------|
| `startDate` | `WritableSignal<Date \| null>` | Currently selected start date |
| `endDate` | `WritableSignal<Date \| null>` | Currently selected end date |
| `clearStartDate()` | `void` | Clears the start date (double variant) and emits `cleared` |
| `clearEndDate()` | `void` | Clears the end date (double variant) and emits `cleared` |
| `onClearSinglePicker()` | `void` | Clears both dates (single variant) and emits `cleared` |
