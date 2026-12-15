# Utility Class → CSS Property Map

## Display & Layout

| Utility | CSS |
|---------|-----|
| `flex` | `display: flex` |
| `inline-flex` | `display: inline-flex` |
| `grid` | `display: grid` |
| `inline-grid` | `display: inline-grid` |
| `block` | `display: block` |
| `inline-block` | `display: inline-block` |
| `inline` | `display: inline` |
| `hidden` | `display: none` |
| `contents` | `display: contents` |

## Flex

| Utility | CSS |
|---------|-----|
| `flex-row` | `flex-direction: row` |
| `flex-col` | `flex-direction: column` |
| `flex-row-reverse` | `flex-direction: row-reverse` |
| `flex-col-reverse` | `flex-direction: column-reverse` |
| `flex-wrap` | `flex-wrap: wrap` |
| `flex-nowrap` | `flex-wrap: nowrap` |
| `flex-1` | `flex: 1 1 0%` |
| `flex-auto` | `flex: 1 1 auto` |
| `flex-initial` | `flex: 0 1 auto` |
| `flex-none` | `flex: none` |
| `flex-grow` / `grow` | `flex-grow: 1` |
| `flex-grow-0` / `grow-0` | `flex-grow: 0` |
| `flex-shrink` / `shrink` | `flex-shrink: 1` |
| `flex-shrink-0` / `shrink-0` | `flex-shrink: 0` |

## Alignment

| Utility | CSS |
|---------|-----|
| `items-start` | `align-items: flex-start` |
| `items-center` | `align-items: center` |
| `items-end` | `align-items: flex-end` |
| `items-stretch` | `align-items: stretch` |
| `items-baseline` | `align-items: baseline` |
| `justify-start` | `justify-content: flex-start` |
| `justify-center` | `justify-content: center` |
| `justify-end` | `justify-content: flex-end` |
| `justify-between` | `justify-content: space-between` |
| `justify-around` | `justify-content: space-around` |
| `justify-evenly` | `justify-content: space-evenly` |
| `self-start` | `align-self: flex-start` |
| `self-center` | `align-self: center` |
| `self-end` | `align-self: flex-end` |
| `self-stretch` | `align-self: stretch` |

## Gap & Spacing

Gap scale: `gap-{n}` → `gap: calc(n * 0.25rem)`
- `gap-1` → `gap: 0.25rem`
- `gap-2` → `gap: 0.5rem`
- `gap-3` → `gap: 0.75rem`
- `gap-4` → `gap: 1rem`
- `gap-5` → `gap: 1.25rem`
- `gap-6` → `gap: 1.5rem`
- `gap-8` → `gap: 2rem`
- `gap-10` → `gap: 2.5rem`
- `gap-12` → `gap: 3rem`

| Utility | CSS |
|---------|-----|
| `gap-x-{n}` | `column-gap: {n * 0.25}rem` |
| `gap-y-{n}` | `row-gap: {n * 0.25}rem` |
| `space-x-{n}` | `& > * + * { margin-left: {n * 0.25}rem }` |
| `space-y-{n}` | `& > * + * { margin-top: {n * 0.25}rem }` |

## Padding

Scale: `p-{n}` → `padding: calc(n * 0.25rem)`

| Utility | CSS |
|---------|-----|
| `p-{n}` | `padding: {n * 0.25}rem` |
| `px-{n}` | `padding-inline: {n * 0.25}rem` |
| `py-{n}` | `padding-block: {n * 0.25}rem` |
| `pt-{n}` | `padding-top: {n * 0.25}rem` |
| `pr-{n}` | `padding-right: {n * 0.25}rem` |
| `pb-{n}` | `padding-bottom: {n * 0.25}rem` |
| `pl-{n}` | `padding-left: {n * 0.25}rem` |
| `ps-{n}` | `padding-inline-start: {n * 0.25}rem` |
| `pe-{n}` | `padding-inline-end: {n * 0.25}rem` |

## Margin

Same scale as padding, prefix `m-`.

