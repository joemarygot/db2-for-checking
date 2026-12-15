/** Angular Imports */
import {
    afterNextRender,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    Injector,
    signal,
    viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

/** Third Party Imports */
import { Skeleton } from '@ntv360/component-pantry';
import type * as LType from 'leaflet';

/** Core Imports */
import { LayoutService } from '@core/services/layout/layout.service';
import { ApiLocatorTerritory } from '@core/services/locator/dealer-locator.interfaces';
import { DealerLocatorService } from '@core/services/locator/dealer-locator.service';

/** Layout Imports */
import { SubNavbarService } from '@layouts/main-layout/components/sub-navbar/sub-navbar.service';

/** Local Imports */
import {
    LOCATOR_DEFAULT_VIEW,
    LOCATOR_EMPTY_HOST_FILTERS,
    LOCATOR_FIT_MAX_ZOOM,
    LOCATOR_HOST_ZOOM,
    LOCATOR_PANEL_WIDTH,
    LOCATOR_TERRITORY_COLORS,
    LOCATOR_TILE_ATTRIBUTION,
    LOCATOR_TILE_URL,
} from '../../constants/locator.constants';
import {
    LocatorHostFilters,
    LocatorHostRow,
    LocatorPoint,
} from '../../interfaces/locator.interfaces';
import { filterHostRows, pinHtml, toHostRow } from '../../utils/locator.utils';
import { LocatorHostPopupComponent } from '../locator-host-popup/locator-host-popup.component';
import { LocatorTerritoryPanelComponent } from '../locator-territory-panel/locator-territory-panel.component';

/** Dealer Locator: the dealer's territories on a map; a picked one shows its health and hosts. */
@Component({
    selector: 'app-dealer-locator',
    standalone: true,
    imports: [LocatorHostPopupComponent, LocatorTerritoryPanelComponent, Skeleton],
    templateUrl: './dealer-locator.component.html',
    styleUrl: './dealer-locator.component.scss',
    host: { '(document:keydown.escape)': 'closePopup()' },
})
export class DealerLocatorComponent {
    /** Pins the page to the viewport so the map card gets equal side padding. */
    private layoutService = inject(LayoutService);

    /** Hides the date in the sub-navbar. */
    private subNavbarService = inject(SubNavbarService);

    /** Source of the dealer's territories. */
    private dealerLocatorService = inject(DealerLocatorService);

    /** Removes the map with the component. */
    private destroyRef = inject(DestroyRef);

    /** Schedules work after a later render. */
    private injector = inject(Injector);

    /** Element the map is drawn in. */
    private mapElement = viewChild.required<ElementRef<HTMLElement>>('map');

    /** Card around the map. */
    private cardElement = viewChild.required<ElementRef<HTMLElement>>('card');

    /** Path of the shared icon sprite. */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Leaflet, once loaded. */
    private leaflet = signal<typeof LType | null>(null);

    /** The map, once created. */
    private map = signal<LType.Map | null>(null);

    /** Layer holding the territory outlines. */
    private outlineLayer?: LType.LayerGroup;

    /** Layer holding the host pins. */
    private pinLayer?: LType.LayerGroup;

    /** Whether the map was fitted to the territories once. */
    private isFitted = false;

    /** Whether a single territory was picked on first load. */
    private isAutoFocused = false;

    /** Territory picked on the map; null closes the panel. */
    public focusId = signal<string | null>(null);

    /** Search and filters of the host list. */
    public filters = signal<LocatorHostFilters>(LOCATOR_EMPTY_HOST_FILTERS);

    /** Host expanded in the list. */
    public expandedKey = signal<string | null>(null);

    /** Host whose pop-up is open on the map. */
    private popupKey = signal<string | null>(null);

    /** Where the pop-up is drawn. */
    public popupPoint = signal<LocatorPoint | null>(null);

    /** The dealer's territories. */
    private territories = rxResource<ApiLocatorTerritory[], void>({
        stream: () => this.dealerLocatorService.getMyTerritories(),
    });

    /** Whether the territories are loading. */
    public isLoading = computed<boolean>(() => this.territories.isLoading());

    /** Whether loading failed. */
    public hasError = computed<boolean>(() => !!this.territories.error());

    /** Every territory of the dealer. */
    public territoryList = computed<ApiLocatorTerritory[]>(() =>
        this.territories.hasValue() ? this.territories.value() : [],
    );

    /** Territory picked on the map. */
    public territory = computed<ApiLocatorTerritory | null>(
        () => this.territoryList().find((item) => item.territoryId === this.focusId()) ?? null,
    );

    /** Hosts of the picked territory after search and filters; the map shows the same ones. */
    private rows = computed<LocatorHostRow[]>(() =>
        filterHostRows((this.territory()?.hosts ?? []).map(toHostRow), this.filters()),
    );

    /** Host shown in the map pop-up. */
    public popupRow = computed<LocatorHostRow | null>(() => {
        const host = this.territory()?.hosts.find((item) => item.hostKey === this.popupKey());
        return host ? toHostRow(host) : null;
    });

    /** Loads the map after the first render and keeps it drawn. */
    constructor() {
        this.subNavbarService.setHideDate(true);
        this.layoutService.setOverflowHidden(true);
        afterNextRender(() => this.loadMap());
        effect(() => this.autoFocus());
        effect(() => this.drawTerritories());
        effect(() => this.drawPins());
        this.destroyRef.onDestroy(() => {
            this.subNavbarService.setHideDate(false);
            this.layoutService.setOverflowHidden(false);
            this.map()?.remove();
        });
    }

    /**
     * Opens a territory in the panel and fits the map to it.
     *
     * @param territoryId - Territory id.
     */
    public pickTerritory(territoryId: string): void {
        this.closePopup();
        this.filters.set(LOCATOR_EMPTY_HOST_FILTERS);
        this.expandedKey.set(null);
        this.focusId.set(territoryId);
        const territory = this.territory();
        if (territory) this.fitTo([territory], true, true);
    }

    /** Closes the panel and shows every territory again. */
    public closePanel(): void {
        this.closePopup();
        this.focusId.set(null);
        this.expandedKey.set(null);
    }

    /**
     * Centres the map on a host and opens its pop-up.
     *
     * @param row - Host row.
     * @param zoomIn - Whether to zoom to street level.
     */
    public showHost(row: LocatorHostRow, zoomIn: boolean): void {
        const map = this.map();
        if (!map) return;
        const zoom = zoomIn ? Math.max(map.getZoom(), LOCATOR_HOST_ZOOM) : map.getZoom();
        const centre = map.project([row.host.latitude, row.host.longitude], zoom);
        centre.x += LOCATOR_PANEL_WIDTH / 2;
        centre.y -= 210;

        this.popupKey.set(row.host.hostKey);
        this.expandedKey.set(row.host.hostKey);
        map.flyTo(map.unproject(centre, zoom), zoom, { duration: 0.6 });
        this.placePopup();
        this.scrollToHost(row.host.hostKey);
    }

    /** Closes the host pop-up. */
    public closePopup(): void {
        this.popupKey.set(null);
        this.popupPoint.set(null);
    }

    /** Zooms in one step. */
    public zoomIn(): void {
        this.map()?.zoomIn();
    }

    /** Zooms out one step. */
    public zoomOut(): void {
        this.map()?.zoomOut();
    }

    /** Fits the map to every territory. */
    public fitAll(): void {
        this.fitTo(this.territoryList(), false, true);
    }

    /** Closes the panel and shows every territory. */
    public resetView(): void {
        this.closePanel();
        this.filters.set(LOCATOR_EMPTY_HOST_FILTERS);
        this.fitAll();
    }

    /** Picks the territory on first load when the dealer has only one. */
    private autoFocus(): void {
        const list = this.territoryList();
        if (this.isAutoFocused || !list.length) return;
        this.isAutoFocused = true;
        if (list.length === 1) this.focusId.set(list[0].territoryId);
    }

    /**
     * Brings a host's row into view in the panel once it has rendered.
     *
     * @param hostKey - Host key.
     */
    private scrollToHost(hostKey: string): void {
        afterNextRender(
            () =>
                this.cardElement()
                    .nativeElement.querySelector(`[data-host-key="${hostKey}"]`)
                    ?.scrollIntoView({ block: 'nearest' }),
            { injector: this.injector },
        );
    }

    /** Loads Leaflet and creates the map. */
    private loadMap(): void {
        void import('leaflet').then((module) => {
            const L = ('default' in module ? module.default : module) as typeof LType;
            const map = L.map(this.mapElement().nativeElement, {
                zoomControl: false,
                minZoom: 4,
                maxZoom: 19,
                zoomSnap: 0.5,
            }).setView(LOCATOR_DEFAULT_VIEW.center, LOCATOR_DEFAULT_VIEW.zoom);
            L.tileLayer(LOCATOR_TILE_URL, {
                maxZoom: 20,
                attribution: LOCATOR_TILE_ATTRIBUTION,
            }).addTo(map);
            this.outlineLayer = L.layerGroup().addTo(map);
            this.pinLayer = L.layerGroup().addTo(map);
            map.on('click', () => this.closePopup());
            map.on('move zoom', () => this.placePopup());
            this.leaflet.set(L);
            this.map.set(map);
        });
    }

    /** Draws every territory and fits the map to them the first time. */
    private drawTerritories(): void {
        const L = this.leaflet();
        const list = this.territoryList();
        const focusId = this.focusId();
        if (!L || !this.map() || !this.outlineLayer) return;
        this.outlineLayer.clearLayers();

        list.forEach((territory) => {
            const isFocused = territory.territoryId === focusId;
            const polygon = L.polygon(
                territory.rings.map((ring) => [ring]),
                {
                    color: LOCATOR_TERRITORY_COLORS[territory.kind],
                    weight: isFocused ? 4 : 2,
                    fillOpacity: 0,
                },
            )
                .on('click', (event) => {
                    L.DomEvent.stopPropagation(event);
                    this.pickTerritory(territory.territoryId);
                })
                .addTo(this.outlineLayer!);
            if (!isFocused) {
                polygon.bindTooltip(territory.name, { direction: 'top', sticky: true });
            }
        });

        if (!this.isFitted && list.length) {
            this.isFitted = true;
            this.fitTo(
                list.filter((item) => !focusId || item.territoryId === focusId),
                !!focusId,
            );
        }
    }

    /** Draws a pin for every listed host of the picked territory. */
    private drawPins(): void {
        const L = this.leaflet();
        const rows = this.rows();
        const selected = this.popupKey() ?? this.expandedKey();
        if (!L || !this.map() || !this.pinLayer) return;
        this.pinLayer.clearLayers();

        rows.forEach((row) => {
            const isSelected = row.host.hostKey === selected;
            L.marker([row.host.latitude, row.host.longitude], {
                icon: L.divIcon({
                    className: 'locator-marker',
                    html: pinHtml(row, isSelected),
                    iconSize: [30, 40],
                    iconAnchor: [15, 40],
                }),
                title: row.host.name,
                riseOnHover: true,
                zIndexOffset: isSelected ? 1000 : 0,
            })
                .on('click', (event) => {
                    L.DomEvent.stopPropagation(event);
                    this.showHost(row, false);
                })
                .addTo(this.pinLayer!);
        });
    }

    /**
     * Fits the map to territories.
     *
     * @param list - Territories to show.
     * @param withPanel - Whether to leave room for the panel.
     * @param animate - Whether to fly there instead of jumping.
     */
    private fitTo(list: ApiLocatorTerritory[], withPanel: boolean, animate = false): void {
        const L = this.leaflet();
        const map = this.map();
        if (!L || !map || !list.length) return;

        map.invalidateSize();
        const bounds = L.latLngBounds(list.flatMap((item) => item.rings.flat()));
        const options = {
            paddingTopLeft: [80, 60] as [number, number],
            paddingBottomRight: [withPanel ? LOCATOR_PANEL_WIDTH : 80, 60] as [number, number],
            maxZoom: LOCATOR_FIT_MAX_ZOOM,
        };
        if (animate) {
            map.flyToBounds(bounds, { ...options, duration: 0.8 });
        } else {
            map.fitBounds(bounds, { ...options, animate: false });
        }
    }

    /** Keeps the pop-up above its pin. */
    private placePopup(): void {
        const map = this.map();
        const row = this.popupRow();
        if (!map || !row) {
            this.popupPoint.set(null);
            return;
        }
        const point = map.latLngToContainerPoint([row.host.latitude, row.host.longitude]);
        this.popupPoint.set({ x: point.x, y: point.y });
    }
}
