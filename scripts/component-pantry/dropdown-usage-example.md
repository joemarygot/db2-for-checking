# Dropdown Component - Consumer Guide

## Basic Usage

```html
<ntv-dropdown
  [options]="options"
  placeholder="Select an option"
  (selectionChange)="onSelected($event)"
/>
```

## DRY Config Pattern

### Before (verbose)

```html
<ntv-dropdown
  [options]="timezoneOptions"
  placeholder="Timezone"
  size="md"
  variant="default"
  [fullWidth]="true"
  [showCheckmark]="true"
  [closeOnSelect]="true"
  (selectionChange)="onTimezoneSelected($event)"
/>
```

### After (clean)

```html
<ntv-dropdown [config]="dropdownConfig" (selectionChange)="onTimezoneSelected($event)" />
```

```typescript
import { DropdownConfig, DropdownOption } from '@ntv360/component-pantry';

export class MyComponent {
  timezoneOptions: DropdownOption[] = [
    { label: 'Pacific (UTC-8)', value: 'US/Pacific' },
    { label: 'Mountain (UTC-7)', value: 'US/Mountain' },
    { label: 'Central (UTC-6)', value: 'US/Central' },
    { label: 'Eastern (UTC-5)', value: 'US/Eastern' },
    { label: 'Manila (UTC+8)', value: 'Asia/Manila' },
  ];

  dropdownConfig: DropdownConfig = {
    options: this.timezoneOptions,
    placeholder: 'Timezone',
    size: 'md',
    variant: 'default',
    fullWidth: true,
    showCheckmark: true,
    closeOnSelect: true,
  };

  onTimezoneSelected(option: DropdownOption | null) {
    console.log('Selected:', option?.value);
  }
}
```

## Inputs

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `options` | `DropdownOption[]` | `[]` | Array of selectable options |
| `label` | `string \| null` | `null` | Label displayed above the dropdown |
| `placeholder` | `string` | `'Select an option'` | Placeholder when no value selected |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl'` | `'md'` | Height variant (28/32/40/48/56px) |
| `variant` | `'default' \| 'ghost' \| 'soft' \| string` | `'default'` | Visual style (or a custom hex color) |
| `disabled` | `boolean` | `false` | Disables the dropdown |
| `fullWidth` | `boolean` | `true` | Stretches trigger to full container width |
| `minWidth` | `string` | `'200px'` | Minimum width of the host element |
| `maxWidth` | `string` | `'320px'` | Maximum width of the host element |
| `showCheckmark` | `boolean` | `true` | Shows checkmark on selected option |
| `closeOnSelect` | `boolean` | `true` | Closes panel on selection |
| `borderRadius` | `string` | `'md'` | Border radius of the trigger |
| `defaultOpen` | `boolean` | `false` | Opens panel on mount |
| `value` | `string \| number \| null` | `null` | Pre-selected value (matches `option.value`) |
| `zIndex` | `number` | `50` | Panel z-index |
| `hoverColor` | `string` | `''` | Trigger hover border/text color |
| `hoverBgColor` | `string` | `''` | Trigger hover background color |
| `config` | `Partial<DropdownConfig>` | — | DRY config object (merged with individual inputs) |

## Outputs

| Output | Payload | Description |
|--------|---------|-------------|
| `selectionChange` | `DropdownOption \| null` | Emits the full selected option (or `null` on clear) |
| `valueChange` | `string \| number \| null` | Emits only the `value` field of the selected option |
| `openChange` | `boolean` | Emits `true` when panel opens, `false` when it closes |

## Public Methods

Available via a template reference (`#dd="ntvDropdown"`) or `@ViewChild(Dropdown)`:

| Method | Description |
|--------|-------------|
| `open()` | Opens the panel |
| `close()` | Closes the panel |
| `toggleOpen()` | Toggles the panel open/closed |
| `clearSelection()` | Clears the current selection and emits `null` |
| `isSelected(option)` | Returns `true` if the given option is selected |

```typescript
@ViewChild(Dropdown) dropdown!: Dropdown;

resetFilter(): void {
  this.dropdown.clearSelection();
}
```

## DropdownOption Shape

```typescript
interface DropdownOption {
  label: string;           // Display text
  value: string | number;  // Unique identifier
  description?: string;    // Secondary text below label
  icon?: string;           // SVG string
  disabled?: boolean;      // Disables individual option
  badge?: string;          // Badge text
  badgeColor?: string;     // Badge background color (hex)
}
```

## Examples

### Custom Width

`minWidth` and `maxWidth` are CSS strings applied directly to the host element. Any valid CSS length works.

```html
<!-- Fixed width range -->
<ntv-dropdown
  minWidth="200px"
  maxWidth="400px"
  [options]="options"
/>

<!-- Fluid with rem/% units -->
<ntv-dropdown
  minWidth="12rem"
  maxWidth="50%"
  [options]="options"
/>
```

Dynamic widths via signals:

```typescript
readonly minWidth = signal<string>('200px');
readonly maxWidth = signal<string>('320px');
```

```html
<ntv-dropdown
  [minWidth]="minWidth()"
  [maxWidth]="maxWidth()"
  [options]="options"
/>
```

Via config object:

```typescript
config: Partial<DropdownConfig> = {
  minWidth: '200px',
  maxWidth: '480px',
};
```

```html
<ntv-dropdown [config]="config" [options]="options" />
```

### With Icons and Badges

```typescript
options: DropdownOption[] = [
  {
    label: 'Published',
    value: 'published',
    badge: 'Live',
    badgeColor: '#22c55e',
  },
  {
    label: 'Draft',
    value: 'draft',
    description: 'Not yet visible to users',
    badge: 'Draft',
    badgeColor: '#f59e0b',
  },
];
```

### Variants

```html
<!-- Default outline -->
<ntv-dropdown [options]="options" variant="default" />

<!-- Soft filled background -->
<ntv-dropdown [options]="options" variant="soft" />

<!-- Ghost (no background) -->
<ntv-dropdown [options]="options" variant="ghost" />

<!-- Custom accent color -->
<ntv-dropdown [options]="options" variant="#6366f1" />
```

### Sizes

```html
<ntv-dropdown [options]="options" size="xs" placeholder="Extra Small" />
<ntv-dropdown [options]="options" size="sm" placeholder="Small" />
<ntv-dropdown [options]="options" size="md" placeholder="Medium" />
<ntv-dropdown [options]="options" size="lg" placeholder="Large" />
<ntv-dropdown [options]="options" size="xl" placeholder="Extra Large" />
```

### Pre-selected Value

```html
<ntv-dropdown [options]="options" [value]="currentValue" />
```

### Disabled State

```html
<ntv-dropdown [options]="options" [disabled]="true" placeholder="Read-only" />
```

### Handling Events

```typescript
onSelect(option: DropdownOption | null): void {
  if (option) console.log('Selected:', option.label, option.value);
}

onValueChange(value: string | number | null): void {
  console.log('Value:', value);
}

onOpenChange(isOpen: boolean): void {
  console.log('Panel', isOpen ? 'opened' : 'closed');
}
```

```html
<ntv-dropdown
  [options]="options"
  (selectionChange)="onSelect($event)"
  (valueChange)="onValueChange($event)"
  (openChange)="onOpenChange($event)"
/>
```
