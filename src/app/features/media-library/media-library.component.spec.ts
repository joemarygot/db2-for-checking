import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EMPTY, of } from 'rxjs';

/** Resolves `new Image()` loads on the next microtask, so poster polling settles at once. */
class ImmediateLoadImage {
    public onload: (() => void) | null = null;
    public onerror: (() => void) | null = null;
    public set src(_value: string) {
        queueMicrotask(() => this.onload?.());
    }
}

import {
    AdvertisersService,
    EnvironmentService,
    FolderContentsService,
    FoldersService,
    HostsService,
    MediaLibraryService,
    SocketService,
} from '@core';
import { AuthService } from '@core/services/auth/auth.service';
import { ToastService } from '@shared/components/toast/toast.service';

import { ApiContent } from '@core/services/media-library/media-library.interface';

import { UiMediaFolder } from './interfaces';
import { MediaLibraryComponent } from './media-library.component';

/** Builds a minimal raw content record, with sensible defaults. */
const apiContent = (overrides: Partial<ApiContent> = {}): ApiContent =>
    ({
        contentId: 'content-1',
        title: 'Alpha',
        ownerId: 'owner-1',
        ownerName: 'Owner',
        fileName: 'alpha.jpg',
        fileType: 'image/jpeg',
        fileSize: 1024,
        duration: 0,
        url: 'https://bucket.s3.amazonaws.com/alpha.jpg',
        thumbnail: 'https://bucket.s3.amazonaws.com/alpha-thumb.jpg',
        isProtected: false,
        isConverted: true,
        metadata: {},
        ...overrides,
    }) as ApiContent;

