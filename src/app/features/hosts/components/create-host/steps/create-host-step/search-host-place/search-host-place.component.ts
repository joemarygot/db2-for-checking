/** Angular Imports */
import {
    afterNextRender,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { debounceTime, distinctUntilChanged, finalize, map, of } from 'rxjs';

/** Third Party Imports */
import type * as LType from 'leaflet';
import {
    AutocompleteChangeEvent,
    AutocompleteConfig,
    AutocompleteOption,
    Button,
    Toast,
} from '@ntv360/component-pantry';

/** Core Imports */
import {
    ApiSerpBusiness,
    AuthService,
    BusinessCategoriesService,
    CityService,
    CreateHostLicensesService,
    CreateHostStateService,
    CreateHostStepsService,
    DealerService,
    SerpapiService,
    TimezoneService,
} from '@core';
import {
    ApiDealerInformation,
    DealerUserClientAssignment,
} from '@core/services/dealer/dealer.interface';

/** Shared Imports */
import {
    AsyncAutocompleteComponent,
    AsyncAutocompleteFetcher,
    AsyncAutocompleteResolver,
    BaseQueryParams,
    ClientTypeName,
} from '@shared';
import { SVG_ICONS } from '@shared/constants';
import { Logger, withLoading } from '@shared/utils';

/** Feature Imports */
import { isUsOrCanadaAddress } from '@features/hosts/constants/create-host-place.constant';

/** A latitude and longitude pair on the search map. */
interface MapPoint {
    /** Latitude in degrees. */
    lat: number;
    /** Longitude in degrees. */
    lng: number;
}

/** Default map center (continental US) before any search. */
const DEFAULT_CENTER: MapPoint = { lat: 39.5, lng: -98.35 };

/** Tile server of the search map. */
const MAP_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

/** Credit shown on the search map. */
const MAP_ATTRIBUTION = '&copy; OpenStreetMap';

/** Fewest letters that start a place search. */
const MIN_SEARCH_LENGTH = 3;

/** Pause after typing stops before the place search runs (ms). */
const SEARCH_DEBOUNCE_MS = 350;

/** Toast message shown when the selected location has no matching city. */
const CITY_NOT_FOUND_MESSAGE = 'Selected location has no city found. Please set the City manually.';

/** Toast message shown when the selected location is outside the US and Canada. */
const LOCATION_NOT_SUPPORTED_MESSAGE = 'Location is not US or Canada.';

/**
 * Step 1 sub-step 0 — Search Host Place.
 *
 * @description
 * Pick the owning dealer and locate the business via the SerpApi lookup. A found
 * business recenters the map, drops a marker, and prefills the host draft (name,
 * address, geo, city/state/postal) consumed by the Create Host Place form. The dealer
 * selection is required before the orchestrator allows advancing to the form sub-step.
 */
@Component({
    selector: 'app-search-host-place',
    imports: [AsyncAutocompleteComponent, Button, FormsModule, Toast],
    templateUrl: './search-host-place.component.html',
    styleUrl: './search-host-place.component.scss',
})
export class SearchHostPlaceComponent {
    private el = inject<ElementRef<HTMLElement>>(ElementRef);
    private dealerService = inject(DealerService);
    private licensePager = inject(CreateHostLicensesService);
    private serpapiService = inject(SerpapiService);
    private businessCategoriesService = inject(BusinessCategoriesService);
    private cityService = inject(CityService);
    private timezoneService = inject(TimezoneService);
    private state = inject(CreateHostStateService);
    private stepsService = inject(CreateHostStepsService);
    private destroyRef = inject(DestroyRef);

    /** Signed-in user, whose dealer account fills the Dealer Name for Dealer users */
    private authService = inject(AuthService);

    /** Whether the signed-in user is a Dealer, who can only create hosts under themselves */
    protected isDealerUser = computed<boolean>(
        () => this.authService.user()?.data.clientTypeName === ClientTypeName.DEALER,
    );

    /** Path to the shared SVG icon sprite. */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** String-keyed lookup of sprite symbol ids. */
    protected icons = SVG_ICONS;

    /** Leaflet module once it has loaded. */
    private leaflet = signal<typeof LType | null>(null);

    /** Leaflet map once it has been created. */
    private map = signal<LType.Map | null>(null);

    /** Layer holding the result pins. */
    private pinLayer: LType.LayerGroup | null = null;

    /** Element the map is drawn into. */
    private mapElement = viewChild<ElementRef<HTMLElement>>('mapElement');

    /**
     * Fetches a page of dealer options for the reusable async autocomplete, filtered by
     * business name when searching.
     */
    protected fetchDealers: AsyncAutocompleteFetcher = ({ page, limit, search }) => {
        const params: BaseQueryParams = { page, limit };
        if (search) params.filters = { 'clientInformation.businessName': { _ilike: search } };
        return this.dealerService.getDealers(params).pipe(
            map((response) => ({
                options: (response.data ?? []).map((dealer) => this.toDealerOption(dealer)),
                hasNextPage: response.meta?.pagination?.hasNextPage ?? false,
            })),
        );
    };

    /**
     * Recovers a selected dealer's option by user id (e.g. when restored from the draft).
     *
     * @remarks
     * Prefers the persisted dealer name so the label resolves locally — the network
     * lookup only displays dealers within the first loaded page, so a restored dealer
     * outside it would otherwise show its raw id.
     */
    protected resolveDealer: AsyncAutocompleteResolver = (userId) => {
        const cachedName = this.state.selectedDealerName();
        if (cachedName && userId === this.state.hostDetails().dealerId) {
            return of({ label: cachedName, value: userId });
        }
        return this.dealerService
            .getDealerByUserId(userId)
            .pipe(map((response) => ({ ...this.toDealerOption(response?.data), value: userId })));
    };

    /** Currently selected dealer id, sourced from the draft. */
    protected selectedDealerId = computed(() => this.state.hostDetails().dealerId || null);

    /** Required-dealer error message, surfaced after a blocked Next; `null` when valid/hidden. */
    protected dealerError = signal<string | null>(null);

    /** The single active toast (or `null`). Only one shows at a time — raising a new one replaces the previous; re-raising the same message is a no-op (shows once).
     */
    protected toast = signal<{ variant: 'error' | 'warning'; message: string } | null>(null);

    /** Whether the signed-in Dealer's own record is being fetched (blocks duplicate loads) */
    private isLoadingOwnDealer = signal<boolean>(false);

    /** Last validation tick already handled for the toast (avoids re-popping on edits). */
    private lastHandledTick: number = 0;

    /** Stable autocomplete config for the Dealer field (single reference avoids per-CD churn). */
    protected readonly dealerConfig: Partial<AutocompleteConfig> = {
        placeholder: 'Select a Dealer',
        searchable: true,
        clearable: true,
        // Default is 10; lift it so every loaded (and infinite-scrolled) dealer renders.
        maxDisplayItems: 10000,
    };

    /** Current free-text search term, as typed. */
    protected searchTerm = signal<string>('');

    /** Last term a search ran for, so a restored or repeated term never re-runs the search. */
    private lastQuery = '';

    /** Whether the term is too short (1-2 letters) to search yet. */
    protected searchHint = computed<boolean>(() => {
        const length = this.searchTerm().trim().length;
        return length > 0 && length < MIN_SEARCH_LENGTH;
    });

    /** Status line above the results (typing hint, search progress or result count). */
    protected searchNote = computed<string>(() => {
        if (this.searchHint()) return 'Type 3+ letters to search places';
        if (this.isSearching()) return 'Searching places…';
        if (!this.hasSearched()) return '';
        const count = this.searchResults().length;
        return count ? `${count} ${count === 1 ? 'result' : 'results'} for “${this.searchTerm().trim()}”` : '';
    });

    /** Whether a Places search is in flight. */
    protected isSearching = signal<boolean>(false);

    /** Businesses returned by the last search, rendered as selectable cards. */
    protected searchResults = signal<ApiSerpBusiness[]>([]);

    /** `placeId` of the currently selected result card. */
    protected selectedPlaceId = signal<string | null>(null);

    /** The result card that is currently selected, if any. */
    protected selectedBusiness = computed<ApiSerpBusiness | null>(
        () => this.searchResults().find((b) => b.placeId === this.selectedPlaceId()) ?? null,
    );

    /** Whether at least one search has completed (drives the count/empty states). */
    protected hasSearched = signal<boolean>(false);

    /** Map center. */
    protected center = signal<MapPoint>(DEFAULT_CENTER);

    /** Map zoom. */
    protected zoom = signal<number>(4);

    /** Marker position for the located business, if any. */
    protected markerPosition = signal<MapPoint | null>(null);

    constructor() {
        this.restoreMapFromDraft();
        afterNextRender(() => this.loadMap());
        effect(() => this.drawMap());
        this.destroyRef.onDestroy(() => this.map()?.remove());

        toObservable(this.searchTerm)
            .pipe(
                debounceTime(SEARCH_DEBOUNCE_MS),
                map((term) => term.trim()),
                distinctUntilChanged(),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((query) => this.runSearch(query));

        // A Dealer creates hosts under their own account only, so the field is filled for them.
        effect(() => {
            const userId = this.authService.user()?.data.userId ?? '';
            if (!this.isDealerUser() || !userId || this.selectedDealerId()) return;
            untracked(() => this.selectOwnDealer(userId));
        });

        /**
         * Surface the required-dealer error (inline red) reactively, and pop a toast on a
         * blocked Next: dealer missing, or a selected location whose city wasn't resolved.
         * Skips the initial tick so nothing fires on load; toasts fire once per new tick.
         */
        effect(() => {
            const tick = this.stepsService.validationTick();
            if (tick === 0) {
                this.dealerError.set(null);
                return;
            }

            const dealerMissing = !this.selectedDealerId();
            this.dealerError.set(dealerMissing ? 'Dealer Name is required' : null);

            if (tick === this.lastHandledTick) return;
            this.lastHandledTick = tick;

            if (dealerMissing) {
                this.showToast('error', 'Dealer Name is required');
                return;
            }
            const place = this.state.searchHostPlace();
            if (place && !this.state.hostDetails().city.trim()) {
                // `place.value` holds the selected business's formatted address.
                if (isUsOrCanadaAddress(place.value)) {
                    this.showToast('warning', CITY_NOT_FOUND_MESSAGE);
                } else {
                    this.showToast('error', LOCATION_NOT_SUPPORTED_MESSAGE);
                }
            }
        });
    }

    /**
     * Restores the map pin from the persisted draft so a previously located business
     * stays centered/marked when the user returns to this sub-step.
     *
     * @remarks
     * Only the geo + selected place id survive navigation (the results list is not
     * persisted); re-centers and re-drops the marker from `hostDetails` lat/lng.
     *
     * @returns {void}
     */
    private restoreMapFromDraft(): void {
        const { latitude, longitude } = this.state.hostDetails();
        const lat = Number(latitude);
        const lng = Number(longitude);
        if (!latitude || !longitude || Number.isNaN(lat) || Number.isNaN(lng)) return;

        const position = { lat, lng };
        this.center.set(position);
        this.markerPosition.set(position);
        this.zoom.set(18);

        const place = this.state.searchHostPlace();
        if (!place) return;

        // Rebuild the selected result card from the persisted place so the user still
        // sees (and can re-pick) their choice; the full results list isn't persisted.
        this.searchResults.set([
            {
                placeId: place.id,
                title: place.name,
                address: place.value,
                thumbnail: this.state.logo(),
                latitude: lat,
                longitude: lng,
                types: [],
                reviews: 0,
                rating: 0,
            },
        ]);
        this.hasSearched.set(true);
        this.selectedPlaceId.set(place.id);
        const term = place.name || place.value || '';
        this.lastQuery = term.trim();
        this.searchTerm.set(term);
    }

    /**
     * Persists the selected dealer into the draft and loads the first page of that dealer's
     * licenses into the Number-of-Licenses panel (cleared when the dealer is unset).
     *
     * @remarks
     * Only the first page lands here — the picker's infinite scroll pulls the rest through
     * {@link CreateHostLicensesService}.
     *
     * @param value - The chosen dealer id (autocomplete value), or `null` when cleared.
     * @returns {void}
     */
    protected onDealerSelected(value: unknown): void {
        const dealerId = value ? String(value) : '';
        const previousDealerId = this.state.hostDetails().dealerId;

        // Switching dealers invalidates the dealer-scoped choices (checked licenses,
        // installation dates, review confirmations, and any zone assigned one of the old
        // dealer's playlists), so clear them and roll wizard progress back to this step —
        // the user must re-select a license, then re-pick installation dates, in order,
        // before advancing again. Inline-created playlists stay assigned; they are the
        // user's own drafts, not the dealer's. The picked place goes too: results are
        // dealer-scoped, so it must be re-searched.
        if (dealerId !== previousDealerId) {
            this.state.resetDealerScopedSelections();
            this.clearSelectedLocation();
            this.stepsService.invalidateDownstream();
        }

        this.state.patchHostDetails({ dealerId });

        if (!dealerId) {
            this.state.setSelectedDealerName('');
            this.licensePager.reset();
            return;
        }
        this.licensePager.loadFirstPage(dealerId);
    }

    /**
     * Loads the signed-in Dealer's name, then selects them — name first, or the id sticks as label.
     *
     * @param userId - The signed-in Dealer's user id.
     */
    private selectOwnDealer(userId: string): void {
        if (this.isLoadingOwnDealer()) return;

        this.dealerService
            .getDealerByUserId(userId)
            .pipe(withLoading(this.isLoadingOwnDealer), takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (response) => {
                    this.state.setSelectedDealerName(this.toDealerOption(response?.data).label);
                    this.onDealerSelected(userId);
                },
                error: () => this.onDealerSelected(userId),
            });
    }

    /**
     * Drops the selected place and everything derived from it — the results list, the
     * search box, the map pin and the place-prefilled draft fields.
     *
     * @remarks
     * Search results are dealer-scoped (`excludeHostsFromDealer`), so a selection made
     * under the previous dealer can't carry over; the map falls back to its default view
     * and the user must re-run the search.
     *
     * @returns {void}
     */
    private clearSelectedLocation(): void {
        this.state.clearSearchSelection();

        this.lastQuery = '';
        this.searchTerm.set('');
        this.searchResults.set([]);
        this.selectedPlaceId.set(null);
        this.hasSearched.set(false);
        this.toast.set(null);

        this.center.set(DEFAULT_CENTER);
        this.zoom.set(4);
        this.markerPosition.set(null);
    }

    /**
     * Persists the chosen dealer's display name so its autocomplete label resolves after
     * step navigation.
     *
     * @param event - The autocomplete selection change (carries the picked option).
     * @returns {void}
     */
    protected onDealerSelectionChange(event: AutocompleteChangeEvent): void {
        const option = Array.isArray(event.option) ? event.option[0] : event.option;
        this.state.setSelectedDealerName(option?.label ?? '');
    }

    /**
     * Records the typed term; the place search runs once typing pauses.
     *
     * @param term - The current input text.
     * @returns {void}
     */
    protected onSearchInput(term: string): void {
        this.searchTerm.set(term ?? '');
    }

    /**
     * Runs the place search right away when Enter is pressed.
     *
     * @returns {void}
     */
    protected onSearchEnter(): void {
        this.runSearch(this.searchTerm().trim(), true);
    }

    /**
     * Runs a SerpApi business search for a term, or clears the results when it is too short.
     *
     * @remarks
     * Scoped to the selected dealer via `excludeHostsFromDealer` so places already hosted
     * by that dealer are dropped from the results.
     *
     * @param query - The trimmed search term.
     * @param forceRefresh - When `true`, bypasses the search cache to force a fresh API call.
     * @returns {void}
     */
    private runSearch(query: string, forceRefresh = false): void {
        if (query.length < MIN_SEARCH_LENGTH) {
            this.lastQuery = '';
            this.hasSearched.set(false);
            this.searchResults.set([]);
            this.selectedPlaceId.set(null);
            return;
        }
        if (!forceRefresh && query === this.lastQuery) return;
        this.lastQuery = query;

        this.isSearching.set(true);
        this.serpapiService
            .searchBusiness(query, forceRefresh, this.selectedDealerId() ?? undefined)
            .pipe(
                takeUntilDestroyed(this.destroyRef),
                finalize(() => this.isSearching.set(false)),
            )
            .subscribe({
                next: (businesses) => {
                    this.hasSearched.set(true);
                    this.searchResults.set(businesses);
                    // No auto-select — the user picks a result card explicitly.
                    this.selectedPlaceId.set(null);
                    if (!businesses.length) {
                        Logger.warn(
                            'SearchHostPlaceComponent',
                            'Business search returned no results for:',
                            query,
                        );
                    }
                },
            });
    }

    /**
     * Marks a result card as selected and applies it to the map + draft.
     *
     * @param business - The clicked (or auto-selected first) result.
     * @returns {void}
     */
    protected selectBusiness(business: ApiSerpBusiness): void {
        this.selectedPlaceId.set(business.placeId);
        this.applyBusiness(business);
    }

    /**
     * Skips the search and jumps to the manual host form (dealer still required).
     *
     * @returns {void}
     */
    protected onManualEntry(): void {
        if (!this.selectedDealerId()) {
            this.stepsService.requestValidation();
            return;
        }
        this.stepsService.setCreateHostSubStep('create-host');
    }

    /**
     * Centers the map on a business, marks it, and prefills the host draft.
     *
     * @param business - The matched SerpApi business.
     * @returns {void}
     */
    private applyBusiness(business: ApiSerpBusiness): void {
        const position = { lat: business.latitude, lng: business.longitude };
        this.center.set(position);
        this.markerPosition.set(position);
        this.zoom.set(18);

        const components = this.parseAddress(business.address);
        this.state.patchHostDetails({
            businessName: business.title,
            address: business.address,
            latitude: String(business.latitude),
            longitude: String(business.longitude),
            // Clear City/State/Region — only a cities-state match (in autofillCity) re-fills
            // them, so an unresolved city surfaces the "not found" errors on Next.
            city: '',
            cityFullName: '',
            state: '',
            region: '',
            postalCode: components.postalCode,
        });

        // Record the search selection + logo so the draft content includes the search block.
        this.state.setSearchResult(
            {
                name: business.title,
                value: business.address,
                id: business.placeId,
            },
            business.thumbnail ?? '',
        );

        // A location outside the US/Canada is an error, not a fixable missing city —
        // skip the city lookup so its "set the City manually" warning can't replace it.
        if (!isUsOrCanadaAddress(business.address)) {
            this.showToast('error', LOCATION_NOT_SUPPORTED_MESSAGE);
        } else {
            this.autofillCity(components.city, components.state);
        }
        this.autofillCategory(business.types?.[0] ?? '');
        this.autofillTimezone(business.latitude, business.longitude);
        this.applyOperatingHours(business.operatingHours);
    }

    /**
     * Maps the Places `operatingHours` onto the draft's seven-day business hours: each day
     * present is enabled with its single open→close window; missing days are left closed.
     *
     * @remarks
     * A `00:00` close (midnight) or an overnight window (close ≤ open) is clamped to `23:59`
     * so the mapped hours stay valid for the per-day editor.
     *
     * @param operatingHours - Per-day hours keyed by lowercase day name, if available.
     * @returns {void}
     */
    private applyOperatingHours(operatingHours: ApiSerpBusiness['operatingHours']): void {
        if (!operatingHours) return;

        const updated = this.state.hostDetails().businessHours.map((day) => {
            const hours = operatingHours[day.day.toLowerCase()];
            if (!hours?.open || !hours?.close) {
                return { ...day, enabled: false };
            }
            const close =
                hours.close === '00:00' || hours.close <= hours.open ? '23:59' : hours.close;
            return {
                ...day,
                enabled: true,
                is24Hours: false,
                periods: [{ open: hours.open, close }],
            };
        });

        this.state.setBusinessHours(updated);
    }

    /**
     * Resolves the timezone for the selected location's coordinates (via TimezoneDB) and
     * patches it into the draft.
     *
     * @param lat - The business latitude.
     * @param lng - The business longitude.
     * @returns {void}
     */
    private autofillTimezone(lat: number, lng: number): void {
        if (!lat && !lng) return;

        this.timezoneService
            .getTimezoneNameByPosition(lat, lng)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (timezone) => {
                    if (!timezone) {
                        Logger.warn(
                            'SearchHostPlaceComponent',
                            'No backend timezone matched the location:',
                            { lat, lng },
                        );
                        return;
                    }
                    this.state.patchHostDetails({ timezone });
                },
                error: (error: unknown) => {
                    Logger.error('SearchHostPlaceComponent', 'Failed to autofill timezone:', error);
                },
            });
    }

    /**
     * Resolves the parsed city/state against the cities-state dataset and patches the
     * canonical City, State (abbreviation) and Region into the draft.
     *
     * @remarks
     * The Places address only yields a city name + 2-letter state code; the dataset
     * lookup recovers the matching record so State/Region mirror a manual City pick.
     * Leaves the already-parsed values in place when no record matches.
     *
     * @param city - The city name parsed from the address.
     * @param state - The 2-letter state code parsed from the address.
     * @returns {void}
     */
    private autofillCity(city: string, state: string): void {
        if (!city || !state) {
            // No parseable city — warn immediately that the location has no city.
            this.showToast('warning', CITY_NOT_FOUND_MESSAGE);
            return;
        }

        this.cityService
            .findCityByNameAndState(city, state)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (match) => {
                    if (!match) {
                        // Location resolved to no dataset city — warn as soon as it's selected.
                        this.showToast('warning', CITY_NOT_FOUND_MESSAGE);
                        return;
                    }
                    this.toast.set(null);
                    this.state.patchHostDetails({
                        city: match.city,
                        cityFullName: match.state ? `${match.city}, ${match.state}` : match.city,
                        state: match.abbreviation || match.state,
                        region: match.region,
                    });
                },
                error: (error: unknown) => {
                    Logger.error('SearchHostPlaceComponent', 'Failed to autofill city:', error);
                },
            });
    }

    /**
     * Raises the single active toast, replacing any previous one. Re-raising the same
     * variant + message is a no-op so a toast never re-pops while already shown.
     *
     * @param variant - Toast variant.
     * @param message - Toast message.
     * @returns {void}
     */
    private showToast(variant: 'error' | 'warning', message: string): void {
        const current = this.toast();
        if (current?.variant === variant && current.message === message) return;
        this.toast.set({ variant, message });
    }

    /**
     * Looks up the business categories matching the place's `type` and prefills the
     * draft's Category — plus the (disabled) General Category from its parent.
     *
     * @param type - The SerpApi business type (e.g. "Chicken restaurant").
     * @returns {void}
     */
    private autofillCategory(type: string): void {
        const businessType = type?.trim();
        if (!businessType) return;

        this.businessCategoriesService
            .getAll({ filters: { categoryName: { _ilike: businessType } } })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (categories) => {
                    const normalized = businessType.toLowerCase();
                    const typeWords = normalized.split(/[^a-z0-9]+/).filter(Boolean);
                    // Only accept a genuine match: exact name, or a shared whole word. Never
                    // fall back to the list's first entry (that surfaced unrelated categories
                    // like "Abbey" for a "Wholesale bakery" type).
                    const match =
                        categories.find(
                            (category) => category.categoryName.toLowerCase() === normalized,
                        ) ??
                        categories.find((category) => {
                            const name = category.categoryName.toLowerCase();
                            return (
                                typeWords.includes(name) ||
                                name
                                    .split(/[^a-z0-9]+/)
                                    .some((word) => word.length > 0 && typeWords.includes(word))
                            );
                        });
                    if (!match) {
                        Logger.warn(
                            'SearchHostPlaceComponent',
                            'No business category matched type:',
                            businessType,
                        );
                        return;
                    }
                    this.state.patchHostDetails({
                        category: match.categoryName,
                        generalCategory: match.parentCategoryName ?? '',
                    });
                },
                error: (error: unknown) => {
                    Logger.error(
                        'SearchHostPlaceComponent',
                        'Failed to autofill business category:',
                        error,
                    );
                },
            });
    }

    /**
     * Best-effort city/state/postal extraction from a formatted US address
     * ("609 8th Ave, New York, NY 10018") — SerpApi returns no address components.
     *
     * @param address - The formatted address string.
     * @returns The parsed city, state code and postal code (blank when unparseable).
     */
    private parseAddress(address: string): { city: string; state: string; postalCode: string } {
        const segments = address.split(',').map((segment) => segment.trim());
        if (segments.length < 3) return { city: '', state: '', postalCode: '' };

        const stateZip = /^([A-Za-z]{2})\s+([\w-]+)$/.exec(segments[segments.length - 1]);
        return {
            city: segments[segments.length - 2],
            state: stateZip?.[1] ?? '',
            postalCode: stateZip?.[2] ?? '',
        };
    }

    /**
     * Maps a dealer record to an autocomplete option (business name → user id).
     *
     * @param dealer - The dealer information row, or undefined.
     * @returns The mapped autocomplete option.
     */
    private toDealerOption(dealer: ApiDealerInformation | undefined): AutocompleteOption {
        return {
            label: this.toDealerName(dealer) || 'Unnamed dealer',
            value: dealer?.user?.userId ?? dealer?.userId ?? '',
        };
    }

    /**
     * Reads a dealer's business name from wherever the endpoint placed it.
     *
     * @param dealer - The dealer information row, or undefined.
     * @returns The trimmed business name, or `''` when none is present.
     */
    private toDealerName(dealer: ApiDealerInformation | undefined): string {
        const assignments = (dealer as { userClientAssignments?: DealerUserClientAssignment[] })
            ?.userClientAssignments;
        return (
            dealer?.clientInformation?.businessName ??
            dealer?.user?.clientInformation?.businessName ??
            dealer?.user?.userClientAssignments?.[0]?.clientInformation?.businessName ??
            assignments?.[0]?.clientInformation?.businessName ??
            ''
        ).trim();
    }

    /**
     * Loads Leaflet and creates the map.
     *
     * @returns {void}
     */
    private loadMap(): void {
        void import('leaflet').then((module) => {
            const element = this.mapElement()?.nativeElement;
            if (!element) return;
            const L = ('default' in module ? module.default : module) as typeof LType;
            const map = L.map(element, { minZoom: 3, maxZoom: 19 }).setView(
                [this.center().lat, this.center().lng],
                this.zoom(),
            );
            L.tileLayer(MAP_TILE_URL, { maxZoom: 19, attribution: MAP_ATTRIBUTION }).addTo(map);
            this.pinLayer = L.layerGroup().addTo(map);
            this.leaflet.set(L);
            this.map.set(map);
        });
    }

    /**
     * Draws the result pins, highlights the selected one and moves the map to the located place.
     *
     * @returns {void}
     */
    private drawMap(): void {
        const L = this.leaflet();
        const map = this.map();
        const results = this.searchResults();
        const selectedId = this.selectedPlaceId();
        const center = this.center();
        const zoom = this.zoom();
        if (!L || !map || !this.pinLayer) return;

        this.pinLayer.clearLayers();
        results.forEach((business) => {
            const isSelected = business.placeId === selectedId;
            L.marker([business.latitude, business.longitude], {
                icon: L.divIcon({
                    className: 'search-host__pin-wrap',
                    html: `<span class="search-host__pin${isSelected ? ' search-host__pin--selected' : ''}"></span>`,
                    iconSize: [24, 32],
                    iconAnchor: [12, 32],
                }),
                title: business.title,
                zIndexOffset: isSelected ? 1000 : 0,
            })
                .on('click', () => this.selectBusiness(business))
                .addTo(this.pinLayer!);
        });

        untracked(() => {
            map.invalidateSize();
            if (selectedId || results.length === 0) {
                map.setView([center.lat, center.lng], zoom);
            } else {
                map.fitBounds(
                    L.latLngBounds(results.map((b) => [b.latitude, b.longitude] as [number, number])),
                    { padding: [40, 40], maxZoom: 14 },
                );
            }
        });
    }
}
