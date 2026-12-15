import { ThumbnailAction } from '@ntv360/component-pantry';

/**
 * An option in the folder preview content item's native context menu.
 *
 * @remarks
 * Widens the pantry's action with a sprite icon name, since the folder menu draws its own rows
 * through a `contextMenuItemTemplate` instead of the pantry's default `icon` HTML.
 */
export interface FolderContentAction extends ThumbnailAction {
    /** Sprite symbol id rendered by the menu row template. */
    iconKey: string;
}

/** Actions in a folder card's ellipsis menu. */
export type FolderMenuActionId = 'rename' | 'reassign' | 'duplicate' | 'delete';

/** A row in a folder card's ellipsis menu. */
export interface FolderMenuAction {
    /** Which action the row triggers. */
    id: FolderMenuActionId;

    /** Row label. */
    label: string;

    /** Sprite symbol id for the row icon. */
    iconKey: string;

    /** Whether the row is styled as destructive. */
    isDanger?: boolean;
}

/** Row colors for the folder content actions menu. */
export interface FolderContentMenuColors {
    /** Accent the default rows' icons are drawn in. */
    readonly icon: string;

    /** Default row label color. */
    readonly label: string;
}
