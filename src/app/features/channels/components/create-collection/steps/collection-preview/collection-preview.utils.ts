/** Local Imports */
import { formatRunningTime } from '@features/channels/utils';

/**
 * Formats a channel running time, in the same format as the channel tiles.
 *
 * @param seconds - The time in seconds.
 * @returns The label, e.g. `7:11 mins`, or `'—'` when missing.
 */
export function formatChannelDuration(seconds: number | string | undefined): string {
    return formatRunningTime(seconds);
}
