/** Angular Imports */
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NEVER, Observable, of, throwError } from 'rxjs';

/** Third Party Imports */
import { ScreenTemplateDefinition, StepClickEvent, Stepper } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiTemplate, DealerService, PlaylistsService, TemplatesService } from '@core';

/** Shared Imports */
import { Logger } from '@shared/utils';

/** Local Imports */
import { CHANGE_TEMPLATE_STEPS } from '@features/screens/constants';
import {
    ChangeTemplateResult,
    CreateScreenZoneAssignment,
    SingleScreenZoneRow,
} from '@features/screens/interfaces';
import { toScreenTemplateDefinition } from '@features/screens/utils';
import { CreateScreenContentsStore } from '../../../create-screen/create-screen-contents.store';
import { AssignPlaylistStepComponent } from '../../../create-screen/steps/assign-playlist';
import { ChangeTemplateModalComponent } from './change-template-modal.component';

/** A template with zones of the given names, stacked in the given order. */
function apiTemplate(templateId: string, name: string, zoneNames: string[]): ApiTemplate {
    return {
        templateId,
        name,
        description: `${name} description`,
        metadata: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        createdBy: 'user-1',
        updatedAt: null,
        updatedBy: null,
        deletedAt: null,
        deletedBy: null,
        zones: zoneNames.map((zoneName, index) => ({
            templateZoneId: `${templateId}-${zoneName}`,
            templateId,
            name: zoneName,
            description: null,
            isMainZone: zoneName === 'Main',
            xPos: index * 100,
            yPos: 0,
            width: 100,
            height: 100,
            background: '#4a6fa5',
            order: index + 1,
        })),
    };
}

/** The screen's current template */
const NCT = apiTemplate('nct', 'NCT Standard Template', [
    'Background',
    'Main',
    'Vertical',
    'Horizontal',
]);

/** An allowed template with three zones */
const BANNER = apiTemplate('banner', 'Mainshow With Banner', [
    'Background',
    'Main',
    'Bottom Horizontal',
]);

/** An allowed template with one zone */
const FULLSCREEN = apiTemplate('full', 'Fullscreen', ['Main']);

/** A template Create Screen does not offer */
const NOT_OFFERED = apiTemplate('other', 'Test Layout', ['Main']);

/** Every template the API returns, out of the allow-list's order */
const ALL_TEMPLATES = [FULLSCREEN, NOT_OFFERED, BANNER, NCT];

/** The current template's zones and their playlists */
const CURRENT_ZONES: SingleScreenZoneRow[] = [
    {
        zoneId: 'z-bg',
        name: 'Background',
        playlistId: 'p-bg',
        playlistName: 'Test Background Playlist',
    },
    { zoneId: 'z-main', name: 'Main', playlistId: 'p-main', playlistName: 'Test Main Playlist' },
];

/** Playlist picked for the Main zone in step 2 */
const LOBBY: CreateScreenZoneAssignment = { playlistId: 'p-lobby', playlistName: 'Lobby Loop' };

/** Playlist picked for the Background zone in step 2 */
const PROMO: CreateScreenZoneAssignment = { playlistId: 'p-promo', playlistName: 'Promo Reel' };

/** Playlist picked for the Bottom Horizontal zone in step 2 */
const MENU: CreateScreenZoneAssignment = { playlistId: 'p-menu', playlistName: 'Menu Board' };

