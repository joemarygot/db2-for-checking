import { ApiTimezone } from '@core/services/timezone/timezone.interfaces';

/**
 * Maps raw timezone API data into a sorted array of dropdown options.
 *
 * @param data - The raw timezone data array from the API.
 * @returns An array of objects containing label and value for dropdown.
 */
export function mapTimezonesForDropdown(data: ApiTimezone[]): { label: string; value: number }[] {
    return data
        .map((tz) => ({
            label: tz.timezoneName,
            value: tz.timezoneId,
        }))
        .sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Shortens a stored zone name to the region it names.
 *
 * @remarks Drops the prefix the records are grouped under (`US/Eastern` → `Eastern`) and restores
 * the spaces an IANA name encodes as underscores (`America/Los_Angeles` → `Los Angeles`). A name
 * with neither is returned untouched.
 *
 * @param timezoneName - Zone name as stored on the record.
 * @returns The region name on its own.
 */
export function toShortTimezoneLabel(timezoneName: string): string {
    const segments = timezoneName.split('/');
    return (segments[segments.length - 1] ?? timezoneName).replace(/_/g, ' ');
}

/** Alias prefix that names a zone by its US region rather than by its largest city. */
const US_ALIAS_PREFIX = 'US/';

/**
 * Picks the name of a timezone record that reads as a region.
 *
 * @remarks A record arrives under either spelling — `US/Pacific` or the IANA `America/Los_Angeles`
 * with `US/Pacific` sitting in `metadata.alias`. The alias is preferred where present so both shapes
 * label as "Pacific"; a record with neither falls back to its own name.
 *
 * @param timezone - Timezone record from the API.
 * @returns The zone name to label the record by.
 */
function toRegionZoneName(timezone: ApiTimezone): string {
    const alias = timezone.metadata?.alias?.find((name) => name.startsWith(US_ALIAS_PREFIX));
    return alias ?? timezone.timezoneName;
}

/**
 * Maps raw timezone API data into dropdown options labelled by region alone.
 *
 * @remarks Same options as {@link mapTimezonesForDropdown}, labelled through
 * {@link toRegionZoneName} and {@link toShortTimezoneLabel} — the table toolbars list them as plain
 * region names ("Eastern", "Central") rather than the full zone path.
 *
 * @param data - The raw timezone data array from the API.
 * @returns An array of label/value dropdown options, sorted by label.
 */
export function mapTimezonesToShortOptions(
    data: ApiTimezone[],
): { label: string; value: number }[] {
    return data
        .map((tz) => ({
            label: toShortTimezoneLabel(toRegionZoneName(tz)),
            value: tz.timezoneId,
        }))
        .sort((a, b) => a.label.localeCompare(b.label));
}
