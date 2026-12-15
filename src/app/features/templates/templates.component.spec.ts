/** Angular Imports */
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';

/** Third Party Imports */
import { Popover } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiTemplate, TemplatesService } from '@core';
import { SubNavbarService } from '@layouts/main-layout/components';

/** Local Imports */
import { TemplatesComponent } from './templates.component';

const TEMPLATE: ApiTemplate = {
    templateId: 'template-1',
    name: 'NCT Standard Template',
    description: null,
    metadata: null,
    zones: [
        {
            templateZoneId: 'zone-1',
            templateId: 'template-1',
            name: 'Main',
            description: null,
            isMainZone: true,
            xPos: 0,
            yPos: 0,
            width: 1920,
            height: 1080,
            background: null,
            order: 1,
        },
    ],
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 'user-1',
    updatedAt: null,
    updatedBy: null,
    deletedAt: null,
    deletedBy: null,
    screenCount: 24,
};

describe('TemplatesComponent', () => {
    let fixture: ComponentFixture<TemplatesComponent>;
    let getAll: ReturnType<typeof vi.fn>;

    beforeEach(async () => {
        getAll = vi.fn().mockReturnValue(of([TEMPLATE]));

        await TestBed.configureTestingModule({
            imports: [TemplatesComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideRouter([]),
                { provide: TemplatesService, useValue: { getAll } },
                {
                    provide: SubNavbarService,
                    useValue: { setContent: vi.fn(), clearContent: vi.fn() },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(TemplatesComponent);
        await fixture.whenStable();
        fixture.detectChanges();
    });

    it('renders a card per template with its name and usage count', () => {
        const el: HTMLElement = fixture.nativeElement;
        const cards = el.querySelectorAll('[data-testid="templates-card"]');

        expect(cards.length).toBe(1);
        expect(el.querySelector('[data-testid="templates-card-name"]')?.textContent).toContain(
            'NCT Standard Template',
        );
        expect(
            el
                .querySelector('[data-testid="templates-card-usage"]')
                ?.textContent?.replace(/\s+/g, ' '),
        ).toContain('Used in 24 Screens');
    });

    it('[E7] shows the singular "Screen" label when a template has exactly one screen', () => {
        getAll.mockReturnValue(of([{ ...TEMPLATE, screenCount: 1 }]));

        const other: ComponentFixture<TemplatesComponent> =
            TestBed.createComponent(TemplatesComponent);
        other.detectChanges();

        const usage = other.nativeElement
            .querySelector('[data-testid="templates-card-usage"]')
            ?.textContent?.replace(/\s+/g, ' ');

        expect(usage).toContain('Used in 1 Screen ');
    });

    it('[E5] projects the sub-navbar content on init', () => {
        const subNavbarService = TestBed.inject(SubNavbarService);

        expect(subNavbarService.setContent).toHaveBeenCalled();
    });

    it('[E6] clears the sub-navbar content on destroy', () => {
        const subNavbarService = TestBed.inject(SubNavbarService);

        fixture.destroy();

        expect(subNavbarService.clearContent).toHaveBeenCalled();
    });

    describe('create', () => {
        let cmp: TemplatesComponent;
        let router: Router;

        beforeEach(() => {
            cmp = fixture.componentInstance;
            router = TestBed.inject(Router);
            vi.spyOn(router, 'navigate').mockResolvedValue(true);
        });

        it('[E8] onCreate(null) navigates to the create route with no query params and closes the dialog', () => {
            cmp.showCreateDialog.set(true);

            cmp.onCreate(null);

            expect(router.navigate).toHaveBeenCalledWith(['/templates/create'], {
                queryParams: {},
            });
            expect(cmp.showCreateDialog()).toBe(false);
        });

        it('[E9] onCreate(sourceId) navigates with the source template as a query param', () => {
            cmp.onCreate('template-1');

            expect(router.navigate).toHaveBeenCalledWith(['/templates/create'], {
                queryParams: { from: 'template-1' },
            });
        });
    });

    describe('hover sample preview', () => {
        const card = (): HTMLElement =>
            fixture.nativeElement.querySelector('[data-testid="templates-card"]');
        const sample = (): HTMLElement | null =>
            fixture.nativeElement.querySelector('[data-testid="templates-card-sample"]');

        it('has no Preview button on the card', () => {
            expect(
                fixture.nativeElement.querySelector(
                    '[data-testid="templates-card-preview-button"]',
                ),
            ).toBeNull();
        });

        it('shows no sample until a card is hovered', () => {
            expect(sample()).toBeNull();
        });

        it('shows screen-template.png in every zone while hovered, with no video', () => {
            card().dispatchEvent(new MouseEvent('mouseenter'));
            fixture.detectChanges();

            const images: HTMLImageElement[] = Array.from(
                sample()?.querySelectorAll('[data-testid="template-screen-image"]') ?? [],
            );
            expect(images.length).toBe(TEMPLATE.zones.length);
            images.forEach((image) =>
                expect(image.getAttribute('src')).toBe('screen-template.png'),
            );
            expect(sample()?.querySelector('[data-testid="template-screen-video"]')).toBeNull();
        });

        it('hides the sample when the pointer leaves', () => {
            card().dispatchEvent(new MouseEvent('mouseenter'));
            fixture.detectChanges();

            card().dispatchEvent(new MouseEvent('mouseleave'));
            fixture.detectChanges();

            expect(sample()).toBeNull();
        });
    });
});

describe('TemplatesComponent, card menu', () => {
    let fixture: ComponentFixture<TemplatesComponent>;
    let cmp: TemplatesComponent;
    let templatesService: {
        getAll: ReturnType<typeof vi.fn>;
        delete: ReturnType<typeof vi.fn>;
    };
    /** Builds a popover stub that reports itself open once toggled */
    const popover = (): Popover =>
        ({
            hide: vi.fn(),
            toggle: vi.fn(),
            isVisible: vi.fn().mockReturnValue(true),
        }) as unknown as Popover;
    const menu = popover();
    const click = (): MouseEvent =>
        ({ preventDefault: vi.fn(), stopPropagation: vi.fn() }) as unknown as MouseEvent;

    const setup = async (screenCount: number): Promise<void> => {
        templatesService = {
            getAll: vi.fn().mockReturnValue(of([{ ...TEMPLATE, screenCount }])),
            delete: vi.fn().mockReturnValue(of(undefined)),
        };
        await TestBed.configureTestingModule({
            imports: [TemplatesComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideRouter([]),
                { provide: TemplatesService, useValue: templatesService },
                {
                    provide: SubNavbarService,
                    useValue: { setContent: vi.fn(), clearContent: vi.fn() },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(TemplatesComponent);
        await fixture.whenStable();
        fixture.detectChanges();
        cmp = fixture.componentInstance;
    };

    it('explains why a template used by screens cannot be deleted and keeps it', async () => {
        await setup(2);
        const template = cmp.templates()[0];

        expect(template.deleteBlockedReason).toContain('used in 2 screens');
        cmp.onCardAction(click(), template, 'delete', menu);

        expect(cmp['pendingDelete']()).toBeNull();
        expect(templatesService.delete).not.toHaveBeenCalled();
    });

    it('asks first, then deletes an unused template', async () => {
        await setup(0);
        const template = cmp.templates()[0];

        expect(template.deleteBlockedReason).toBeNull();
        cmp.onCardAction(click(), template, 'delete', menu);
        expect(cmp['pendingDelete']()).toBe(template);

        cmp.onDeleteAnswer(true);

        expect(templatesService.delete).toHaveBeenCalledWith('template-1');
        expect(cmp['pendingDelete']()).toBeNull();
    });

    it('asks with the "Confirm to delete!" copy and ignores background clicks', async () => {
        await setup(0);
        cmp.onCardAction(click(), cmp.templates()[0], 'delete', menu);
        fixture.detectChanges();

        const modal = fixture.debugElement.query(
            (node) => node.name === 'app-confirmation-modal',
        ).componentInstance;
        expect(modal.title()).toBe('Confirm to delete!');
        expect(modal.message()).toBe(
            'Are you sure you want to delete this Template? This action cannot be undone and will permanently remove the item from your system.',
        );
        expect(modal.cancelText()).toBe('Cancel');
        expect(modal.confirmText()).toBe('Delete');
        expect(modal.closeOnBackdrop()).toBe(false);
    });

    it('does not delete when the confirmation is cancelled', async () => {
        await setup(0);
        cmp.onCardAction(click(), cmp.templates()[0], 'delete', menu);

        cmp.onDeleteAnswer(false);

        expect(templatesService.delete).not.toHaveBeenCalled();
        expect(cmp['pendingDelete']()).toBeNull();
    });

    it('opens Hide from Dealers and remembers the picked dealers for that template', async () => {
        await setup(0);
        const template = cmp.templates()[0];

        cmp.onCardAction(click(), template, 'hide', menu);
        expect(cmp.pendingHide()).toBe(template);

        cmp.onHideConfirm(['dealer-1', 'dealer-2']);
        await Promise.resolve();

        expect(cmp.pendingHide()).toBeNull();
        expect(cmp.hiddenDealers()['template-1']).toEqual(['dealer-1', 'dealer-2']);
        expect(cmp.toastMessage()).toContain('2 dealers');
    });

    it('[E14] pendingHideDealerIds is empty when no template is pending hide', async () => {
        await setup(0);

        expect(cmp.pendingHideDealerIds()).toEqual([]);
    });

    it("[E15] pendingHideDealerIds returns the pending template's already-hidden dealers", async () => {
        await setup(0);
        const template = cmp.templates()[0];
        cmp.onCardAction(click(), template, 'hide', menu);
        cmp.onHideConfirm(['dealer-1']);
        await Promise.resolve();

        cmp.onCardAction(click(), template, 'hide', menu);

        expect(cmp.pendingHideDealerIds()).toEqual(['dealer-1']);
    });

    it('[E13] onMenuToggle stops the click and toggles the popover', async () => {
        await setup(0);
        const event = click();

        cmp.onMenuToggle(event, menu);

        expect(event.preventDefault).toHaveBeenCalled();
        expect(event.stopPropagation).toHaveBeenCalled();
        expect(menu.toggle).toHaveBeenCalledWith(event);
    });

    it('keeps only one card menu open: opening another closes the first', async () => {
        await setup(0);
        const first = popover();
        const second = popover();

        cmp.onMenuToggle(click(), first);
        cmp.onMenuToggle(click(), second);

        expect(first.hide).toHaveBeenCalled();
        expect(second.hide).not.toHaveBeenCalled();
    });

    it('closes the open menu on a click outside it, but not on a click inside it', async () => {
        await setup(0);
        const open = popover();
        cmp.onMenuToggle(click(), open);

        const inside = document.createElement('div');
        inside.className = 'templates-menu';
        cmp.onDocumentClick({ target: inside } as unknown as MouseEvent);
        expect(open.hide).not.toHaveBeenCalled();

        cmp.onDocumentClick({ target: document.body } as unknown as MouseEvent);
        expect(open.hide).toHaveBeenCalled();
    });

    it("shows the API's reason when a delete fails", async () => {
        await setup(0);
        templatesService.delete.mockReturnValue(
            throwError(() => ({ error: { errors: ['Template is in use'] } })),
        );
        cmp.onCardAction(click(), cmp.templates()[0], 'delete', menu);

        cmp.onDeleteAnswer(true);
        await Promise.resolve();

        expect(cmp.toastMessage()).toBe('Template is in use');
        expect(cmp.toastVariant()).toBe('error');
    });
});

describe('TemplatesComponent, empty and failure paths', () => {
    let fixture: ComponentFixture<TemplatesComponent>;
    let templatesService: { getAll: ReturnType<typeof vi.fn> };

    const setup = async (): Promise<void> => {
        await TestBed.configureTestingModule({
            imports: [TemplatesComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideRouter([]),
                { provide: TemplatesService, useValue: templatesService },
                {
                    provide: SubNavbarService,
                    useValue: { setContent: vi.fn(), clearContent: vi.fn() },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(TemplatesComponent);
        await fixture.whenStable();
        fixture.detectChanges();
    };

    it('[E1] renders the empty state when there are no templates', async () => {
        templatesService = { getAll: vi.fn().mockReturnValue(of([])) };
        await setup();

        expect(fixture.componentInstance.templates()).toEqual([]);
        expect(fixture.nativeElement.querySelector('[data-testid="templates-empty"]')).toBeTruthy();
    });

    it('[E2] resolves to an empty list when the templates request fails', async () => {
        templatesService = { getAll: vi.fn().mockReturnValue(throwError(() => new Error('boom'))) };
        await setup();

        expect(fixture.componentInstance.templates()).toEqual([]);
    });

    it("[E3] defaults a template's screen count to 0 when the API omits it", async () => {
        const { screenCount: _omitted, ...withoutCount } = TEMPLATE;
        templatesService = { getAll: vi.fn().mockReturnValue(of([withoutCount])) };
        await setup();

        expect(fixture.componentInstance.templates()[0].screenCount).toBe(0);
        expect(fixture.componentInstance.templates()[0].deleteBlockedReason).toBeNull();
    });
});
