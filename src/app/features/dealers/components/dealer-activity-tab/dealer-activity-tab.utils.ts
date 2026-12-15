import { formatDateDisplay, formatDateMedium, formatTimeOnly, toValidDate } from '@shared/utils';

/**
 * Formats an API timestamp for the expanded Event section, with its timezone (NTV-762 UAC 3),
 * e.g. `Oct 01, 2026, 4:41 PM (Central)`.
 *
 * @remarks The date part reuses `formatDateMedium`. `format-date.util.ts` has no long timezone
 * name helper, so the zone is the viewer's, named the way `Intl` spells it long-form with the
 * "Standard Time" / "Daylight Time" suffix dropped, so it reads `Central` or `Pacific`.
 *
 * @param value - ISO timestamp from the API, if any.
 * @returns The formatted timestamp, or the project's em-dash placeholder when missing or invalid.
 */
export function formatActivityTimestamp(value: string | undefined): string {
    const date = toValidDate(value);
    if (!date) return '—';

    const time = date.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
    });
    const zone = new Intl.DateTimeFormat('en-US', { timeZoneName: 'long' })
        .formatToParts(date)
        .find((part) => part.type === 'timeZoneName')
        ?.value.replace(/\s(Standard|Daylight)\sTime$/, '');
    const text = `${formatDateMedium(date)}, ${time}`;

    return zone ? `${text} (${zone})` : text;
}

/**
 * Formats an API timestamp as `MM/DD/YY hh:mm AM/PM` (e.g. `10/01/26 04:41 PM`), the Date & Time
 * format of the Activity tab (NTV-762 UAC 2g).
 *
 * @param value - ISO timestamp from the API, if any.
 * @returns The formatted date and time in the viewer's timezone, or the project's em-dash
 * placeholder when missing or invalid.
 */
export function formatActivityDateTime(value: string | undefined): string {
    const date = toValidDate(value);
    if (!date) return '—';

    return `${formatDateDisplay(date)} ${formatTimeOnly(date)}`;
}
