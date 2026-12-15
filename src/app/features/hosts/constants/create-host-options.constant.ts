/**
 * Static option lists for the create-host form selects.
 *
 * @remarks
 * These mirror the legacy flow's enumerations. Category and timezone are sourced
 * from APIs in the original app (stubbed here until those endpoints are wired),
 * so they are kept as flat string lists for the Phase 6 manual form.
 */

/** Selectable license counts (1–6) offered by the license-count dropdown. */
export const LICENSE_COUNT_OPTIONS: number[] = [1, 2, 3, 4, 5, 6];

/**
 * Sample city options for the city select.
 *
 * @remarks
 * Stub list until the `get_all_cities_state` API is wired; selecting a city will
 * eventually auto-fill state/region. Kept small and illustrative for now.
 */
export const CITY_OPTIONS: string[] = [
    'New York',
    'Los Angeles',
    'Chicago',
    'Houston',
    'Phoenix',
    'Philadelphia',
    'San Antonio',
    'San Diego',
    'Dallas',
    'Toronto',
    'Vancouver',
    'Montreal',
];

/** Broad category buckets. */
export const GENERAL_CATEGORY_OPTIONS: string[] = [
    'Restaurant',
    'Retail',
    'Healthcare',
    'Automotive',
    'Hospitality',
    'Other',
];

/** Specific business categories. */
export const CATEGORY_OPTIONS: string[] = [
    'Fast Food',
    'Cafe',
    'Fine Dining',
    'Convenience Store',
    'Gym & Fitness',
    'Salon & Spa',
    'Clinic',
    'Dealership',
    'Hotel',
    'Other',
];

/** Region groupings. */
export const REGION_OPTIONS: string[] = [
    'Northeast',
    'Midwest',
    'South',
    'West',
    'Central Canada',
    'Western Canada',
    'Atlantic Canada',
];

/** Common IANA timezones used by hosts. */
export const TIMEZONE_OPTIONS: string[] = [
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Phoenix',
    'America/Los_Angeles',
    'America/Anchorage',
    'Pacific/Honolulu',
    'America/Toronto',
    'America/Vancouver',
];
