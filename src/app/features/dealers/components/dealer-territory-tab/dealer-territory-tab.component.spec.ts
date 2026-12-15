import { Component, input, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';

import { HostsService } from '@core/services/hosts/hosts.service';
import { TerritoryService } from '@core/services/territory/territory.service';
import { TerritoryMapComponent } from '@shared/components/territory-map/territory-map.component';

import { DealerTerritoryTabComponent } from './dealer-territory-tab.component';

/** Stands in for the Leaflet map, which needs real tiles and a layout the unit test lacks. */
@Component({
    selector: 'app-territory-map',
    template: '',
})
class TerritoryMapStubComponent {
    public variant = input<string>('create');
    public autoCenter = input<boolean>(true);
    public showControls = input<boolean>(true);
    public boundsPadding = input<number>(40);
    public coordinates = input<number[][]>([]);
}

/** Wraps rows in the paginated envelope, as a single page. */
function page<T>(data: T[]) {
    return {
        data,
        meta: {
            pagination: {
                totalCount: data.length,
                page: 1,
                limit: 100,
                totalPages: 1,
                hasNextPage: false,
                hasPreviousPage: false,
            },
        },
    };
}

/** A territory as `GET /api/territories` returns it; its shape comes from another endpoint. */
const API_TERRITORY = {
    territoryId: 't-1',
    territoryName: 'Bisayuh',
    ownerId: 'dealer-1',
    region: 'Region 2',
    state: 'CA',
    country: 'US',
    metadata: { mapColor: 'hsl(204, 70%, 50%)' },
    statusId: 1,
    createdAt: '2025-07-14T12:00:00Z',
    updatedAt: null,
};

/** Two hosts: one active, one inactive. */
const API_HOSTS = [
    {
        hostLocationId: 'h-1',
        hostLocationName: 'Summit Fitness',
        addressLine1: '123 Muscle Beach Rd, Coaling, AL 35449',
        category: 'Tourist Attraction',
        statusId: 1,
        totalLicenses: 2,
        latitude: '39.7415974',
        longitude: '-104.9933819',
        businessHours: {
            mon: { open: '10:00', close: '20:00' },
            tue: { open: '10:00', close: '20:00' },
            wed: { open: '10:00', close: '20:00' },
            thu: { open: '10:00', close: '20:00' },
            fri: { open: '10:00', close: '20:00' },
            sat: { open: '09:00', close: '20:00' },
            sun: { open: '10:00', close: '18:00' },
        },
    },
    {
        hostLocationId: 'h-2',
        hostLocationName: 'Seadragon Pavilion',
        addressLine1: 'Av. Gustave Eiffel, 75007 Paris, France',
        category: '',
        statusId: 2,
        totalLicenses: 1,
        latitude: '48.8584',
        longitude: '2.2945',
        businessHours: null,
    },
];

/** Licenses of host `h-1`: one online, one offline. */
const API_LICENSES = [
    {
        licenseId: 'l-1',
        licenseKey: 'k-1',
        alias: 'License # 10',
        deviceStatus: { piStatus: true },
    },
    {
        licenseId: 'l-2',
        licenseKey: 'k-2',
        alias: 'License # 29',
        deviceStatus: { piStatus: false },
    },
];

describe('DealerTerritoryTabComponent', () => {
    let component: DealerTerritoryTabComponent;
    let fixture: ComponentFixture<DealerTerritoryTabComponent>;
    let el: HTMLElement;
    let territoryService: {
        getByOwnerId: ReturnType<typeof vi.fn>;
        getBoundaryByTerritoryId: ReturnType<typeof vi.fn>;
    };
    let hostsService: {
        getHostsByDealerId: ReturnType<typeof vi.fn>;
        getHostLicenses: ReturnType<typeof vi.fn>;
    };

    const q = (testId: string): HTMLElement | null => el.querySelector(`[data-testid="${testId}"]`);
    const qa = (testId: string): HTMLElement[] =>
        Array.from(el.querySelectorAll(`[data-testid="${testId}"]`));

    /** Builds the component with the given service mocks and renders it. */
    async function setup(): Promise<void> {
        await TestBed.configureTestingModule({
            imports: [DealerTerritoryTabComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideRouter([]),
                { provide: TerritoryService, useValue: territoryService },
                { provide: HostsService, useValue: hostsService },
            ],
        })
            .overrideComponent(DealerTerritoryTabComponent, {
                remove: { imports: [TerritoryMapComponent] },
                add: { imports: [TerritoryMapStubComponent] },
            })
            .compileComponents();

        fixture = TestBed.createComponent(DealerTerritoryTabComponent);
        fixture.componentRef.setInput('dealerId', 'dealer-1');
        component = fixture.componentInstance;
        el = fixture.nativeElement;
        await fixture.whenStable();
        fixture.detectChanges();
    }

    beforeEach(() => {
        territoryService = {
            getByOwnerId: vi.fn().mockReturnValue(of(API_TERRITORY)),
            getBoundaryByTerritoryId: vi.fn().mockReturnValue(of(null)),
        };
        hostsService = {
            getHostsByDealerId: vi.fn().mockReturnValue(of(page(API_HOSTS))),
            getHostLicenses: vi.fn().mockReturnValue(of(page(API_LICENSES))),
        };
    });

    describe('with a territory and hosts', () => {
        beforeEach(async () => {
            await setup();
        });

        it('fetches the territory and hosts for the dealer id', () => {
            expect(territoryService.getByOwnerId).toHaveBeenCalledWith('dealer-1');
            expect(hostsService.getHostsByDealerId).toHaveBeenCalledWith(
                'dealer-1',
                expect.anything(),
            );
        });

        it('[NTV-519 AC1] shows the map and the side panel with General Information and Host', () => {
            expect(q('dealer-territory-map')).not.toBeNull();
            expect(q('dealer-territory-panel')).not.toBeNull();
            expect(q('dealer-territory-info')).not.toBeNull();
            expect(q('dealer-territory-hosts')).not.toBeNull();
        });

        it('[NTV-519 AC2] renders the map view-only, with no controls', () => {
            const map = el.querySelector('app-territory-map');

            expect(map).not.toBeNull();
            expect(map?.getAttribute('variant')).toBe('view');
        });

        it('[NTV-519 AC2] the map is display only and receives the territory polygon', () => {
            const map = fixture.debugElement.query(By.css('app-territory-map'))
                .componentInstance as TerritoryMapStubComponent;

            expect(map.showControls()).toBe(false);
            expect(map.autoCenter()).toBe(false);
            expect(map.coordinates()).toEqual(component.mapCoordinates());
        });

        it('[NTV-519 AC3a] shows the real name, state and created date', () => {
            expect(q('dealer-territory-name')?.textContent).toContain('Bisayuh');
            expect(q('dealer-territory-state')?.textContent).toContain('CA');
            expect(q('dealer-territory-created')?.textContent).toContain('July 14, 2025');
        });

        it('[NTV-519 AC3a] lists the six rows in order with their labels', () => {
            const rows = qa('dealer-territory-info')[0].querySelectorAll('.dealer-territory__stat');

            expect(
                Array.from(rows).map((row) =>
                    row.querySelector('.dealer-territory__label')?.textContent?.trim(),
                ),
            ).toEqual([
                'Territory Name',
                'State',
                'Longitude',
                'Latitude',
                'Total Area',
                'Created',
            ]);
            expect(component.infoRows().map((row) => row.testId)).toEqual([
                'dealer-territory-name',
                'dealer-territory-state',
                'dealer-territory-longitude',
                'dealer-territory-latitude',
                'dealer-territory-area',
                'dealer-territory-created',
            ]);
        });

        it('[NTV-519 AC3a] shows the em dash for longitude, latitude and area without a shape', () => {
            expect(q('dealer-territory-longitude')?.textContent).toContain('—');
            expect(q('dealer-territory-latitude')?.textContent).toContain('—');
            expect(q('dealer-territory-area')?.textContent).toContain('—');
        });

        it('[NTV-519 AC3b] the external link opens the Locator in a new tab', () => {
            const link = q('dealer-territory-locator-link') as HTMLAnchorElement;

            expect(link.getAttribute('href')).toContain('/locator');
            expect(link.getAttribute('href')).toContain('dealerId=dealer-1');
            expect(link.target).toBe('_blank');
        });

        it('[NTV-519 AC4a] lists every host as a card in a scrollable list', () => {
            expect(qa('dealer-territory-host').length).toBe(API_HOSTS.length);
            expect(q('dealer-territory-host-list')).not.toBeNull();
        });

        it('[NTV-519 AC4b] each card shows pin, name, status badge, address and license count', () => {
            const first = qa('dealer-territory-host')[0];

            expect(first.querySelector('[data-testid="dealer-territory-host-pin"]')).not.toBeNull();
            expect(
                first.querySelector('[data-testid="dealer-territory-host-name"]')?.textContent,
            ).toContain('Summit Fitness');
            expect(
                first.querySelector('[data-testid="dealer-territory-host-status"]'),
            ).not.toBeNull();
            expect(
                first.querySelector('[data-testid="dealer-territory-host-address"]')?.textContent,
            ).toContain('123 Muscle Beach Rd');
            expect(
                first.querySelector('[data-testid="dealer-territory-host-count"]')?.textContent,
            ).toContain('License(s)');
        });

        it('[NTV-519 AC4b] the pin is green for an Active host and red for an Inactive one', () => {
            const pins = qa('dealer-territory-host-pin');

            expect(pins[0].classList.contains('dealer-territory__pin--active')).toBe(true);
            expect(pins[1].classList.contains('dealer-territory__pin--inactive')).toBe(true);
        });

        it('[NTV-519 AC4b] the badge reads Active or Inactive and the count reads "N License(s)"', () => {
            const cards = qa('dealer-territory-host');

            const status = (i: number) =>
                cards[i]
                    .querySelector('[data-testid="dealer-territory-host-status"]')
                    ?.textContent?.trim();
            const count = (i: number) =>
                cards[i]
                    .querySelector('[data-testid="dealer-territory-host-count"]')
                    ?.textContent?.replace(/\s+/g, ' ')
                    .trim();

            expect(status(0)).toBe('Active');
            expect(status(1)).toBe('Inactive');
            expect(count(0)).toBe('2 License(s)');
            expect(count(1)).toBe('1 License(s)');
        });

        it('[NTV-519 AC5] cards start collapsed; the chevron expands one and collapses it again', () => {
            expect(q('dealer-territory-host-details')).toBeNull();

            qa('dealer-territory-host-toggle')[0].click();
            fixture.detectChanges();
            expect(qa('dealer-territory-host-details').length).toBe(1);

            qa('dealer-territory-host-toggle')[0].click();
            fixture.detectChanges();
            expect(q('dealer-territory-host-details')).toBeNull();
        });

        it('[NTV-519 AC5] opening another card closes the open one', () => {
            qa('dealer-territory-host-toggle')[0].click();
            fixture.detectChanges();
            qa('dealer-territory-host-toggle')[1].click();
            fixture.detectChanges();

            expect(qa('dealer-territory-host-details').length).toBe(1);
            expect(component.expandedHostId()).toBe('h-2');
        });

        it('[NTV-519 AC5] the chevron points up while expanded', () => {
            const chevron = (): Element | null =>
                qa('dealer-territory-host')[0].querySelector('.dealer-territory__chevron');

            expect(chevron()?.classList.contains('dealer-territory__chevron--open')).toBe(false);

            qa('dealer-territory-host-toggle')[0].click();
            fixture.detectChanges();

            expect(chevron()?.classList.contains('dealer-territory__chevron--open')).toBe(true);
        });

        it('[NTV-519 AC5a-d] an expanded card shows category, hours, licenses and coordinates', () => {
            qa('dealer-territory-host-toggle')[0].click();
            fixture.detectChanges();

            const details = q('dealer-territory-host-details')!;

            expect(q('dealer-territory-host-category')?.textContent).toContain(
                'Tourist Attraction',
            );
            expect(qa('dealer-territory-host-hours-row').length).toBe(7);
            expect(qa('dealer-territory-host-hours-row')[0].textContent).toContain('Monday');
            expect(qa('dealer-territory-host-hours-row')[0].textContent).toContain(
                '10:00 AM - 08:00 PM',
            );
            expect(details.querySelectorAll('.dealer-territory__license').length).toBe(2);
            expect(q('dealer-territory-host-coordinates')?.textContent).toContain(
                '39.7415974, -104.9933819',
            );
        });

        it("[NTV-519 AC5c] loads a host's licenses on first expand only", () => {
            qa('dealer-territory-host-toggle')[0].click();
            fixture.detectChanges();
            qa('dealer-territory-host-toggle')[0].click();
            qa('dealer-territory-host-toggle')[0].click();
            fixture.detectChanges();

            expect(hostsService.getHostLicenses).toHaveBeenCalledTimes(1);
            expect(hostsService.getHostLicenses).toHaveBeenCalledWith('h-1', expect.anything());
        });

        it('[NTV-519 AC5c] the listed licenses match the count on the card', () => {
            qa('dealer-territory-host-toggle')[0].click();
            fixture.detectChanges();

            const count = Number(
                qa('dealer-territory-host')[0]
                    .querySelector('[data-testid="dealer-territory-host-count"] strong')
                    ?.textContent?.trim(),
            );

            expect(
                q('dealer-territory-host-details')!.querySelectorAll('.dealer-territory__license')
                    .length,
            ).toBe(count);
        });

        it('[NTV-519 E3] the Locator link follows the dealerId input', () => {
            fixture.componentRef.setInput('dealerId', 'dealer-2');
            fixture.detectChanges();

            expect(component.locatorQueryParams()).toEqual({ dealerId: 'dealer-2' });
            expect(q('dealer-territory-locator-link')?.getAttribute('href')).toContain(
                'dealerId=dealer-2',
            );
        });

        it('[NTV-519 E4] toggleHost opens a host, then closes it on the same id', () => {
            component.toggleHost('h-1');
            expect(component.expandedHostId()).toBe('h-1');

            component.toggleHost('h-1');
            expect(component.expandedHostId()).toBeNull();
        });

        it('[NTV-519 E5] an Inactive host badge is not styled as active', () => {
            const badges = qa('dealer-territory-host-status');

            expect(badges[0].classList.contains('dealer-territory__badge--active')).toBe(true);
            expect(badges[1].classList.contains('dealer-territory__badge--active')).toBe(false);
        });

        it('[NTV-519 E6] a license dot is online only when the license is online', () => {
            qa('dealer-territory-host-toggle')[0].click();
            fixture.detectChanges();

            const dots = Array.from(
                q('dealer-territory-host-details')!.querySelectorAll('.dealer-territory__dot'),
            );

            expect(dots[0].classList.contains('dealer-territory__dot--online')).toBe(true);
            expect(dots[1].classList.contains('dealer-territory__dot--online')).toBe(false);
        });

        it('shows the em dash when a host has no operation hours or category', () => {
            qa('dealer-territory-host-toggle')[1].click();
            fixture.detectChanges();

            expect(qa('dealer-territory-host-hours-row').length).toBe(0);
            expect(q('dealer-territory-host-category')?.textContent).toContain('—');
        });
    });

    describe('with a saved shape', () => {
        /** A 0.1° square near the equator, as `[lat, lng]` corners (about 123.6 km²). */
        const SQUARE = [
            [0, 0],
            [0, 0.1],
            [0.1, 0.1],
            [0.1, 0],
        ];

        beforeEach(async () => {
            territoryService.getBoundaryByTerritoryId.mockReturnValue(
                of({
                    boundaryId: 'b-1',
                    territoryId: 't-1',
                    boundaryGeo: {
                        type: 'Polygon',
                        coordinates: [SQUARE.map(([lat, lng]) => [lng, lat]).concat([[0, 0]])],
                    },
                    label: null,
                    createdAt: '2025-07-14T12:00:00Z',
                }),
            );
            await setup();
        });

        it('fetches the shape of the territory', () => {
            expect(territoryService.getBoundaryByTerritoryId).toHaveBeenCalledWith('t-1');
        });

        it('passes the shape to the map as [lat, lng] corners', () => {
            const map = fixture.debugElement.query(By.css('app-territory-map'))
                .componentInstance as TerritoryMapStubComponent;

            expect(map.coordinates()).toEqual(SQUARE);
        });

        it('[NTV-519 AC3a] shows the center and area worked out from the shape', () => {
            expect(q('dealer-territory-latitude')?.textContent).toContain('0.05');
            expect(q('dealer-territory-longitude')?.textContent).toContain('0.05');
            expect(q('dealer-territory-area')?.textContent).toMatch(/12\d\.\d km²/);
        });
    });

    describe('when the shape request fails', () => {
        it('still shows the territory, without map, center or area', async () => {
            territoryService.getBoundaryByTerritoryId.mockReturnValue(
                throwError(() => new Error('boom')),
            );
            await setup();

            expect(q('dealer-territory-name')?.textContent).toContain('Bisayuh');
            expect(q('dealer-territory-area')?.textContent).toContain('—');
            expect(component.mapCoordinates()).toEqual([]);
        });
    });

    describe('without data', () => {
        it('shows the no-territory message when the dealer has no territory', async () => {
            territoryService.getByOwnerId.mockReturnValue(of(null));
            await setup();

            expect(q('dealer-territory-empty')).not.toBeNull();
            expect(q('dealer-territory-name')).toBeNull();
        });

        it('[NTV-519 E24] has no General Information rows when the dealer has no territory', async () => {
            territoryService.getByOwnerId.mockReturnValue(of(null));
            await setup();

            expect(component.infoRows()).toEqual([]);
            expect(
                q('dealer-territory-info')!.querySelectorAll('.dealer-territory__stat').length,
            ).toBe(0);
        });

        it('shows the no-hosts message when the dealer has no hosts', async () => {
            hostsService.getHostsByDealerId.mockReturnValue(of(page([])));
            await setup();

            expect(q('dealer-territory-hosts-empty')?.textContent).toContain('No hosts found.');
        });

        it('still renders the hosts when the territory request fails', async () => {
            territoryService.getByOwnerId.mockReturnValue(throwError(() => new Error('boom')));
            await setup();

            expect(q('dealer-territory-empty')).not.toBeNull();
            expect(qa('dealer-territory-host').length).toBe(API_HOSTS.length);
        });

        it('[NTV-519 E7] still shows the territory when the hosts request fails', async () => {
            hostsService.getHostsByDealerId.mockReturnValue(throwError(() => new Error('boom')));
            await setup();

            expect(q('dealer-territory-name')?.textContent).toContain('Bisayuh');
            expect(q('dealer-territory-hosts-empty')?.textContent).toContain('No hosts found.');
        });

        it('[NTV-519 E13] an expanded host with no licenses shows "No licenses"', async () => {
            hostsService.getHostLicenses.mockReturnValue(of(page([])));
            await setup();

            qa('dealer-territory-host-toggle')[0].click();
            fixture.detectChanges();

            expect(q('dealer-territory-host-licenses-empty')?.textContent).toContain('No licenses');
            expect(q('dealer-territory-host-licenses-loading')).toBeNull();
        });
    });

    describe('while loading', () => {
        it('[NTV-519 E12] shows skeletons for the map and General Information, and loading text for the hosts', async () => {
            territoryService.getByOwnerId.mockReturnValue(new Subject());
            await setup();

            expect(q('dealer-territory-map-skeleton')).not.toBeNull();
            expect(qa('dealer-territory-loading').length).toBe(6);
            expect(q('dealer-territory-hosts-empty')?.textContent).toContain('Loading hosts...');
            expect(q('dealer-territory-name')).toBeNull();
        });

        it('[NTV-519 E23] removes the skeletons once the territory has loaded', async () => {
            await setup();

            expect(q('dealer-territory-map-skeleton')).toBeNull();
            expect(q('dealer-territory-loading')).toBeNull();
            expect(q('dealer-territory-name')).not.toBeNull();
        });

        it('[NTV-519 E9] shows "Loading licenses..." while a host\'s licenses load', async () => {
            hostsService.getHostLicenses.mockReturnValue(new Subject());
            await setup();

            qa('dealer-territory-host-toggle')[0].click();
            fixture.detectChanges();

            expect(q('dealer-territory-host-licenses-loading')?.textContent).toContain(
                'Loading licenses...',
            );
            expect(q('dealer-territory-host-licenses-empty')).toBeNull();
        });

        it('[NTV-519 E10] re-expanding while licenses load does not request them again', async () => {
            hostsService.getHostLicenses.mockReturnValue(new Subject());
            await setup();

            component.toggleHost('h-1');
            component.toggleHost('h-1');
            component.toggleHost('h-1');

            expect(hostsService.getHostLicenses).toHaveBeenCalledTimes(1);
        });
    });

    describe('when the host licenses request fails', () => {
        it('[NTV-519 E8] shows "No licenses" and no loading row', async () => {
            hostsService.getHostLicenses.mockReturnValue(throwError(() => new Error('boom')));
            await setup();

            qa('dealer-territory-host-toggle')[0].click();
            fixture.detectChanges();

            expect(q('dealer-territory-host-licenses-empty')?.textContent).toContain('No licenses');
            expect(q('dealer-territory-host-licenses-loading')).toBeNull();
        });
    });

    describe('when the dealer changes', () => {
        it('[NTV-519 E25] shows the skeletons again while the next dealer loads', async () => {
            await setup();
            expect(q('dealer-territory-map-skeleton')).toBeNull();

            territoryService.getByOwnerId.mockReturnValue(new Subject());
            fixture.componentRef.setInput('dealerId', 'dealer-2');
            await fixture.whenStable();
            fixture.detectChanges();

            expect(q('dealer-territory-map-skeleton')).not.toBeNull();
            expect(qa('dealer-territory-loading').length).toBe(6);
        });

        it('[NTV-519 E11] collapses the open card and reloads licenses on the next expand', async () => {
            await setup();

            component.toggleHost('h-1');
            expect(component.hostLicenses()['h-1']?.length).toBe(2);

            fixture.componentRef.setInput('dealerId', 'dealer-2');
            await fixture.whenStable();
            fixture.detectChanges();

            expect(component.expandedHostId()).toBeNull();
            expect(component.hostLicenses()).toEqual({});

            component.toggleHost('h-1');
            expect(hostsService.getHostLicenses).toHaveBeenCalledTimes(2);
        });
    });
});
