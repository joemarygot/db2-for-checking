# `app-confirmation-modal`

Shared status dialog used for every acknowledgement and destructive-confirmation flow in the app
(~23 templates today). Wraps the pantry's `<ntv-modal>` with a fixed 500px shell, an 80px status
glyph, title/message block, optional disclaimer, optional type-to-confirm input, and a one- or
two-button action row.

```ts
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
```

Selector: `app-confirmation-modal` · Standalone · Signal inputs/outputs.

---

## Inputs

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `isVisible` | `boolean` | **required** | Bind to the caller's visibility signal. Usually wrapped in `@if (showXModal()) { ... }` as well. |
| `type` | `ConfirmationModalType` | `'success'` | Drives the status glyph and whether a cancel button appears by default. |
| `size` | `ModalSizeVariant \| null` | `null` → `'medium'` | Contributes the pantry's **padding only** — width is fixed at 500px. |
| `title` | `string` | `'Modal title'` | Rendered as `<h1>`. |
| `message` | `string` | `'Modal message'` | Bound with `[innerHTML]`, so inline markup is allowed. |
| `disclaimer` | `string` | `''` | Optional note below the message, rendered with an info-outline icon. Use for side-effects / scope clarifications. |
| `confirmText` | `string` | `'Confirm'` | Primary action label. |
| `cancelText` | `string` | `'Cancel'` | Secondary action label. |
| `showCancelButton` | `boolean` | `false` | Forces the cancel button on. Some types show it anyway — see below. |
| `closeOnBackdrop` | `boolean` | `true` | Set `false` for outcomes that must be acknowledged via a button. |
| `emphasizeConfirm` | `boolean` | `false` | Swaps the emphasis so confirm carries the filled variant instead of cancel. |
| `gradientAction` | `boolean` | `false` | Emphasised button takes the brand gradient (`variant: 'primary'`) instead of flat accent. |
| `confirmColor` | `string` | `''` | Flat CSS colour for the confirm button; opts out of the emphasis logic entirely. Used as `#e73535` on destructive flows. |
| `compact` | `boolean` | `false` | Drops the 350px minimum height so the dialog hugs its content. |
| `height` | `string` | `'auto'` | Passed straight to `modalHeight`. |
| `isLoading` | `boolean` | `false` | Spinner on the confirm button; also blocks `onConfirm()`. |
| `requiredText` | `string` | `''` | `delete-confirm` only — exact text the user must type. |
| `confirmInputPlaceholder` | `string` | `'Type here to confirm'` | `delete-confirm` only. |

## Outputs

| Output | Payload | Fires when |
| --- | --- | --- |
| `confirm` | `void` | Confirm clicked (suppressed while loading or disabled). |
| `cancel` | `void` | Cancel clicked. |
| `modalClose` | `void` | Backdrop / pantry close. |
| `action` | `string` | Alongside the above — emits `type()` on confirm, `'cancel'` on cancel. |

Callers typically wire all three of `(confirm)`, `(cancel)`, `(modalClose)`; `modalClose` and
`cancel` usually point at the same handler.

---

## Types

```ts
type ConfirmationModalType = 'success' | 'edit' | 'warning' | 'delete' | 'error' | 'delete-confirm';
```

The six types collapse onto the three glyphs the design system draws:

| `type` | Glyph | Cancel shown by default? |
| --- | --- | --- |
| `success` | `status-success` (green) | no |
| `error` | `status-error` (red) | no |
| `warning` | `status-warning` (amber) | no |
| `edit` | `status-warning` | **yes** |
| `delete` | `status-warning` | **yes** |
| `delete-confirm` | `status-warning` | **yes** |

`showCancelButton="true"` forces cancel on for the first three.

---

## Button emphasis

This is the part worth reading before adding a new modal — the fill is derived, not passed in.

1. **Confirm alone** (no cancel) → confirm takes the **accent** fill. An acknowledgement reads as
   the one thing to click.
2. **Confirm + cancel** → **cancel** takes the accent, confirm goes flat neutral grey. On a
   destructive dialog the safe option is the emphasised default.
3. `emphasizeConfirm="true"` → flips rule 2. Use it when confirm is the action the user opened the
   modal to take ("Assign Host", "Deactivate").
4. `gradientAction="true"` → whichever button is emphasised takes the brand gradient rather than
   the flat accent.