| Utility | CSS |
|---------|-----|
| `m-auto` | `margin: auto` |
| `mx-auto` | `margin-inline: auto` |
| `my-auto` | `margin-block: auto` |
| `m-{n}` | `margin: {n * 0.25}rem` |
| `mx-{n}` | `margin-inline: {n * 0.25}rem` |
| `my-{n}` | `margin-block: {n * 0.25}rem` |
| `mt-{n}` | `margin-top: {n * 0.25}rem` |
| `mr-{n}` | `margin-right: {n * 0.25}rem` |
| `mb-{n}` | `margin-bottom: {n * 0.25}rem` |
| `ml-{n}` | `margin-left: {n * 0.25}rem` |

## Sizing

| Utility | CSS |
|---------|-----|
| `w-full` | `width: 100%` |
| `w-screen` | `width: 100vw` |
| `w-auto` | `width: auto` |
| `w-fit` | `width: fit-content` |
| `w-{n}` | `width: {n * 0.25}rem` |
| `w-1/2` | `width: 50%` |
| `w-1/3` | `width: 33.333%` |
| `w-2/3` | `width: 66.667%` |
| `w-1/4` | `width: 25%` |
| `h-full` | `height: 100%` |
| `h-screen` | `height: 100vh` |
| `h-auto` | `height: auto` |
| `h-fit` | `height: fit-content` |
| `h-{n}` | `height: {n * 0.25}rem` |
| `min-w-0` | `min-width: 0` |
| `min-w-full` | `min-width: 100%` |
| `min-h-0` | `min-height: 0` |
| `min-h-full` | `min-height: 100%` |
| `max-w-full` | `max-width: 100%` |
| `max-w-{n}` | `max-width: {n * 0.25}rem` |
| `max-h-full` | `max-height: 100%` |

## Position

| Utility | CSS |
|---------|-----|
| `static` | `position: static` |
| `relative` | `position: relative` |
| `absolute` | `position: absolute` |
| `fixed` | `position: fixed` |
| `sticky` | `position: sticky` |
| `inset-0` | `inset: 0` |
| `inset-x-0` | `left: 0; right: 0` |
| `inset-y-0` | `top: 0; bottom: 0` |
| `top-{n}` | `top: {n * 0.25}rem` |
| `right-{n}` | `right: {n * 0.25}rem` |
| `bottom-{n}` | `bottom: {n * 0.25}rem` |
| `left-{n}` | `left: {n * 0.25}rem` |

## Typography

| Utility | CSS |
|---------|-----|
| `text-xs` | `font-size: 0.75rem; line-height: 1rem` |
| `text-sm` | `font-size: 0.875rem; line-height: 1.25rem` |
| `text-base` | `font-size: 1rem; line-height: 1.5rem` |
| `text-lg` | `font-size: 1.125rem; line-height: 1.75rem` |
| `text-xl` | `font-size: 1.25rem; line-height: 1.75rem` |
| `text-2xl` | `font-size: 1.5rem; line-height: 2rem` |
| `text-3xl` | `font-size: 1.875rem; line-height: 2.25rem` |
| `font-thin` | `font-weight: 100` |
| `font-light` | `font-weight: 300` |
| `font-normal` | `font-weight: 400` |
| `font-medium` | `font-weight: 500` |
| `font-semibold` | `font-weight: 600` |
| `font-bold` | `font-weight: 700` |
| `font-extrabold` | `font-weight: 800` |
| `text-left` | `text-align: left` |
| `text-center` | `text-align: center` |
| `text-right` | `text-align: right` |
| `text-justify` | `text-align: justify` |
| `uppercase` | `text-transform: uppercase` |
| `lowercase` | `text-transform: lowercase` |
| `capitalize` | `text-transform: capitalize` |
| `truncate` | `overflow: hidden; text-overflow: ellipsis; white-space: nowrap` |
| `whitespace-nowrap` | `white-space: nowrap` |
| `break-words` | `overflow-wrap: break-word` |
| `leading-none` | `line-height: 1` |
| `leading-tight` | `line-height: 1.25` |
| `leading-normal` | `line-height: 1.5` |
| `leading-loose` | `line-height: 2` |

