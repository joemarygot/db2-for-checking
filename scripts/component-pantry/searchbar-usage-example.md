# Searchbar Component Usage Examples

The Searchbar component combines an input field (built on the `ntv-input` component) with a search button and optional autocomplete suggestions. Results are supplied through the `data` input and filtered client-side, or you can disable filtering and handle search via API.

## Basic Usage

```html
<ntv-searchbar
  placeholder="Search locations..."
  [minCharacters]="2"
  [data]="locationData"
  (buttonClick)="onSearch()"
  (selectedValue)="onSelect($event)">
</ntv-searchbar>
```

```typescript
interface Location {
  id: string;
  title: string;
  description: string;
}

export class MyComponent {
  locationData: Location[] = [
    { id: '1', title: 'London', description: 'United Kingdom' },
    { id: '2', title: 'Tokyo', description: 'Japan' },
    { id: '3', title: 'Paris', description: 'France' },
  ];

  onSearch(): void {
    // Fired when the search button is clicked (or Enter pressed)
    console.log('Search triggered');
  }

  onSelect(location: Location): void {
    // Fired when a result is selected from the dropdown
    console.log('Selected:', location);
  }
}
```

## Two-Way Search Value

The input value is exposed through the `searchValue` input (aliased) and can be bound:

```html
<ntv-searchbar
  [searchValue]="query"
  [data]="locationData"
  (selectedValue)="onSelect($event)">
</ntv-searchbar>
```

## Configuration Options

### Sizes

```html
<ntv-searchbar size="xs" placeholder="Search..."></ntv-searchbar>
<ntv-searchbar size="sm" placeholder="Search..."></ntv-searchbar>
<ntv-searchbar size="md" placeholder="Search..."></ntv-searchbar>
<ntv-searchbar size="lg" placeholder="Search..."></ntv-searchbar>
<ntv-searchbar size="xl" placeholder="Search..."></ntv-searchbar>
```

### Visual Variants

Variants are inherited from the `ntv-input` component.

```html
<ntv-searchbar variant="default" placeholder="Default style"></ntv-searchbar>
<ntv-searchbar variant="primary" placeholder="Primary style"></ntv-searchbar>
<ntv-searchbar variant="success" placeholder="Success style"></ntv-searchbar>
<ntv-searchbar variant="danger" placeholder="Danger style"></ntv-searchbar>
```

### Border Radius

```html
<ntv-searchbar borderRadius="none" placeholder="Square"></ntv-searchbar>
<ntv-searchbar borderRadius="md" placeholder="Medium (default)"></ntv-searchbar>
<ntv-searchbar borderRadius="lg" placeholder="Large"></ntv-searchbar>
<ntv-searchbar borderRadius="full" placeholder="Fully rounded"></ntv-searchbar>
```

### Minimum Character Requirements

The search button stays disabled until the minimum character count is met. Set `showMinCharacters` to append a `(min N characters)` hint to the placeholder.

```html
<!-- Require at least 1 character -->
<ntv-searchbar [minCharacters]="1" placeholder="Search..."></ntv-searchbar>

<!-- Require at least 3 characters (default) -->
<ntv-searchbar [minCharacters]="3" placeholder="Search..."></ntv-searchbar>

<!-- Show the requirement hint in the placeholder -->
<ntv-searchbar
  [minCharacters]="3"
  [showMinCharacters]="true"
  placeholder="Search...">
</ntv-searchbar>
```

### Label

```html
<ntv-searchbar
  label="Find a location"
  [showLabel]="true"
  placeholder="Search...">
</ntv-searchbar>
```

### Search Icon Position

```html
<!-- Icon on the left (default) -->
<ntv-searchbar searchIconPosition="left" placeholder="Search..."></ntv-searchbar>

<!-- Icon on the right -->
<ntv-searchbar searchIconPosition="right" placeholder="Search..."></ntv-searchbar>
```

### Hide the Outer Search Button

When the outer button is hidden, the in-input search icon becomes clickable and triggers the search.

```html
<ntv-searchbar
  [hideOuterSearchButton]="true"
  placeholder="Search...">
</ntv-searchbar>
```

### Clear Button

Shows an in-input clear (X) icon when there is text.

```html
<ntv-searchbar
  [showClearButton]="true"
  placeholder="Search...">
</ntv-searchbar>
```

### Custom Button Color

```html
<ntv-searchbar
  buttonBgColor="#8DCB2C"
  placeholder="Search...">
</ntv-searchbar>
```

### Custom Input Colors

```html
<ntv-searchbar
  inputBorderColor="#cbd5e1"
  inputHoverBorderColor="#94a3b8"
  inputFocusBorderColor="#8DCB2C"
  inputTextColor="#1e293b"
  inputPlaceholderColor="#94a3b8"
  placeholder="Search...">
</ntv-searchbar>
```

### Disabled State

```html
<ntv-searchbar
  [disabled]="true"
  placeholder="Search is disabled...">
</ntv-searchbar>
```

### Loading State

The loading spinner shows in the results dropdown while `isLoading` is true. Loading state is controlled by the parent.

```html
<ntv-searchbar
  [isLoading]="isLoading"
  [data]="results"
  placeholder="Search...">
</ntv-searchbar>
```

