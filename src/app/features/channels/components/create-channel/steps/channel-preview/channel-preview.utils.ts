/** Channel Preview Utils */

import { CHANNEL_PREVIEW_CONSTANTS } from '@features/channels/constants';
import { formatRunningTime } from '@features/channels/utils';

/**
 * @public
 * @description Parses API / UI duration values to seconds (plain number, or MM:SS / HH:MM:SS).
 * @param duration - Raw duration from content metadata or API
 * @returns Seconds, or NaN when not parseable
 */
export function parseContentDurationToSeconds(
    duration: string | number | undefined | null,
): number {
    if (duration === undefined || duration === null || duration === '') {
        return NaN;
    }
    if (typeof duration === 'number') {
        return Number.isFinite(duration) && duration >= 0 ? duration : NaN;
    }
    const s = String(duration).trim();
    if (!s) {
        return NaN;
    }
    if (s.includes(':')) {
        const parts = s.split(':').map((p) => Number(p.trim()));
        if (parts.some((n) => Number.isNaN(n))) {
            return NaN;
        }
        if (parts.length === 3) {
            return parts[0] * 3600 + parts[1] * 60 + parts[2];
        }
        if (parts.length === 2) {
            return parts[0] * 60 + parts[1];
        }
        if (parts.length === 1) {
            return parts[0];
        }
        return NaN;
    }
    const n = parseFloat(s);
    return Number.isNaN(n) ? NaN : n;
}

/**
 * @public
 * @description Formats duration in seconds as HH:MM:SS
 * @param duration - Duration in seconds (number), or a string timecode / numeric string
 * @returns Formatted duration string
 */
export function formatDurationHHMMSS(duration: string | number | undefined | null): string {
    const seconds = parseContentDurationToSeconds(duration);
    if (Number.isNaN(seconds) || seconds <= 0) {
        return '';
    }

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);

    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

/**
 * @public
 * @description Formats file size from bytes to human readable string
 * @param bytes - Size in bytes
 * @returns Formatted size string
 */
export function formatBytes(bytes: number): string {
    if (!bytes || bytes === 0) return '0 Bytes';
    const k = CHANNEL_PREVIEW_CONSTANTS.BYTE_MULTIPLIER;
    const sizes = CHANNEL_PREVIEW_CONSTANTS.FILE_SIZES;
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * Formats a channel total running time, in the same format as the channel tiles.
 *
 * @param seconds - The time in seconds.
 * @returns The label, e.g. `7:11 mins`, or `'—'` when missing.
 */
export function formatShortDuration(seconds: number | string | undefined): string {
    return formatRunningTime(seconds);
}

/**
 * @public
 * @description Resolves display type from item type string
 * @param type - Content type
 * @returns Display type
 */
export function resolveDisplayType(type?: string): string {
    const typeStr = (type || '').toLowerCase();
    if (typeStr === 'video' || typeStr.startsWith('video/')) {
        return 'Video';
    }
    return 'Image';
}

/**
 * @public
 * @description Heuristic: whether a token looks like a genre UUID vs a human-readable name
 * @param value - Token from a comma-separated genre field
 * @returns True when the token resembles a UUID
 */
export function looksLikeUuidToken(value: string): boolean {
    return /^[0-9a-f-]{36}$/i.test(value) || (value.length > 30 && value.includes('-'));
}
