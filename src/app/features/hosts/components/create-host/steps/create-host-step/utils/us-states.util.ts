/** A US state with the region and IANA timezone used to auto-fill the host form. */
export interface UsStateInfo {
    /** Full state name. */
    name: string;
    /** Two-letter abbreviation. */
    abbreviation: string;
    /** Census region. */
    region: string;
    /** Main IANA timezone of the state. */
    timezone: string;
}

/** Timezone used when no state is known, so the draft never carries an empty timezone. */
export const DEFAULT_TIMEZONE = 'America/Chicago';

/** Raw state rows as `[name, abbreviation, region, timezone]`. */
const US_STATE_ROWS: [string, string, string, string][] = [
    ['Alabama', 'AL', 'South', 'America/Chicago'],
    ['Alaska', 'AK', 'West', 'America/Anchorage'],
    ['Arizona', 'AZ', 'West', 'America/Phoenix'],
    ['Arkansas', 'AR', 'South', 'America/Chicago'],
    ['California', 'CA', 'West', 'America/Los_Angeles'],
    ['Colorado', 'CO', 'West', 'America/Denver'],
    ['Connecticut', 'CT', 'Northeast', 'America/New_York'],
    ['Delaware', 'DE', 'South', 'America/New_York'],
    ['District of Columbia', 'DC', 'South', 'America/New_York'],
    ['Florida', 'FL', 'South', 'America/New_York'],
    ['Georgia', 'GA', 'South', 'America/New_York'],
    ['Hawaii', 'HI', 'West', 'Pacific/Honolulu'],
    ['Idaho', 'ID', 'West', 'America/Denver'],
    ['Illinois', 'IL', 'Midwest', 'America/Chicago'],
    ['Indiana', 'IN', 'Midwest', 'America/New_York'],
    ['Iowa', 'IA', 'Midwest', 'America/Chicago'],
    ['Kansas', 'KS', 'Midwest', 'America/Chicago'],
    ['Kentucky', 'KY', 'South', 'America/New_York'],
    ['Louisiana', 'LA', 'South', 'America/Chicago'],
    ['Maine', 'ME', 'Northeast', 'America/New_York'],
    ['Maryland', 'MD', 'South', 'America/New_York'],
    ['Massachusetts', 'MA', 'Northeast', 'America/New_York'],
    ['Michigan', 'MI', 'Midwest', 'America/New_York'],
    ['Minnesota', 'MN', 'Midwest', 'America/Chicago'],
    ['Mississippi', 'MS', 'South', 'America/Chicago'],
    ['Missouri', 'MO', 'Midwest', 'America/Chicago'],
    ['Montana', 'MT', 'West', 'America/Denver'],
    ['Nebraska', 'NE', 'Midwest', 'America/Chicago'],
    ['Nevada', 'NV', 'West', 'America/Los_Angeles'],
    ['New Hampshire', 'NH', 'Northeast', 'America/New_York'],
    ['New Jersey', 'NJ', 'Northeast', 'America/New_York'],
    ['New Mexico', 'NM', 'West', 'America/Denver'],
    ['New York', 'NY', 'Northeast', 'America/New_York'],
    ['North Carolina', 'NC', 'South', 'America/New_York'],
    ['North Dakota', 'ND', 'Midwest', 'America/Chicago'],
    ['Ohio', 'OH', 'Midwest', 'America/New_York'],
    ['Oklahoma', 'OK', 'South', 'America/Chicago'],
    ['Oregon', 'OR', 'West', 'America/Los_Angeles'],
    ['Pennsylvania', 'PA', 'Northeast', 'America/New_York'],
    ['Rhode Island', 'RI', 'Northeast', 'America/New_York'],
    ['South Carolina', 'SC', 'South', 'America/New_York'],
    ['South Dakota', 'SD', 'Midwest', 'America/Chicago'],
    ['Tennessee', 'TN', 'South', 'America/Chicago'],
    ['Texas', 'TX', 'South', 'America/Chicago'],
    ['Utah', 'UT', 'West', 'America/Denver'],
    ['Vermont', 'VT', 'Northeast', 'America/New_York'],
    ['Virginia', 'VA', 'South', 'America/New_York'],
    ['Washington', 'WA', 'West', 'America/Los_Angeles'],
    ['West Virginia', 'WV', 'South', 'America/New_York'],
    ['Wisconsin', 'WI', 'Midwest', 'America/Chicago'],
    ['Wyoming', 'WY', 'West', 'America/Denver'],
];

/** Every US state with its region and main timezone. */
export const US_STATES: UsStateInfo[] = US_STATE_ROWS.map(
    ([name, abbreviation, region, timezone]) => ({ name, abbreviation, region, timezone }),
);

/**
 * Finds a US state by its full name or two-letter abbreviation.
 *
 * @param value - The state as typed or auto-filled (e.g. `AL` or `Alabama`).
 * @returns The matching state, or `null` when the value is not a known state.
 */
export function findUsState(value: string): UsStateInfo | null {
    const key = String(value ?? '')
        .trim()
        .toLowerCase();
    if (!key) return null;
    return (
        US_STATES.find(
            (state) => state.abbreviation.toLowerCase() === key || state.name.toLowerCase() === key,
        ) ?? null
    );
}
