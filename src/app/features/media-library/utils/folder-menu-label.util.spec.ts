/** Local Imports */
import { FolderMenuAction, UiMediaFolder } from '../interfaces';
import { folderMenuLabel, isFolderFullyAssigned } from './folder-menu-label.util';

describe('folderMenuLabel', () => {
    const folder = (ids: Partial<UiMediaFolder>): UiMediaFolder =>
        ({ folderId: 'folder-1', name: 'Lobby', ...ids }) as UiMediaFolder;
    const reassign = { id: 'reassign', label: 'Reassign', iconKey: 'swap' } as FolderMenuAction;

    it('[E12] keeps the label of other actions, and offers "Assign" until a folder has both a host and an advertiser', () => {
        const rename = { id: 'rename', label: 'Rename', iconKey: 'edit' } as FolderMenuAction;

        expect(folderMenuLabel(rename, folder({}))).toBe('Rename');
        expect(
            folderMenuLabel(reassign, folder({ hostLocationId: 'h-1', advertiserId: 'a-1' })),
        ).toBe('Reassign');
        expect(folderMenuLabel(reassign, folder({ hostLocationId: 'h-1' }))).toBe('Assign');
        expect(folderMenuLabel(reassign, folder({ advertiserId: 'a-1' }))).toBe('Assign');
        expect(folderMenuLabel(reassign, folder({}))).toBe('Assign');
    });
});

describe('isFolderFullyAssigned', () => {
    const folder = (ids: Partial<UiMediaFolder>): UiMediaFolder =>
        ({ folderId: 'folder-1', name: 'Lobby', ...ids }) as UiMediaFolder;

    it('[E12] is true only when the folder has both a host and an advertiser', () => {
        expect(isFolderFullyAssigned(null)).toBe(false);
        expect(isFolderFullyAssigned(folder({}))).toBe(false);
        expect(isFolderFullyAssigned(folder({ hostLocationId: 'h-1' }))).toBe(false);
        expect(isFolderFullyAssigned(folder({ advertiserId: 'a-1' }))).toBe(false);
        expect(isFolderFullyAssigned(folder({ hostLocationId: 'h-1', advertiserId: 'a-1' }))).toBe(
            true,
        );
    });
});
