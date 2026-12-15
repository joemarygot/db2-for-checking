# Toast Component - Consumer Guide

## Basic Usage

```html
<ntv-toast
  variant="success"
  message="Changes saved successfully."
  (closed)="onToastClosed()"
/>
```

## DRY Config Pattern

```html
<ntv-toast [config]="toastConfig" (closed)="onClosed()" />
```

```typescript
import { ToastConfig } from '@ntv360/component-pantry';

export class MyComponent {
  toastConfig: ToastConfig = {
    variant: 'success',
    message: 'Record saved.',
    duration: 4000,
    dismissible: true,
    showProgress: true,
    position: 'top-right',
  };

  onClosed() {
    console.log('Toast dismissed');
  }
}
```

## Inputs

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `variant` | `'success' \| 'error' \| 'warning' \| 'info'` | `'info'` | Visual style and icon |
| `message` | `string` | `''` | Message text displayed in the toast |
| `duration` | `number` | `5000` | Auto-close delay in ms. `0` disables auto-close |
| `dismissible` | `boolean` | `true` | Shows a close (×) button |
| `showProgress` | `boolean` | `true` | Shows a progress bar that fills left-to-right until auto-close |
| `position` | `ToastPosition` | `'top-right'` | Screen position of the toast |
| `customBackgroundColor` | `string` | `''` | Overrides the variant background color |
| `customTextColor` | `string` | `''` | Overrides the variant text color |
| `customIconColor` | `string` | `''` | Overrides the variant icon color |
| `customProgressColor` | `string` | `''` | Overrides the progress bar color |
| `config` | `Partial<ToastConfig>` | `{}` | DRY config object |

### Position Values

`'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'`

## Outputs

| Output | Type | Description |
|--------|------|-------------|
| `closed` | `void` | Emits when the toast is dismissed or expires |

## Examples

### All Variants

```html
<ntv-toast variant="success" message="File uploaded." />
<ntv-toast variant="error" message="Something went wrong." />
<ntv-toast variant="warning" message="Session expiring soon." />
<ntv-toast variant="info" message="New update available." />
```

### Persistent Toast (No Auto-Close)

```html
<ntv-toast
  variant="warning"
  message="Please review before proceeding."
  [duration]="0"
  [dismissible]="true"
/>
```

### Custom Colors

```html
<ntv-toast
  variant="info"
  message="Custom branded notification."
  customBackgroundColor="#1e1b4b"
  customTextColor="#e0e7ff"
  customProgressColor="#6366f1"
/>
```

### Conditional Display

```typescript
export class MyComponent {
  showToast = signal(false);

  save() {
    // ... save logic
    this.showToast.set(true);
  }
}
```

```html
@if (showToast()) {
  <ntv-toast
    variant="success"
    message="Saved!"
    (closed)="showToast.set(false)"
  />
}
```
