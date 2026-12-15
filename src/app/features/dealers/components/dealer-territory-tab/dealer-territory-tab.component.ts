/** Angular Imports */
import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, Observable, of, switchMap } from 'rxjs';

/** Third Party Imports */
import { Skeleton } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiHostLocation } from '@core/services/hosts/hosts.interfaces';
import { HostsService } from '@core/services/hosts/hosts.service';
import { ApiLicense } from '@core/services/licenses/licenses.interfaces';
import { ApiTerritory } from '@core/services/territory/territory.interfaces';
import { TerritoryService } from '@core/services/territory/territory.service';

/** Shared Imports */
import { BaseQueryParams } from '@shared';
import { TerritoryMapComponent } from '@shared/components/territory-map/territory-map.component';
import { SVG_ICONS } from '@shared/constants';
import { fetchAllBatch, withLoading } from '@shared/utils';

/** Local Imports */
import {
    TerritoryHostCard,
    TerritoryInfoRow,
    UiDealerTerritory,
    UiTerritoryHost,
    UiTerritoryLicense,
} from '../../interfaces/dealer-territory.interfaces';
import {
    formatTerritoryArea,
    formatTerritoryCoordinate,
    formatTerritoryCreatedDate,
    mapApiHostToTerritoryHost,
    mapApiLicenseToTerritoryLicense,
    mapApiTerritory,
    mapTerritoryHostToCard,
} from './dealer-territory-tab.utils';

/** Page size used when paging through a dealer's hosts or a host's licenses. */
const TERRITORY_FETCH_PAGE_SIZE: number = 100;

@Component({
    selector: 'app-dealer-territory-tab',
    imports: [RouterLink, Skeleton, TerritoryMapComponent],
    templateUrl: './dealer-territory-tab.component.html',
    styleUrl: './dealer-territory-tab.component.scss',
})
export class DealerTerritoryTabComponent {
    private territoryService = inject(TerritoryService);
    private hostsService = inject(HostsService);
    private destroyRef = inject(DestroyRef);

    /** Id of the dealer whose territory is shown (the dealer's user id). */
    public dealerId = input.required<string>();

    /** Path to the shared SVG sprite */
    public spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Sprite icon lookup */
    public icons: typeof SVG_ICONS = SVG_ICONS;

    /** True while the territory and hosts are being fetched */
    public isLoading = signal<boolean>(true);

    /** The dealer's territory, or null when the dealer has none */
    public territory = signal<UiDealerTerritory | null>(null);

    /** The dealer's hosts */
    public hosts = signal<UiTerritoryHost[]>([]);

    /** Licenses per host id, filled the first time a host card is expanded */
    public hostLicenses = signal<Partial<Record<string, UiTerritoryLicense[]>>>({});

    /** Host ids whose licenses are currently loading */
    public loadingLicenseIds = signal<Record<string, boolean>>({});

    /** Id of the expanded host card, or null when all are collapsed */
    public expandedHostId = signal<string | null>(null);

    /** Territory polygon handed to the map; empty when there is no territory or polygon */
    public mapCoordinates = computed<number[][]>(() => this.territory()?.coordinates ?? []);

    /** General Information rows of the territory; empty when the dealer has none */
    public infoRows = computed<TerritoryInfoRow[]>(() => {
        const territory = this.territory();
        if (!territory) return [];

        return [
            {
                testId: 'dealer-territory-name',
                label: 'Territory Name',
                value: territory.territoryName,
            },
            { testId: 'dealer-territory-state', label: 'State', value: territory.state },
            {
                testId: 'dealer-territory-longitude',
                label: 'Longitude',
                value: formatTerritoryCoordinate(territory.longitude),
            },
            {
                testId: 'dealer-territory-latitude',
                label: 'Latitude',
                value: formatTerritoryCoordinate(territory.latitude),
            },
            {
                testId: 'dealer-territory-area',
                label: 'Total Area',
                value: formatTerritoryArea(territory.totalAreaKm2),
            },
            {
                testId: 'dealer-territory-created',
                label: 'Created',
                value: formatTerritoryCreatedDate(territory.createdAt),
            },
        ];
    });

