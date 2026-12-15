/** Core Imports */
import { ApiInstallation } from '@core/services/installations/installations.interfaces';

/** Local Imports */
import {
    INSTALLATION_DAY_TAG_LIMIT,
    INSTALLATION_EXPIRED_AFTER_DAYS,
    INSTALLATION_FILTER_STATUS_LABELS,
    INSTALLATION_MONTHS,
    INSTALLATION_PANEL_ORDER,
    INSTALLATION_STATUS_LABELS,
    INSTALLATION_WEEKDAY_NAMES,
} from '../constants/installations.constants';
import {
    InstallationCalendarCell,
    InstallationFilters,
    InstallationHostGroup,
    InstallationStatus,
    InstallationUpcomingFilter,
    UIInstallation,
} from '../interfaces/installations.interface';

/** Milliseconds in one day. */
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Returns the given date at local midnight.
 *
 * @param date - Any date.
 * @returns A new date at 00:00 local time.
 */
export function startOfDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Turns a date into a number that sorts and compares by calendar day.
 *
 * @param date - Any date.
 * @returns The day as `yyyymmdd`-style number, month zero based.
 */
export function toDayKey(date: Date): number {
    return date.getFullYear() * 10000 + date.getMonth() * 100 + date.getDate();
}

/**
 * Formats a date as `MM/DD/YYYY`.
 *
 * @param date - The date, or an invalid date.
 * @returns The text, or `—` when the date is invalid.
 */
