import {
    afterNextRender,
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    ElementRef,
    inject,
    input,
    signal,
    ViewChild,
    viewChild,
    ViewEncapsulation,
} from '@angular/core';

import { EnvironmentService } from '@core';

import { TerritoryMapService } from '../../services';

@Component({
    selector: 'app-search-map-controls',
    standalone: true,
    templateUrl: './search-map-controls.component.html',
    styleUrl: './search-map-controls.component.scss',
    changeDetection: ChangeDetectionStrategy.Eager,
    encapsulation: ViewEncapsulation.None,
})
export class SearchMapControlsComponent {
    /** Placeholder shown in the search input. */
    public placeholder = input<string>(
        'Search for a place (e.g., state, city, restaurant, park, address)',
    );

    /** Reference to the search input element in the template */
    private searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

    /** Service for managing territory map state and actions */
    private territoryService = inject(TerritoryMapService);

    /** Reference to the change detector for manual change detection */
    private cdr = inject(ChangeDetectorRef);

    /** Runtime config, holding the Google Maps API key */
    private env = inject(EnvironmentService);

    /** Signal indicating if the Google Maps API has been loaded */
    protected apiLoaded = signal(false);

    /** Loads the Google Maps API script when window is ready */
    constructor() {
        afterNextRender(() => {
            this.loadGoogleMapsApi();
        });
    }

    /**
     * Loads the Google Maps API script dynamically if it's not already loaded.
     * Initializes the autocomplete functionality once the API is available.
     */
    private loadGoogleMapsApi(): void {
        const apiKey = this.env.config.googleMapsApiKey;
        if (
            typeof window !== 'undefined' &&
            window.google &&
            window.google.maps &&
            window.google.maps.places
        ) {
            this.initAutocomplete();
            return;
        }

        if (!document.getElementById('google-maps-script')) {
            (window as any)['__googleMapsCallback'] = () => {};
            const script = document.createElement('script');
            script.id = 'google-maps-script';
            script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places&loading=async&callback=__googleMapsCallback`;
            script.async = true;
            script.defer = true;
            document.head.appendChild(script);

            const checkGoogleInterval = setInterval(() => {
                if (window.google && window.google.maps && window.google.maps.places) {
                    this.initAutocomplete();
                    clearInterval(checkGoogleInterval);
                }
            }, 100);
        } else {
            const checkGoogleInterval = setInterval(() => {
                if (window.google && window.google.maps && window.google.maps.places) {
                    this.initAutocomplete();
                    clearInterval(checkGoogleInterval);
                }
            }, 100);
        }
    }

    /**
     * Initializes the Google Maps Places Autocomplete on the search input.
     * Sets up event listeners for place selection to fly to the selected bounds or location.
     * Also prevents Leaflet map events from interfering with the autocomplete input.
     */
    private initAutocomplete(): void {
        this.apiLoaded.set(true);
        this.cdr.detectChanges();
        const searchInput = this.searchInput();
        if (!searchInput) return;

        const autocomplete = new google.maps.places.Autocomplete(searchInput.nativeElement, {
            fields: ['geometry', 'name'],
            types: ['geocode', 'establishment'],
        });

        // Prevent Leaflet from intercepting events on the input container when inside map
        const container = searchInput.nativeElement;
        container.addEventListener('keydown', (e) => e.stopPropagation());
        container.addEventListener('mousedown', (e) => e.stopPropagation());
        container.addEventListener('dblclick', (e) => e.stopPropagation());

        autocomplete.addListener('place_changed', () => {
            const place = autocomplete.getPlace();
            if (!place.geometry || !place.geometry.location) {
                return;
            }

            if (place.geometry.viewport) {
                const bounds = place.geometry.viewport;
                const ne = bounds.getNorthEast();
                const sw = bounds.getSouthWest();
                this.territoryService.flyToBounds.set([
                    [sw.lat(), sw.lng()],
                    [ne.lat(), ne.lng()],
                ]);
            } else {
                const loc = place.geometry.location;
                // Create a small bounds around the location (about ~1-2km)
                this.territoryService.flyToBounds.set([
                    [loc.lat() - 0.01, loc.lng() - 0.01],
                    [loc.lat() + 0.01, loc.lng() + 0.01],
                ]);
            }
        });
    }
}
