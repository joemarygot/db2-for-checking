/** Shared Imports */
import { TableAction, TableColumn } from '@shared/interfaces';

/**
 * Fallback rendered in the "Created by" cell.
 *
 * @remarks
 * `GET /api/channels` resolves the creator server-side and returns it as `createdByName`,
 * which is what the column shows. This is only reached when that field is absent — `createdBy`
 * on its own is a bare user id that does not resolve against the users table, so it is never
 * rendered. See `resolveUploaderName` in `channels-list.utils.ts`.
 */
export const CREATED_BY_PLACEHOLDER: string = '—';

/**
 * Column definitions for the channels table.
 *
 * @remarks
 * Uses this app's `TableColumn` (from `@shared/interfaces`), not pantry's, so the list
 * renders through the shared `app-table` and matches every other list page, with
 * `type: 'actions'` for the trailing ellipsis menu.
 *
 * The thumbnail and genre cells are left untyped on purpose — both are supplied by an
 * `ntvTableCell` template. Genre so each pill can carry the per-genre colours the API returns,
 * which a static `colorMap` cannot express; thumbnail so a dead image URL falls back to the
 * placeholder frame instead of the browser's broken-image glyph, which `type: 'image'` leaves
 * on show. Neither carries `hasRedirect` — their templates own the click that opens the
 * channel, since a custom cell replaces the built-in markup that would otherwise wire it.
 */
export const CHANNELS_LIST_COLUMNS: TableColumn[] = [
    // 100px thumbnail plus the cell's 15px horizontal padding either side, and a few px of
    // slack so a sub-pixel rounding does not shave the corner — the content box is clipped at
    // `width - 2 * padding`, so the old 120px cut 10px off the image.
    { field: 'thumbnail', header: 'Thumbnail', width: '136px' },
    {
        field: 'name',
        header: 'Channel Name',
        width: '280px',
        hasRedirect: true,
        noCapitalize: true,
    },
    { field: 'genre', header: 'Genre', width: '180px', noCapitalize: true },
    { field: 'duration', header: 'Duration', width: '160px' },
    { field: 'uploadDate', header: 'Upload Date', width: '170px' },
    { field: 'uploader', header: 'Created by', width: '150px', noCapitalize: true },
    { field: 'totalContents', header: 'Total Contents', width: '130px' },
    {
        // Wide enough for three 24px chips and their gaps (80px) plus the cell's 15px
        // horizontal padding either side. The cell content box is clipped at
        // `width - 2 * padding`, so a narrower column cuts the delete chip in half.
        field: 'actions',
        header: 'Actions',
        width: '116px',
        minWidth: '116px',
        type: 'actions',
    },
];

/**
 * Row actions.
 *
 * @remarks
 * Kept separate from the column so the component can drop the Actions column for
 * dealer-scoped roles.
 *
 * `icon` values are sprite ids from `assets/icons/icons-sprite.svg`, not `SVG_ICONS` keys —
 * the table falls back to the raw id when the key is absent, which is how these were already
 * referenced.
 *
 * Opening a channel from the list is the thumbnail/name cell's `hasRedirect` click (see
 * {@link CHANNELS_LIST_COLUMNS}), same destination as the grid view's thumbnail click.
 *
 * Figma "Actions" cell (node 6058:98955): bare 14px pen-to-square + trash icons, no
 * background chip, gap-10.
 */
export const CHANNELS_LIST_ACTIONS: Record<'edit' | 'delete', TableAction> = {
    /** Information/Main */
    edit: {
        icon: 'pencil-square',
        name: 'edit',
        color: '#095AF3',
        size: 14,
    },
    /** Accent/Action red */
    delete: {
        icon: 'trash',
        name: 'delete',
        color: '#D10334',
        size: 14,
    },
} as const;
