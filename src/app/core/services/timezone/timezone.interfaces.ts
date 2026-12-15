/**
 * Timezone metadata from the API.
 */
export interface TimezoneMetadata {
    /** Alternate names for the timezone (e.g., "US/Pacific") */
    alias: string[];

    /** Whether this timezone observes daylight saving time */
    uses_dst: boolean;
}

/**
 * API response model for a single timezone record.
 *
 * @example
 * ```json
 * {
 *   "timezoneId": 12,
 *   "timezoneName": "America/Los_Angeles",
 *   "metadata": { "alias": ["US/Pacific"], "uses_dst": true },
 *   "createdBy": "...",
 *   "createdAt": "2026-03-20T06:15:22.938Z",
 *   "updatedBy": "...",
 *   "updatedAt": "2026-03-20T06:15:22.938Z"
 * }
 * ```
 */
export interface ApiTimezone {
    timezoneId: number;
    timezoneName: string;
    metadata: TimezoneMetadata | null;
    createdBy: string;
    createdAt: string;
    updatedBy: string;
    updatedAt: string;
}

/**
 * Response model for the TimezoneDB `get-time-zone` lookup (third-party API).
 *
 * @remarks
 * Returned by `https://api.timezonedb.com` — not our backend. Only the fields
 * consumed by the app are typed here; the API returns more.
 *
 * @example
 * ```json
 * {
 *   "status": "OK",
 *   "zoneName": "America/New_York",
 *   "abbreviation": "EST",
 *   "gmtOffset": -18000,
 *   "countryCode": "US",
 *   "regionName": "Pennsylvania"
 * }
 * ```
 */
export interface ApiTimezoneDbResponse {
    /** `OK` on success, `FAILED` otherwise. */
    status: string;
    /** Error detail when `status` is `FAILED`; empty on success. */
    message: string;
    /** IANA zone name, e.g. `America/New_York`. */
    zoneName: string;
    /** Current abbreviation, e.g. `EST` / `EDT`. */
    abbreviation: string;
    /** Next abbreviation (the standard-time one when currently on DST), e.g. `CST`. */
    nextAbbreviation: string;
    /** Offset from UTC in seconds. */
    gmtOffset: number;
    /** ISO 3166 country code, e.g. `US`. */
    countryCode: string;
    /** Country name, e.g. `United States`. */
    countryName: string;
    /** Region/state name, e.g. `Pennsylvania`. */
    regionName: string;
    /** City name, when resolvable. */
    cityName: string;
}
