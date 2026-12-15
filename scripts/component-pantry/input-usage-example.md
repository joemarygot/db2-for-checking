# Input Component - DRY Usage Examples

## ✨ NEW: Super DRY Usage with Config Object

### Before (Verbose):

```html
<ntv-input
    [type]="'email'"
    [size]="'lg'"
    [variant]="'primary'"
    [placeholder]="'Enter your email address...'"
    [required]="true"
    [clearable]="true"
    [borderRadius]="'lg'"
    [disabled]="false"
    label="Email Address"
    info="We'll never share your email"
    error="Please enter a valid email"
    [showError]="true"
>
</ntv-input>
```

### After (DRY & Clean):

```html
<ntv-input [config]="emailInputConfig"> </ntv-input>
```

## Component Setup

```typescript
import { InputConfig } from '@ntv/component-pantry';

@Component({
    // ...
})
export class MyComponent {
    // Define your input configuration
    emailInputConfig: InputConfig = {
        type: 'email',
        size: 'lg',
        variant: 'primary',
        placeholder: 'Enter your email address...',
        required: true,
        clearable: true,
        borderRadius: 'lg',
        disabled: false,
        label: 'Email Address',
        info: "We'll never share your email",
        error: 'Please enter a valid email',
        showError: true,
    };
}
```

## Multiple Input Configurations

```typescript
export class MyComponent {
    // Different input configs for different scenarios
    emailInputConfig: InputConfig = {
        type: 'email',
        size: 'lg',
        variant: 'primary',
        placeholder: 'Enter your email...',
        required: true,
        clearable: true,
        label: 'Email Address',
    };

    passwordInputConfig: InputConfig = {
        type: 'password',
        size: 'lg',
        variant: 'default',
        placeholder: 'Enter your password...',
        required: true,
        label: 'Password',
        info: 'Must be at least 8 characters',
    };

    searchInputConfig: InputConfig = {
        type: 'text',
        size: 'md',
        variant: 'default',
        placeholder: 'Search...',
        clearable: true,
        borderRadius: 'full',
    };
}
```

```html
<div class="form-group">
    <ntv-input [config]="emailInputConfig"></ntv-input>
    <ntv-input [config]="passwordInputConfig"></ntv-input>
    <ntv-input [config]="searchInputConfig"></ntv-input>
</div>
```

## Backward Compatibility

The component still supports individual properties for simple use cases:

```html
<!-- Simple usage -->
<ntv-input placeholder="Enter text..."></ntv-input>

<!-- Individual properties still work -->
<ntv-input type="email" size="lg" label="Email"></ntv-input>

<!-- Mix config with individual overrides -->
<ntv-input [config]="baseConfig" placeholder="Override placeholder"></ntv-input>
```

## Form Integration

```typescript
import { FormControl, ReactiveFormsModule } from '@angular/forms';

@Component({
    selector: 'app-form-example',
    imports: [ReactiveFormsModule, Input],
    template: `
        <form [formGroup]="form">
            <ntv-input formControlName="email" [config]="emailConfig"></ntv-input>

            <ntv-input formControlName="password" [config]="passwordConfig"></ntv-input>
        </form>
    `,
})
export class FormExampleComponent {
    form = new FormGroup({
        email: new FormControl(''),
        password: new FormControl(''),
    });

    emailConfig: InputConfig = {
        type: 'email',
        label: 'Email',
        placeholder: 'Enter your email...',
        required: true,
        clearable: true,
    };

    passwordConfig: InputConfig = {
        type: 'password',
        label: 'Password',
        placeholder: 'Enter your password...',
        required: true,
    };
}
```

## Custom Styling with Config

```typescript
export class MyComponent {
    customInputConfig: InputConfig = {
        variant: '#ff6b35', // Custom hex color
        size: 'lg',
        borderRadius: 'xl',
        placeholder: 'Custom styled input...',
        label: 'Custom Input',
    };
}
```

```html
<ntv-input [config]="customInputConfig"></ntv-input>
```

## Multiline (Textarea)

Set `multiline` to render a `<textarea>` instead of an `<input>`.