describe('ChangeTemplateModalComponent', () => {
    let fixture: ComponentFixture<ChangeTemplateModalComponent>;
    let component: ChangeTemplateModalComponent;
    let templatesService: { getAll: ReturnType<typeof vi.fn> };
    let closeCount: number;
    let savedChanges: ChangeTemplateResult[];

    /** Renders the modal open, with the templates request answered by `templates$`. */
    async function setup(
        templates$: Observable<ApiTemplate[]> = of(ALL_TEMPLATES),
        current: ScreenTemplateDefinition | null = toScreenTemplateDefinition(NCT),
        zones: SingleScreenZoneRow[] = CURRENT_ZONES,
    ): Promise<void> {
        templatesService = { getAll: vi.fn().mockReturnValue(templates$) };
        await TestBed.configureTestingModule({
            imports: [ChangeTemplateModalComponent],
            providers: [
                CreateScreenContentsStore,
                { provide: TemplatesService, useValue: templatesService },
                {
                    provide: DealerService,
                    useValue: {
                        getDealerPlaylists: vi
                            .fn()
                            .mockReturnValue(
                                of({ data: [], meta: { pagination: { hasNextPage: false } } }),
                            ),
                    },
                },
                {
                    provide: PlaylistsService,
                    useValue: {
                        getPlaylists: vi.fn().mockReturnValue(of({ data: [] })),
                        getPlaylistContents: vi
                            .fn()
                            .mockReturnValue(of({ data: { playlistContents: [] } })),
                    },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(ChangeTemplateModalComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('isVisible', true);
        fixture.componentRef.setInput('currentTemplate', current);
        fixture.componentRef.setInput('currentZones', zones);
        fixture.componentRef.setInput('dealerId', 'dealer-1');
        closeCount = 0;
        savedChanges = [];
        component.modalClose.subscribe(() => closeCount++);
        component.saveChanges.subscribe((change) => savedChanges.push(change));
        if (templates$ === NEVER) fixture.detectChanges();
        else await settle();
    }

    /** Lets the modal render and its effects run. */
    async function settle(): Promise<void> {
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    /** The rendered element with this test id. */
    const byTestId = (testId: string): HTMLElement | null =>
        document.querySelector(`[data-testid="${testId}"]`);

    /** The native button inside the footer button with this test id. */
    const footerButton = (testId: string): HTMLButtonElement | null =>
        byTestId(testId)?.querySelector('button') ?? null;

    /** Every rendered template card. */
    const cards = (): HTMLElement[] => [
        ...document.querySelectorAll<HTMLElement>('.template-card'),
    ];

    /** Names on the rendered template cards, in order. */
    const cardNames = (): string[] =>
        cards().map(
            (card) => card.querySelector('.template-card__name')?.textContent?.trim() ?? '',
        );

    /** Names on the selected template cards. */
    const selectedNames = (): string[] =>
        cards()
            .filter((card) => card.classList.contains('template-card--selected'))
            .map((card) => card.querySelector('.template-card__name')?.textContent?.trim() ?? '');

    /** Clicks the template card with this name. */
    async function pick(name: string): Promise<void> {
        cards()
            .find(
                (card) => card.querySelector('.template-card__name')?.textContent?.trim() === name,
            )!
            .click();
        await settle();
    }

    /** Clicks a footer button. */
    async function clickFooter(testId: string): Promise<void> {
        footerButton(testId)!.click();
        await settle();
    }

    /** Clicks a step in the progress bar. */
    async function clickStep(index: number): Promise<void> {
        const stepper = fixture.debugElement.query(By.directive(Stepper))
            .componentInstance as Stepper;
        const event: StepClickEvent = { index, step: CHANGE_TEMPLATE_STEPS[index] };
        stepper.stepClick.emit(event);
        await settle();
    }

    /** The rendered Assign Playlist step. */
    const assignStep = (): AssignPlaylistStepComponent =>
        fixture.debugElement.query(By.directive(AssignPlaylistStepComponent)).componentInstance;

    /** Assigns a playlist to a zone the way the zone's dropdown does. */
    async function assign(zoneId: string, playlist: CreateScreenZoneAssignment): Promise<void> {
        assignStep().expandZone(zoneId);
        assignStep().onSelectPlaylist(playlist);
        await settle();
    }

    /** Labels of the progress bar's steps with this state. */
    const stepLabels = (state: 'active' | 'completed' | 'inactive' | 'all'): string[] =>
        [
            ...document.querySelectorAll(
                state === 'all' ? '.step__label' : `.step--${state} .step__label`,
            ),
        ].map((label) => label.textContent?.trim() ?? '');

    /** Text of the content preview's title. */
    const previewTitle = (): string =>
        document.querySelector('.content-preview__title')?.textContent?.trim() ?? '';

    /** Text of the Zones Assigned counter. */
    const counter = (): string =>
        byTestId('create-screen-zones-assigned')
            ?.querySelector('.assign__counter-value')
            ?.textContent?.replace(/\s+/g, ' ')
            .trim() ?? '';

    /** Opens step 2 with Mainshow With Banner picked. */
    async function openStepTwo(): Promise<void> {
        await pick('Mainshow With Banner');
        await clickFooter('change-template-proceed');
    }

    describe('step 1', () => {
        beforeEach(async () => await setup());

        it('[NTV-689 AC1] shows the X button and the Select Template and Assign Playlist to Zones steps', () => {
            expect(byTestId('modal-close')).not.toBeNull();
            expect(stepLabels('all')).toEqual(['Select Template', 'Assign Playlist to Zones']);
            expect(stepLabels('active')).toEqual(['Select Template']);
        });

        it('[NTV-689 AC2] closes on X without saving', async () => {
            byTestId('modal-close')!.click();
            await settle();

            expect(closeCount).toBe(1);
            expect(savedChanges).toEqual([]);
        });

        it('[NTV-689 AC2] closes on Cancel without saving', async () => {
            await clickFooter('change-template-cancel');

            expect(closeCount).toBe(1);
            expect(savedChanges).toEqual([]);
        });

        it('[NTV-689 AC2] closes on X from step 2 without saving', async () => {
            await openStepTwo();
            await assign('banner-Main', LOBBY);
            byTestId('modal-close')!.click();
            await settle();

            expect(closeCount).toBe(1);
            expect(savedChanges).toEqual([]);
        });

        it("[NTV-689 AC3] lists Create Screen's templates in its order, each with a preview, name and description, in a scrolling list", () => {
            expect(cardNames()).toEqual([
                'NCT Standard Template',
                'Mainshow With Banner',
                'Fullscreen',
            ]);
            cards().forEach((card) => {
                expect(card.querySelector('.template-card__preview')).not.toBeNull();
                expect(
                    card.querySelector('.template-card__description')?.textContent?.trim(),
                ).toBeTruthy();
            });
            expect(getComputedStyle(byTestId('change-template-templates')!).overflowY).toBe('auto');
        });

        it("[NTV-689 AC4] checks the screen's current template when it opens", () => {
            expect(selectedNames()).toEqual(['NCT Standard Template']);
            expect(
                document.querySelectorAll('.template-card--selected .template-card__check'),
            ).toHaveLength(1);
        });

        it('[NTV-689 AC5] moves the check to the picked template, keeping only one checked', async () => {
            await pick('Mainshow With Banner');
            expect(selectedNames()).toEqual(['Mainshow With Banner']);

            await pick('Fullscreen');
            expect(selectedNames()).toEqual(['Fullscreen']);
        });

        it('[NTV-689 AC6] keeps Proceed disabled until a template other than the current one is picked', async () => {
            expect(footerButton('change-template-proceed')!.disabled).toBe(true);

            await pick('Mainshow With Banner');
            expect(footerButton('change-template-proceed')!.disabled).toBe(false);

            await pick('NCT Standard Template');
            expect(footerButton('change-template-proceed')!.disabled).toBe(true);
        });

        it('[NTV-689 AC7] opens step 2 on Proceed and marks Select Template completed', async () => {
            await openStepTwo();

            expect(byTestId('change-template-templates')).toBeNull();
            expect(byTestId('change-template-assign')).not.toBeNull();
            expect(stepLabels('active')).toEqual(['Assign Playlist to Zones']);
            expect(stepLabels('completed')).toEqual(['Select Template']);
        });

        it('[NTV-689 E8] ignores a click on step 2 while the current template is picked, and goes back from step 2 to step 1', async () => {
            await clickStep(1);
            expect(byTestId('change-template-templates')).not.toBeNull();

            await openStepTwo();
            await clickStep(0);
            expect(byTestId('change-template-templates')).not.toBeNull();
            expect(selectedNames()).toEqual(['Mainshow With Banner']);
        });

        it('[NTV-689 E10] puts each card zone name in its hover tooltip', () => {
            const zones = [
                ...document.querySelectorAll<HTMLElement>('ntv-template-card ntv-screen-zone'),
            ];
            const labelled = zones.filter((zone) =>
                zone.querySelector('.screen-zone-preview__label'),
            );

            expect(labelled.length).toBeGreaterThan(0);
            labelled.forEach((zone) =>
                expect(zone.title).toBe(
                    zone.querySelector('.screen-zone-preview__label')!.textContent!.trim(),
                ),
            );
        });
    });

    describe('step 2', () => {
        beforeEach(async () => {
            await setup();
            await openStepTwo();
        });

        it("[NTV-689 AC8] shows the new template's zones, all unassigned, with a 0 / N counter", () => {
            const zoneNames = [...document.querySelectorAll('app-create-screen-zone-item')].map(
                (zone) => zone.getAttribute('data-testid'),
            );

            expect(assignStep().template()?.id).toBe('banner');
            expect(zoneNames).toEqual([
                'create-screen-zone-banner-Bottom Horizontal',
                'create-screen-zone-banner-Main',
                'create-screen-zone-banner-Background',
            ]);
            expect(assignStep().assignments()).toEqual({});
            expect(counter()).toBe('0 / 3');
        });

        it("[NTV-689 AC9] lists each of the current template's zones with its playlist", () => {
            const panel = byTestId('change-template-current')!;
            const lines = [...panel.querySelectorAll('.change-template__current-zone')].map(
                (line) => line.textContent?.replace(/\s+/g, ' ').trim(),
            );

            expect(
                panel.querySelector('.change-template__current-title')?.textContent?.trim(),
            ).toBe('Current Template: NCT Standard Template');
            expect(lines).toEqual([
                'Background: Test Background Playlist',
                'Main: Test Main Playlist',
            ]);
        });

        it('[NTV-689 AC10] titles the preview "Content Preview" with no zone or an unassigned zone, and with the playlist name for an assigned zone', async () => {
            expect(previewTitle()).toBe('Content Preview');

            await assign('banner-Main', LOBBY);
            expect(assignStep().selectedZone()).not.toBe('banner-Main');
            expect(previewTitle()).toBe('Content Preview');

            assignStep().selectedZone.set('banner-Main');
            await settle();
            expect(previewTitle()).toBe('Lobby Loop');
        });

        it("[NTV-689 AC11] links the playlist name title to that playlist's page in a new tab", async () => {
            await assign('banner-Main', LOBBY);
            assignStep().selectedZone.set('banner-Main');
            await settle();

            const link = byTestId('create-screen-preview-title-link') as HTMLAnchorElement;
            expect(link.getAttribute('href')).toBe('/playlists/p-lobby');
            expect(link.target).toBe('_blank');
        });

        it('[NTV-689 AC12] shows Back and Save Changes at the bottom', () => {
            const labels = [
                ...byTestId('change-template-footer')!.querySelectorAll('ntv-button'),
            ].map((button) => button.textContent?.trim());

            expect(labels).toEqual(['Back', 'Save Changes']);
        });

        it('[NTV-689 AC12] goes back to step 1 on Back, keeping the picked template and zone playlists', async () => {
            await assign('banner-Main', LOBBY);
            await clickFooter('change-template-back');

            expect(closeCount).toBe(0);
            expect(byTestId('change-template-templates')).not.toBeNull();
            expect(selectedNames()).toEqual(['Mainshow With Banner']);

            await clickFooter('change-template-proceed');
            expect(assignStep().assignments()['banner-Main']).toBeTruthy();
        });

        it('[NTV-689 AC13] keeps Save Changes disabled until every zone has a playlist', async () => {
            expect(footerButton('change-template-save')!.disabled).toBe(true);

            await assign('banner-Main', LOBBY);
            await assign('banner-Background', PROMO);
            expect(footerButton('change-template-save')!.disabled).toBe(true);

            await assign('banner-Bottom Horizontal', MENU);
            expect(counter()).toBe('3 / 3');
            expect(footerButton('change-template-save')!.disabled).toBe(false);
        });

        it('[NTV-689 AC14] only hands the picked template and playlists back on Save Changes, saving nothing itself', async () => {
            await assign('banner-Main', LOBBY);
            await assign('banner-Background', PROMO);
            await assign('banner-Bottom Horizontal', MENU);
            await clickFooter('change-template-save');

            expect(savedChanges).toHaveLength(1);
            expect(savedChanges[0].template.id).toBe('banner');
            expect(savedChanges[0].assignments).toEqual({
                'banner-Main': LOBBY,
                'banner-Background': PROMO,
                'banner-Bottom Horizontal': MENU,
            });
            expect(closeCount).toBe(0);
            expect(templatesService.getAll).toHaveBeenCalledTimes(1);
        });

        it('[NTV-689 E6] keeps the zone playlists when the same template is picked again', async () => {
            await assign('banner-Main', LOBBY);
            await clickStep(0);
            await pick('Mainshow With Banner');
            await clickFooter('change-template-proceed');

            expect(counter()).toBe('1 / 3');
        });

        it('[NTV-689 E7] clears the zone playlists when a different template is picked', async () => {
            await assign('banner-Main', LOBBY);
            await clickStep(0);
            await pick('Fullscreen');
            await clickFooter('change-template-proceed');

            expect(assignStep().assignments()).toEqual({});
            expect(counter()).toBe('0 / 1');
        });
    });

    describe('loading and edge cases', () => {
        it('[NTV-689 E2] shows the skeleton grid while the templates load', async () => {
            await setup(NEVER);

            expect(byTestId('change-template-skeleton')).not.toBeNull();
            expect(byTestId('change-template-picker')).toBeNull();
        });

        it('[NTV-689 E3] shows "No templates available." when there are none', async () => {
            await setup(of([]));

            expect(byTestId('change-template-empty')?.textContent?.trim()).toBe(
                'No templates available.',
            );
        });

        it('[NTV-689 E4] logs a failed templates request and shows the empty state', async () => {
            const logError = vi.spyOn(Logger, 'error').mockImplementation(() => undefined);
            await setup(throwError(() => new Error('boom')));

            expect(logError).toHaveBeenCalledWith(
                'ChangeTemplateModalComponent',
                'Failed to load templates:',
                expect.any(Error),
            );
            expect(byTestId('change-template-empty')).not.toBeNull();
        });

        it('[NTV-689 E5] lists and checks a current template Create Screen does not offer, first', async () => {
            await setup(of(ALL_TEMPLATES), toScreenTemplateDefinition(NOT_OFFERED));

            expect(cardNames()[0]).toBe('Test Layout');
            expect(selectedNames()).toEqual(['Test Layout']);
        });

        it('[NTV-689 E9] shows "—" for a missing current template and a zone with no playlist', async () => {
            await setup(of(ALL_TEMPLATES), null, [
                { zoneId: 'z-main', name: 'Main', playlistId: '', playlistName: '' },
            ]);
            await openStepTwo();

            const panel = byTestId('change-template-current')!;
            expect(
                panel.querySelector('.change-template__current-title')?.textContent?.trim(),
            ).toBe('Current Template: —');
            expect(
                panel
                    .querySelector('.change-template__current-zone')
                    ?.textContent?.replace(/\s+/g, ' ')
                    .trim(),
            ).toBe('Main: —');
        });
    });
});
