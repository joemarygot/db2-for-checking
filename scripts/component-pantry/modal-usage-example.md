# Modal Component - Consumer Guide

`ntv-modal` is a configurable modal dialog with content projection, five variants
(`default`, `confirmation`, `success`, `error`, `loading`), flexible sizing, and
built-in Lottie animations for status/loading states.

## Basic Usage

```typescript
export class MyComponent {
  showModal = false;

  toggleModal() {
    this.showModal = !this.showModal;
  }
}
```

```html
<ntv-modal
  [isVisible]="showModal"
  (modalClose)="toggleModal()"
  variant="default"
  size="medium"
  headerTitle="Simple Modal"
>
  <p>Basic modal with default settings.</p>
</ntv-modal>
```

## DRY Config Pattern

Pass a single `ModalConfig` object instead of individual inputs.

```html
<ntv-modal [config]="modalConfig" [isVisible]="showModal" (modalClose)="onClose()">
  <!-- projected content -->
</ntv-modal>
```

```typescript
import { ModalConfig } from '@ntv360/component-pantry';

export class MyComponent {
  modalConfig: ModalConfig = {
    variant: 'default',
    size: 'large',
    position: 'center',
    backdrop: 'blur',
    headerTitle: 'User Registration',
    headerSubtitle: 'Please fill in your details',
    showHeader: true,
    showFooter: true,
    closable: true,
    closeOnBackdrop: true,
    closeOnEscape: true,
    scrollable: true,
    centered: true,
    animation: true,
    preventClose: false,
  };
}
```

> Precedence: a value in `config` wins over the matching individual input. Both fall
> back to the input default when unset.

## Inputs

### Core

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `isVisible` | `boolean` | `false` | Controls modal visibility |
| `variant` | `ModalVariant` | `'default'` | `default \| confirmation \| success \| error \| loading` |
| `size` | `ModalSizeVariant` | `'medium'` | Size preset (see below) |
| `position` | `ModalPosition` | `'center'` | `center \| top \| bottom` |
| `backdrop` | `ModalBackdrop` | `'blur'` | `blur \| dark \| none \| glass \| gradient` |
| `config` | `ModalConfig` | `undefined` | DRY config object |

### Behavior

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `closable` | `boolean` | `true` | Shows close (×) button |
| `closeOnBackdrop` | `boolean` | `true` | Backdrop click closes modal |
| `closeOnEscape` | `boolean` | `true` | Escape key closes modal |
| `preventClose` | `boolean` | `false` | Blocks all close actions (except forced cancel) |
| `fullscreen` | `boolean` | `false` | Fullscreen display |
| `scrollable` | `boolean` | `false` | Scrollable content area |
| `centered` | `boolean` | `true` | Vertical centering |
| `animation` | `boolean` | `true` | Enter/exit animations |

### Layout & Styling

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `showHeader` | `boolean` | `true` | Show header section |
| `showFooter` | `boolean` | `false` | Show footer section |
| `headerTitle` | `string` | `''` | Header title |
| `headerSubtitle` | `string` | `''` | Header subtitle |
| `customClass` | `string` | `''` | Extra CSS class on modal |
| `grayBackground` | `boolean` | `true` | Gray backdrop tint |
| `modalWidth` | `string` | `''` | Override width (highest priority) |
| `modalHeight` | `string` | `''` | Override height (highest priority) |

> Width/height precedence: `modalWidth`/`modalHeight` → `config.customSize` → `size` preset.

### Confirmation Variant

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `confirmationTitle` | `string` | `'Confirm to Delete'` | Title text |
| `confirmationMessage` | `string` | `'Are you sure you want to delete this item?'` | Body text |
| `confirmButtonText` | `string` | `'Confirm'` | Confirm button label |
| `cancelButtonText` | `string` | `'Back'` | Cancel button label |
| `confirmButtonColor` | `string` | `'#8dcb2c'` | Confirm button color |
| `cancelButtonColor` | `string` | `'#f3f4f6'` | Cancel button color |
| `isLoading` | `boolean` | `false` | Confirm button loading state |
| `loadingText` | `string` | `'Processing...'` | Text while `isLoading` |
| `customIcon` | `string` | `''` | Custom icon SVG |

