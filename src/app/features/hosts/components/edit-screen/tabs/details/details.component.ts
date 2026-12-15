/** Angular Imports */
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';

/** Third Party Imports */
import {
    Autocomplete,
    AutocompleteChangeEvent,
    AutocompleteConfig,
    AutocompleteOption,
    Input,
} from '@ntv360/component-pantry';
import { map, of } from 'rxjs';

/** Core Imports */
import {
    ApiDealerInformation,
    ApiGetAllResponse,
    ApiHostLocation,
    ApiTimezone,
    BusinessCategoriesService,
    CityService,
    DealerService,
    TimezoneService,
    UpdateHostDto,
} from '@core';

/** Shared Imports */
import {
    AsyncAutocompleteComponent,
    AsyncAutocompleteFetcher,
    AsyncAutocompleteResolver,
} from '@shared/components';

/** Local Imports */
import {
    CANADIAN_POSTAL_PATTERN,
    CATEGORY_SEARCH_LIMIT,
    DEALER_LOOKUP_LIMIT,
    EDIT_HOST_CATEGORY_CONFIG,
    EDIT_HOST_CITY_CONFIG,
    EDIT_HOST_CONTACT_NUMBER_LENGTH,
    EDIT_HOST_COORDINATE_PATTERN,
    EDIT_HOST_DEALER_CONFIG,
    EDIT_HOST_DIGITS_PATTERN,
    EDIT_HOST_LATITUDE_LIMIT,
    EDIT_HOST_LONGITUDE_LIMIT,
    EDIT_HOST_MAX_TEXT_LENGTH,
    EDIT_HOST_TIMEZONE_CONFIG,
    EDIT_HOST_ZIP_CODE_LENGTH,
    EDIT_HOST_ZIP_CODE_PATTERN,
    isCanadianState,
    US_POSTAL_PATTERN,
} from '../../../../constants';
import { CityLocation } from '../../../../interface';
import { parseCoordinate, valueIfChanged } from '../../../../utils';

/** Details tab of the Edit Host modal — the host's profile and address fields. */
@Component({
    selector: 'app-details',
    imports: [Autocomplete, AsyncAutocompleteComponent, Input, FormsModule],
    templateUrl: './details.component.html',
    styleUrl: './details.component.scss',
})
export class DetailsComponent {
    /** Loads the dealer list behind the Dealer Business Name field. */
    private dealerService = inject(DealerService);

    /** Loads the timezone options. */
    private timezoneService = inject(TimezoneService);

    /** Pages and searches the city dataset for the City field. */
    private cityService = inject(CityService);

    /** Pages and searches business categories for the Category field. */
    private businessCategoriesService = inject(BusinessCategoriesService);

    /** The host being edited; null while it loads. */
    public hostData = input<ApiHostLocation | null>(null);

    /** Path to the SVG sprite file. */
    protected readonly spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Max length of the Host Business Name, Contact Person and Address fields. */
    protected readonly maxTextLength: number = EDIT_HOST_MAX_TEXT_LENGTH;

    /** Max length of the Contact Number field. */
    protected readonly contactNumberLength: number = EDIT_HOST_CONTACT_NUMBER_LENGTH;

    /** Max length of the Zip Code field. */
    protected readonly zipCodeLength: number = EDIT_HOST_ZIP_CODE_LENGTH;

    /** Typing filter for the Contact Number field. */
    protected readonly digitsPattern: RegExp = EDIT_HOST_DIGITS_PATTERN;

    /** Typing filter for the Latitude and Longitude fields. */
    protected readonly coordinatePattern: RegExp = EDIT_HOST_COORDINATE_PATTERN;

    /** Typing filter for the Zip Code field. */
    protected readonly zipCodePattern: RegExp = EDIT_HOST_ZIP_CODE_PATTERN;

    /** Autocomplete config for the dealer reassignment field. */
    protected readonly dealerConfig: Partial<AutocompleteConfig> = EDIT_HOST_DEALER_CONFIG;

