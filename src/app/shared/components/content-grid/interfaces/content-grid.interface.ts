// ─────────────────────────────────────────────────────────────────────────────
// block-grid.models.ts
// ─────────────────────────────────────────────────────────────────────────────

export interface BlockGridItem {
    /** Unique identifier */
    id: string;
    /** The block key this item belongs to, or null if it's a solo item */
    block: string | null;
    /** Any additional data you want to pass through to your thumbnail template */
    [key: string]: unknown;
}

export interface BlockDef {
    /** Display label shown on the block overlay tag */
    label: string;
    /** Hex color for the block border, tag, and tint */
    color: string;
}

// ── Internal slot types (used by the component, not exposed publicly) ─────────

export interface SlotSolo {
    type: 'solo';
    item: BlockGridItem;
}

export interface SlotBlock {
    type: 'block';
    blockId: string;
    items: BlockGridItem[];
}

export type Slot = SlotSolo | SlotBlock;

// ── Event emitted after a successful reorder ──────────────────────────────────

export interface BlockGridReorderEvent {
    /** The new flat ordered array after the drag-and-drop */
    items: BlockGridItem[];
    /** The slot (solo item or block) that was moved */
    movedSlot: Slot;
}

// ── Per-cell context exposed to the item template ─────────────────────────────

export interface BlockGridCellContext {
    /** The item data to render */
    $implicit: BlockGridItem;
    /** True if this item belongs to a block */
    inBlock: boolean;
    /** The block definition (color, label) — null for solo items */
    blockDef: BlockDef | null;
}
