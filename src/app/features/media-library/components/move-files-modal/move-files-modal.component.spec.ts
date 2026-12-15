/** Angular Imports */
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EMPTY } from 'rxjs';

/** Core Imports */
import { FolderContentsService } from '@core';

/** Local Imports */
import { UiMediaFolder } from '../../interfaces';
import { MoveFilesModalComponent } from './move-files-modal.component';

describe('MoveFilesModalComponent', () => {
    let fixture: ComponentFixture<MoveFilesModalComponent>;

    const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

    /** The modal's heading text. */
    const title = (): string =>
        host().querySelector('.move-files__title')?.textContent?.trim() ?? '';

    /** The "already there" label on each folder row, in row order. */
    const existingLabels = (): string[] =>
        Array.from(host().querySelectorAll('[data-testid="move-files-modal-row-existing"]')).map(
            (el) => el.textContent?.trim() ?? '',
        );

    const folder = (folderId: string, name: string): UiMediaFolder =>
        ({ folderId, name }) as UiMediaFolder;

    /** Opens the modal with the given inputs. */
    const open = async (inputs: Record<string, unknown>): Promise<void> => {
        fixture.componentRef.setInput('isVisible', true);
        for (const [key, value] of Object.entries(inputs)) {
            fixture.componentRef.setInput(key, value);
        }
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    };

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [MoveFilesModalComponent],
            providers: [
                provideZonelessChangeDetection(),
                {
                    provide: FolderContentsService,
                    useValue: { getByFolder: vi.fn().mockReturnValue(EMPTY) },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(MoveFilesModalComponent);
    });

    describe('title', () => {
        it('[E14] reads Move Files in add mode when opened from Add To', async () => {
            await open({ mode: 'add', addAsMove: true });

            expect(title()).toBe('Move Files');
        });

        it('[E14] reads Add Files in add mode otherwise', async () => {
            await open({ mode: 'add', addAsMove: false });

            expect(title()).toBe('Add Files');
        });
    });

    describe('folder rows in add mode', () => {
        it('[E15] marks a folder holding every file as Current location, and a partial one with its count', async () => {
            await open({
                mode: 'add',
                movingCount: 3,
                folders: [folder('f-1', 'Lobby'), folder('f-2', 'Patio'), folder('f-3', 'Bar')],
                existingCounts: { 'f-1': 3, 'f-2': 1 },
            });

            expect(existingLabels()).toEqual([
                'Current location',
                '1 of 3 are in current location',
            ]);
        });
    });
});
