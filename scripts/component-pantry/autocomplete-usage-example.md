# Autocomplete Component - Usage Examples

A configurable autocomplete supporting single/multiple selection, checkbox mode, grouped options, custom filtering, keyboard navigation, loading states, per-option delete, custom theming, and reactive-forms integration (`ControlValueAccessor`).

> Sibling docs: [autocomplete-custom-colors-example.md](autocomplete-custom-colors-example.md) and [autocomplete-checkbox-colors-example.md](autocomplete-checkbox-colors-example.md) cover color theming in depth.

## DRY Usage with Config Object

Bundle the behavioral options into a single `config` object instead of many template attributes.

### Verbose

```html
<ntv-autocomplete
    [options]="countries"
    [config]="{
        placeholder: 'Search countries...',
        searchable: true,
        clearable: true,
        multiple: false,
        maxSelections: 1,
        minSearchLength: 2,
        debounceTime: 300,
        noResultsText: 'No countries found',
        loadingText: 'Loading countries...',
        maxDisplayItems: 10
    }"
    size="lg"
    variant="primary"
    [loading]="isLoading"
    label="Select Country"
    info="Choose your country of residence"
    error="Country selection is required"
    (selectionChange)="onCountrySelect($event)"
    (searchChange)="onSearch($event)"
    (dropdownToggle)="onDropdownToggle($event)">
</ntv-autocomplete>
```

### Clean

```html
<ntv-autocomplete
    [options]="countries"
    [config]="countryAutocompleteConfig"
    (selectionChange)="onCountrySelect($event)">
</ntv-autocomplete>
```

## Component Setup

```typescript
import {
    Autocomplete,
    AutocompleteConfig,
    AutocompleteOption,
    AutocompleteValue,
    AutocompleteChangeEvent,
} from '@ntv360/component-pantry';

@Component({
    imports: [Autocomplete],
    // ...
})
export class MyComponent {
    countryAutocompleteConfig: AutocompleteConfig = {
        placeholder: 'Search countries...',
        searchable: true,
        clearable: true,
        multiple: false,
        maxSelections: 1,
        minSearchLength: 2,
        debounceTime: 300,
        noResultsText: 'No countries found',
        loadingText: 'Loading countries...',
        maxDisplayItems: 10,
    };

    countries: AutocompleteOption[] = [
        { value: 'us', label: 'United States' },
        { value: 'ca', label: 'Canada' },
        { value: 'uk', label: 'United Kingdom' },
    ];

    isLoading = false;

    onCountrySelect(event: AutocompleteChangeEvent) {
        // event.value  -> selected value(s)
        // event.option -> selected option(s) or null
        console.log('Selected:', event.value, event.option);
    }
}
```

## Inputs

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `options` | `AutocompleteData` (`AutocompleteOption[] \| AutocompleteGroup[]`) | `[]` | Flat or grouped options |
| `value` | `AutocompleteValue` (`AutocompleteOptionValue \| AutocompleteOptionValue[]`) | `undefined` | Directly sets the selected value(s) — no `ngModel`/`formControl` needed. Single mode: a value. Multiple mode: an array of values. Matches `options` by value, falling back to label. |
| `config` | `Partial<AutocompleteConfig>` | `{}` | DRY config object (merged with defaults) |
| `customFilter` | `AutocompleteFilterFn \| null` | `null` | Custom filter `(option, term) => boolean` |
| `customDropdownPlacement` | `'below' \| 'above' \| null` | `null` | Force panel placement (auto when `null`) |
| `loading` | `boolean` | `false` | Loading state (shows `loadingText`) |
| `disabled` | `boolean` | `false` | Disables the autocomplete |
| `deletable` | `boolean` | `false` | Enable per-option delete action (emits `deleteOption`) |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl'` | `'md'` | Size variant |
| `variant` | `string` | `'default'` | Visual variant or custom hex color |
| `label` | `string \| null` | `null` | Label above the field |
| `showLabel` | `boolean` | `true` | Whether to show the label |
| `error` | `string \| null` | `null` | Error message text |
| `info` | `string \| null` | `null` | Helper text below the field |
| `id` | `string` | `''` | Element id |
| `maxDisplayChips` | `number` | `5` | Chips shown before overflow indicator (multiple mode) |
| `chipColor` | `string` | `'primary'` | Chip color scheme (`primary`, `success`, `warning`, `error`, `purple`, `pink`, `indigo`, `gray`) |
| `customChipColors` | `{ bg?, text?, border?, bgHover? }` | `{}` | Custom chip colors |
| `optionColors` | `{ hover?, selected?, hoverText?, selectedText? }` | `{}` | Custom dropdown option colors |
| `checkboxColors` | `{ border?, borderChecked?, background?, backgroundChecked?, checkmark?, hover? }` | `{}` | Custom checkbox colors (checkbox mode) |
| `mainHoverColor` | `string` | `''` | Main hover color CSS variable |
| `hoverBgColor` | `string` | `''` | Hover background color CSS variable |