## Advanced Usage

### Autocomplete

With `enableAutoComplete`, the results dropdown opens automatically as the user types (once the minimum character count is met), rather than only after clicking the search button.

```html
<ntv-searchbar
  placeholder="Search cities or landmarks..."
  [minCharacters]="2"
  [enableAutoComplete]="true"
  [showClearButton]="true"
  [data]="locationData"
  (selectedValue)="onSelect($event)">
</ntv-searchbar>
```

### API Search (Skip Client-Side Filtering)

When results come from an API, set `skipFiltering` so the component renders `data` as-is instead of filtering it locally. Toggle `isLoading` and `showNoResults` to reflect request state.

```html
<ntv-searchbar
  placeholder="Search users..."
  [minCharacters]="2"
  [skipFiltering]="true"
  [isLoading]="isLoading"
  [showNoResults]="true"
  [data]="searchResults"
  (buttonClick)="performSearch()"
  (selectedValue)="onSelect($event)">
</ntv-searchbar>
```

```typescript
export class SearchComponent {
  searchResults: Location[] = [];
  isLoading = false;

  performSearch(): void {
    this.isLoading = true;
    this.searchService.search(this.query).subscribe({
      next: (results) => {
        this.searchResults = results;
        this.isLoading = false;
      },
      error: () => {
        this.searchResults = [];
        this.isLoading = false;
      },
    });
  }

  onSelect(location: Location): void {
    console.log('Selected:', location);
  }
}
```

## Component API

### Inputs

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `label` | `string` | `''` | Label for the search input |
| `showLabel` | `boolean` | `true` | Whether to show the label |
| `placeholder` | `string` | `'Search...'` | Placeholder text for the search input |
| `minCharacters` | `number` | `3` | Minimum characters required to enable the search button |
| `minCharactersPlaceholder` | `string` | `''` | Custom min-characters placeholder text |
| `showMinCharacters` | `boolean` | `false` | Append `(min N characters)` hint to the placeholder |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl'` | `'md'` | Size of the search input and button |
| `variant` | `SearchbarVariant` | `'default'` | Visual variant (inherited from input component) |
| `borderRadius` | `'none' \| 'sm' \| 'md' \| 'lg' \| 'xl' \| 'full'` | `'md'` | Border radius of the searchbar components |
| `searchIconPosition` | `string` | `'left'` | Position of the search icon (`'left'` or `'right'`) |
| `hideOuterSearchButton` | `boolean` | `false` | Hide the outer search button (in-input icon becomes clickable) |
| `showClearButton` | `boolean` | `false` | Show the in-input clear (X) button |
| `enableAutoComplete` | `boolean` | `false` | Open results automatically as the user types |
| `buttonBgColor` | `string` | `'#8DCB2C'` | Background color of the search button |
| `inputBorderColor` | `string \| null` | `null` | Input border color |
| `inputHoverBorderColor` | `string \| null` | `null` | Input border color on hover |
| `inputFocusBorderColor` | `string \| null` | `null` | Input border color on focus |
| `inputTextColor` | `string \| null` | `null` | Input text color |
| `inputPlaceholderColor` | `string \| null` | `null` | Input placeholder text color |
| `disabled` | `boolean` | `false` | Whether the searchbar is disabled |
| `isLoading` | `boolean` | `false` | Loading state (shows spinner in the dropdown) |
| `skipFiltering` | `boolean` | `false` | Skip client-side filtering (use when data comes from API) |
| `showNoResults` | `boolean` | `false` | Show a "No results found" message when search returns no matches |
| `data` | `Location[]` | `[]` | Data source for search results |
| `searchValue` | `string` | `''` | Search input value (aliased input, supports binding) |
| `leftIconTemplate` | `TemplateRef<void> \| null` | `null` | Template for a custom left-side icon |
| `rightIconTemplate` | `TemplateRef<void> \| null` | `null` | Template for a custom right-side icon |

### Outputs

| Event | Type | Description |
|-------|------|-------------|
| `selectedValue` | `Location` | Emitted when a result is selected from the dropdown |
| `buttonClick` | `void` | Emitted when the search button is clicked (or Enter pressed) |

### Location Type

```typescript
interface Location {
  id: string;
  title: string;
  description: string;
}
```

## Features

- **Built on `ntv-input`**: Inherits input styling, variants, and accessibility
- **Minimum character validation**: Search button disabled until the threshold is met
- **Keyboard support**: Enter to search, Escape to dismiss results
- **Autocomplete**: Optional dropdown that opens as the user types
- **Client-side or API search**: Filter `data` locally or set `skipFiltering` for API results
- **Loading state**: Spinner shown in the dropdown while `isLoading`
- **No-results message**: Optional "No results found" feedback
- **Clear button**: Optional in-input reset
- **Flexible search icon**: Left or right placement; clickable when the outer button is hidden
- **Customizable styling**: Size, variant, border radius, button color, and input colors
- **Responsive design**: Stacks vertically on mobile devices

## Styling

The component uses Tailwind CSS classes and can be customized through the color inputs above or by overriding the component styles.

```css
/* Custom search results styling */
.search-results {
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.1);
}

.search-result-item:hover {
  background-color: #f0f9ff;
}
```
