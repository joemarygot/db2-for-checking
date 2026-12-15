import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { ApiDealerProgrammaticProvider } from '@core/services/dealer/dealer-admin-tabs.interfaces';
import { DealerAdminTabsService } from '@core/services/dealer/dealer-admin-tabs.service';
import { ToastService } from '@shared/components/toast/toast.service';

import { applySwitch, DealerProgrammaticTabComponent } from './dealer-programmatic-tab.component';

/** Two providers with two hosts each; Shutterstock is off. */
const PROVIDERS: ApiDealerProgrammaticProvider[] = [
    {
        providerId: 'p1',
        providerName: 'Pixabay',
        enabled: true,
        hosts: [
            { hostId: 'h1', hostName: '312-Aurora Collision Center', enabled: true },
            { hostId: 'h2', hostName: '312-Cakes by Karen', enabled: true },
        ],
    },
    {
        providerId: 'p2',
        providerName: 'Shutterstock',
        enabled: false,
        hosts: [
            { hostId: 'h3', hostName: '312-Aurora Collision Center', enabled: false },
            { hostId: 'h4', hostName: '312-Cakes by Karen', enabled: false },
        ],
    },
];

describe('DealerProgrammaticTabComponent', () => {
    let fixture: ComponentFixture<DealerProgrammaticTabComponent>;
    let component: DealerProgrammaticTabComponent;
    let service: {
        getProgrammaticProviders: ReturnType<typeof vi.fn>;
        updateProgrammatic: ReturnType<typeof vi.fn>;
    };
    let toast: { error: ReturnType<typeof vi.fn> };

    /** Finds elements by their `data-testid`. */
    const qa = (id: string): HTMLElement[] =>
        Array.from(fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`));

    beforeEach(async () => {
        service = {
            getProgrammaticProviders: vi.fn().mockReturnValue(of(PROVIDERS)),
            updateProgrammatic: vi
                .fn()
                .mockImplementation((_id: string, dto) => of(applySwitch(PROVIDERS, dto))),
        };
        toast = { error: vi.fn() };

        await TestBed.configureTestingModule({
            imports: [DealerProgrammaticTabComponent],
            providers: [
                provideZonelessChangeDetection(),
                { provide: DealerAdminTabsService, useValue: service },
                { provide: ToastService, useValue: toast as unknown as ToastService },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(DealerProgrammaticTabComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('dealerId', 'dealer-1');
        fixture.detectChanges();
        await fixture.whenStable();
    });

    it('lists every provider with the item count', () => {
        expect(qa('dealer-programmatic-provider-name').map((el) => el.textContent?.trim())).toEqual(
            ['Pixabay', 'Shutterstock'],
        );
        expect(qa('dealer-programmatic-count')[0].textContent?.trim()).toBe('Showing 2 of 2 items');
    });

    it("shows a provider's hosts once it is expanded", async () => {
        expect(qa('dealer-programmatic-host').length).toBe(0);
        component.toggleExpanded('p1');
        fixture.detectChanges();
        await fixture.whenStable();
        expect(qa('dealer-programmatic-host').length).toBe(2);
    });

    it('reports Toggle All on only while every provider is on', () => {
        expect(component.allEnabled()).toBe(false);
        component.onToggleProvider('p2', true);
        expect(service.updateProgrammatic).toHaveBeenCalledWith('dealer-1', {
            enabled: true,
            providerId: 'p2',
        });
        expect(component.allEnabled()).toBe(true);
    });

    it('turns a provider off when its last host is turned off', () => {
        const once = applySwitch(PROVIDERS, { enabled: false, providerId: 'p1', hostId: 'h1' });
        expect(once[0].enabled).toBe(true);
        const twice = applySwitch(once, { enabled: false, providerId: 'p1', hostId: 'h2' });
        expect(twice[0].enabled).toBe(false);
    });

    it('switches every provider and host with Toggle All', () => {
        const all = applySwitch(PROVIDERS, { enabled: true });
        expect(all.every((provider) => provider.enabled)).toBe(true);
        expect(all.flatMap((provider) => provider.hosts).every((host) => host.enabled)).toBe(true);
    });

    it('searches provider names and host names, opening providers matched by a host', () => {
        component.onSearch('shutter');
        expect(component.visibleProviders().map((provider) => provider.name)).toEqual([
            'Shutterstock',
        ]);

        component.onSearch('cakes');
        expect(component.visibleProviders().length).toBe(2);
        expect(component.visibleProviders()[0].hosts.map((host) => host.name)).toEqual([
            '312-Cakes by Karen',
        ]);
        expect(component.expandedIds().has('p1')).toBe(true);
    });

    it('puts the list back and tells the user when a save fails', () => {
        service.updateProgrammatic.mockReturnValueOnce(throwError(() => new Error('down')));
        component.onToggleProvider('p1', false);
        expect(component.providers()[0].enabled).toBe(true);
        expect(toast.error).toHaveBeenCalled();
    });
});