    /** Autocomplete config for the Category field. */
    protected readonly categoryConfig: Partial<AutocompleteConfig> = EDIT_HOST_CATEGORY_CONFIG;

    /** Autocomplete config for the City field. */
    protected readonly cityConfig: Partial<AutocompleteConfig> = EDIT_HOST_CITY_CONFIG;

    /** Autocomplete config for the Timezone field. */
    protected readonly timezoneConfig: Partial<AutocompleteConfig> = EDIT_HOST_TIMEZONE_CONFIG;

    /** State/region per city option label, filled as city pages load. */
    private readonly cityLocationByLabel: Map<string, CityLocation> = new Map();

    /** Dealer list behind the Dealer Business Name field. */
    private readonly dealerResource = rxResource<ApiGetAllResponse<ApiDealerInformation>, void>({
        stream: () => this.dealerService.getAll({ limit: DEALER_LOOKUP_LIMIT }),
    });

    /** Timezones behind the Timezone field. */
    private readonly timezoneResource = rxResource<ApiGetAllResponse<ApiTimezone>, void>({
        stream: () => this.timezoneService.getAll(),
    });

    /** Dealer options, valued by the dealer's owner id and labelled with its business name. */
    protected readonly dealerOptions = computed<AutocompleteOption[]>(() => {
        if (!this.dealerResource.hasValue()) return [];
        return this.dealerResource.value().data.map(({ clientInformation }) => ({
            value: clientInformation.ownerId,
            label: clientInformation.businessName,
        }));
    });

    /** Timezone options. */
    protected readonly timezoneOptions = computed<AutocompleteOption[]>(() => {
        if (!this.timezoneResource.hasValue()) return [];
        return this.timezoneResource
            .value()
            .data.map((timezone) => ({ value: timezone.timezoneId, label: timezone.timezoneName }));
    });

    /** Whether the dealer field is unlocked for reassignment (pencil affordance). */
    protected readonly isDealerEditable = signal<boolean>(false);

    /** Owner id of the dealer assigned to the host. */
    protected readonly selectedDealer = linkedSignal<string | null>(
        () => this.hostData()?.ownerId ?? null,
    );

    /** Host business name. */
    protected readonly hostBusinessName = linkedSignal<string>(
        () => this.hostData()?.hostLocationName ?? '',
    );

    /** Business category name. */
    protected readonly selectedCategory = linkedSignal<string | null>(
        () => this.hostData()?.category || null,
    );

    /** Contact person at the host location. */
    protected readonly contactPerson = linkedSignal<string>(
        () => this.hostData()?.contactPerson ?? '',
    );

    /** Contact phone number. */
    protected readonly contactNumber = linkedSignal<string>(
        () => this.hostData()?.contactNumber ?? '',
    );

    /** Latitude of the host location; the API sends it as a number. */
    protected readonly latitude = linkedSignal<string>(() =>
        String(this.hostData()?.latitude ?? ''),
    );

    /** Longitude of the host location; the API sends it as a number. */
    protected readonly longitude = linkedSignal<string>(() =>
        String(this.hostData()?.longitude ?? ''),
    );

    /** Street address (address line 1). */
    protected readonly address = linkedSignal<string>(() => this.hostData()?.addressLine1 ?? '');

    /** City name. */
    protected readonly selectedCity = linkedSignal<string | null>(
        () => this.hostData()?.city || null,
    );

    /** State code, auto-filled from the picked city. */
    protected readonly state = linkedSignal<string>(() => this.hostData()?.state ?? '');

    /** Region, auto-filled from the picked city. */
    protected readonly region = linkedSignal<string>(() => this.hostData()?.region ?? '');

    /** Zip / postal code. */
    protected readonly zipCode = linkedSignal<string>(() => this.hostData()?.zip ?? '');

    /** Timezone id. */
    protected readonly selectedTimezone = linkedSignal<number | null>(
        () => this.hostData()?.timezoneId ?? null,
    );

