import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PlaylistScreensService } from '@core';
import { UiPlaylistSingleCard } from '@features/playlists/interfaces';
import { of } from 'rxjs';
import { ContentSettingsModalComponent } from './content-settings-modal.component';

const card = (id: string): UiPlaylistSingleCard => ({
    kind: 'single',
    id,
    contentId: `content-${id}`,
    position: 1,
    name: `Content ${id}`,
    type: 'image',
    thumbnail: '',
    duration: 20,
});

describe('ContentSettingsModalComponent', () => {
    let fixture: ComponentFixture<ContentSettingsModalComponent>;
    let navigated: string[];

    const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const byTestId = (id: string): HTMLElement | null =>
        root().querySelector<HTMLElement>(`[data-testid="${id}"]`);
    const text = (id: string): string =>
        (byTestId(id)?.textContent ?? '').replace(/\s+/g, ' ').trim();

    const render = async (inputs: Record<string, unknown> = {}): Promise<void> => {
        fixture = TestBed.createComponent(ContentSettingsModalComponent);
        fixture.componentRef.setInput('isVisible', true);
        fixture.componentRef.setInput('card', card('4'));
        for (const [name, value] of Object.entries(inputs)) {
            fixture.componentRef.setInput(name, value);
        }
        navigated = [];
        fixture.componentInstance.navigatePrev.subscribe(() => navigated.push('prev'));
        fixture.componentInstance.navigateNext.subscribe(() => navigated.push('next'));
        await fixture.whenStable();
    };

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ContentSettingsModalComponent],
            providers: [
                provideZonelessChangeDetection(),
                {
                    provide: PlaylistScreensService,
                    useValue: { getAssignedScreens: () => of([]) },
                },
            ],
        }).compileComponents();
    });

    it('shows which content of the playlist is open', async () => {
        await render({ contentPosition: 4, contentTotal: 14 });

        expect(text('content-settings-position')).toBe('Content 4 of 14');
    });

    it('labels the buttons as steps between contents, with none over the image', async () => {
        await render({
            contentPosition: 4,
            contentTotal: 14,
            canNavigatePrev: true,
            canNavigateNext: true,
        });

        expect(text('content-settings-prev-btn')).toBe('Previous content');
        expect(text('content-settings-next-btn')).toBe('Next content');
        expect(root().querySelector('.content-settings__media button')).toBeNull();
    });

    it('asks the host to step when Previous or Next content is pressed', async () => {
        await render({
            contentPosition: 4,
            contentTotal: 14,
            canNavigatePrev: true,
            canNavigateNext: true,
        });

        byTestId('content-settings-prev-btn')?.click();
        byTestId('content-settings-next-btn')?.click();

        expect(navigated).toEqual(['prev', 'next']);
    });

    it('disables Previous on the first content and Next on the last', async () => {
        await render({
            contentPosition: 1,
            contentTotal: 2,
            canNavigatePrev: false,
            canNavigateNext: true,
        });
        expect((byTestId('content-settings-prev-btn') as HTMLButtonElement).disabled).toBe(true);
        expect((byTestId('content-settings-next-btn') as HTMLButtonElement).disabled).toBe(false);

        fixture.componentRef.setInput('canNavigatePrev', true);
        fixture.componentRef.setInput('canNavigateNext', false);
        await fixture.whenStable();

        expect((byTestId('content-settings-prev-btn') as HTMLButtonElement).disabled).toBe(false);
        expect((byTestId('content-settings-next-btn') as HTMLButtonElement).disabled).toBe(true);
    });

    it('disables both while a save is in flight', async () => {
        await render({
            contentPosition: 4,
            contentTotal: 14,
            canNavigatePrev: true,
            canNavigateNext: true,
            isSaving: true,
        });

        expect((byTestId('content-settings-prev-btn') as HTMLButtonElement).disabled).toBe(true);
        expect((byTestId('content-settings-next-btn') as HTMLButtonElement).disabled).toBe(true);
    });

    it('hides the bar when there is no other content to step to', async () => {
        await render({ contentPosition: 1, contentTotal: 1 });

        expect(byTestId('content-settings-switch')).toBeNull();
    });

    it('hides the bar in Bulk Modify, which has no single content to step through', async () => {
        await render({ bulkCards: [card('1'), card('2')], contentPosition: 1, contentTotal: 2 });

        expect(byTestId('content-settings-switch')).toBeNull();
    });

    it('lays the content details out as a two-column grid of four labelled cells', async () => {
        await render();

        const cells = Array.from(
            root().querySelectorAll<HTMLElement>('.content-settings__details-cell'),
        ).map((cell) => cell.textContent?.replace(/\s+/g, ' ').trim());

        expect(cells.length).toBe(4);
        expect(cells.map((cell) => cell?.split(' ').slice(0, 2).join(' '))).toEqual([
            'Uploaded by',
            'Date uploaded',
            'Duration 20',
            'Size —',
        ]);
    });
});
