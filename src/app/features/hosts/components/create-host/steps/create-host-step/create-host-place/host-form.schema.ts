/** Angular Imports */
import { resource } from '@angular/core';
import { maxLength, required, schema, validate, validateAsync } from '@angular/forms/signals';

/** Core Imports */
import { HostDetails } from '@core';

/** Local Imports */
import { validateBusinessHours } from '../utils/business-hours.util';

/** Shared max length for the free-text host fields (mirrors `LIMITED_LENGTH_FIELDS`). */
const MAX_TEXT_LENGTH = 100;

/** Minimum address length before the country geocode check runs. */
const MIN_GEOCODE_LENGTH = 3;

/** Debounce before geocoding the typed address for the country check (ms). */
const GEOCODE_DEBOUNCE_MS = 600;

/** Outcome of the address country lookup. */
type AddressCountryResult = 'us-ca' | 'foreign' | 'unknown';

/**
 * Resolves a free-text address's country via the Google Geocoder.
 *
 * @remarks
 * The Maps JS API is injected by the Search Host Place sub-step, so it is already
 * loaded by the time this form renders. Resolves `'unknown'` (never rejects) when the
 * API is unavailable (SSR, blocked script) or the lookup fails — an unresolvable
 * address must not block the form on infrastructure grounds.
 *
 * @param address - The typed address text.
 * @returns `'us-ca'` / `'foreign'` per the top geocode match, else `'unknown'`.
 */
function geocodeAddressCountry(address: string): Promise<AddressCountryResult> {
    if (typeof window === 'undefined' || !window.google?.maps?.Geocoder) {
        return Promise.resolve('unknown');
    }
    return new google.maps.Geocoder()
        .geocode({ address })
        .then(({ results }) => {
            const country = results[0]?.address_components?.find((component) =>
                component.types.includes('country'),
            )?.short_name;
            if (!country) return 'unknown' as const;
            return country === 'US' || country === 'CA' ? ('us-ca' as const) : ('foreign' as const);
        })
        .catch(() => 'unknown' as const);
}

/**
 * Signal Forms schema for the Step 1 host-details form.
 *
 * @remarks
 * Encodes the validation table: required scalars, 100-char limits, the
 * optional-but-10-digit contact number, a US/Canada-only address (geocoded via
 * {@link geocodeAddressCountry}), and the business-hours rules (`close > open`, no
 * overlaps, 24h handling) via {@link validateBusinessHours}.
 *
 * @example
 * const model = signal<HostDetails>(createEmptyHostDetails());
 * const hostForm = form(model, hostFormSchema);
 */
export const hostFormSchema = schema<HostDetails>((path) => {
    /** Business name — required, max 100. */
    required(path.businessName, { message: 'Business name is required' });
    maxLength(path.businessName, MAX_TEXT_LENGTH, {
        message: `Business name must be at most ${MAX_TEXT_LENGTH} characters`,
    });

    /** Categories — both required. */
    required(path.generalCategory, { message: 'General category is required' });
    required(path.category, { message: 'Category is required' });

    /** Contact person — optional, max 100. */
    maxLength(path.contactPerson, MAX_TEXT_LENGTH, {
        message: `Contact person must be at most ${MAX_TEXT_LENGTH} characters`,
    });

    /** Contact number — optional, but a 10-digit number when present. */
    validate(path.contactNumber, ({ value }) => {
        const contact = String(value() ?? '').trim();
        if (!contact) return null;
        return /^[0-9]{10}$/.test(contact)
            ? null
            : { kind: 'contactNumber', message: 'Contact number must be exactly 10 digits' };
    });

    /** Geolocation — both required. */
    required(path.latitude, { message: 'Latitude is required' });
    required(path.longitude, { message: 'Longitude is required' });

    /** Address — required, max 100, and must geocode to a US/Canada location. */
    required(path.address, { message: 'Address is required' });
    maxLength(path.address, MAX_TEXT_LENGTH, {
        message: `Address must be at most ${MAX_TEXT_LENGTH} characters`,
    });
    validateAsync(path.address, {
        params: ({ value }) => {
            const address = String(value() ?? '').trim();
            return address.length >= MIN_GEOCODE_LENGTH ? address : undefined;
        },
        debounce: GEOCODE_DEBOUNCE_MS,
        factory: (params) =>
            resource({
                params,
                loader: ({ params: address }) => geocodeAddressCountry(address),
            }),
        onSuccess: (country) =>
            country === 'foreign'
                ? { kind: 'address', message: 'Location is not US or Canada' }
                : null,
        onError: () => null,
    });

    /**
     * City / state / region — all required. State and Region are auto-filled from the
     * selected City, so their "not found" messages point back to choosing a valid City.
     */
    required(path.city, { message: 'City is required' });
    required(path.state, { message: 'State not found. Choose a valid City' });
    required(path.region, { message: 'Region not found. Choose a valid City' });

    /** Postal code and timezone have no inputs; they are derived from the address and state. */

    /** Business hours — close > open, no overlaps, per the hours editor rules. */
    validate(path.businessHours, ({ value }) => {
        const errors = validateBusinessHours(value());
        return errors.length === 0 ? null : { kind: 'businessHours', message: errors[0] };
    });
});