    /** Contact number error once edited; optional, but exactly 10 digits when present (as on Create). */
    protected readonly contactNumberError = computed<string | null>(() => {
        const contact = this.contactNumber().trim();
        if (!contact || contact === (this.hostData()?.contactNumber?.trim() ?? '')) return null;
        return contact.length === EDIT_HOST_CONTACT_NUMBER_LENGTH
            ? null
            : `Contact number must be exactly ${EDIT_HOST_CONTACT_NUMBER_LENGTH} digits`;
    });

    /** Latitude error; required and within ±90. */
    protected readonly latitudeError = computed<string | null>(() =>
        this.coordinateError(this.latitude(), 'Latitude', EDIT_HOST_LATITUDE_LIMIT),
    );

    /** Longitude error; required and within ±180. */
    protected readonly longitudeError = computed<string | null>(() =>
        this.coordinateError(this.longitude(), 'Longitude', EDIT_HOST_LONGITUDE_LIMIT),
    );

    /** Zip code error once edited; required, then US or Canadian format by state (as on Create). */
    protected readonly zipCodeError = computed<string | null>(() => {
        const zip = this.zipCode().trim();
        if (zip === (this.hostData()?.zip?.trim() ?? '')) return null;
        if (!zip) return 'Zip Code is required';

        const canadian = isCanadianState(this.state());
        const pattern = canadian ? CANADIAN_POSTAL_PATTERN : US_POSTAL_PATTERN;
        if (pattern.test(zip)) return null;
        return canadian
            ? 'Enter a valid Canadian postal code (A1A 1A1)'
            : 'Enter a valid 5-digit ZIP code';
    });

    /** Whether any field is invalid; blocks Update. */
    public readonly hasErrors = computed<boolean>(
        () =>
            !!(
                this.contactNumberError() ||
                this.latitudeError() ||
                this.longitudeError() ||
                this.zipCodeError()
            ),
    );

    /** Display name of the assigned dealer; the host's own name until the dealer list loads. */
    protected readonly dealerName = computed<string>(() => {
        const host = this.hostData();
        const dealerId = this.selectedDealer();
        const option = this.dealerOptions().find((dealer) => dealer.value === dealerId);
        if (option) return option.label;
        return dealerId === host?.ownerId ? (host?.dealerName ?? '') : '';
    });

    /** Recovers the host's saved category as an option. */
    protected readonly resolveCategory: AsyncAutocompleteResolver = (category) =>
        of(category ? { label: category, value: category } : null);

    /** Recovers the host's saved city as a `City, ST` option. */
    protected readonly resolveCity: AsyncAutocompleteResolver = (city) => {
        if (!city) return of(null);
        const state = this.state();
        return of({ label: state ? `${city}, ${state}` : city, value: city });
    };

    /**
     * @public
     * @description Builds the update fields from the form, leaving out every field still matching the host.
     * @returns The changed fields; an unchanged field is `undefined` and drops out of the request body
     */
    public buildUpdatePayload(): UpdateHostDto {
        const host = this.hostData();

        return {
            ownerId: valueIfChanged(this.selectedDealer() ?? undefined, host?.ownerId),
            hostLocationName: valueIfChanged(
                this.hostBusinessName().trim(),
                host?.hostLocationName ?? '',
            ),
            category: valueIfChanged(this.selectedCategory(), host?.category || null),
            contactPerson: valueIfChanged(
                this.contactPerson().trim() || null,
                host?.contactPerson?.trim() || null,
            ),
            contactNumber: valueIfChanged(
                this.contactNumber().trim() || null,
                host?.contactNumber?.trim() || null,
            ),
            latitude: valueIfChanged(
                parseCoordinate(this.latitude()) ?? undefined,
                parseCoordinate(String(host?.latitude ?? '')) ?? undefined,
            ),
            longitude: valueIfChanged(
                parseCoordinate(this.longitude()) ?? undefined,
                parseCoordinate(String(host?.longitude ?? '')) ?? undefined,
            ),
            addressLine1: valueIfChanged(this.address().trim(), host?.addressLine1 ?? ''),
            city: valueIfChanged(this.selectedCity(), host?.city || null),
            state: valueIfChanged(this.state() || null, host?.state || null),
            region: valueIfChanged(this.region() || null, host?.region || null),
            zip: valueIfChanged(this.zipCode().trim() || null, host?.zip?.trim() || null),
            timezoneId: valueIfChanged(this.selectedTimezone() ?? undefined, host?.timezoneId),
        };
    }