## Outputs

| Output | Payload | Description |
|--------|---------|-------------|
| `selectionChange` | `AutocompleteChangeEvent` | Emits on selection change |
| `searchChange` | `string` | Emits debounced search term (also `''` on clear) |
| `dropdownToggle` | `boolean` | Emits `true` on open, `false` on close |
| `deleteOption` | `AutocompleteOption` | Emits when a per-option delete is requested |

## Types

```typescript
interface AutocompleteOption {
    value: unknown;          // Unique identifier
    label: string;           // Display text
    disabled?: boolean;      // Disables the option
    group?: string;          // Group key (when flattened from groups)
    selected?: boolean;      // Pre-selected on init (used in checkbox/multiple)
    status?: string;         // 'new'/'draft' => deletable by default
    deletable?: boolean;     // Explicit per-option delete override
}

// A single option's value type
type AutocompleteOptionValue = AutocompleteOption['value'];

// Type accepted by the `value` input: a single value (single-select)
// or an array of values (multiple-select)
type AutocompleteValue = AutocompleteOptionValue | AutocompleteOptionValue[];

interface AutocompleteGroup {
    label: string;
    options: AutocompleteOption[];
}

type AutocompleteData = AutocompleteOption[] | AutocompleteGroup[];

type AutocompleteFilterFn = (option: AutocompleteOption, searchTerm: string) => boolean;

interface AutocompleteChangeEvent {
    value: unknown;          // value (single) or value[] (multiple)
    option: AutocompleteOption | AutocompleteOption[] | null;
}

interface AutocompleteConfig {
    placeholder?: string;      // default: 'Search...'
    searchable?: boolean;      // default: true
    clearable?: boolean;       // default: true
    multiple?: boolean;        // default: false
    checkbox?: boolean;        // checkbox multi-select mode
    maxSelections?: number;    // max selections in multiple mode
    minSearchLength?: number;  // default: 0
    debounceTime?: number;     // default: 300 (ms)
    noResultsText?: string;    // default: 'No results found'
    loadingText?: string;      // default: 'Loading...'
    maxDisplayItems?: number;  // default: 10
    optionColors?: { hover?: string; selected?: string; hoverText?: string; selectedText?: string };
    checkboxColors?: {
        border?: string; borderChecked?: string; background?: string;
        backgroundChecked?: string; checkmark?: string; hover?: string;
    };
}
```

## Basic Usage

```html
<!-- Simple -->
<ntv-autocomplete [options]="options"></ntv-autocomplete>

<!-- With config -->
<ntv-autocomplete
    [options]="countries"
    [config]="{ placeholder: 'Search...', searchable: true }"
    label="Country"
    (selectionChange)="onSelect($event)">
</ntv-autocomplete>
```

## Multiple Selection (Chips)

```html
<ntv-autocomplete
    [options]="technologies"
    [config]="{
        placeholder: 'Select technologies...',
        multiple: true,
        maxSelections: 5,
        searchable: true,
        clearable: true
    }"
    label="Technologies"
    info="Select up to 5 technologies"
    [maxDisplayChips]="3"
    chipColor="success"
    (selectionChange)="onTechSelect($event)">
</ntv-autocomplete>
```