    /** Placeholder rows shown while the territory loads, one per General Information row */
    public readonly infoSkeletonRows: number[] = [1, 2, 3, 4, 5, 6];

    /** Host cards of the dealer */
    public hostCards = computed<TerritoryHostCard[]>(() =>
        this.hosts().map((host) => mapTerritoryHostToCard(host)),
    );

    /** Query params that point the Locator at this dealer. */
    public locatorQueryParams = computed<Record<string, string>>(() => ({
        dealerId: this.dealerId(),
    }));

    constructor() {
        this.initTerritoryStream();
    }

    /**
     * Expands the clicked host card, or collapses it when already open.
     * Loads the host's licenses the first time its card opens.
     *
     * @param id - Host id
     */
    public toggleHost(id: string): void {
        const isOpening = this.expandedHostId() !== id;
        this.expandedHostId.set(isOpening ? id : null);

        if (isOpening) this.loadHostLicenses(id);
    }

    /**
     * Fetches the dealer's territory and hosts whenever the dealer id changes.
     * A failed request falls back to an empty result so the other half still renders.
     */
    private initTerritoryStream(): void {
        toObservable(this.dealerId)
            .pipe(
                switchMap((dealerId) => {
                    this.expandedHostId.set(null);
                    this.hostLicenses.set({});

                    return forkJoin({
                        territory: this.territoryService.getByOwnerId(dealerId).pipe(
                            switchMap((territory) => this.withBoundary(territory)),
                            catchError(() => of(null)),
                        ),
                        hosts: fetchAllBatch(
                            (params: BaseQueryParams) =>
                                this.hostsService.getHostsByDealerId(dealerId, params),
                            {},
                            { pageSize: TERRITORY_FETCH_PAGE_SIZE },
                        ).pipe(catchError(() => of<ApiHostLocation[]>([]))),
                    }).pipe(withLoading(this.isLoading));
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(({ territory, hosts }) => {
                this.territory.set(territory);
                this.hosts.set(hosts.map((host) => mapApiHostToTerritoryHost(host)));
            });
    }

    /**
     * Loads the territory's saved shape and maps both for the tab. A failed shape request still
     * shows the territory, without map, center or area.
     *
     * @param territory - The dealer's territory, or null when it has none.
     * @returns Observable of the UI territory, or null when the dealer has none.
     */
    private withBoundary(territory: ApiTerritory | null): Observable<UiDealerTerritory | null> {
        if (!territory) return of(null);

        return this.territoryService.getBoundaryByTerritoryId(territory.territoryId).pipe(
            catchError(() => of(null)),
            map((boundary) => mapApiTerritory(territory, boundary)),
        );
    }

    /**
     * Loads a host's licenses once; later expands reuse the loaded list.
     *
     * @param hostId - Host id
     */
    private loadHostLicenses(hostId: string): void {
        if (this.hostLicenses()[hostId] || this.loadingLicenseIds()[hostId]) return;

        this.loadingLicenseIds.update((ids) => ({ ...ids, [hostId]: true }));

        fetchAllBatch(
            (params: BaseQueryParams) => this.hostsService.getHostLicenses(hostId, params),
            {},
            { pageSize: TERRITORY_FETCH_PAGE_SIZE },
        )
            .pipe(
                map((licenses: ApiLicense[]) =>
                    licenses.map((license) => mapApiLicenseToTerritoryLicense(license)),
                ),
                catchError(() => of<UiTerritoryLicense[]>([])),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((licenses) => {
                this.hostLicenses.update((all) => ({ ...all, [hostId]: licenses }));
                this.loadingLicenseIds.update((ids) => ({ ...ids, [hostId]: false }));
            });
    }
}
