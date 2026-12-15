import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ToggleButton } from '@ntv360/component-pantry';
import { of, Subject, throwError } from 'rxjs';

import { ApiTemplate, TemplatesService } from '@core';
import { MainLayoutStore } from '@layouts/main-layout';

import { SINGLE_TEMPLATE_ZONE_GROUPS } from '../../constants/templates.constants';
import { SingleTemplateComponent } from './single-template.component';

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
            xPos: 10,
            yPos: 20,
            width: 1280,
            height: 720,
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
};

describe('SingleTemplateComponent', () => {
    let fixture: ComponentFixture<SingleTemplateComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [SingleTemplateComponent],
            providers: [
                provideZonelessChangeDetection(),
                {
                    provide: TemplatesService,
                    useValue: { getById: vi.fn().mockReturnValue(of(TEMPLATE)) },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(SingleTemplateComponent);
        fixture.componentRef.setInput('id', 'template-1');
        await fixture.whenStable();
        fixture.detectChanges();
    });

    it('[E15] shows a clicked zone’s name, colour, position (X, Y) and size (W, H)', () => {
        const el: HTMLElement = fixture.nativeElement;
        const text = (testId: string): string | undefined =>
            el.querySelector(`[data-testid="${testId}"]`)?.textContent?.replace(/\s+/g, ' ');

        expect(el.querySelector('[data-testid="single-template-settings"]')).toBeTruthy();
        expect(el.querySelector('.single-template__collapse--open')).toBeNull();

        fixture.componentInstance.onZoneClick('zone-1');
        fixture.detectChanges();

        for (const group of SINGLE_TEMPLATE_ZONE_GROUPS) {
            expect(text(group.testId)).toContain(group.label);
        }
        expect(text('single-template-settings-zone-name')).toContain('Main');
        expect(text('single-template-settings-color')).toContain('#FFFFFF');
        expect(el.querySelector('.single-template__collapse--open')).toBeTruthy();
        expect(text('single-template-settings-position-size')).toContain('X 10 Y 20 W 1280 H 720');
    });

    it('[E18] shows the template name and description', () => {
        const el: HTMLElement = fixture.nativeElement;

        expect(el.querySelector('[data-testid="single-template-name"]')?.textContent).toContain(
            'NCT Standard Template',
        );
        expect(el.querySelector('[data-testid="single-template-description"]')).toBeTruthy();
    });

    it('[NTV-784 AC1] sets the breadcrumb to the template name once it loads', async () => {
        const setBreadcrumb = vi.spyOn(MainLayoutStore, 'setBreadcrumb');

        const other = TestBed.createComponent(SingleTemplateComponent);
        other.componentRef.setInput('id', 'template-1');
        await other.whenStable();
        other.detectChanges();

        expect(setBreadcrumb).toHaveBeenLastCalledWith('NCT Standard Template');
    });

    it("[NTV-784 AC2b] shows each zone's colour swatch and name in the zone list", () => {
        const el: HTMLElement = fixture.nativeElement;

        expect(
            el.querySelector('[data-testid="single-template-zone-color"]')?.getAttribute('style'),
        ).toContain('background-color');
        expect(el.querySelector('[data-testid="single-template-zone-name"]')?.textContent).toBe(
            'Main',
        );
    });

    it('[NTV-784 AC2c] renders one positioned preview zone per zone', () => {
        const el: HTMLElement = fixture.nativeElement;
        const preview = el.querySelectorAll('[data-testid="single-template-preview-zone"]');

        expect(preview.length).toBe(1);
        expect(preview[0].textContent).toContain('Main');
    });

    it('[NTV-784 AC3] has no editable inputs, and the Main Zone toggle is disabled', () => {
        const el: HTMLElement = fixture.nativeElement;
        fixture.componentInstance.onZoneClick('zone-1');
        fixture.detectChanges();

        expect(el.querySelectorAll('input').length).toBe(0);
        const toggle = fixture.debugElement.query(By.directive(ToggleButton));
        expect((toggle.componentInstance as ToggleButton).disabled()).toBe(true);
    });

    it('[NTV-784 AC4] does not show Add Zone, Save Changes, or zone-option controls', () => {
        const el: HTMLElement = fixture.nativeElement;
        const text = el.textContent ?? '';

        expect(text).not.toContain('Add Zone');
        expect(text).not.toContain('Save Changes');
        expect(el.querySelector('[data-testid="zone-lock"]')).toBeNull();
        expect(el.querySelector('[data-testid="zone-duplicate"]')).toBeNull();
        expect(el.querySelector('[data-testid="zone-delete"]')).toBeNull();
    });

    it('[E19] layers() lists zones front-most first (reversed stacking order)', async () => {
        const twoZoneTemplate: ApiTemplate = {
            ...TEMPLATE,
            zones: [
                { ...TEMPLATE.zones[0], templateZoneId: 'zone-1', order: 1 },
                { ...TEMPLATE.zones[0], templateZoneId: 'zone-2', order: 2 },
            ],
        };
        TestBed.resetTestingModule();
        await TestBed.configureTestingModule({
            imports: [SingleTemplateComponent],
            providers: [
                provideZonelessChangeDetection(),
                {
                    provide: TemplatesService,
                    useValue: { getById: vi.fn().mockReturnValue(of(twoZoneTemplate)) },
                },
            ],
        }).compileComponents();

        const other = TestBed.createComponent(SingleTemplateComponent);
        other.componentRef.setInput('id', 'template-1');
        await other.whenStable();
        other.detectChanges();

        expect(other.componentInstance.layers().map((zone) => zone.id)).toEqual([
            'zone-2',
            'zone-1',
        ]);
    });

    it('[E20] disables the dealer search while the template is still loading', async () => {
        const neverSettle = new Subject<ApiTemplate>();
        TestBed.resetTestingModule();
        await TestBed.configureTestingModule({
            imports: [SingleTemplateComponent],
            providers: [
                provideZonelessChangeDetection(),
                {
                    provide: TemplatesService,
                    useValue: { getById: vi.fn().mockReturnValue(neverSettle.asObservable()) },
                },
            ],
        }).compileComponents();

        const other = TestBed.createComponent(SingleTemplateComponent);
        other.componentRef.setInput('id', 'template-1');
        other.detectChanges();

        const input = other.nativeElement.querySelector(
            '[data-testid="single-template-dealer-input"]',
        );
        expect(input.disabled).toBe(true);
    });

    describe('resolving the description', () => {
        const render = async (
            description: string | null,
            metadata: string | null,
        ): Promise<ComponentFixture<SingleTemplateComponent>> => {
            TestBed.resetTestingModule();
            await TestBed.configureTestingModule({
                imports: [SingleTemplateComponent],
                providers: [
                    provideZonelessChangeDetection(),
                    {
                        provide: TemplatesService,
                        useValue: {
                            getById: vi
                                .fn()
                                .mockReturnValue(of({ ...TEMPLATE, description, metadata })),
                        },
                    },
                ],
            }).compileComponents();

            const other = TestBed.createComponent(SingleTemplateComponent);
            other.componentRef.setInput('id', 'template-1');
            await other.whenStable();
            other.detectChanges();
            return other;
        };

        it('[E1] uses the top-level description field when present', async () => {
            const other = await render('From the field', '{"description":"From metadata"}');

            expect(other.componentInstance.template()?.description).toBe('From the field');
        });

        it('[E2] falls back to metadata.description (JSON string) when the top-level field is empty', async () => {
            const other = await render(null, '{"description":"From metadata"}');

            expect(other.componentInstance.template()?.description).toBe('From metadata');
        });

        it('[E3] shows "—" when neither the field nor metadata has a description', async () => {
            const other = await render(null, null);

            expect(other.componentInstance.template()?.description).toBe('—');
        });
    });

    it('[E16] sizes the canvas from metadata width and height when set', async () => {
        TestBed.resetTestingModule();
        await TestBed.configureTestingModule({
            imports: [SingleTemplateComponent],
            providers: [
                provideZonelessChangeDetection(),
                {
                    provide: TemplatesService,
                    useValue: {
                        getById: vi.fn().mockReturnValue(
                            of({
                                ...TEMPLATE,
                                metadata: { width: 1080, height: 1920, backgroundColor: '#000000' },
                            }),
                        ),
                    },
                },
            ],
        }).compileComponents();

        const other = TestBed.createComponent(SingleTemplateComponent);
        other.componentRef.setInput('id', 'template-1');
        await other.whenStable();

        expect(other.componentInstance.template()).toMatchObject({
            canvasWidth: 1080,
            canvasHeight: 1920,
            backgroundColor: '#000000',
        });
        expect(other.componentInstance.canvasRatio()).toBeCloseTo(1080 / 1920);
    });

    it('[E17] shows the empty state, then lists the dealers ticked in the dealer search', () => {
        const el: HTMLElement = fixture.nativeElement;
        const cmp = fixture.componentInstance;

        expect(el.querySelector('[data-testid="single-template-visible-to-all"]')).toBeTruthy();
        expect(el.querySelector('[data-testid="single-template-hidden-dealers"]')).toBeNull();

        cmp.onDealerSearchFocus();
        fixture.detectChanges();
        expect(el.querySelector('[data-testid="single-template-dealer-picker"]')).toBeTruthy();

        cmp.toggleDealer('dealer-1');
        cmp.toggleDealer('unknown');
        fixture.detectChanges();

        expect(cmp.hiddenDealerNames()).toEqual(['Acme Media Group', 'unknown']);
        expect(el.querySelector('[data-testid="single-template-visible-to-all"]')).toBeNull();
        expect(el.querySelectorAll('[data-testid="single-template-hidden-dealer"]').length).toBe(2);
    });

    describe('id input', () => {
        let templatesService: { getById: ReturnType<typeof vi.fn> };

        beforeEach(() => {
            templatesService = TestBed.inject(TemplatesService) as unknown as {
                getById: ReturnType<typeof vi.fn>;
            };
        });

        it('[E1] requests the template with the bound id', () => {
            expect(templatesService.getById).toHaveBeenCalledWith('template-1');
            expect(fixture.componentInstance.zones().map((zone) => zone.id)).toEqual(['zone-1']);
        });

        it('[E2] makes no request and shows no zones when no id is bound', async () => {
            templatesService.getById.mockClear();

            const other = TestBed.createComponent(SingleTemplateComponent);
            await other.whenStable();
            other.detectChanges();

            expect(templatesService.getById).not.toHaveBeenCalled();
            expect(other.componentInstance.zones()).toEqual([]);
        });

        it('[E3] requests the new template when the id changes', async () => {
            fixture.componentRef.setInput('id', 'template-2');
            await fixture.whenStable();

            expect(templatesService.getById).toHaveBeenLastCalledWith('template-2');
        });

        it('[E4] sets the breadcrumb to the id when the request fails', async () => {
            templatesService.getById.mockReturnValue(throwError(() => new Error('boom')));
            const setBreadcrumb = vi.spyOn(MainLayoutStore, 'setBreadcrumb');

            const other = TestBed.createComponent(SingleTemplateComponent);
            other.componentRef.setInput('id', 'missing-id');
            await other.whenStable();
            other.detectChanges();

            expect(other.componentInstance.hasError()).toBe(true);
            expect(setBreadcrumb).toHaveBeenLastCalledWith('missing-id');
        });
    });
});