```typescript
notesConfig: InputConfig = {
    multiline: true,
    label: 'Notes',
    placeholder: 'Enter your notes...',
    size: 'lg',
};
```

```html
<ntv-input [config]="notesConfig"></ntv-input>

<!-- Or individual property -->
<ntv-input [multiline]="true" label="Notes" placeholder="Enter your notes..."></ntv-input>
```

## Character Count

`showCharCount` displays a character counter. Pair with `maxLength` to show `current/max`; without `maxLength` it shows the current count only. `maxLength` is an individual property (not in `InputConfig`).

```html
<ntv-input
    [multiline]="true"
    [showCharCount]="true"
    [maxLength]="280"
    label="Bio"
    placeholder="Tell us about yourself..."
></ntv-input>
```

## Readonly

`readonly` renders the field read-only (value visible, not editable). Distinct from `disabled`.

```html
<ntv-input [readonly]="true" label="Account ID" placeholder="ACC-12345"></ntv-input>
```

## Password

For `type="password"`, a built-in show/hide toggle is rendered automatically.

```html
<ntv-input type="password" label="Password" placeholder="Enter your password..."></ntv-input>
```

## Number Constraints

For `type="number"`, `minValue` and `maxValue` set the `min`/`max` attributes.

```html
<ntv-input type="number" label="Quantity" [minValue]="1" [maxValue]="99"></ntv-input>
```

## Clear Event

When `clearable` is enabled, a clear button appears once the field has a value. The `inputCleared` output emits when it is clicked.

```html
<ntv-input [clearable]="true" label="Search" (inputCleared)="onCleared($event)"></ntv-input>
```

```typescript
onCleared(cleared: boolean) {
    console.log('Input cleared:', cleared);
}
```

## Additional Inputs

These are individual-property inputs only (not part of `InputConfig`):

| Property             | Type             | Description                                  |
| -------------------- | ---------------- | -------------------------------------------- |
| `maxLength`          | `number \| null` | Max characters (pairs with `showCharCount`)  |
| `minValue`           | `number \| null` | `min` attribute for `type="number"`          |
| `maxValue`           | `number \| null` | `max` attribute for `type="number"`          |
| `borderColor`        | `string \| null` | Custom border color                          |
| `hoverBorderColor`   | `string \| null` | Custom border color on hover                 |
| `focusBorderColor`   | `string \| null` | Custom border color on focus                 |
| `textColor`          | `string \| null` | Custom text color                            |
| `placeholderColor`   | `string \| null` | Custom placeholder color                     |

```html
<ntv-input
    label="Custom Colors"
    placeholder="Styled input..."
    borderColor="#cbd5e1"
    hoverBorderColor="#94a3b8"
    focusBorderColor="#6366f1"
    textColor="#1e293b"
    placeholderColor="#94a3b8"
></ntv-input>
```

## Benefits

✅ **90% less template code** when using all properties  
✅ **Type-safe** configuration objects  
✅ **Reusable** input configurations  
✅ **Backward compatible** with existing code  
✅ **Easy to maintain** and update  
✅ **Clean templates** that focus on content  
✅ **Form integration** friendly  
✅ **Custom styling** support

## Configuration Options

```typescript
interface InputConfig {
    type?: 'text' | 'password' | 'email' | 'number';
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
    variant?: 'default' | 'error' | 'success' | string; // or custom hex color
    placeholder?: string;
    required?: boolean;
    disabled?: boolean;
    clearable?: boolean;
    borderRadius?: 'none' | 'sm' | 'md' | 'lg' | 'xl';
    id?: string;
    label?: string | null;
    info?: string | null;
    error?: string | null;
    showError?: boolean;
    multiline?: boolean; // render as <textarea>
    showCharCount?: boolean; // show character counter (pair with maxLength)
    readonly?: boolean; // render read-only
}
```

> **Note**: Some inputs are individual-property only and are **not** part of `InputConfig`: `maxLength`, `minValue`, `maxValue`, `borderColor`, `hoverBorderColor`, `focusBorderColor`, `textColor`, `placeholderColor`. See [Additional Inputs](#additional-inputs) below.
