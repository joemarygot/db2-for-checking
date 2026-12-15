# Popover Component - Usage Examples

A floating overlay panel positioned relative to a trigger element. Teleports itself to
`document.body` to escape stacking contexts (works inside modals), auto-flips to stay in
the viewport, and projects any content via `ng-content`.

## Import

```typescript
import { Popover } from '@ntv360/component-pantry';

@Component({
    imports: [Popover],
    // ...
})
export class MyComponent {}
```

## Basic Usage

Grab a template reference (`#op`) and drive it from the trigger button. The component does
not bind its own trigger by default (`trigger` defaults to `'manual'`), so call `toggle()`,
`show()`, or `hide()` yourself.

```html
<button (click)="op.toggle($event)">Click to toggle popover</button>

<ntv-popover #op placement="bottom">
    <div>
        <h3>Popover Title</h3>
        <p>You can put any content you want here!</p>
    </div>
</ntv-popover>
```

> Pass `$event` to `toggle()` / `show()` so the popover knows which element to anchor to.
> It uses `event.currentTarget` as the trigger when no explicit element is given.

## Placement Options

Eight positions. Set via the `placement` input.

```html
<ntv-popover placement="top">Content</ntv-popover>
<ntv-popover placement="top-start">Content</ntv-popover>
<ntv-popover placement="top-end">Content</ntv-popover>
<ntv-popover placement="bottom">Content</ntv-popover>
<ntv-popover placement="bottom-start">Content</ntv-popover>
<ntv-popover placement="bottom-end">Content</ntv-popover>
<ntv-popover placement="left">Content</ntv-popover>
<ntv-popover placement="right">Content</ntv-popover>
```

`top*` and `bottom*` auto-flip to the opposite side when there is not enough viewport space.

## DRY Config Pattern

For cleaner templates, pass a single `config` object instead of individual inputs. When
provided, `config` values override the matching individual inputs.

### Inline

```html
<button (click)="popover.toggle($event)">Toggle</button>

<ntv-popover
    #popover
    [config]="{
        placement: 'top',
        arrow: false,
        offset: 12,
        maxWidth: '400px',
        closeOnClickOutside: true,
    }"
>
    <div>
        <h3>Configuration Example</h3>
        <p>Cleaner template via the config object.</p>
    </div>
</ntv-popover>
```

### From component

```typescript
import { PopoverConfig } from '@ntv360/component-pantry';

export class MyComponent {
    popoverConfig: PopoverConfig = {
        placement: 'bottom-start',
        offset: 12,
        arrow: true,
        maxWidth: '400px',
        closeOnClickOutside: true,
        closeOnEscape: true,
    };
}
```

```html
<ntv-popover [config]="popoverConfig">
    <p>Content here.</p>
</ntv-popover>
```

## Programmatic Control

`show()`, `hide()`, and `toggle()` are public methods. Listen to `shown` / `hidden` outputs.

```typescript
import { viewChild } from '@angular/core';
import { Popover } from '@ntv360/component-pantry';

export class MyComponent {
    private readonly popover = viewChild.required<Popover>('myPopover');

    open(): void {
        this.popover().show();
    }

    close(): void {
        this.popover().hide();
    }

    onShown(): void {
        console.log('Popover visible');
    }

    onHidden(): void {
        console.log('Popover hidden');
    }
}
```

```html
<button (click)="open()">Show</button>
<button (click)="close()">Hide</button>

<ntv-popover #myPopover (shown)="onShown()" (hidden)="onHidden()">
    <p>Programmatically controlled popover.</p>
</ntv-popover>
```

> Auto-close behavior: the popover closes on outside click (`closeOnClickOutside`), on
> Escape (`closeOnEscape`), and when the trigger scrolls out of view (IntersectionObserver).

## Rich Content with Actions

Any markup can be projected, including buttons that call `hide()` directly.

```html
<button (click)="richPopover.toggle($event)">User Profile</button>

<ntv-popover #richPopover placement="bottom" [config]="{ maxWidth: '400px' }">
    <div class="space-y-4">
        <div class="flex items-center space-x-3">
            <img src="avatar.jpg" class="w-10 h-10 rounded-full" alt="User" />
            <div>
                <h3 class="font-semibold">John Doe</h3>
                <p class="text-sm text-gray-500">Software Engineer</p>
            </div>
        </div>
        <div class="border-t pt-3">
            <p class="text-sm mb-3">Angular + TypeScript developer.</p>
            <div class="flex gap-2">
                <button>View Profile</button>
                <button (click)="richPopover.hide()">Close</button>
            </div>
        </div>
    </div>
</ntv-popover>
```

## Inputs

| Property | Type | Default | Description |
|---|---|---|---|
| `placement` | `PopoverPlacement` | `'bottom'` | Position relative to the trigger |
| `offset` | `number` | `8` | Distance in px from the trigger |
| `arrow` | `boolean` | `true` | Show the arrow indicator |
| `trigger` | `'click' \| 'hover' \| 'manual'` | `'manual'` | Trigger mode |
| `closeOnClickOutside` | `boolean` | `true` | Close when clicking outside |
| `closeOnEscape` | `boolean` | `true` | Close on Escape key |
| `disabled` | `boolean` | `false` | Disable opening |
| `maxWidth` | `string` | `'320px'` | Max width (CSS value) |
| `minWidth` | `string` | `'200px'` | Min width (CSS value) |
| `zIndex` | `number` | `1000` | Stacking z-index |
| `config` | `PopoverConfig` | `undefined` | DRY object, overrides individual inputs |

## Outputs

| Event | Type | Description |
|---|---|---|
| `shown` | `void` | Emitted when the popover becomes visible |
| `hidden` | `void` | Emitted when the popover becomes hidden |

## Methods

| Method | Parameters | Description |
|---|---|---|
| `toggle(event, triggerElement?)` | `Event, HTMLElement?` | Toggle visibility |
| `show(triggerElement?)` | `HTMLElement?` | Show the popover |
| `hide()` | — | Hide the popover |

## Types

```typescript
type PopoverPlacement =
    | 'top' | 'top-start' | 'top-end'
    | 'bottom' | 'bottom-start' | 'bottom-end'
    | 'left' | 'right';

interface PopoverConfig {
    placement?: PopoverPlacement;
    offset?: number;
    arrow?: boolean;
    trigger?: 'click' | 'hover' | 'manual';
    closeOnClickOutside?: boolean;
    closeOnEscape?: boolean;
    disabled?: boolean;
    maxWidth?: string;
    minWidth?: string;
    zIndex?: number;
}
```
