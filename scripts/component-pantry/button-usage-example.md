# Button Component — Usage Examples

Selector: **`ntv-button`** (standalone — import `Button` from `@ntv360/component-pantry`).

## DRY Usage with Config Objects

### Before (Verbose):

```html
<ntv-button [variant]="buttonConfig.variant" [size]="buttonConfig.size" [color]="buttonConfig.color" [customColor]="buttonConfig.customColor" [disabled]="buttonConfig.disabled" [loading]="buttonConfig.loading" [fullWidth]="buttonConfig.fullWidth" [rounded]="buttonConfig.rounded" [shadow]="buttonConfig.shadow" [type]="buttonConfig.type" (buttonClick)="handleClick($event)"> Submit Form </ntv-button>
```

### After (DRY & Clean):

```html
<ntv-button [config]="buttonConfig" (buttonClick)="handleClick($event)"> Submit Form </ntv-button>
```

## Component Setup

```typescript
import { Button, ButtonConfig } from '@ntv360/component-pantry';

@Component({
  // ...
  imports: [Button],
})
export class MyComponent {
  // Define your button configuration
  buttonConfig: ButtonConfig = {
    variant: 'primary',
    size: 'lg',
    color: 'custom',
    customColor: '#ff6b35',
    disabled: false,
    loading: false,
    fullWidth: true,
    rounded: 'lg',
    shadow: true,
    type: 'submit',
  };

  isProcessing = false;

  handleClick(event: Event) {
    console.log('Button clicked!', event);
  }
}
```

## Multiple Button Configurations

```typescript
export class MyComponent {
  // Different button configs for different scenarios
  saveButtonConfig: ButtonConfig = {
    variant: 'primary',
    type: 'submit',
  };

  cancelButtonConfig: ButtonConfig = {
    variant: 'secondary',
  };

  deleteButtonConfig: ButtonConfig = {
    variant: 'danger',
  };
}
```

```html
<div class="button-group">
  <ntv-button [config]="saveButtonConfig" (buttonClick)="save()">Save</ntv-button>
  <ntv-button [config]="cancelButtonConfig" (buttonClick)="cancel()">Cancel</ntv-button>
  <ntv-button [config]="deleteButtonConfig" (buttonClick)="delete()">Delete</ntv-button>
</div>
```

## Backward Compatibility

The component still supports individual properties for simple use cases:

```html
<!-- Simple usage -->
<ntv-button>Click me</ntv-button>

<!-- Individual properties still work -->
<ntv-button variant="danger">Delete</ntv-button>

<!-- config wins over the individual input for any key it sets -->
<ntv-button [config]="baseConfig" variant="danger">config.variant still applies</ntv-button>
```

> **Precedence:** every input resolves as `config()?.<key> ?? <individualInput>()`. A key present
> in `config` — even set to `undefined`'s falsy siblings like `false` or `''` — overrides the
> matching attribute. Only keys **absent** from `config` fall back to the individual input.

## API Reference

