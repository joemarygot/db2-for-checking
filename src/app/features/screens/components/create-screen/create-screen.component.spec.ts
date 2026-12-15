import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { ScreensService } from '@core';
import { SubNavbarService } from '@layouts/main-layout';
import { ToastService } from '@shared/components/toast/toast.service';

import { CreateScreenComponent } from './create-screen.component';

/** Private members the payload test reaches. */
interface CreateScreenInternals {
    setupModel: { set(value: unknown): void };
    buildCreateScreenDto(screenType: unknown, template: unknown): { screenName: string };
}

describe('CreateScreenComponent', () => {
    let component: CreateScreenComponent;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [CreateScreenComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideRouter([]),
                // Not a browser: the draft is neither restored from nor saved to sessionStorage.
                { provide: PLATFORM_ID, useValue: 'server' },
                { provide: ScreensService, useValue: {} },
                { provide: ToastService, useValue: {} },
                { provide: SubNavbarService, useValue: { setHideDate: vi.fn() } },
            ],
        })
            .overrideComponent(CreateScreenComponent, { set: { template: '' } })
            .compileComponents();

        component = TestBed.createComponent(CreateScreenComponent).componentInstance;
    });

    it('[NTV-680 AC5d] sends the screen name without leading or trailing spaces when publishing', () => {
        const internals = component as unknown as CreateScreenInternals;
        internals.setupModel.set({
            screenName: '  Lobby Screen  ',
            description: '',
            screenType: 'type-1',
            dealerId: 'dealer-1',
            templateId: 'template-1',
            isDemo: false,
        });
        component.zoneAssignments.set({
            'zone-1': { playlistId: 'playlist-a', playlistName: 'Morning' },
        });

        const dto = internals.buildCreateScreenDto(
            { screenTypeId: 'st-1' },
            { id: 'template-1', zones: [{ id: 'zone-1', name: 'Main' }] },
        );

        expect(dto.screenName).toBe('Lobby Screen');
    });
});
