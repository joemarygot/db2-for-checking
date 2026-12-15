import { FolderMenuAction, UiMediaFolder } from '../interfaces';

/**
 * Resolves a folder menu row's label for a given folder.
 *
 * @param action - The menu row.
 * @param folder - The folder the menu belongs to.
 * @returns `Assign` for the reassign row until the folder has both a host and an advertiser,
 * otherwise the row's own label.
 */
export function folderMenuLabel(action: FolderMenuAction, folder: UiMediaFolder): string {
    if (action.id !== 'reassign') return action.label;
    return isFolderFullyAssigned(folder) ? action.label : 'Assign';
}

/**
 * Whether a folder already has both a host and an advertiser assigned.
 *
 * @param folder - The folder to check.
 * @returns True when both are set — the reassign flow reads as "Reassign", otherwise "Assign".
 */
export function isFolderFullyAssigned(folder: UiMediaFolder | null): boolean {
    return !!(folder?.hostLocationId && folder?.advertiserId);
}
