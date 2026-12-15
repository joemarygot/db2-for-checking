# Block Card Layout

How Blocks are drawn and wrapped in the single playlist's Media Contents grid, and what another
component needs in order to show Blocks the same way.

Source: [`playlist-content-management`](../src/app/features/playlists/components/single-playlist/components/tabs/playlist-content-management/)
(the only place `<app-block-card>` is used today).

---

## Overview

The Block's look and its wrapping behaviour live in two separate places:

| Layer | Where | Reusable as-is? |
| --- | --- | --- |
| **Look**: border, tint, dashed cut edges, hover overlay, tiles, channel cards | [`app-block-card`](../src/app/shared/components/block-card/block-card.component.ts) (`@shared/components/block-card`) | Yes |
| **Wrapping**: cutting a Block across rows, the parent grid, hover sync between pieces | The parent component: [`playlist-content-management.component.ts`](../src/app/features/playlists/components/single-playlist/components/tabs/playlist-content-management/playlist-content-management.component.ts) | No. The logic is private to that component |

To show Blocks somewhere else, use `app-block-card` and rebuild the parent side (sections 1–4 below).

---

## 1. The parent grid

[`playlist-content-management.component.scss:61-77`](../src/app/features/playlists/components/single-playlist/components/tabs/playlist-content-management/playlist-content-management.component.scss#L61-L77)

```scss
.playlist-content {
    &__grid {
        @apply grid flex-1 content-start gap-2.5 rounded-[10px] border border-solid border-[#e5e7eb] bg-white p-5;
        grid-template-columns: repeat(var(--grid-columns, 8), minmax(0, 1fr));
        container-type: inline-size;

        /* Height of a one-column card: its thumbnail ratio plus the 40px footer. */
        --card-height: calc(
            (100cqw - (var(--grid-columns, 8) - 1) * 0.625rem) / var(--grid-columns, 8) * 0.5507 +
                2.5rem
        );
    }
}
```

```html
<div class="playlist-content__grid" [style.--grid-columns]="gridColumns">
    <!-- cells, see section 3 -->
</div>
```

```ts
/** Columns of the Media Contents grid */
protected readonly gridColumns = 8;
```

Requirements:

- **The container must be a CSS grid.** `app-block-card` sets `grid-column: span N` on its host.
- **`--card-height` must be defined on the grid.** The Block reads it for its height, so Blocks and
  single cards in the same row line up.
- **The formula:** `100cqw` is the grid's inner width (hence `container-type: inline-size`). It
  subtracts the gaps between columns (`(columns - 1) * 0.625rem`), divides by the column count to
  get one column's width, multiplies by the thumbnail ratio `0.5507`, and adds the `2.5rem` (40px)
  name footer.
- **`0.625rem` is `gap-2.5`.** If the gap changes, the formula has to change with it.

---

## 2. Cutting a Block across rows

A Block that does not fit in what is left of its row is cut at the last item that does fit, and
carries on at the start of the next row. Each row's piece is a separate `app-block-card`.

### Rules

- A **channel** takes **2 columns**; an **image or video** takes **1**.
- An item is never split across rows.
- If not even the first item fits in what is left of the row (e.g. a channel with 1 column left), the
  whole Block starts on the next row.
- A Block with no items still takes 1 column, so it stays visible.

### Example (8 columns)

6 columns are already used, then a Block of 4 images comes next:

```
Row 1: [ s ][ s ][ s ][ s ][ s ][ s ][ img img ┆      ← part 'start', span 2
Row 2: ┆ img img ][ ...                                ← part 'end',   span 2
```

`┆` marks the dashed edge drawn where the Block is cut.

### `splitBlock`

[`playlist-content-management.component.ts:1393-1440`](../src/app/features/playlists/components/single-playlist/components/tabs/playlist-content-management/playlist-content-management.component.ts#L1393-L1440)

```ts
/**
 * Cuts a Block into the pieces that sit on one row each. An item is never split: a channel
 * takes two columns, anything else one. What fits in the columns left of the current row goes
 * there; the rest starts the next row. When not even the first item fits, the Block starts on
 * the next row instead.
 *
 * @param block - The Block to place.
 * @param columns - Columns of the grid.
 * @param used - Columns already taken in the row the Block starts on.
 * @returns The pieces in order, and how many columns are taken in the row the Block ends on.
 */
private splitBlock(
    block: UiPlaylistBlockCard,
    columns: number,
    used: number,
): { segments: { items: UiPlaylistSingleCard[]; span: number }[]; used: number } {
    const segments: { items: UiPlaylistSingleCard[]; span: number }[] = [];
    const remaining = [...block.items];
    let taken = used;

    // A Block whose items the API did not send still takes one column, so it stays visible.
    if (!remaining.length) {
        return { segments: [{ items: [], span: 1 }], used: (taken + 1) % columns };
    }

    while (remaining.length) {
        const items: UiPlaylistSingleCard[] = [];
        let span = 0;

        while (remaining.length) {
            const width = remaining[0].type === 'channel' ? 2 : 1;
            if (span + width > columns - taken) break;

            items.push(remaining.shift() as UiPlaylistSingleCard);
            span += width;
        }

        if (!items.length) {
            taken = 0;
            continue;
        }

        segments.push({ items, span });
        taken = (taken + span) % columns;
    }

    return { segments, used: taken };
}
```

### `gridCells`

[`playlist-content-management.component.ts:244-291`](../src/app/features/playlists/components/single-playlist/components/tabs/playlist-content-management/playlist-content-management.component.ts#L244-L291)

Walks the cards in order, keeps a running count of the columns used in the current row, and turns
each Block into one cell per piece, tagged with its `part`.

```ts
/**
 * The boxes the grid draws, in reading order. A Block that does not fit in what is left of its
 * row is cut at the last item that does, and carries on at the start of the next row.
 */
protected gridCells = computed<UiPlaylistGridCell[]>(() => {
    const columns = this.gridColumns;
    const cells: UiPlaylistGridCell[] = [];
    let used = 0;

    // A cell is keyed by its card, not by where it sits, so moving a card moves its element
    // instead of recreating it. Cards that share an id are told apart by their order among them.
    const seen = new Map<string, number>();
    const keyOf = (id: string): string => {
        const count = (seen.get(id) ?? 0) + 1;
        seen.set(id, count);
        return count === 1 ? id : `${id}#${count}`;
    };

    this.displayCards().forEach((card, index) => {
        const key = keyOf(card.id);

        if (card.kind === 'single') {
            cells.push({ kind: 'single', key, index, card });
            used = (used + 1) % columns;
            return;
        }

        const split = this.splitBlock(card, columns, used);
        const segments = split.segments;
        used = split.used;
        segments.forEach((segment, part) => {
            cells.push({
                kind: 'block',
                key: `${key}-${part}`,
                index,
                card,
                items: segment.items,
                span: segment.span,
                part:
                    segments.length === 1
                        ? 'whole'
                        : part === 0
                          ? 'start'
                          : part === segments.length - 1
                            ? 'end'
                            : 'middle',
            });
        });
    });

    return cells;
});
```

| `part` | Meaning | Edges |
| --- | --- | --- |
| `whole` | Block is not cut | All corners rounded, solid border |
| `start` | First row of a cut Block | Right side square + dashed |
| `middle` | Any row in between | Both sides square + dashed |
| `end` | Last row of a cut Block | Left side square + dashed |

All pieces of the same Block share one `index`, which is used to light them up together (section 4).

### Cell type

[`ui-playlist-card.interface.ts:80-99`](../src/app/features/playlists/interfaces/ui-playlist-card.interface.ts#L80-L99)

```ts
export type UiPlaylistGridCell =
    | {
          kind: 'single';
          /** Unique key of the cell. */
          key: string;
          /** Index of the card in the playlist's card list. */
          index: number;
          card: UiPlaylistSingleCard;
      }
    | {
          kind: 'block';
          key: string;
          index: number;
          card: UiPlaylistBlockCard;
          /** The Block's items that sit in this cell, in order. */
          items: UiPlaylistSingleCard[];
          /** Columns the cell spans. */
          span: number;
          part: UiPlaylistBlockPart;
      };
