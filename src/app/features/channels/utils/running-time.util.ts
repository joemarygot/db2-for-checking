/** Shared Imports */
import { formatChannelThumbnailMins } from '@shared/components/channel-gallery/channel-gallery.utils';

/**
 * Formats a running or play time the same way as the channel tiles, e.g. `0:21 secs`,
 * `7:11 mins`, `1:05:02 mins`.
 *
 * @param seconds - The time in seconds.
 * @returns The label, or `'—'` when the time is missing or invalid.
 */
export function formatRunningTime(seconds: number | string | null | undefined): string {
    if (seconds === null || seconds === undefined || seconds === '') return '—';
    const total = Math.round(Number(seconds));
    if (!Number.isFinite(total) || total < 0) return '—';
    return formatChannelThumbnailMins(total) ?? '—';
}