### Status Variants (`success` / `error`)

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `alertTitle` | `string` | `''` | Heading (falls back to `Success!` / `Something went wrong`) |
| `alertDescription` | `string` | `''` | Message body |
| `alertButtonText` | `string` | `''` | Button label (falls back to `OK`) |

### Loading Variant

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `loadingTitle` | `string` | `'Please wait...'` | Loading heading (alias input) |
| `loadingMessage` | `string` | `'We are processing your request...'` | Loading body (alias input) |

## Outputs

| Output | Type | Description |
|--------|------|-------------|
| `modalOpen` | `void` | Emitted after open animation |
| `modalClose` | `void` | Emitted when modal closes |
| `backdropClick` | `void` | Emitted on backdrop click |
| `escapeKey` | `void` | Emitted on Escape press |
| `confirmClick` | `void` | Confirm button clicked (confirmation variant) |
| `cancelClick` | `void` | Cancel button clicked (confirmation variant) |

## Size Presets

| Size | Width | Use case |
|------|-------|----------|
| `small` | 400px | Confirmations, alerts |
| `medium` | 600px | Forms, dialogs |
| `large` | 700px | Complex forms, wizards |
| `xlarge` | 1000px | Dashboards, detailed views |
| `confirmation` | 475px | Confirmation dialogs |
| `success` | 300px | Success messages |
| `error` | 300px | Error messages |
| `loading` | 280px | Loading indicators |

All presets use `maxWidth: 90vw` (`85vw` for loading).

## Variant Examples

### Default (Content Projection)

```html
<ntv-modal
  [isVisible]="showModal"
  (modalClose)="close()"
  variant="default"
  size="large"
  headerTitle="Edit Profile"
  headerSubtitle="Update user information"
  [showFooter]="true"
>
  <form>
    <label>Name: <input name="name" /></label>
    <label>Email: <input name="email" type="email" /></label>
  </form>
</ntv-modal>
```

### Confirmation

Uses dedicated inputs/outputs — no need to project buttons. Cancel always closes
(force), even with `preventClose`.

```html
<ntv-modal
  [isVisible]="showConfirm"
  variant="confirmation"
  confirmationTitle="Delete User"
  confirmationMessage="Are you sure? This action cannot be undone."
  confirmButtonText="Delete"
  cancelButtonText="Cancel"
  [isLoading]="deleting"
  loadingText="Deleting..."
  (confirmClick)="onDelete()"
  (cancelClick)="onCancel()"
/>
```

```typescript
export class MyComponent {
  showConfirm = false;
  deleting = false;

  onDelete() {
    this.deleting = true;
    // ...delete logic, then close
  }

  onCancel() {
    this.showConfirm = false;
  }
}
```

### Success

Built-in success Lottie animation renders automatically.

```html
<ntv-modal
  [isVisible]="showSuccess"
  (modalClose)="showSuccess = false"
  variant="success"
  alertTitle="Success!"
  alertDescription="Changes saved successfully."
  alertButtonText="OK"
/>
```

### Error

Built-in error Lottie animation renders automatically.

```html
<ntv-modal
  [isVisible]="showError"
  (modalClose)="showError = false"
  variant="error"
  alertTitle="Something went wrong"
  alertDescription="Failed to save changes. Please try again."
  alertButtonText="Retry"
/>
```

### Loading

Loading Lottie animation renders automatically. Backdrop click disabled and modal
kept closable-safe while loading.

```html
<ntv-modal
  [isVisible]="isProcessing"
  variant="loading"
  loadingTitle="Please wait..."
  loadingMessage="We are processing your request. This may take a few seconds."
/>
```

## Accessibility

- `role="dialog"`, `aria-modal="true"`
- Auto-focus on modal content when opened
- Escape key support (respects `closeOnEscape` / `preventClose`)
- Body scroll locked while open

## Best Practices

1. Use `config` object for complex setups; individual inputs for simple ones.
2. Always handle `modalClose` to sync your visibility state.
3. For confirmation flows, use `confirmClick` / `cancelClick` rather than projecting buttons.
4. Status (`success`/`error`) and `loading` variants render their own animations — don't add your own icon.
5. Set `preventClose` + `closeOnBackdrop: false` for blocking/critical dialogs.
6. Pick `size` to match content; presets cap at `90vw` for responsiveness.