## Colors (use CSS variables or actual values)
| Utility | CSS |
|---------|-----|
| `text-{color}-{shade}` | `color: var(--color-{color}-{shade})` |
| `bg-{color}-{shade}` | `background-color: var(--color-{color}-{shade})` |
| `border-{color}-{shade}` | `border-color: var(--color-{color}-{shade})` |
| `text-white` | `color: #ffffff` |
| `text-black` | `color: #000000` |
| `bg-white` | `background-color: #ffffff` |
| `bg-transparent` | `background-color: transparent` |

## Borders & Radius

| Utility | CSS |
|---------|-----|
| `border` | `border: 1px solid` |
| `border-2` | `border-width: 2px` |
| `border-t` | `border-top: 1px solid` |
| `border-b` | `border-bottom: 1px solid` |
| `rounded` | `border-radius: 0.25rem` |
| `rounded-sm` | `border-radius: 0.125rem` |
| `rounded-md` | `border-radius: 0.375rem` |
| `rounded-lg` | `border-radius: 0.5rem` |
| `rounded-xl` | `border-radius: 0.75rem` |
| `rounded-2xl` | `border-radius: 1rem` |
| `rounded-full` | `border-radius: 9999px` |
| `rounded-none` | `border-radius: 0` |

## Overflow, Z-Index, Opacity, Cursor

| Utility | CSS |
|---------|-----|
| `overflow-hidden` | `overflow: hidden` |
| `overflow-auto` | `overflow: auto` |
| `overflow-scroll` | `overflow: scroll` |
| `overflow-x-hidden` | `overflow-x: hidden` |
| `overflow-y-auto` | `overflow-y: auto` |
| `z-0` | `z-index: 0` |
| `z-10` | `z-index: 10` |
| `z-20` | `z-index: 20` |
| `z-50` | `z-index: 50` |
| `z-auto` | `z-index: auto` |
| `opacity-0` | `opacity: 0` |
| `opacity-50` | `opacity: 0.5` |
| `opacity-100` | `opacity: 1` |
| `cursor-pointer` | `cursor: pointer` |
| `cursor-default` | `cursor: default` |
| `cursor-not-allowed` | `cursor: not-allowed` |
| `pointer-events-none` | `pointer-events: none` |
| `select-none` | `user-select: none` |

## Grid

| Utility | CSS |
|---------|-----|
| `grid-cols-{n}` | `grid-template-columns: repeat({n}, minmax(0, 1fr))` |
| `grid-rows-{n}` | `grid-template-rows: repeat({n}, minmax(0, 1fr))` |
| `col-span-{n}` | `grid-column: span {n} / span {n}` |
| `col-span-full` | `grid-column: 1 / -1` |
| `row-span-{n}` | `grid-row: span {n} / span {n}` |

## Transitions & Animations

| Utility | CSS |
|---------|-----|
| `transition` | `transition-property: color, background-color, border-color, ...; transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1); transition-duration: 150ms` |
| `transition-all` | `transition-property: all; ...` |
| `duration-{n}` | `transition-duration: {n}ms` |
| `ease-in` | `transition-timing-function: cubic-bezier(0.4, 0, 1, 1)` |
| `ease-out` | `transition-timing-function: cubic-bezier(0, 0, 0.2, 1)` |
| `ease-in-out` | `transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1)` |

## Bootstrap-Specific Additions

| Utility | CSS |
|---------|-----|
| `d-flex` | `display: flex` |
| `d-none` | `display: none` |
| `d-block` | `display: block` |
| `d-inline-flex` | `display: inline-flex` |
| `justify-content-center` | `justify-content: center` |
| `justify-content-between` | `justify-content: space-between` |
| `justify-content-end` | `justify-content: flex-end` |
| `align-items-center` | `align-items: center` |
| `align-items-start` | `align-items: flex-start` |
| `align-items-end` | `align-items: flex-end` |
| `fw-bold` | `font-weight: 700` |
| `fw-normal` | `font-weight: 400` |
| `text-muted` | `color: var(--bs-secondary-color)` |
| `g-{n}` | `gap: calc(n * 0.25rem)` |
| `gx-{n}` | `column-gap: {n * 0.25}rem` |
| `gy-{n}` | `row-gap: {n * 0.25}rem` |