5. `confirmColor="#..."` → confirm ignores all of the above and takes that flat colour. Cancel
   still follows rule 2/3.

The neutral grey and the gradient are both `variant: 'primary'` under the hood; they differ by
`color: 'custom'` + `gradient: false`. The spec asserts on `btn--custom-color` for exactly this
reason.

Cancel always renders **before** confirm in the DOM. Both buttons are `size="xl"`,
`customHeight="40px"`, floored at `min-width: 100px`, and sized to the widest label by an
`auto-cols-fr` grid.

---

## `delete-confirm`

Type-to-confirm gate. Renders `requiredText()` in a mono chip above a text input, and disables
confirm until the trimmed typed value matches `requiredText()` **exactly** (case-sensitive). An
empty `requiredText` leaves confirm permanently disabled. `typedValue` resets via an `effect`
whenever `isVisible()` goes false, so a reopened modal starts clean.

No feature currently uses this type — it is available for high-risk deletions.

---

## Usage

### Acknowledgement

```html
@if (showSuccessModal()) {
    <app-confirmation-modal
        [isVisible]="showSuccessModal()"
        size="small"
        type="success"
        title="License assignment successful"
        [message]="successMessage()"
        confirmText="Close"
        (confirm)="closeSuccessModal()"
        (modalClose)="closeSuccessModal()" />
}
```

### Destructive confirmation

```html
@if (showDeleteModal()) {
    <app-confirmation-modal
        [isVisible]="showDeleteModal()"
        [showCancelButton]="true"
        [emphasizeConfirm]="true"
        size="small"
        type="warning"
        title="Delete Channel?"
        message="Are you sure you want to delete this channel? All of its content will be permanently removed."
        confirmText="Delete"
        cancelText="Cancel"
        confirmColor="#e73535"
        [isLoading]="isDeleteLoading()"
        (confirm)="onConfirmDelete()"
        (cancel)="closeDeleteModal()"
        (modalClose)="closeDeleteModal()" />
}
```

### Opt-in next step

```html
@if (showNoHostModal()) {
    <app-confirmation-modal
        [isVisible]="showNoHostModal()"
        [showCancelButton]="true"
        [emphasizeConfirm]="true"
        [gradientAction]="true"
        [compact]="true"
        size="small"
        type="warning"
        title="No Host Assigned"
        message="This license isn't currently assigned to a host. Would you like to assign one now?"
        confirmText="Assign Host"
        cancelText="Cancel"
        (confirm)="onConfirmAssignHost()"
        (cancel)="closeNoHostModal()"
        (modalClose)="closeNoHostModal()" />
}
```

### Unsaved-changes guard

```html
<app-confirmation-modal
    [isVisible]="showUnsavedChangesModal()"
    type="warning"
    title="Unsaved Changes"
    message="You have unsaved changes to this dealer. If you leave now, those changes will be lost."
    confirmText="Discard Changes"
    cancelText="Keep Editing"
    [showCancelButton]="true"
    [closeOnBackdrop]="false"
    (confirm)="onDiscardChanges()"
    (cancel)="onKeepEditing()"
    (modalClose)="onKeepEditing()" />
```

---

## Layout notes

- **Width is fixed at 500px** for every confirmation modal — `modalWidth` outranks the pantry's
  size preset, and presets cap at `90vw`, so it still collapses on narrow viewports. `size` only
  contributes padding.
- **Minimum height 350px** so short acknowledgements don't collapse to a strip; `compact` removes
  the floor.
- The component adds **no padding of its own** — the pantry already insets the dialog three times
  (`p-2` on `.modal__content`, `m-2` + `p-2` on `.modal__body`).
- Header and footer are disabled (`[showHeader]="false"`, `[showFooter]="false"`); everything is
  projected into the body.

## Gotchas

- `isVisible` is `input.required` **and** read by a constructor `effect`. In tests, set it with
  `fixture.componentRef.setInput('isVisible', false)` before the first `detectChanges()` or the
  effect throws NG0950.
- `message` goes through `[innerHTML]` — don't feed it unsanitised user input.
- Callers wrap the element in `@if (showX())` *and* bind `[isVisible]`; both are expected by the
  existing pattern, so keep them in sync.

## Test IDs

`confirmation-modal`, `-body`, `-icon`, `-content`, `-disclaimer`, `-confirm-input`, `-actions`.
