/** Angular Imports */
import { HttpErrorResponse } from '@angular/common/http';

/** Core Imports */
import { ApiChannelContentReport, ApiContentsStats, ChannelApiContent } from '@core';

/** Shared Imports */
import { UIChannelLibraryItem } from '@shared/interfaces';
import {
    deriveVideoThumbnailUrl,
    formatDateMedium,
    getContentType,
    getThumbnailToShow,
    isVideoStillConverting,
    parseContentMetadata,
} from '@shared/utils';

/** Local Imports */
import { WeeklyMetric } from './interfaces';

/**
 * Maps a raw API content record to the UI thumbnail item shape.
 *
 * @param content - The raw content record.
 * @param recentlyConvertedIds - Ids confirmed converted via socket this session — stops a stale
 * API response from un-converting a tile.
 * @returns The mapped UI item.
 */
export function mapApiContentToUiItem(
    content: ChannelApiContent,
    recentlyConvertedIds: Set<string>,
): UIChannelLibraryItem {
    const metadata = parseContentMetadata(content.metadata);
    const isVideo = getContentType(content.fileType) === 'video';

    // Filled only once the poster exists, so it's safe to point at
    const justConverted = recentlyConvertedIds.has(content.contentId);
    const isConverted = justConverted || !isVideoStillConverting(content);

    let thumbnailUrl = justConverted
        ? content.thumbnail || (content.url ? deriveVideoThumbnailUrl(content.url) : '')
        : getThumbnailToShow(content);
    // Cache-bust so the browser re-fetches the now-existing poster
    if (justConverted && isVideo && thumbnailUrl) {
        thumbnailUrl = `${thumbnailUrl.split('?')[0]}?t=${Date.now()}`;
    }

    return {
        uuid: metadata?.uuid ?? content.uuid,
        handleId: metadata?.upload?.handleId || undefined,
        url: content.url,
        // The record's thumbnail — `url` can move to the converted file, so its `.jpg` may not exist
        posterUrl: isVideo
            ? content.thumbnail || (content.url ? deriveVideoThumbnailUrl(content.url) : undefined)
            : undefined,
        id: content.contentId,
        title: content.title,
        thumbnailUrl,
        mediaType: isVideo ? 'video' : 'image',
        duration: content.duration,
        // Socket-confirmed conversions win, so a stale list response can't un-convert a tile
        isConverted,
        isConvertingFailed: content.isConvertingFailed,
    };
}

/**
 * Computes a percentage change between two counts, guarding against divide-by-zero.
 *
 * @param current - The current period's count.
 * @param previous - The prior period's count.
 * @returns The rounded percentage change.
 */
export function percentChange(current: number, previous: number): number {
    if (previous === 0) return current > 0 ? 100 : 0;
    return Math.round(((current - previous) / previous) * 100);
}

/**
 * Maps a raw weekly count breakdown to the display-ready trend shape.
 *
 * @param stat - The raw week-over-week counts.
 * @returns The mapped weekly trend metric.
 */
export function mapWeekStatToWeeklyMetric(stat: ApiContentsStats['totalContents']): WeeklyMetric {
    return {
        lastWeekPercentageChange: percentChange(stat.lastWeek, stat.twoWeeksAgo),
        thisWeekPercentageChange: percentChange(stat.thisWeek, stat.lastWeek),
        lastWeekIsPositive: stat.lastWeek >= stat.twoWeeksAgo,
        thisWeekIsPositive: stat.thisWeek >= stat.lastWeek,
    };
}

/**
 * Maps an HTTP error to a safe, user-facing load-error message.
 *
 * @param error - The error thrown by the contents request.
 * @returns A user-safe error string.
 */
export function getLoadErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
        if (error.status === 502) return 'Service temporarily unavailable.';
        if (error.status === 0) return 'Unable to reach the server.';
        if (error.status >= 500) return 'Something went wrong on our end. Please try again.';
    }
    return 'Failed to load channel library contents.';
}

/**
 * Zeroed weekly metric used before real stats have loaded.
 *
 * @returns A weekly metric with all changes at zero and both flags positive.
 */
export function emptyWeeklyMetric(): WeeklyMetric {
    return {
        lastWeekPercentageChange: 0,
        thisWeekPercentageChange: 0,
        lastWeekIsPositive: true,
        thisWeekIsPositive: true,
    };
}

/** Reads a report's `YYYY-MM-DD` day as that day in the browser's own time zone.
 *
 * @param day - The date to convert to local day.
 * @returns The same value, ready for {@link formatDateMedium}.
 */
function asLocalDay(day: string): string {
    return /^\d{4}-\d{2}-\d{2}$/.test(day) ? `${day}T00:00:00` : day;
}

/** Maps the report rows to the Channel Reports table's rows.
 *
 * @param reports - The rows from `GET /api/channel-library/{id}/reports`.
 * @returns One row per report, with the dates as `MMM dd, yyyy` and the play count as text.
 */
export function toReportRows(reports: ApiChannelContentReport[]): Record<string, string>[] {
    return reports.map((report, index) => ({
        id: String(index + 1),
        channel: report.channelName,
        playlist: report.playlistName,
        block: report.blockName,
        totalPlay: report.totalPlay ? String(report.totalPlay) : '—',
        startDate: formatDateMedium(asLocalDay(report.startDate)),
        endDate: formatDateMedium(asLocalDay(report.endDate)),
    }));
}