### Inputs

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `variant` | `ButtonVariant` | `'primary'` | Visual style variant (see [Variants](#variants)) |
| `size` | `ButtonSize` | `'md'` | `xs` \| `sm` \| `md` \| `lg` \| `xl` \| `xxl` |
| `color` | `ButtonColor \| ''` | `''` | Explicit color override, independent of variant |
| `customColor` | `string` | `''` | Hex (or `linear-gradient(...)`) value used when `color="custom"` |
| `gradient` | `boolean` | `true` | Whether `variant="primary"` + `color="custom"` renders as a gradient. `false` = flat solid fill. |
| `disabled` | `boolean` | `false` | Disables the button and suppresses `buttonClick` |
| `loading` | `boolean` | `false` | Shows an inline spinner, disables the native button, suppresses `buttonClick` |
| `active` | `boolean` | `false` | Pins the "Active State" look without the transient `:active` pseudo-class |
| `fullWidth` | `boolean` | `false` | Stretches the button to its container width |
| `rounded` | `ButtonRounded` | `'md'` | `none` \| `sm` \| `md` \| `lg` \| `xl` \| `full` |
| `customRadius` | `string` | `''` | Explicit radius (e.g. `'10px'`); overrides `rounded` |
| `shadow` | `boolean` | `true` | Applies the shadow class |
| `type` | `ButtonType` | `'button'` | `button` \| `submit` \| `reset` \| `fab` \| `fabRoundedFull` \| `fabInteractive` |
| `fontSize` | `string` | `'14px'` | Text size; emitted as `--btn-font-size` when it differs from the default |
| `contentAlignment` | `ButtonContentAlignment` | `'center'` | `center` \| `start` \| `between` — alignment of the button box content |
| `innerContentAlignment` | `ButtonInnerContentAlignment` | `'center'` | `center` \| `start` \| `end` \| `between` — alignment inside the `ng-content` wrapper |
| `customHeight` | `string` | `''` | Fixed height (e.g. `'40px'`); emitted as `--btn-height` |
| `noFocusRing` | `boolean` | `true` | Removes focus-ring styling. Set `false` to restore the ring. |
| `hoverColor` | `string` | `''` | Hover color for `variant="outline"`; emitted as `--hover-color` |
| `backgroundColor` | `string` | `''` | Background for `variant="outline"`; emitted as `--btn-outline-bg` |
| `showSplitOptions` | `boolean` | `false` | Renders the popover panel below a `variant="split"` button |
| `config` | `Partial<ButtonConfig>` | `{}` | DRY config object; each key overrides the matching input |

### Outputs

| Output | Payload | Description |
|--------|---------|-------------|
| `buttonClick` | `Event` | Emitted on click, only when not `disabled` and not `loading` |

### Content slots

| Slot | Used by | Description |
|------|---------|-------------|
| *(default)* | all | Main button content, rendered next to the loading spinner |
| `[slot=hover-text]` | `type="fabInteractive"` | Text revealed as the FAB expands on hover |
| `[slot=hover-icon]` | `type="fabInteractive"` | Icon revealed as the FAB expands on hover |
| `[slot=hover]` | `type="fabInteractive"` | Free-form hover content when text/icon split isn't needed |

## Variants

`primary` · `secondary` · `success` · `warning` · `danger` · `outline` · `accent` ·
`description` · `info` · `ghost` · `outline-to-fill` · `fill-to-outline` · `gradient` · `split`

## Variant States (Colors)

Colors below are verified against Figma (node `6612:22038` Primary, `11280:17306` Secondary) — not guesses.

### Primary

| State | Look |
|-------|------|
| Default | Brand sunset gradient (`#C41E5C → #E8342A → #FF6B00`), white text |
| Hover | Deeper 3-stop gradient (`#A00558 → #EF060F → #F18029`) |
| Active (`[active]="true"` or `:active`) | Solid navy `#091635`, white text |
| Disabled | Flat `#E5E7EB` bg, `#5B6478` text |

### Secondary

| State | Look |
|-------|------|
| Default | White bg, 1px `accent-main` (`#D10334`) border/text |
| Hover | Peach fill `#FFC28D`, white text |
| Active (`[active]="true"` or `:active`) | Solid navy-indigo `#03235D` (distinct from Primary's active navy), white text |
| Disabled | `primary-100` (`#E6E7EA`) bg, `primary-300` (`#C9CCD2`) text |

### Ghost

Neutral gray at all sizes — `primary-50` (`#F3F3F5`) bg, `primary-300` (`#C9CCD2`) text. Used for low-emphasis buttons (e.g. tab headers).

### Danger

Outline by default (`accent-main` border/text on transparent bg), light-tint fill on hover (`accent-50`). Its solid-fill look (`#E73535` bg, white text — a distinct semantic-danger token, not `accent-main`) shows on `:focus`/`:active`.

```html
<ntv-button variant="secondary" [active]="true">Pinned active</ntv-button>
```

### Outline

Transparent bg with a 1px border. Hover border/text/bg come from `hoverColor`; the resting
background can be overridden with `backgroundColor`.

```html
<ntv-button variant="outline" hoverColor="#D10334" backgroundColor="#fff">Outline</ntv-button>
```

### Gradient transitions (`outline-to-fill`, `fill-to-outline`, `gradient`)

These variants paint `--button-color` into the border and clip it into the text, so the value
may be either a hex or a full `linear-gradient(...)` string passed via `customColor`:

- `gradient` — permanent gradient border + white text.
- `outline-to-fill` — gradient border with gradient text, fills solid with white text on hover.
- `fill-to-outline` — the inverse: filled with white text, drops to an outline with gradient text on hover.

```html
<ntv-button
  variant="outline-to-fill"
  color="custom"
  customColor="linear-gradient(90deg, #C41E5C, #FF6B00)"
>
  Learn more
</ntv-button>
```

### Custom Color (`color="custom"`)

`variant="primary"` + `color="custom"` builds a 3-stop gradient from the single hex you pass
(lighter/darker shades of the same color), so a custom color keeps Primary's gradient look
instead of flattening to a solid fill. Text color is chosen automatically (black or white)
based on contrast against the custom color.

```html
<ntv-button variant="primary" color="custom" customColor="#ff6b35">Gradient custom color</ntv-button>
```

Set `gradient` to `false` for a flat solid fill instead — used for neutral actions like a grey
"Cancel" button, where a gradient would look out of place:

```html
<ntv-button variant="primary" color="custom" customColor="#E5E7EB" [gradient]="false">Cancel</ntv-button>
```

`customColor` is routed to different CSS variables per variant, so the same input works across
looks: `--btn-outline-color` for `outline`, `--button-color`/`--border-color` for the gradient
transition variants, `--btn-bg`/`--btn-text` for `ghost` and `primary`, and `--btn-bg`/`--btn-border`
for everything else.

## Sizes

Regular buttons scale by padding; `xs`, `sm`, and `xxl` also pin a height.

| Size | Regular | FAB (`type="fab"`) |
|------|---------|--------------------|
| `xs` | h-6, `py-1 px-2` | 30 × 30 |
| `sm` | h-7, `py-1 px-2` | 36 × 36 |
| `md` | `py-1.5 px-2.5` | 36 × 36 |
| `lg` | `py-2 px-3` | 44 × 44 |
| `xl` | `py-2.5 px-3.5` | 50 × 50 |
| `xxl` | h-[42px], `py-3 px-4` | 42 × 42 |

## Button Types

`button`, `submit`, and `reset` map straight to the native `type` attribute. The three FAB
types render as `type="button"` in the DOM and switch the shape/behaviour instead:

| Type | Shape |
|------|-------|
| `fab` | Square icon button, size-driven dimensions and radius |
| `fabRoundedFull` | Fully round accent FAB, lifts on hover |
| `fabInteractive` | Round FAB that expands on hover to reveal the hover slots. `rounded="none"` switches it to a 6px squared look. |

```html
<!-- Icon-only FAB -->
<ntv-button type="fab" size="md" variant="outline">
  <svg><!-- icon --></svg>
</ntv-button>

<!-- FAB that expands on hover -->
<ntv-button type="fabInteractive" variant="accent">
  <svg><!-- resting icon --></svg>
  <span slot="hover-text">Add item</span>
  <span slot="hover-icon"><svg><!-- icon --></svg></span>
</ntv-button>
```

## Split Button

`variant="split"` appends a chevron area to the right of the content; `showSplitOptions`
controls the popover panel underneath.

```html
<ntv-button variant="split" [showSplitOptions]="isOpen" (buttonClick)="isOpen = !isOpen">
  Export
</ntv-button>
```

> **Note:** the chevron and popover are keyed off the `variant` / `showSplitOptions` inputs
> directly, so a split button must set `variant="split"` as an attribute — passing it only
> through `[config]` styles the button but won't render the chevron.

## Loading & Disabled

Both states disable the native button and stop `buttonClick` from emitting. `loading` also
renders the shared spinner icon inline, before the projected content.

```html
<ntv-button [loading]="isSaving" (buttonClick)="save()">Save</ntv-button>
<ntv-button [disabled]="!form.valid" type="submit">Submit</ntv-button>
```

## Benefits

✅ **90% less template code** when using all properties  
✅ **Type-safe** configuration objects  
✅ **Reusable** button configurations  
✅ **Backward compatible** with existing code  
✅ **Easy to maintain** and update  
✅ **Clean templates** that focus on content
