import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { AddContentStepsService } from '@core';
import { AuthService } from '@core/services/auth/auth.service';
import { ApiVendor } from '@core/services/programmatic/programmatic.interfaces';
import { ProgrammaticService } from '@core/services/programmatic/programmatic.service';
import {
    ADD_CONTENT_ASSIGNED_TO_DEALER_TAB_ID,
    ADD_CONTENT_FLOATING_TAB_ID,
    ADD_CONTENT_PROGRAMMATIC_TAB_ID,
} from '@features/playlists/constants';
import { SelectAssetsComponent } from './select-assets.component';

describe('SelectAssetsComponent', () => {
    let component: SelectAssetsComponent;
    let fixture: ComponentFixture<SelectAssetsComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [SelectAssetsComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(SelectAssetsComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('selectedContentType', 'single');
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});

describe('SelectAssetsComponent — Programmatic Content tab', () => {
    let fixture: ComponentFixture<SelectAssetsComponent>;

    /** Made-up vendors: one active, one switched off. */
    const vendors = [
        { vendorId: 'vendor-1', name: 'Example Ad Network', isActive: true, createdAt: '' },
        { vendorId: 'vendor-2', name: 'Paused Network', isActive: false, createdAt: '' },
    ] as ApiVendor[];

    const tabLabels = (): string[] =>
        (fixture.componentInstance as any).tabs().map((tab: { label: string }) => tab.label);

    const create = async (showProgrammaticTab: boolean): Promise<void> => {
        fixture = TestBed.createComponent(SelectAssetsComponent);
        fixture.componentRef.setInput('selectedContentType', 'single');
        fixture.componentRef.setInput('showProgrammaticTab', showProgrammaticTab);
        await fixture.whenStable();
    };

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [SelectAssetsComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideHttpClient(),
                provideHttpClientTesting(),
                {
                    provide: AuthService,
                    useValue: { isDealerScoped: signal(false), isRoleReady: signal(true) },
                },
                { provide: ProgrammaticService, useValue: { getVendors: () => of(vendors) } },
            ],
        }).compileComponents();
    });

    it('is not offered unless the host asks for it', async () => {
        await create(false);

        expect(tabLabels()).not.toContain('Programmatic Content');
    });

    it('is offered last when the host asks for it', async () => {
        await create(true);

        expect(tabLabels().at(-1)).toBe('Programmatic Content');
    });

    it('lists only the active vendors, as radio rows carrying their vendor id', async () => {
        await create(true);
        const cmp = fixture.componentInstance as any;

        cmp.onTabClick(ADD_CONTENT_PROGRAMMATIC_TAB_ID);
        await fixture.whenStable();

        const contents = cmp.contents();
        expect(contents.map((content: { name: string }) => content.name)).toEqual([
            'Example Ad Network',
        ]);
        expect(contents[0].metadata).toEqual({ programmaticVendorId: 'vendor-1' });

        const rows = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
            '[data-testid="select-assets-vendor-row"]',
        );
        expect(rows.length).toBe(1);
        expect(rows[0].textContent).toContain('Example Ad Network');
        expect(rows[0].getAttribute('aria-checked')).toBe('false');

        rows[0].click();
        await fixture.whenStable();

        expect(cmp.selectedIds().has('vendor-1')).toBe(true);
        expect(rows[0].getAttribute('aria-checked')).toBe('true');
    });

    describe('reopening on a draft that names its tab', () => {
        const seed = (tabId: number): void => {
            TestBed.inject(AddContentStepsService).clearDraft();
            TestBed.inject(AddContentStepsService).updateDraft('selectedContents', {
                selectedItems: [
                    {
                        contentId: 'vendor-1',
                        id: 'vendor-1',
                        name: 'Example.jpg',
                        title: 'Example.jpg',
                        fileName: 'example.jpg',
                        fileType: 'image/jpeg',
                        type: 'image',
                        isConverted: true,
                        metadata: {},
                    } as any,
                ],
                tabId,
            });
        };

        it('opens on that tab with the pick selected', async () => {
            seed(ADD_CONTENT_PROGRAMMATIC_TAB_ID);
            await create(true);
            const cmp = fixture.componentInstance as any;

            expect(cmp.currentTab()).toBe(ADD_CONTENT_PROGRAMMATIC_TAB_ID);
            expect(cmp.selectedIds().has('vendor-1')).toBe(true);
        });

        it('honours Assigned to Dealer, whose tab id is 0', async () => {
            seed(ADD_CONTENT_FLOATING_TAB_ID);
            await create(true);
            seed(ADD_CONTENT_ASSIGNED_TO_DEALER_TAB_ID);
            await fixture.whenStable();

            expect((fixture.componentInstance as any).currentTab()).toBe(
                ADD_CONTENT_ASSIGNED_TO_DEALER_TAB_ID,
            );
        });

        it('saves the tab a pick was made on with the draft', async () => {
            TestBed.inject(AddContentStepsService).clearDraft();
            await create(true);
            const cmp = fixture.componentInstance as any;
            cmp.onTabClick(ADD_CONTENT_PROGRAMMATIC_TAB_ID);
            await fixture.whenStable();
            cmp.onSelectionToggle('vendor-1');

            cmp.saveDataToDraft();

            expect(TestBed.inject(AddContentStepsService).getDraft().selectedContents?.tabId).toBe(
                ADD_CONTENT_PROGRAMMATIC_TAB_ID,
            );
        });
    });
});

describe('SelectAssetsComponent — block channel lock', () => {
    let fixture: ComponentFixture<SelectAssetsComponent>;

    const create = async (lockChannel: boolean): Promise<any> => {
        TestBed.inject(AddContentStepsService).clearDraft();
        fixture = TestBed.createComponent(SelectAssetsComponent);
        fixture.componentRef.setInput('selectedContentType', 'block');
        fixture.componentRef.setInput('lockChannel', lockChannel);
        await fixture.whenStable();
        const cmp = fixture.componentInstance as any;
        cmp.channelIds.add('channel-1');
        cmp.channelIds.add('channel-2');
        cmp.onSelectionToggle('channel-1');
        return cmp;
    };

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [SelectAssetsComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideHttpClient(),
                provideHttpClientTesting(),
                {
                    provide: AuthService,
                    useValue: { isDealerScoped: signal(false), isRoleReady: signal(true) },
                },
                { provide: ProgrammaticService, useValue: { getVendors: () => of([]) } },
            ],
        }).compileComponents();
    });

    it('keeps an edited block’s channel when it is unticked', async () => {
        const cmp = await create(true);

        cmp.onSelectionToggle('channel-1');

        expect([...cmp.selectedIds()]).toEqual(['channel-1']);
    });

    it('still swaps an edited block’s channel for another', async () => {
        const cmp = await create(true);

        cmp.onSelectionToggle('channel-2');

        expect([...cmp.selectedIds()]).toEqual(['channel-2']);
    });

    it('lets a new block’s channel be unticked', async () => {
        const cmp = await create(false);

        cmp.onSelectionToggle('channel-1');

        expect(cmp.selectedIds().size).toBe(0);
    });
});