export function formatShortDate(date: Date): string {
    if (Number.isNaN(date.getTime())) return '—';
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${month}/${day}/${date.getFullYear()}`;
}

/**
 * Formats a date as `Tuesday, November 10, 2026`.
 *
 * @param date - The date.
 * @returns The text.
 */
export function formatLongDate(date: Date): string {
    return `${INSTALLATION_WEEKDAY_NAMES[date.getDay()]}, ${INSTALLATION_MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

/**
 * Adds a count to a noun, e.g. `1 License`, `6 Licenses`.
 *
 * @param count - How many.
 * @param noun - Singular noun.
 * @returns The text.
 */
export function pluralize(count: number, noun: string): string {
    return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/**
 * Works out the lifecycle state of an installation.
 *
 * @param installationDate - Booked date, at local midnight.
 * @param playerStatus - Player state of the license.
 * @param today - Today, at local midnight.
 * @returns `installed` once the player is paired; otherwise `scheduled` for today or later,
 * `overdue` for up to {@link INSTALLATION_EXPIRED_AFTER_DAYS} days past, and `expired` after that.
 */
export function classifyInstallation(
    installationDate: Date,
    playerStatus: string,
    today: Date,
): InstallationStatus {
    if (playerStatus !== 'Not Paired') return 'installed';
    if (installationDate.getTime() >= today.getTime()) return 'scheduled';
    const daysLate = (today.getTime() - installationDate.getTime()) / DAY_MS;
    return daysLate > INSTALLATION_EXPIRED_AFTER_DAYS ? 'expired' : 'overdue';
}

/**
 * Maps an API installation for the page.
 *
 * @param api - The installation from the API.
 * @param today - Today, at local midnight.
 * @returns The mapped row, or null when its installation date is missing or invalid.
 */
export function mapInstallation(api: ApiInstallation, today: Date): UIInstallation | null {
    const booked = new Date(api.installationDate);
    if (Number.isNaN(booked.getTime())) return null;

    const installationDate = startOfDay(booked);
    const requestDate = new Date(api.requestDate);
    const status = classifyInstallation(installationDate, api.playerStatus, today);

    return {
        id: api.id,
        licenseId: api.licenseId,
        licenseAlias: api.licenseAlias,
        licenseKey: api.licenseKey,
        hostId: api.hostId,
        hostName: api.hostName,
        address: api.hostAddress,
        dealerAlias: api.dealerAlias,
        status,
        statusLabel: INSTALLATION_STATUS_LABELS[status],
        playerStatus: api.playerStatus,
        installationDate,
        dayKey: toDayKey(installationDate),
        requestDate,
        installationDateLabel: formatShortDate(installationDate),
        requestDateLabel: formatShortDate(requestDate),
        hasChecklist: (api.progress?.total ?? 0) > 0,
        progressPercent: toPercent(api.progress?.done ?? 0, api.progress?.total ?? 0),
        progressLabel: `${api.progress?.done ?? 0} of ${pluralize(api.progress?.total ?? 0, 'task')}`,
        sections: (api.progress?.sections ?? []).map((section) => ({
            title: section.title,
            done: section.done,
            total: section.total,
            percent: toPercent(section.done, section.total),
        })),
    };
}

/**
 * Turns a done/total pair into a whole percent.
 *
 * @param done - Completed count.
 * @param total - Total count.
 * @returns The percent, 0 when there is nothing to do.
 */
export function toPercent(done: number, total: number): number {
    return total ? Math.round((done / total) * 100) : 0;
}

/**
 * Tells whether an installation passes the upcoming chip in use.
 *
 * @param row - The installation.
 * @param filter - The chip in use.
 * @param today - Today, at local midnight.
 * @returns True when the row should be shown.
 */
export function matchesUpcoming(
    row: UIInstallation,
    filter: InstallationUpcomingFilter,
    today: Date,
): boolean {
    if (filter === 'all') return true;
    if (row.status !== 'scheduled') return false;
    const end =
        filter === 'next3'
            ? new Date(today.getFullYear(), today.getMonth(), today.getDate() + 3)
            : new Date(
                  today.getFullYear(),
                  today.getMonth(),
                  today.getDate() + (6 - today.getDay()),
              );
    return row.dayKey >= toDayKey(today) && row.dayKey <= toDayKey(end);
}

/**
 * Groups licenses by status, host and dealer, in the order the day panel lists them.
 *
 * @param rows - Installations to group.
 * @returns One group per status, host and dealer.
 */
export function groupByHost(rows: UIInstallation[]): InstallationHostGroup[] {
    const groups = new Map<string, InstallationHostGroup>();

    for (const row of rows) {
        const key = `${row.status}|${row.hostId}|${row.dealerAlias}`;
        const group = groups.get(key);
        if (group) {
            group.rows.push(row);
            group.countLabel = pluralize(group.rows.length, 'License');
            continue;
        }
        groups.set(key, {
            key,
            status: row.status,
            statusLabel: row.statusLabel,
            hostId: row.hostId,
            hostName: row.hostName,
            address: row.address,
            dealerAlias: row.dealerAlias,
            countLabel: pluralize(1, 'License'),
            rows: [row],
        });
    }

    return [...groups.values()].sort(
        (a, b) =>
            INSTALLATION_PANEL_ORDER.indexOf(a.status) - INSTALLATION_PANEL_ORDER.indexOf(b.status),
    );
}

/**
 * Builds the day cells of one month, padded to whole weeks.
 *
 * @param month - First day of the month to show.
 * @param byDay - Installations that belong on the calendar, keyed by day.
 * @param selected - The day open in the side panel, or null.
 * @param today - Today, at local midnight.
 * @returns The cells, Sunday first.
 */
export function buildCalendarCells(
    month: Date,
    byDay: Map<number, UIInstallation[]>,
    selected: Date | null,
    today: Date,
): InstallationCalendarCell[] {
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    const leading = month.getDay();
    const weeks = Math.ceil((leading + new Date(year, monthIndex + 1, 0).getDate()) / 7);
    const todayKey = toDayKey(today);
    const selectedKey = selected ? toDayKey(selected) : null;
    const cells: InstallationCalendarCell[] = [];

    for (let index = 0; index < weeks * 7; index++) {
        const date = new Date(year, monthIndex, index - leading + 1);
        const key = toDayKey(date);
        const rows = byDay.get(key) ?? [];
        const groups = groupByHost(rows);
        const hidden = groups.slice(INSTALLATION_DAY_TAG_LIMIT);
        const hasHiddenOverdue = hidden.some((group) => group.status === 'overdue');
        const isToday = key === todayKey;

        cells.push({
            key,
            date,
            dayNumber: date.getDate(),
            isOtherMonth: date.getMonth() !== monthIndex,
            isToday,
            isSelected: key === selectedKey,
            hasHiddenOverdue,
            label:
                formatLongDate(date) +
                (isToday ? ', today' : '') +
                (rows.length
                    ? `, ${pluralize(rows.length, 'license')} at ${pluralize(groups.length, 'host')}`
                    : ', no installations'),
            tags: groups.slice(0, INSTALLATION_DAY_TAG_LIMIT).map((group) => ({
                key: group.key,
                status: group.status,
                name: group.hostName,
                count: group.rows.length,
            })),
            moreLabel: hidden.length
                ? `+${hidden.length} more ${hidden.length === 1 ? 'Host' : 'Hosts'}`
                : '',
        });
    }

    return cells;
}

/**
 * Tells whether an installation passes the search, the filters and the date range.
 *
 * @param row - The installation.
 * @param filters - Ticked filter values.
 * @param query - Search text.
 * @param range - Installation date window, or null for any date.
 * @param isAdmin - Whether Dealer Alias is part of the search.
 * @returns True when the row should be shown.
 */
export function matchesInstallation(
    row: UIInstallation,
    filters: InstallationFilters,
    query: string,
    range: { start: Date; end: Date } | null,
    isAdmin: boolean,
): boolean {
    const needle = query.trim().toLowerCase();
    if (needle) {
        const haystack = `${row.hostName} ${row.licenseKey}${isAdmin ? ` ${row.dealerAlias}` : ''}`;
        if (!haystack.toLowerCase().includes(needle)) return false;
    }

    if (
        filters.status.length &&
        !filters.status.includes(INSTALLATION_FILTER_STATUS_LABELS[row.status])
    ) {
        return false;
    }
    if (filters.player.length && !filters.player.includes(row.playerStatus)) return false;
    if (filters.alias.length && !filters.alias.includes(row.dealerAlias)) return false;

    if (range) {
        return row.dayKey >= toDayKey(range.start) && row.dayKey <= toDayKey(range.end);
    }
    return true;
}

/**
 * Sorts rows the way the list opens: by status, then soonest first for scheduled and most
 * recent first for the rest.
 *
 * @param a - First row.
 * @param b - Second row.
 * @returns Negative, zero or positive, as for `Array.sort`.
 */
export function compareInstallations(a: UIInstallation, b: UIInstallation): number {
    const order = ['scheduled', 'overdue', 'installed', 'expired'];
    return (
        order.indexOf(a.status) - order.indexOf(b.status) ||
        (a.status === 'scheduled' ? a.dayKey - b.dayKey : b.dayKey - a.dayKey)
    );
}
