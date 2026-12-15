/**
 * State / province options for the address select.
 *
 * @remarks
 * US states first, then Canadian provinces — the latter drive {@link isCanadianState}
 * and the country-aware postal-code validation.
 */
export const US_STATE_OPTIONS: string[] = [
    'AL',
    'AK',
    'AZ',
    'AR',
    'CA',
    'CO',
    'CT',
    'DE',
    'FL',
    'GA',
    'HI',
    'ID',
    'IL',
    'IN',
    'IA',
    'KS',
    'KY',
    'LA',
    'ME',
    'MD',
    'MA',
    'MI',
    'MN',
    'MS',
    'MO',
    'MT',
    'NE',
    'NV',
    'NH',
    'NJ',
    'NM',
    'NY',
    'NC',
    'ND',
    'OH',
    'OK',
    'OR',
    'PA',
    'RI',
    'SC',
    'SD',
    'TN',
    'TX',
    'UT',
    'VT',
    'VA',
    'WA',
    'WV',
    'WI',
    'WY',
];

/** Canadian province / territory codes. */
export const CANADIAN_STATE_OPTIONS: string[] = [
    'AB',
    'BC',
    'MB',
    'NB',
    'NL',
    'NS',
    'NT',
    'NU',
    'ON',
    'PE',
    'QC',
    'SK',
    'YT',
];

/** All selectable states/provinces, US followed by Canada. */
export const STATE_OPTIONS: string[] = [...US_STATE_OPTIONS, ...CANADIAN_STATE_OPTIONS];

/** Fast membership lookup for {@link isCanadianState}. */
const CANADIAN_STATE_SET = new Set(CANADIAN_STATE_OPTIONS);

/** US territory / federal-district codes valid in addresses but not selectable as State. */
const US_TERRITORY_OPTIONS: string[] = ['AS', 'DC', 'GU', 'MP', 'PR', 'VI'];

/** State / province / territory codes recognized by {@link isUsOrCanadaAddress}. */
const US_CANADA_ADDRESS_STATE_SET = new Set([...STATE_OPTIONS, ...US_TERRITORY_OPTIONS]);

/** Accepted US / Canada country spellings (lowercase) for a formatted address's tail. */
const US_CANADA_COUNTRY_NAMES = new Set([
    'us',
    'usa',
    'united states',
    'united states of america',
    'canada',
]);

/** `ST 12345` / `ON M5V 3L9` style address tail: 2-letter code + postal code. */
const STATE_POSTAL_TAIL_PATTERN = /^([A-Za-z]{2})\s+[\w -]+$/;

/**
 * Whether a formatted address points to a US or Canadian location.
 *
 * @remarks
 * The Places lookup returns no address components, so the country is inferred from the
 * formatted string's last segment: a US/Canada country name, or a `ST 12345` /
 * `ON M5V 3L9` tail whose two-letter code is a known state, province, or territory.
 * Short entries without a locality tail (fewer than 3 comma segments) are not judged.
 *
 * @param address - The formatted address string.
 * @returns `false` only when the address resolves outside the US and Canada.
 */
export function isUsOrCanadaAddress(address: string): boolean {
    const segments = String(address ?? '')
        .split(',')
        .map((segment) => segment.trim())
        .filter(Boolean);
    if (segments.length < 3) return true;

    const last = segments[segments.length - 1];
    if (US_CANADA_COUNTRY_NAMES.has(last.toLowerCase())) return true;

    const tail = STATE_POSTAL_TAIL_PATTERN.exec(last);
    return tail !== null && US_CANADA_ADDRESS_STATE_SET.has(tail[1].toUpperCase());
}

/** US ZIP code: exactly 5 digits. */
export const US_POSTAL_PATTERN = /^[0-9]{5}$/;

/** Canadian postal code: `A1A 1A1` (optional space). */
export const CANADIAN_POSTAL_PATTERN = /^[A-Za-z][0-9][A-Za-z] ?[0-9][A-Za-z][0-9]$/;

/**
 * Whether the given state/province belongs to Canada.
 *
 * @param state - State or province code (case-insensitive).
 * @returns `true` for Canadian provinces/territories, `false` otherwise.
 */
export function isCanadianState(state: string): boolean {
    return CANADIAN_STATE_SET.has(
        String(state ?? '')
            .trim()
            .toUpperCase(),
    );
}