```

> ⚠️ **The column count must match.** The `columns` passed to `splitBlock` (`gridColumns`) must be
> the same number as `--grid-columns` on the grid. The pieces are computed in TS, but the browser
> places them with CSS grid auto-placement. If the two numbers differ, rows break in different
> places than the cuts and the dashed edges end up mid-row.

---

## 3. The template

[`playlist-content-management.component.html:179-204`](../src/app/features/playlists/components/single-playlist/components/tabs/playlist-content-management/playlist-content-management.component.html#L179-L204)

```html
@for (cell of gridCells(); track cell.key) {
    @if (cell.kind === 'block') {
        <!-- A Block that does not fit its row is cut here and carries on in the next row -->
        <app-block-card
            data-testid="single-playlist-block-card"
            [items]="cell.items"
            [name]="cell.card.name"
            [color]="cell.card.color ?? 'orange'"
            [part]="cell.part"
            [columns]="cell.span"
            [totalItems]="cell.card.totalContent ?? cell.card.items.length"
            [totalDuration]="cell.card.totalDuration"
            [selectable]="false"
            [active]="hoveredBlockIndex() === cell.index || isMenuOwner(cell.card)"
            [showDetails]="overlayTargetKey(cell) === cell.key"
            (hoverChange)="onBlockHover($event, cell)"
            (menuClick)="onOpenCardMenu(cell.card, $event, cardMenu, cell.key)" />
    } @else {
        <!-- single card -->
    }
}
```

- **`[items]`** takes only this piece's items, not the whole Block's.
- **`[part]` and `[columns]`** come from the cell.
- **`[totalItems]` and `[totalDuration]`** take the whole Block's totals. Without them, each piece's
  overlay would report only its own items.

---

## 4. Hover across pieces (optional)

When a Block is cut, hovering one piece should dim all of them, and only one piece should show the
name, counts and options button. Without this, each piece behaves as its own Block.

[`playlist-content-management.component.ts:149-159, 328-370`](../src/app/features/playlists/components/single-playlist/components/tabs/playlist-content-management/playlist-content-management.component.ts#L149-L159)

```ts
/**
 * Index of the Block being hovered. Held here, not left to `:hover`, so that a Block that wraps
 * onto the next row is dimmed as a whole when either of its pieces is hovered.
 */
