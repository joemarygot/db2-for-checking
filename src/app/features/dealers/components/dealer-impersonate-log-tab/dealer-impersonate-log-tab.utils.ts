/** Core Imports */
import { ApiDealerImpersonationLog } from '@core/services/dealer/dealer-admin-tabs.interfaces';

/** Local Imports */
import { UiImpersonationLogRow, UiImpersonationSession } from '../../interfaces';

/**
 * Pads a number to two digits.
 *
 * @param value - The number.
 * @returns The padded number.
 */
function pad(value: number): string {
    return String(value).padStart(2, '0');
}

/**
 * Formats a session length as hours, minutes and seconds.
 *
 * @param seconds - Length in seconds.
 * @returns The length, e.g. `1h 15m 00s`.
 */
export function formatSessionDuration(seconds: number): string {
    const total = Math.max(0, Math.round(seconds));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    return `${hours}h ${pad(minutes)}m ${pad(total % 60)}s`;
}

/**
 * Formats a timestamp as a short day.
 *
 * @param iso - ISO timestamp.
 * @returns The day, e.g. `12/02/26`.
 */
export function formatSessionDate(iso: string): string {
    const date = new Date(iso);
    return `${pad(date.getMonth() + 1)}/${pad(date.getDate())}/${pad(date.getFullYear() % 100)}`;
}

/**
 * Formats a timestamp as a 12-hour time.
 *
 * @param iso - ISO timestamp.
 * @returns The time, e.g. `01:00 PM`.
 */
export function formatSessionTime(iso: string): string {
    const date = new Date(iso);
    const hours = date.getHours();
    return `${pad(hours % 12 || 12)}:${pad(date.getMinutes())} ${hours < 12 ? 'AM' : 'PM'}`;
}

/**
 * Turns a session log into a table row.
 *
 * @param log - The session as the API sent it.
 * @returns The row.
 */
export function mapImpersonationLogRow(log: ApiDealerImpersonationLog): UiImpersonationLogRow {
    return {
        id: log.impersonationLogId,
        impersonator: log.impersonatorName || '—',
        note: log.note || '—',
        activity: log.activity,
        startSession: `${formatSessionDate(log.startedAt)} ${formatSessionTime(log.startedAt)}`,
        endSession: `${formatSessionDate(log.endedAt)} ${formatSessionTime(log.endedAt)}`,
        duration: formatSessionDuration(log.durationSeconds),
        log,
    };
}

/**
 * Builds what the replay modal shows for a session.
 *
 * @param log - The session as the API sent it.
 * @param dealerAlias - Alias of the dealer, which starts the modal title.
 * @returns The session details.
 */
export function buildImpersonationSession(
    log: ApiDealerImpersonationLog,
    dealerAlias: string,
): UiImpersonationSession {
    const date = formatSessionDate(log.startedAt);
    return {
        title: `${dealerAlias || 'Dealer'}_Session_${new Date(log.startedAt).getTime()}_${date}`,
        date,
        duration: formatSessionDuration(log.durationSeconds),
        startTime: formatSessionTime(log.startedAt),
        endTime: formatSessionTime(log.endedAt),
        notes: log.note || '—',
        actions: log.actions.map((action) => ({
            time: formatSessionTime(action.occurredAt),
            description: action.description,
        })),
        durationSeconds: log.durationSeconds,
    };
}

/**
 * Formats a day as `YYYY-MM-DD` for the API.
 *
 * @param date - The day.
 * @returns The formatted day.
 */
export function toApiDay(date: Date): string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