## Checkbox Multi-Select

Set `multiple` and `checkbox` for a checkbox-style dropdown. Pre-select options with `selected: true`.

```html
<ntv-autocomplete
    [options]="permissions"
    [config]="{ multiple: true, checkbox: true, searchable: true }"
    label="Permissions"
    (selectionChange)="onPermsChange($event)">
</ntv-autocomplete>
```

```typescript
permissions: AutocompleteOption[] = [
    { value: 'read', label: 'Read', selected: true },
    { value: 'write', label: 'Write' },
    { value: 'delete', label: 'Delete' },
];
```

## Deletable Options

Enable `deletable` to show a delete affordance per option. Options with `status: 'new' | 'draft'`, or an explicit `deletable: true`, are deletable. The component does not remove the option itself — handle removal in `deleteOption`.

```html
<ntv-autocomplete
    [options]="tags"
    [deletable]="true"
    [config]="{ searchable: true }"
    (deleteOption)="onDeleteTag($event)">
</ntv-autocomplete>
```

```typescript
tags: AutocompleteOption[] = [
    { value: 'urgent', label: 'Urgent' },
    { value: 'custom', label: 'My Custom Tag', status: 'new' },
];

onDeleteTag(option: AutocompleteOption) {
    this.tags = this.tags.filter((t) => t.value !== option.value);
}
```

## Grouped Options

```typescript
const groupedOptions: AutocompleteGroup[] = [
    {
        label: 'Frontend',
        options: [
            { value: 'angular', label: 'Angular', group: 'Frontend' },
            { value: 'react', label: 'React', group: 'Frontend' },
        ],
    },
    {
        label: 'Backend',
        options: [
            { value: 'nodejs', label: 'Node.js', group: 'Backend' },
            { value: 'python', label: 'Python', group: 'Backend' },
        ],
    },
];
```

## Pre-filled Value (no forms)

For cases where `ngModel`/`formControl` would be overkill, bind `[value]` directly. It matches against `options` by value (falling back to label) and auto-fills the input/chips as soon as a match is found — no `FormsModule`/`ReactiveFormsModule` import required.

The `[value]` input is typed as `AutocompleteValue` (`AutocompleteOptionValue | AutocompleteOptionValue[]`) — a single value in single mode, or an array in multiple mode.

```html
<!-- Single mode -->
<ntv-autocomplete [options]="assignees" [value]="'carla'" />

<!-- Multiple mode -->
<ntv-autocomplete [options]="assignees" [config]="{ multiple: true }" [value]="['carla', 'david']" />
```

Updating the bound signal/property re-syncs the selection:

```typescript
readonly selectedAssignee = signal<AutocompleteValue>('carla');
```

```html
<ntv-autocomplete [options]="assignees" [value]="selectedAssignee()" />
```

> `value` and `ngModel`/`formControl` both write to the same internal selection state — use one or the other per instance, not both.

## Reactive Forms

The component implements `ControlValueAccessor`, so it works with `formControlName` / `ngModel`. Single mode binds a value; multiple mode binds an array.

```typescript
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';

@Component({
    selector: 'app-form-example',
    imports: [ReactiveFormsModule, Autocomplete],
    template: `
        <form [formGroup]="form">
            <ntv-autocomplete
                formControlName="country"
                [options]="countries"
                [config]="{ placeholder: 'Select country...' }"
                label="Country">
            </ntv-autocomplete>

            <ntv-autocomplete
                formControlName="skills"
                [options]="skills"
                [config]="{ multiple: true, maxSelections: 10 }"
                label="Skills">
            </ntv-autocomplete>
        </form>
    `,
})
export class FormExampleComponent {
    form = new FormGroup({
        country: new FormControl(''),
        skills: new FormControl<string[]>([]),
    });

    countries: AutocompleteOption[] = [
        { value: 'us', label: 'United States' },
        { value: 'ca', label: 'Canada' },
    ];

    skills: AutocompleteOption[] = [
        { value: 'js', label: 'JavaScript' },
        { value: 'ts', label: 'TypeScript' },
        { value: 'angular', label: 'Angular' },
    ];
}
```