describe('MediaLibraryComponent', () => {
    let component: MediaLibraryComponent;
    let fixture: ComponentFixture<MediaLibraryComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [MediaLibraryComponent],
            providers: [
                { provide: EnvironmentService, useValue: { config: { s3: {} } } },
                {
                    provide: SocketService,
                    useValue: {
                        connect: vi.fn(),
                        sendViewPageAction: vi.fn(),
                        conversionComplete$: EMPTY,
                        pendingConversions$: of(new Set<string>()),
                    },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(MediaLibraryComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('mapApiContentToUi thumbnail', () => {
        it('[E1] routes the thumbnail through the BFF thumbnail route when ready', () => {
            const mapped = (component as any).mapApiContentToUi(apiContent());

            expect(mapped.thumbnail).toBe(
                `/api/media/thumbnail?src=${encodeURIComponent('https://bucket.s3.amazonaws.com/alpha-thumb.jpg')}&w=400`,
            );
        });

        it('[E2] leaves the thumbnail undefined while waiting for the poster', () => {
            (component as any).contentIdsWaitingForPoster.set(new Set(['content-1']));

            const mapped = (component as any).mapApiContentToUi(apiContent());

            expect(mapped.thumbnail).toBeUndefined();
        });

        it('[E3] leaves the thumbnail undefined while a triggered conversion is still pending', () => {
            const mapped = (component as any).mapApiContentToUi(
                apiContent({ isConverted: false, metadata: { uuid: 'uuid-1' } }),
            );

            expect(mapped.thumbnail).toBeUndefined();
        });
    });

    describe('showPosterWhenReady', () => {
        it('[E18] routes the resolved poster through the BFF thumbnail route', async () => {
            vi.stubGlobal('Image', ImmediateLoadImage);
            const item = (component as any).mapApiContentToUi(apiContent());
            (component as any).contents.set([{ ...item, thumbnail: undefined }]);

            (component as any).showPosterWhenReady(
                'content-1',
                'https://bucket.s3.amazonaws.com/alpha.mp4',
            );

            await vi.waitFor(() => {
                const [item] = (component as any).contents();
                expect(item.thumbnail).toMatch(/^\/api\/media\/thumbnail\?src=/);
            });

            vi.unstubAllGlobals();
        });
    });
});

/** A service stub whose every method returns an Observable that completes at once, unless overridden. */
function stubService<T extends object>(overrides: Record<string, unknown> = {}): T {
    return new Proxy(overrides, {
        get: (target, prop: string) => {
            if (!(prop in target)) target[prop] = vi.fn().mockReturnValue(EMPTY);
            return target[prop];
        },
    }) as T;
}

describe('MediaLibraryComponent folders and Add To', () => {
    let fixture: ComponentFixture<MediaLibraryComponent>;
    let component: any;
    let toastService: { success: ReturnType<typeof vi.fn> };
    let foldersService: { updateFolder: ReturnType<typeof vi.fn> };

    const folder = (ids: Partial<UiMediaFolder>): UiMediaFolder =>
        ({ folderId: 'folder-1', name: 'Lobby', ownerId: 'owner-1', ...ids }) as UiMediaFolder;

    /** Saves the reassign form for the given folder with a newly picked host and advertiser. */
    const reassign = (target: UiMediaFolder): void => {
        component.folderFormMode.set('reassign');
        component.folderBeingEdited.set(target);
        component.onSaveFolder({
            name: target.name,
            assignedHostId: 'h-2',
            assignedAdvertiserId: 'a-2',
        });
    };

    beforeEach(async () => {
        toastService = {
            success: vi.fn(),
            error: vi.fn(),
            warning: vi.fn(),
            show: vi.fn(),
        } as unknown as { success: ReturnType<typeof vi.fn> };
        foldersService = stubService({ updateFolder: vi.fn().mockReturnValue(of({})) });

        // Logic-only: the page's grids, panels and modals are not under test here.
        TestBed.overrideComponent(MediaLibraryComponent, { set: { template: '', imports: [] } });

        await TestBed.configureTestingModule({
            imports: [MediaLibraryComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideRouter([]),
                { provide: ToastService, useValue: toastService },
                { provide: FoldersService, useValue: foldersService },
                { provide: MediaLibraryService, useValue: stubService() },
                { provide: HostsService, useValue: stubService() },
                { provide: AdvertisersService, useValue: stubService() },
                { provide: FolderContentsService, useValue: stubService() },
                { provide: EnvironmentService, useValue: { config: { s3: {} } } },
                {
                    provide: SocketService,
                    useValue: stubService({
                        connect: vi.fn(),
                        sendViewPageAction: vi.fn(),
                        conversionComplete$: EMPTY,
                        pendingConversions$: of(new Set<string>()),
                    }),
                },
                {
                    provide: AuthService,
                    useValue: {
                        getUserTraits: vi.fn().mockReturnValue(null),
                        getCurrentUser: vi.fn().mockReturnValue(EMPTY),
                        isRoleReady: vi.fn().mockReturnValue(false),
                        isDealerScoped: vi.fn().mockReturnValue(false),
                        isSuperAdmin: vi.fn().mockReturnValue(false),
                        effectiveRoleName: vi.fn().mockReturnValue(null),
                    },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(MediaLibraryComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    describe('reassign toast', () => {
        it('[E16] says Folder Assigned when the folder had no full assignment', () => {
            reassign(folder({ hostLocationId: 'h-1' }));

            expect(toastService.success).toHaveBeenCalledExactlyOnceWith(
                '“Lobby” has been assigned',
                'Folder Assigned',
            );
        });

        it('[E16] says Folder Reassigned when the folder had a host and an advertiser', () => {
            reassign(folder({ hostLocationId: 'h-1', advertiserId: 'a-1' }));

            expect(toastService.success).toHaveBeenCalledExactlyOnceWith(
                '“Lobby” has been reassigned',
                'Folder Reassigned',
            );
        });

        it('[E16] shows no toast for a rename', () => {
            component.folderFormMode.set('rename');
            component.folderBeingEdited.set(folder({}));

            component.onSaveFolder({ name: 'Patio' });

            expect(foldersService.updateFolder).toHaveBeenCalledTimes(1);
            expect(toastService.success).not.toHaveBeenCalled();
        });
    });

    describe('Add To title flag', () => {
        it('[E17] is set when the picker opens from the main grid Add To row', () => {
            component.onMoveFilesRequested({ id: 'content-1' }, false);

            expect(component.moveFilesMode()).toBe('add');
            expect(component.moveFilesFromAddTo()).toBe(true);
        });

        it('[E17] is cleared when the picker opens from the folder panel Move To', () => {
            component.onMoveFilesRequested({ id: 'content-1' }, false);

            component.onMoveFilesRequested({ id: 'content-1' }, true);

            expect(component.moveFilesMode()).toBe('move');
            expect(component.moveFilesFromAddTo()).toBe(false);
        });

        it('[E17] is cleared by Bulk Add', () => {
            component.moveFilesFromAddTo.set(true);
            component.selectedItemIds.set(new Set(['content-1', 'content-2']));

            component.onBulkMove();

            expect(component.moveFilesMode()).toBe('add');
            expect(component.moveFilesFromAddTo()).toBe(false);
        });
    });
});
