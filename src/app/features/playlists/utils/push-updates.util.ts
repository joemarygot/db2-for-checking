/** Core Imports */
import { PlaylistScreensPushResult } from '@core';

/** Local Imports */
import { PushUpdatesResultModal } from '@features/playlists/interfaces';

/**
 * Pairs a license count with the singular or plural noun.
 *
 * @param count - Number of licenses
 * @returns The count and noun, e.g. `1 license` or `2 licenses`
 */
export function toLicenseLabel(count: number): string {
    return `${count} ${count === 1 ? 'license' : 'licenses'}`;
}

/**
 * Builds the result modal for a Push Updates request from what was dispatched, skipped, and
 * reported back by the devices — shared by the Single Playlist page's own Push Updates (Screens
 * tab) and the main Playlists page's per-row "Push Updates to All Licenses".
 *
 * @param result - What was pushed, skipped and failed, and whether the wait timed out
 * @param playlistName - Name of the playlist the push targeted. The main Playlists page passes
 * this so the message names the row it was pushed from; the Single Playlist page leaves it out
 * since its own breadcrumb already names the playlist.
 * @returns An error when nothing was sent or a device failed, a warning when some licenses were
 * skipped, success otherwise
 */
export function toPushResultModal(
    result: PlaylistScreensPushResult,
    playlistName?: string,
): PushUpdatesResultModal {
    const skippedCount = result.skipped.length;
    const skippedNote = skippedCount
        ? ` ${toLicenseLabel(skippedCount)} skipped without a supported player.`
        : '';
    const confirmingNote = result.timedOut
        ? ' Some are still confirming — check back shortly.'
        : '';
    const target = playlistName ? ` for '${playlistName}'` : '';

    if (!result.licenseCount)
        return {
            type: 'error',
            title: 'Push Updates Not Sent',
            message: skippedCount
                ? `${toLicenseLabel(skippedCount)} skipped without a supported player, so no update was sent.`
                : 'This playlist has no licenses to push updates to.',
        };
    if (result.failedCount)
        return {
            type: 'error',
            title: 'Push Updates Incomplete',
            message: `Updated ${result.licenseCount - result.failedCount} of ${toLicenseLabel(result.licenseCount)}${target}; ${result.failedCount} failed to update.${skippedNote}`,
        };
    if (skippedCount)
        return {
            type: 'warning',
            title: 'Push Updates Partially Sent',
            message: `Latest updates sent to ${toLicenseLabel(result.licenseCount)}${target}.${skippedNote}${confirmingNote}`,
        };
    return {
        type: 'success',
        title: 'Push Updates Sent',
        message: `Latest updates sent to ${toLicenseLabel(result.licenseCount)}${target}.${confirmingNote}`,
    };
}