protected hoveredBlockIndex = signal<number | null>(null);

/** Key of the Block piece the pointer is actually on. */
protected hoveredSegmentKey = signal<string | null>(null);

/**
 * Records the pointer entering or leaving one piece of a Block.
 *
 * @param hovered - Whether the pointer is on this piece.
 * @param cell - The grid cell for this piece.
 */
protected onBlockHover(hovered: boolean, cell: UiPlaylistGridCell): void {
    this.hoveredBlockIndex.set(hovered ? cell.index : null);

    if (this.isMenuOwner(cell.card)) return;

    if (hovered) {
        this.hoveredSegmentKey.set(cell.key);
    } else if (this.hoveredSegmentKey() === cell.key) {
        this.hoveredSegmentKey.set(null);
    }
}

/**
 * Key of the piece of a Block that should show the overlay's name and menu: the piece the
 * pointer is on, unless it holds only one item and another piece holds more — then the fuller
 * piece shows it instead.
 *
 * @param cell - A piece of the Block being checked.
 */
protected overlayTargetKey(cell: UiPlaylistGridCell & { kind: 'block' }): string | null {
    if (this.isMenuOwner(cell.card) && this.menuSegmentKey()) return this.menuSegmentKey();

    const segments = this.gridCells().filter(
        (c): c is UiPlaylistGridCell & { kind: 'block' } =>
            c.kind === 'block' && c.index === cell.index,
    );

    if (segments.length <= 1) {
        return segments[0]?.key ?? null;
    }

    const fullest = segments.reduce((a, b) => (b.items.length > a.items.length ? b : a));
    const hovered = segments.find((segment) => segment.key === this.hoveredSegmentKey());

    if (hovered) {
        return hovered.items.length <= 1 && fullest.key !== hovered.key
            ? fullest.key
            : hovered.key;
    }

    return this.isMenuOwner(cell.card) ? fullest.key : null;
}
```

`isMenuOwner` and `menuSegmentKey` only keep the overlay up while the 3-dot menu opened from it is
showing. Without a menu, drop those checks.

---

## 5. Inside `app-block-card`

Already shared; nothing to copy. Listed here so the look can be matched or tweaked.

Files: [`block-card.component.ts`](../src/app/shared/components/block-card/block-card.component.ts) ·
[`.html`](../src/app/shared/components/block-card/block-card.component.html) ·
[`.scss`](../src/app/shared/components/block-card/block-card.component.scss) ·
[`block-card.interface.ts`](../src/app/shared/components/block-card/block-card.interface.ts)

### Inputs / outputs

| Input | Default | Purpose |
| --- | --- | --- |
| `items` (required) | — | `BlockCardItem[]` to draw. For a cut Block, only this piece's items |
| `name` | `''` | Shown in the hover overlay |
| `color` | `'orange'` | Preset: `orange` · `red` · `green` · `gray` |
| `customColor` | `null` | Any CSS colour for the border and channel footer, instead of the preset |
| `customTint` | `null` | Tint behind the items. Defaults to 12% of `customColor` |
| `part` | `'whole'` | `whole` · `start` · `middle` · `end` |
| `columns` | `null` | Columns to span. Defaults to 2 per channel + 1 per other item |
| `height` | `null` | Any CSS height. Defaults to `var(--card-height)` |
| `totalItems` | `null` | Overlay count. Defaults to `items.length` |
| `totalDuration` | `null` | Overlay seconds. Defaults to the sum of the items' durations |
| `showOverlay` | `true` | Whether hovering shows the overlay |
| `showMenu` | `true` | Whether the overlay has the options button |
| `selectable` | `true` | Whether the checkbox is offered (only on `whole` / `start`) |
| `selected` | `false` | Whether the checkbox is checked |
| `active` | `false` | Draws as hovered even when the pointer is not on it |
| `showDetails` | `true` | Whether this piece shows the overlay's name, counts and menu |

| Output | Payload | When |
| --- | --- | --- |
| `selectionToggle` | `void` | Checkbox clicked |
| `menuClick` | `MouseEvent` | Options button clicked (propagation stopped) |
| `hoverChange` | `boolean` | Pointer enters (`true`) / leaves (`false`) |

### Host bindings

```ts
host: {
    '[style.grid-column]': '"span " + span()',
    '[style.height]': 'heightValue()',
    '[style.--block-inner-height]': '"calc(" + heightValue() + " - 20px)"',
},
```

The `20px` is the 2px border plus the 8px padding on each side, so the tiles inside fit exactly.

### Colours

```scss
.block-card {
    --block-color: orange;
    --block-tint: rgba(255, 165, 0, 0.12);

    &[data-color='red']   { --block-color: #e73535; --block-tint: rgba(231, 53, 53, 0.12); }
    &[data-color='green'] { --block-color: #3adb30; --block-tint: rgba(58, 219, 48, 0.12); }
    &[data-color='gray']  { --block-color: #777f90; --block-tint: rgba(155, 160, 172, 0.12); }
}
```

The border, the tint and a channel's footer all follow `--block-color` / `--block-tint`.

### Items container

```scss
&__items {
    @apply grid h-full gap-2.5 overflow-hidden rounded-md border-2 border-solid p-2;
    border-color: var(--block-color);
    background-color: var(--block-tint);
    grid-template-columns: repeat(var(--block-columns, 1), minmax(0, 1fr));
    grid-auto-rows: minmax(0, 1fr);
}
```

`--block-columns` is set from `span()` on the inner `.block-card` element.

### Cut edges

These rules produce the "carries on in the next row" look:

```scss
&[data-part='start'] &__items,
&[data-part='middle'] &__items {
    @apply rounded-r-none;
    border-right-style: dashed;
}

&[data-part='end'] &__items,
&[data-part='middle'] &__items {
    @apply rounded-l-none;
    border-left-style: dashed;
}
```

The overlay gets the same `rounded-r-none` / `rounded-l-none` rules so it does not poke out past
the square corners.

### Hover overlay

```scss
&__overlay {
    @apply pointer-events-none absolute inset-0.5 z-30 flex flex-col items-center justify-center rounded bg-black/[.49] text-white opacity-0 backdrop-blur-[4px] transition-opacity duration-200;
}

&--hovered &__overlay {
    @apply pointer-events-auto opacity-100;
}
```

`block-card--hovered` is applied when the pointer is on the card **or** `active` is true.

### Items

- **Image / video:** `ntv-thumbnail-item` at `var(--block-inner-height)`, with its footer
  overridden to 30px (the gallery tile's own footer is 40px).
- **Channel:** `.mini-card--wide` (`grid-column: span 2`). It has a blurred, scaled copy of the
  thumbnail as a backdrop, a 50% black layer over it, the sharp thumbnail centred on top, and a
  30px footer filled with `--block-color`.

### Dark mode

Under `:host-context(.dark)`, the tiles, channel footers, menu button and checkbox move onto
`--dark-surface` / `--dark-bg` / `--dark-border`. The Block's own border and tint stay the same.

---

## Checklist for another component

1. Import `BlockCardComponent` from `@shared/components/block-card/block-card.component`.
2. Make the container a CSS grid with `--grid-columns`, `container-type: inline-size` and
   `--card-height` (section 1).
3. Add `gridColumns`, `splitBlock` and `gridCells` (section 2), using the **same** column count as
   the CSS.
4. Loop over `gridCells()` and pass `items`, `part`, `columns`, `totalItems` and `totalDuration`
   (section 3).
5. Optional: add `hoveredBlockIndex`, `hoveredSegmentKey`, `onBlockHover` and `overlayTargetKey`
   so a cut Block lights up as one (section 4).

Once a second component uses this, move `splitBlock` (and the `gridCells` walk) into a shared util,
e.g. `@shared/utils/block-layout.util.ts`, rather than keeping two copies.