## Custom Filter

```html
<ntv-autocomplete
    [options]="options"
    [customFilter]="customFilterFn"
    [config]="{ searchable: true }"
    label="Custom Search">
</ntv-autocomplete>
```

```typescript
// Match the beginning of the label only
customFilterFn = (option: AutocompleteOption, searchTerm: string) =>
    option.label.toLowerCase().startsWith(searchTerm.toLowerCase());
```

## Loading State

```html
<ntv-autocomplete
    [options]="dynamicOptions"
    [loading]="isLoading"
    [config]="{ placeholder: 'Search...', loadingText: 'Fetching results...' }"
    label="Dynamic Options"
    (searchChange)="onSearch($event)">
</ntv-autocomplete>
```

```typescript
onSearch(searchTerm: string) {
    this.isLoading = true;
    this.apiService.search(searchTerm).subscribe((results) => {
        this.dynamicOptions = results;
        this.isLoading = false;
    });
}
```

## Forcing Dropdown Placement

```html
<!-- Always open upward -->
<ntv-autocomplete [options]="options" customDropdownPlacement="above"></ntv-autocomplete>
```

## Sizes & Variants

```html
<!-- Sizes -->
<ntv-autocomplete size="xs" [options]="options"></ntv-autocomplete>
<ntv-autocomplete size="sm" [options]="options"></ntv-autocomplete>
<ntv-autocomplete size="md" [options]="options"></ntv-autocomplete>
<ntv-autocomplete size="lg" [options]="options"></ntv-autocomplete>
<ntv-autocomplete size="xl" [options]="options"></ntv-autocomplete>

<!-- Variants (or a custom hex color) -->
<ntv-autocomplete variant="default" [options]="options"></ntv-autocomplete>
<ntv-autocomplete variant="primary" [options]="options"></ntv-autocomplete>
<ntv-autocomplete variant="success" [options]="options"></ntv-autocomplete>
<ntv-autocomplete variant="danger" [options]="options"></ntv-autocomplete>
<ntv-autocomplete variant="#6366f1" [options]="options"></ntv-autocomplete>
```

## Custom Colors

```html
<ntv-autocomplete
    [options]="options"
    [config]="{ multiple: true }"
    chipColor="purple"
    [customChipColors]="{ bg: '#ede9fe', text: '#6d28d9', border: '#c4b5fd' }"
    [optionColors]="{ hover: '#f5f3ff', selected: '#ede9fe', selectedText: '#6d28d9' }">
</ntv-autocomplete>
```

See [autocomplete-custom-colors-example.md](autocomplete-custom-colors-example.md) and [autocomplete-checkbox-colors-example.md](autocomplete-checkbox-colors-example.md) for full color theming.

## Public Methods

Available via `@ViewChild(Autocomplete)`:

| Method | Description |
|--------|-------------|
| `toggleDropdown(event?)` | Toggle the panel open/closed |
| `closeDropdown(event?)` | Close the panel |
| `focusInput(event?)` | Focus the active input field |
| `onClear(event?)` | Clear all selected options |
| `toggleShowAllChips()` | Expand/collapse overflow chips |
| `isOptionSelected(option)` | Whether an option is selected |

## Events

```html
<ntv-autocomplete
    [options]="options"
    (selectionChange)="onSelectionChange($event)"
    (searchChange)="onSearchChange($event)"
    (dropdownToggle)="onDropdownToggle($event)"
    (deleteOption)="onDeleteOption($event)">
</ntv-autocomplete>
```

```typescript
onSelectionChange(event: AutocompleteChangeEvent) {}
onSearchChange(term: string) {}
onDropdownToggle(isOpen: boolean) {}
onDeleteOption(option: AutocompleteOption) {}
```

## Keyboard Navigation

- **Arrow Down / Up** — Navigate options
- **Enter** — Select highlighted option
- **Escape** — Close dropdown
- **Backspace** (multiple, empty input) — Remove last chip
- **Tab** — Move to next form element

## Accessibility

- ARIA roles and labels
- Full keyboard navigation
- Screen reader support
- Focus management
