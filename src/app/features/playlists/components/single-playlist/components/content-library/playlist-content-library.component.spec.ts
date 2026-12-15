import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
    EnvironmentService,
    FilestackUploadService,
    MediaLibraryService,
    SocketService,
} from '@core';
import { AuthService } from '@core/services/auth/auth.service';
import { FolderContentsService } from '@core/services/folder-contents/folder-contents.service';
import { FoldersService } from '@core/services/folders/folders.service';
import { of, Subject } from 'rxjs';
import type { Mock } from 'vitest';

import { PLAYLIST_LIBRARY_DRAG_TYPE } from '@features/playlists/constants';
import { PlaylistContentLibraryComponent } from './playlist-content-library.component';

describe('PlaylistContentLibraryComponent', () => {
    let fixture: ComponentFixture<PlaylistContentLibraryComponent>;
    const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const text = (): string => (root().textContent ?? '').replace(/\s+/g, ' ').trim();

    /** The signed-in user: a dealer by default, since only dealers can create folders */
    const isDealerScoped = signal(true);

    beforeEach(async () => {
        isDealerScoped.set(true);

        await TestBed.configureTestingModule({
            imports: [PlaylistContentLibraryComponent],
            providers: [
                provideZonelessChangeDetection(),
                {
                    provide: AuthService,
                    useValue: {
                        isRoleReady: signal(true),
                        isDealerScoped,
                        getUserId: vi.fn().mockName('getUserId').mockReturnValue('user-1'),
                    },
                },
                {
                    provide: EnvironmentService,
                    useValue: {
                        config: {
                            filestack: { apiKey: 'test-key' },
                            s3: { bucketName: 'test-bucket', region: 'us-east-1' },
                        },
                    },
                },
                {
                    provide: FoldersService,
                    useValue: {
                        getAll: vi
                            .fn()
                            .mockName('getAll')
                            .mockImplementation(() =>
                                of({
                                    data: [
                                        {
                                            folderId: 'f1',
                                            folderName: 'Earth Assets',
                                            contentCount: 3,
                                        },
                                        {
                                            folderId: 'f2',
                                            folderName: 'Gym Assets',
                                            contentCount: 5,
                                        },
                                    ],
                                    meta: {
                                        pagination: { page: 1, totalCount: 128, hasNextPage: true },
                                    },
                                }),
                            ),
                        createFolder: vi
                            .fn()
                            .mockName('createFolder')
                            .mockImplementation(() =>
                                of({
                                    data: {
                                        folderId: 'f-new',
                                        folderName: 'Space',
                                        contentCount: 0,
                                    },
                                }),
                            ),
                    },
                },
                {
                    provide: FolderContentsService,
                    useValue: {
                        getByFolder: vi
                            .fn()
                            .mockName('getByFolder')
                            .mockImplementation(() =>
                                of([
                                    {
                                        contentId: 'c1',
                                        title: 'Rock.jpg',
                                        fileName: 'rock.jpg',
                                        fileType: 'image/jpeg',
                                        url: 'u',
                                    },
                                ]),
                            ),
                        addContent: vi
                            .fn()
                            .mockName('addContent')
                            .mockImplementation(() => of(undefined)),
                    },
                },
                {
                    provide: MediaLibraryService,
                    useValue: {
                        getContents: vi
                            .fn()
                            .mockName('getContents')
                            .mockImplementation(() =>
                                of({
                                    data: [],
                                    meta: {
                                        pagination: { page: 1, totalCount: 0, hasNextPage: false },
                                    },
                                }),
                            ),
                        getDealerContents: vi
                            .fn()
                            .mockName('getDealerContents')
                            .mockImplementation(() =>
                                of({
                                    data: [
                                        {
                                            contentId: 'c2',
                                            title: 'Clip.mp4',
                                            fileName: 'clip.mp4',
                                            fileType: 'video/mp4',
                                            url: 'u',
                                        },
                                    ],
                                    meta: {
                                        pagination: { page: 1, totalCount: 7, hasNextPage: false },
                                    },
                                }),
                            ),
                        getFloatingContents: () =>
                            of({
                                data: [],
                                meta: {
                                    pagination: { page: 1, totalCount: 0, hasNextPage: false },
                                },
                            }),
                        uploadContent: vi
                            .fn()
                            .mockName('uploadContent')
                            .mockImplementation(() => of({ data: { contentId: 'new-c1' } })),
                    },
                },
                // The embedded uploader injects it; uploads arrive already prepared, so no calls
                { provide: FilestackUploadService, useValue: {} },
                {
                    provide: SocketService,
                    useValue: {
                        sendVideoConversionUuid: vi.fn().mockName('sendVideoConversionUuid'),
                    },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(PlaylistContentLibraryComponent);
        fixture.componentRef.setInput('dealerId', 'dealer-1');
        await fixture.whenStable();
    });

    it('lists search, upload, the two flat rows and the folders', () => {
        expect(root().querySelector('input')?.placeholder).toBe('Search Content or Folder');
        expect(text()).toContain('Upload Content');
        expect(text()).toContain('Assigned to Dealer');
        expect(text()).toContain('Floating Contents');
        expect(text()).toContain('Folders(128)');
        expect(text()).toContain('Earth Assets (1)');
        expect(text()).toContain('Showing 2 of 128 folders');
        expect(text()).toContain('Show More...');
    });

    it('navigates into a list and back', async () => {
        (
            root().querySelector(
                '[data-testid="playlist-content-library-dealer"] .ntv-button',
            ) as HTMLElement
        ).click();
        await fixture.whenStable();
        expect(text()).toContain('Assigned to Dealer(7)');
        expect(text()).toContain('Showing 1 of 7 items');
        expect(text()).toContain('Clip.mp4');
        expect(root().querySelector('.card-tag')?.getAttribute('data-type')).toBe('video');

        (
            root().querySelector(
                '[data-testid="playlist-content-library-back"] .ntv-button',
            ) as HTMLElement
        ).click();
        await fixture.whenStable();
        expect(text()).toContain('Folders(128)');
    });

    it('opens a folder with its name and count, and filters by the search', async () => {
        const rows = root().querySelectorAll<HTMLElement>(
            '[data-testid="playlist-content-library-folders"] .ntv-button',
        );
        rows[0].click();
        await fixture.whenStable();
        expect(text()).toContain('Earth Assets(1)');
        expect(text()).toContain('Rock.jpg');

        const input = root().querySelector('input') as HTMLInputElement;
        input.value = 'zzz';
        input.dispatchEvent(new Event('input'));
        await fixture.whenStable();
        expect(text()).not.toContain('Rock.jpg');
    });

    it('collapses the folders', async () => {
        (
            root().querySelector(
                '[data-testid="playlist-content-library-folders-toggle"] .ntv-button',
            ) as HTMLElement
        ).click();
        await fixture.whenStable();
        expect(text()).not.toContain('Earth Assets');
    });

    it('shows the floating list with its own Showing footer', async () => {
        (
            root().querySelector(
                '[data-testid="playlist-content-library-floating"] .ntv-button',
            ) as HTMLElement
        ).click();
        await fixture.whenStable();
        expect(text()).toContain('Floating Contents(0)');
        expect(text()).toContain('Showing 0 of 0 items');
        expect(text()).toContain('No content found');
    });

    it('counts each folder from its real contents', () => {
        expect(text()).toContain('Earth Assets (1)');
        expect(text()).toContain('Gym Assets (1)');
    });

    it('loads the folders once and counts each folder once', async () => {
        const folders = TestBed.inject(FoldersService) as unknown as {
            getAll: Mock;
        };
        const contents = TestBed.inject(FolderContentsService) as unknown as {
            getByFolder: Mock;
        };
        expect(folders.getAll).toHaveBeenCalledTimes(1);
        expect(contents.getByFolder).toHaveBeenCalledTimes(2);

        fixture.componentRef.setInput('dealerId', 'dealer-2');
        await fixture.whenStable();
        expect(folders.getAll).toHaveBeenCalledTimes(1);
        expect(contents.getByFolder).toHaveBeenCalledTimes(2);
    });

    it('reuses the contents fetched for the count when a folder is opened', async () => {
        const contents = TestBed.inject(FolderContentsService) as unknown as {
            getByFolder: Mock;
        };
        const rows = root().querySelectorAll<HTMLElement>(
            '[data-testid="playlist-content-library-folders"] .ntv-button',
        );
        rows[0].click();
        await fixture.whenStable();

        expect(text()).toContain('Rock.jpg');
        expect(contents.getByFolder).toHaveBeenCalledTimes(2);
    });

    it('shows a folder 10 at a time', async () => {
        const many = Array.from({ length: 25 }, (_, i) => ({
            contentId: 'm' + i,
            title: 'Item ' + i,
            fileName: 'item' + i + '.png',
            fileType: 'image/png',
            url: 'u',
        }));
        (fixture.componentInstance as any).folderContents.set('f1', many);
        const rows = root().querySelectorAll<HTMLElement>(
            '[data-testid="playlist-content-library-folders"] .ntv-button',
        );
        rows[0].click();
        await fixture.whenStable();

        expect(root().querySelectorAll('.content-library__item').length).toBe(10);
        expect(text()).toContain('Earth Assets(25)');
        expect(text()).toContain('Showing 10 of 25 items');

        (
            root().querySelector(
                '[data-testid="playlist-content-library-items-footer"] button',
            ) as HTMLElement
        ).click();
        await fixture.whenStable();
        expect(root().querySelectorAll('.content-library__item').length).toBe(20);
        expect(text()).toContain('Showing 20 of 25 items');

        (
            root().querySelector(
                '[data-testid="playlist-content-library-items-footer"] button',
            ) as HTMLElement
        ).click();
        await fixture.whenStable();
        expect(text()).toContain('Showing 25 of 25 items');
        expect(
            root().querySelector('[data-testid="playlist-content-library-items-footer"] button'),
        ).toBeNull();
    });

    it('asks for the contents assigned to the playlist dealer', async () => {
        const media = TestBed.inject(MediaLibraryService) as unknown as {
            getDealerContents: Mock;
        };
        (
            root().querySelector(
                '[data-testid="playlist-content-library-dealer"] .ntv-button',
            ) as HTMLElement
        ).click();
        await fixture.whenStable();

        expect(media.getDealerContents).toHaveBeenCalledWith(
            'dealer-1',
            expect.objectContaining({ page: 1, limit: 10 }),
        );
    });

    it('searches the dealer list by a title filter on the plain list, scoped to the dealer', async () => {
        const media = TestBed.inject(MediaLibraryService) as unknown as {
            getContents: Mock;
            getDealerContents: Mock;
        };
        const component = fixture.componentInstance;

        component['onOpenDealer']();
        await fixture.whenStable();
        media.getDealerContents.mockClear();

        component['searchTerm'].set('image-');
        component['loadItems']();

        expect(media.getDealerContents).not.toHaveBeenCalled();
        expect(media.getContents).toHaveBeenCalledTimes(1);
        expect(media.getContents).toHaveBeenCalledWith({
            dealerId: 'dealer-1',
            excludeFoldered: false,
            filters: { title: { _ilike: 'image-' } },
            page: 1,
            limit: 10,
        });
    });

    describe('adding content', () => {
        const openFolder = async (): Promise<void> => {
            root()
                .querySelectorAll<HTMLElement>(
                    '[data-testid="playlist-content-library-folders"] .ntv-button',
                )[0]
                .click();
            await fixture.whenStable();
        };

        it('emits the row of a clicked "+"', async () => {
            const added: unknown[] = [];
            fixture.componentInstance.contentAdd.subscribe((items) => added.push(items));
            await openFolder();

            (
                root().querySelector(
                    '[data-testid="playlist-content-library-add"] .ntv-button',
                ) as HTMLElement
            ).click();

            expect(added).toEqual([
                [expect.objectContaining({ id: 'c1', name: 'Rock.jpg', type: 'image' })],
            ]);
        });

        it('emits every content of the folder from "Add all +", and only inside a folder', async () => {
            const added: unknown[][] = [];
            fixture.componentInstance.contentAdd.subscribe((items) => added.push(items));
            expect(
                root().querySelector('[data-testid="playlist-content-library-add-all"]'),
            ).toBeNull();

            await openFolder();
            (
                root().querySelector(
                    '[data-testid="playlist-content-library-add-all"] .ntv-button',
                ) as HTMLElement
            ).click();

            expect(added.length).toBe(1);
            expect(added[0].length).toBe(1);
        });

        it('carries the dragged row in the drag data', async () => {
            await openFolder();
            const store: Record<string, string> = {};
            const event = new Event('dragstart') as DragEvent;
            Object.defineProperty(event, 'dataTransfer', {
                value: { setData: (type: string, data: string) => (store[type] = data) },
            });

            root()
                .querySelector('[data-testid="playlist-content-library-item"]')
                ?.dispatchEvent(event);

            expect(JSON.parse(store[PLAYLIST_LIBRARY_DRAG_TYPE]).id).toBe('c1');
        });

        it('reports the row on drag start, and reports drag end, so the grid can preview it', async () => {
            await openFolder();
            const started: {
                id: string;
            }[] = [];
            let ended = 0;
            fixture.componentInstance.itemDragStart.subscribe((item) => started.push(item));
            fixture.componentInstance.itemDragEnd.subscribe(() => ended++);

            const row = root().querySelector(
                '[data-testid="playlist-content-library-item"]',
            ) as HTMLElement;
            const dragstart = new Event('dragstart') as DragEvent;
            Object.defineProperty(dragstart, 'dataTransfer', {
                value: { setData: () => undefined },
            });
            row.dispatchEvent(dragstart);
            row.dispatchEvent(new Event('dragend'));

            expect(started.map((item) => item.id)).toEqual(['c1']);
            expect(ended).toBe(1);
        });
    });

    describe('upload content', () => {
        const openSpecificFolderTab = async (): Promise<void> => {
            (
                root().querySelector(
                    '[data-testid="playlist-content-library-upload"] .ntv-button',
                ) as HTMLElement
            ).click();
            await fixture.whenStable();

            const tabs = root().querySelectorAll<HTMLElement>('.uploader__tab');
            tabs[tabs.length - 1].click();
            await fixture.whenStable();
        };

        it('opens the uploader with a Specific Folder tab', async () => {
            expect(root().querySelector('ntv-uploader')).toBeNull();

            await openSpecificFolderTab();

            expect(root().querySelector('ntv-uploader')).toBeTruthy();
            expect(text()).toContain('Specific Folder');
            expect(text()).toContain('Group these into one folder');
        });

        it('shows the folder picker in that tab, with the folders and their counts', async () => {
            await openSpecificFolderTab();

            expect(
                root().querySelector('[data-testid="playlist-upload-folder-dropdown"]'),
            ).toBeTruthy();
            const options = (fixture.componentInstance as any).uploadFolderOptions();
            expect(
                options.map((option: { label: string; description: string }) => [
                    option.label,
                    option.description,
                ]),
            ).toEqual([
                ['Earth Assets', '1 content'],
                ['Gym Assets', '1 content'],
            ]);
        });

        it('lists each folder in the open dropdown with its count beside the name', async () => {
            await openSpecificFolderTab();

            (root().querySelector('ntv-dropdown button') as HTMLElement).click();
            await fixture.whenStable();

            const rows = Array.from(
                root().querySelectorAll('.dropdown__option-text'),
            ) as HTMLElement[];
            expect(
                rows.map((row) => row.querySelector('.dropdown__option-label')?.textContent),
            ).toEqual(['Earth Assets', 'Gym Assets']);
            expect(
                rows.map((row) =>
                    row.querySelector('.dropdown__option-description')?.textContent?.trim(),
                ),
            ).toEqual(['1 content', '1 content']);
            expect(getComputedStyle(rows[0]).flexDirection).toBe('row');
        });

        it('shows no checkmark on the picked folder, and keeps its count legible', async () => {
            await openSpecificFolderTab();
            (root().querySelector('ntv-dropdown button') as HTMLElement).click();
            await fixture.whenStable();

            (root().querySelectorAll('.dropdown__option')[0] as HTMLElement).click();
            await fixture.whenStable();
            (root().querySelector('ntv-dropdown button') as HTMLElement).click();
            await fixture.whenStable();

            const selected = root().querySelector('.dropdown__option.selected') as HTMLElement;
            expect(selected.querySelector('.dropdown__check')).toBeNull();
            expect(
                getComputedStyle(
                    selected.querySelector('.dropdown__option-description') as HTMLElement,
                ).color,
            ).toBe('rgb(155, 160, 172)');
        });

        it('does not offer New Folder to an admin, only to a dealer', async () => {
            isDealerScoped.set(false);
            await openSpecificFolderTab();

            expect(
                root().querySelector('[data-testid="playlist-upload-folder-dropdown"]'),
            ).toBeTruthy();
            expect(root().querySelector('[data-testid="playlist-upload-folder-new"]')).toBeNull();

            (fixture.componentInstance as any).onUploadFolderCreate('Sneaky');
            expect((fixture.componentInstance as any).uploadFolderOptions().length).toBe(2);
        });

        it('opens the new folder field, saves it as a real folder via FoldersService, and picks it', async () => {
            const folders = TestBed.inject(FoldersService) as unknown as {
                createFolder: Mock;
            };
            await openSpecificFolderTab();

            (
                root().querySelector('[data-testid="playlist-upload-folder-new"]') as HTMLElement
            ).click();
            await fixture.whenStable();

            const input = root().querySelector(
                '[data-testid="playlist-upload-folder-name"]',
            ) as HTMLInputElement;
            input.value = 'Space';
            input.dispatchEvent(new Event('input'));
            await fixture.whenStable();
            (
                root().querySelector('[data-testid="playlist-upload-folder-save"]') as HTMLElement
            ).click();
            await fixture.whenStable();

            expect(folders.createFolder).toHaveBeenCalledWith({
                folderName: 'Space',
                ownerId: 'dealer-1',
                createdBy: 'user-1',
            });
            expect((fixture.componentInstance as any).uploadFolderId()).toBe('f-new');
            expect(
                (fixture.componentInstance as any)
                    .uploadFolderOptions()
                    .map((option: { label: string; description: string }) => [
                        option.label,
                        option.description,
                    ]),
            ).toContainEqual(['Space', '0 contents']);
            expect(root().querySelector('[data-testid="playlist-upload-folder-name"]')).toBeNull();
        });

        it('blocks saving a name that already matches an existing folder, case- and whitespace-insensitively', async () => {
            const folders = TestBed.inject(FoldersService) as unknown as {
                createFolder: Mock;
            };
            await openSpecificFolderTab();

            (
                root().querySelector('[data-testid="playlist-upload-folder-new"]') as HTMLElement
            ).click();
            await fixture.whenStable();

            const input = root().querySelector(
                '[data-testid="playlist-upload-folder-name"]',
            ) as HTMLInputElement;
            input.value = '  earth assets  ';
            input.dispatchEvent(new Event('input'));
            await fixture.whenStable();

            expect(text()).toContain('A folder with this name already exists');
            expect(
                (
                    root().querySelector(
                        '[data-testid="playlist-upload-folder-save"]',
                    ) as HTMLButtonElement
                ).disabled,
            ).toBe(true);

            (
                root().querySelector('[data-testid="playlist-upload-folder-save"]') as HTMLElement
            ).click();
            await fixture.whenStable();

            expect(folders.createFolder).not.toHaveBeenCalled();
            expect(
                root().querySelector('[data-testid="playlist-upload-folder-name"]'),
            ).toBeTruthy();
        });
    });

    describe('uploading a file', () => {
        /** A minimal image upload, shaped like the pantry uploader's `onUploadSuccess` payload. */
        const imageUpload = () => ({
            file: {
                id: 'upload-1',
                currentName: 'rock',
                extension: 'jpg',
                mimeType: 'image/jpeg',
                size: 1024,
                uuid: 'uuid-1',
                s3Url: 'https://cdn/rock.jpg',
                url: 'https://cdn/rock.jpg',
            },
            media: {
                isVideo: false,
                isConverted: true,
                thumbnail: 'https://cdn/rock.jpg',
                duration: 0,
                metadata: '{"upload":{"provider":"filestack","handleId":"h1"}}',
                isPosterPending: false,
            },
            cb: vi.fn().mockName('cb'),
        });

        it('saves the upload as content owned by the playlist dealer, with no folder link when none is picked', async () => {
            const media = TestBed.inject(MediaLibraryService) as unknown as {
                uploadContent: Mock;
            };
            const folderContents = TestBed.inject(FolderContentsService) as unknown as {
                addContent: Mock;
            };
            const upload = imageUpload();

            (fixture.componentInstance as any).onUploadFile(upload);
            await Promise.resolve();
            await fixture.whenStable();

            expect(media.uploadContent).toHaveBeenCalledWith({
                title: 'rock',
                ownerId: 'dealer-1',
                fileName: 'rock.jpg',
                fileSize: 1024,
                fileType: 'image/jpeg',
                url: 'https://cdn/rock.jpg',
                duration: 0,
                thumbnail: 'https://cdn/rock.jpg',
                isConverted: true,
                isProtected: false,
                uuid: undefined,
                metadata: '{"upload":{"provider":"filestack","handleId":"h1"}}',
                isChannel: false,
                contentAssignments: { dealerId: 'dealer-1' },
            });
            expect(folderContents.addContent).not.toHaveBeenCalled();
            expect(upload.cb).toHaveBeenCalledWith('upload-1', 'https://cdn/rock.jpg');
        });

        it('also links the upload into the folder picked in the uploader', async () => {
            const folderContents = TestBed.inject(FolderContentsService) as unknown as {
                addContent: Mock;
            };
            (fixture.componentInstance as any).uploadFolderId.set('f1');
            const upload = imageUpload();

            (fixture.componentInstance as any).onUploadFile(upload);
            await Promise.resolve();
            await fixture.whenStable();

            expect(folderContents.addContent).toHaveBeenCalledWith({
                folderId: 'f1',
                contentId: 'new-c1',
                createdBy: 'user-1',
            });
        });

        it('navigates to the folder the upload landed in, so the user can see it arrived', async () => {
            (fixture.componentInstance as any).uploadFolderId.set('f1');
            const upload = imageUpload();

            (fixture.componentInstance as any).onUploadFile(upload);
            await Promise.resolve();
            await fixture.whenStable();

            expect((fixture.componentInstance as any).view()).toBe('folder');
            expect((fixture.componentInstance as any).activeFolder()?.folderId).toBe('f1');
        });

        it('navigates to Assigned to Dealer when the upload had no folder picked', async () => {
            const upload = imageUpload();

            (fixture.componentInstance as any).onUploadFile(upload);
            await Promise.resolve();
            await fixture.whenStable();

            expect((fixture.componentInstance as any).view()).toBe('dealer');
        });
    });

    describe('forgetting a stale Specific Folder pick', () => {
        it('clears uploadFolderId when the uploader is opened, so an earlier pick cannot carry over', () => {
            const cmp = fixture.componentInstance as any;
            cmp.uploadFolderId.set('f1');

            cmp.onOpenUploader();

            expect(cmp.uploadFolderId()).toBeNull();
        });

        it('clears uploadFolderId when the uploader closes', () => {
            const cmp = fixture.componentInstance as any;
            cmp.uploadFolderId.set('f1');

            cmp.onUploaderClose();

            expect(cmp.uploadFolderId()).toBeNull();
        });
    });

    describe('requiring a folder on the Specific Folder tab', () => {
        it('shows the "pick a folder" error when the uploader blocks a confirm', async () => {
            const cmp = fixture.componentInstance as any;
            (
                root().querySelector(
                    '[data-testid="playlist-content-library-upload"] .ntv-button',
                ) as HTMLElement
            ).click();
            await fixture.whenStable();
            const tabs = root().querySelectorAll<HTMLElement>('.uploader__tab');
            tabs[tabs.length - 1].click();
            await fixture.whenStable();

            cmp.onUploadBlocked();
            await fixture.whenStable();

            expect(cmp.showUploadFolderRequired()).toBe(true);
            expect(
                root().querySelector(
                    '[data-testid="playlist-content-library-upload-folder-required"]',
                ),
            ).toBeTruthy();
        });

        it('clears the error the moment a folder is picked', async () => {
            const cmp = fixture.componentInstance as any;
            cmp.onUploadBlocked();
            await fixture.whenStable();
            expect(cmp.showUploadFolderRequired()).toBe(true);

            cmp.uploadFolderId.set('f1');
            await fixture.whenStable();

            expect(cmp.showUploadFolderRequired()).toBe(false);
        });

        it('resets the error when the uploader opens or closes', async () => {
            const cmp = fixture.componentInstance as any;
            cmp.onUploadBlocked();
            await fixture.whenStable();

            cmp.onOpenUploader();
            expect(cmp.showUploadFolderRequired()).toBe(false);

            cmp.onUploadBlocked();
            cmp.onUploaderClose();
            expect(cmp.showUploadFolderRequired()).toBe(false);
        });
    });

    describe('loading overlays', () => {
        /** The fixture built by the last {@link buildWith} call, since this suite makes its own. */
        let localFixture: ComponentFixture<PlaylistContentLibraryComponent>;

        /** A fresh fixture whose given service call resolves only when its Subject emits. */
        const buildWith = async (services: {
            getAll?: () => any;
            getByFolder?: () => any;
            getDealerContents?: () => any;
            getFloatingContents?: () => any;
        }): Promise<HTMLElement> => {
            await TestBed.resetTestingModule();
            await TestBed.configureTestingModule({
                imports: [PlaylistContentLibraryComponent],
                providers: [
                    provideZonelessChangeDetection(),
                    {
                        provide: AuthService,
                        useValue: { isRoleReady: signal(true), isDealerScoped: signal(true) },
                    },
                    {
                        provide: EnvironmentService,
                        useValue: { config: { filestack: { apiKey: 'test-key' } } },
                    },
                    {
                        provide: FoldersService,
                        useValue: {
                            getAll:
                                services.getAll ??
                                (() =>
                                    of({
                                        data: [],
                                        meta: {
                                            pagination: {
                                                page: 1,
                                                totalCount: 0,
                                                hasNextPage: false,
                                            },
                                        },
                                    })),
                        },
                    },
                    {
                        provide: FolderContentsService,
                        useValue: { getByFolder: services.getByFolder ?? (() => of([])) },
                    },
                    {
                        provide: MediaLibraryService,
                        useValue: {
                            getDealerContents:
                                services.getDealerContents ??
                                (() =>
                                    of({
                                        data: [],
                                        meta: {
                                            pagination: {
                                                page: 1,
                                                totalCount: 0,
                                                hasNextPage: false,
                                            },
                                        },
                                    })),
                            getFloatingContents:
                                services.getFloatingContents ??
                                (() =>
                                    of({
                                        data: [],
                                        meta: {
                                            pagination: {
                                                page: 1,
                                                totalCount: 0,
                                                hasNextPage: false,
                                            },
                                        },
                                    })),
                        },
                    },
                    { provide: FilestackUploadService, useValue: {} },
                    {
                        provide: SocketService,
                        useValue: { sendVideoConversionUuid: () => undefined },
                    },
                ],
            }).compileComponents();

            localFixture = TestBed.createComponent(PlaylistContentLibraryComponent);
            localFixture.componentRef.setInput('dealerId', 'dealer-1');
            await localFixture.whenStable();
            return localFixture.nativeElement as HTMLElement;
        };

        it('shows the same overlay as the table while the folder list loads, then hides it', async () => {
            const folders$ = new Subject<unknown>();
            const el = await buildWith({ getAll: () => folders$ });

            const overlay = (): Element | null =>
                el.querySelector('[data-testid="playlist-content-library-folders-loading"]');
            expect(overlay()).toBeTruthy();
            expect(el.querySelector('.content-library__loading-spinner')).toBeTruthy();

            folders$.next({
                data: [{ folderId: 'f1', folderName: 'Earth', contentCount: 0 }],
                meta: { pagination: { page: 1, totalCount: 1, hasNextPage: false } },
            });
            folders$.complete();
            await localFixture.whenStable();

            expect(overlay()).toBeNull();
        });

        it('shows the item-list overlay while a list opens, then hides it once it arrives', async () => {
            const dealer$ = new Subject<unknown>();
            const el = await buildWith({ getDealerContents: () => dealer$ });
            const overlay = (): Element | null =>
                el.querySelector('[data-testid="playlist-content-library-items-loading"]');

            (
                el.querySelector(
                    '[data-testid="playlist-content-library-dealer"] .ntv-button',
                ) as HTMLElement
            ).click();
            await localFixture.whenStable();
            expect(overlay()).toBeTruthy();

            dealer$.next({
                data: [{ contentId: 'c1', title: 'Rock.jpg', fileType: 'image/jpeg', url: 'u' }],
                meta: { pagination: { page: 1, totalCount: 1, hasNextPage: false } },
            });
            dealer$.complete();
            await localFixture.whenStable();

            expect(overlay()).toBeNull();
            expect(el.textContent).toContain('Rock.jpg');
        });

        it('shows the item-list overlay again while a next page of items loads in', async () => {
            const page$ = new Subject<unknown>();
            let call = 0;
            const el = await buildWith({
                getDealerContents: () =>
                    call++ === 0
                        ? of({
                              data: [
                                  {
                                      contentId: 'c1',
                                      title: 'One.jpg',
                                      fileType: 'image/jpeg',
                                      url: 'u',
                                  },
                              ],
                              meta: { pagination: { page: 1, totalCount: 2, hasNextPage: true } },
                          })
                        : page$,
            });
            const overlay = (): Element | null =>
                el.querySelector('[data-testid="playlist-content-library-items-loading"]');

            (
                el.querySelector(
                    '[data-testid="playlist-content-library-dealer"] .ntv-button',
                ) as HTMLElement
            ).click();
            await localFixture.whenStable();
            expect(overlay()).toBeNull();

            (
                el.querySelector(
                    '[data-testid="playlist-content-library-items-footer"] button',
                ) as HTMLElement
            ).click();
            await localFixture.whenStable();
            expect(overlay()).toBeTruthy();

            page$.next({
                data: [{ contentId: 'c2', title: 'Two.jpg', fileType: 'image/jpeg', url: 'u' }],
                meta: { pagination: { page: 2, totalCount: 2, hasNextPage: false } },
            });
            page$.complete();
            await localFixture.whenStable();
            expect(overlay()).toBeNull();
        });
    });
});