    /**
     * @protected
     * @description Warns once a capped field hits its limit, since the input silently stops accepting text there.
     * @param value - The field's current value
     * @param limit - The field's max length
     * @returns The warning once the limit is reached, else `null`
     */
    protected limitWarning(value: string, limit: number): string | null {
        return value.length >= limit ? `Maximum of ${limit} characters reached` : null;
    }

    /**
     * @protected
     * @description Blocks a keystroke or paste that would leave the field not matching `pattern`.
     * @param event - The field's `beforeinput` event
     * @param pattern - Pattern the whole resulting value must match
     */
    protected restrictInput(event: Event, pattern: RegExp): void {
        const { data } = event as InputEvent;
        const field = event.target as HTMLInputElement;
        if (!data) return;

        const start = field.selectionStart ?? field.value.length;
        const end = field.selectionEnd ?? field.value.length;
        const next = field.value.slice(0, start) + data + field.value.slice(end);
        if (!pattern.test(next)) event.preventDefault();
    }

    /**
     * @private
     * @description Validates a typed coordinate as a finite number within ±`limit`.
     * @param value - The typed coordinate
     * @param label - Field name used in the message
     * @param limit - Largest absolute value allowed
     * @returns The error message, or `null` when valid
     */
    private coordinateError(value: string, label: string, limit: number): string | null {
        if (!value.trim()) return `${label} is required`;
        const coordinate = parseCoordinate(value);
        const isInRange = coordinate !== null && Math.abs(coordinate) <= limit;
        return isInRange ? null : `${label} must be a number between -${limit} and ${limit}`;
    }

    /**
     * @protected
     * @description Fills State and Region from the picked city.
     * @param event - The city autocomplete's selection change
     */
    protected onCitySelected(event: AutocompleteChangeEvent): void {
        const option = Array.isArray(event.option) ? event.option[0] : event.option;
        const location = option ? this.cityLocationByLabel.get(option.label) : undefined;
        if (!location) return;

        this.state.set(location.state);
        this.region.set(location.region);
    }

    /** Fetches a page of category options, searched by name when a term is present. */
    protected readonly fetchCategories: AsyncAutocompleteFetcher = ({ page, limit, search }) => {
        const source = search
            ? this.businessCategoriesService
                  .getAll({
                      filters: { categoryName: { _ilike: search } },
                      sortBy: 'categoryName',
                      sortOrder: 'asc',
                      limit: CATEGORY_SEARCH_LIMIT,
                  })
                  .pipe(map((categories) => ({ categories, hasNextPage: false })))
            : this.businessCategoriesService.getCategoriesPage(page, limit);

        return source.pipe(
            map(({ categories, hasNextPage }) => ({
                options: categories
                    .filter((category) => !!category.categoryName)
                    .map((category) => ({
                        label: category.categoryName,
                        value: category.categoryName,
                    })),
                hasNextPage,
            })),
        );
    };

    /** Fetches a page of city options, labelled `City, ST`. */
    protected readonly fetchCities: AsyncAutocompleteFetcher = ({ page, limit, search }) =>
        this.cityService.getCitiesPage(page, limit, search).pipe(
            map(({ cities, hasNextPage }) => ({
                options: cities
                    .filter((city) => !!city.city)
                    .map((city) => {
                        const state = city.abbreviation || city.state;
                        const label = state ? `${city.city}, ${state}` : city.city;
                        this.cityLocationByLabel.set(label, { state, region: city.region });
                        return { label, value: city.city };
                    }),
                hasNextPage,
            })),
        );
}
