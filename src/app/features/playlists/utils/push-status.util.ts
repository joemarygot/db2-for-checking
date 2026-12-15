/** Core Imports */
import { ApiPlaylistPushHost, ApiPlaylistPushLicense, ApiPlaylistPushLicenseStatus } from '@core';

/** Local Imports */
import { PUSH_STATUS_SUMMARY_ORDER } from '../constants/push-status.constant';
import {
    PushStatusCounts,
    PushStatusFilter,
    PushStatusHostRow,
    PushSummaryPart,
    PushTargetSummary,
} from '../interfaces/push-status.interface';
import { toLicenseLabel } from './push-updates.util';

/**
 * Lists every license of the hosts in one flat array.
 *
 * @param hosts - Hosts of Push Status.
 * @returns The licenses of every host, in order.
 */
export function flattenPushLicenses(hosts: ApiPlaylistPushHost[]): ApiPlaylistPushLicense[] {
    return hosts.flatMap((host: ApiPlaylistPushHost) => host.licenses);
}

/**
 * Counts how many licenses stand in each status.
 *
 * @param licenses - Licenses to count.
 * @returns The total and the count of each status.
 */
export function countPushStatuses(licenses: ApiPlaylistPushLicense[]): PushStatusCounts {
    const counts: PushStatusCounts = {
        total: licenses.length,
        pending: 0,
        updating: 0,
        done: 0,
        offline: 0,
        failed: 0,
    };
    for (const license of licenses) counts[license.status] += 1;
    return counts;
}

/**
 * Whether any license is still waiting for or downloading the update, so the status keeps changing.
 *
 * @param counts - Counts of the push.
 * @returns True while a license is pending or updating.
 */
export function isPushInProgress(counts: PushStatusCounts): boolean {
    return counts.pending > 0 || counts.updating > 0;
}

/**
 * Keeps the licenses of one status.
 *
 * @param licenses - Licenses to filter.
 * @param filter - Status to keep, or `all`.
 * @returns The matching licenses.
 */
export function filterPushLicenses(
    licenses: ApiPlaylistPushLicense[],
    filter: PushStatusFilter,
): ApiPlaylistPushLicense[] {
    if (filter === 'all') return licenses;
    return licenses.filter((license: ApiPlaylistPushLicense) => license.status === filter);
}

/**
 * Builds the host rows Push Status draws: each host with the licenses that pass the filter and
 * its own summary over all its licenses, leaving out hosts with no matching license.
 *
 * @param hosts - Hosts of Push Status.
 * @param filter - Status to keep, or `all`.
 * @returns The host rows.
 */
export function toPushHostRows(
    hosts: ApiPlaylistPushHost[],
    filter: PushStatusFilter,
): PushStatusHostRow[] {
    return hosts
        .map((host: ApiPlaylistPushHost): PushStatusHostRow => ({
            host,
            licenses: filterPushLicenses(host.licenses, filter),
            summary: toHostSummaryParts(host.licenses),
        }))
        .filter((row: PushStatusHostRow) => row.licenses.length > 0);
}

/**
 * Builds the parts of the header summary: `4 of 7 done`, then each other status that has licenses.
 *
 * @param counts - Counts of the push.
 * @returns The summary parts, e.g. `4 of 7 done`, `1 offline`, `1 failed`, `1 updating`.
 */
export function toPushSummaryParts(counts: PushStatusCounts): PushSummaryPart[] {
    const parts: PushSummaryPart[] = [toDonePart(counts)];
    for (const status of PUSH_STATUS_SUMMARY_ORDER) {
        if (counts[status]) parts.push(toStatusPart(status, counts[status]));
    }
    return parts;
}

/**
 * Builds the `n of N done` summary part.
 *
 * @param counts - Counts of the push.
 * @returns The summary part.
 */
function toDonePart(counts: PushStatusCounts): PushSummaryPart {
    const value: string = `${counts.done} of ${counts.total}`;
    return { key: 'done', text: `${value} done`, value, label: 'done' };
}

/**
 * Builds the summary part of one status, e.g. `1 failed`.
 *
 * @param status - Status the part names.
 * @param count - Licenses in that status.
 * @returns The summary part.
 */
function toStatusPart(status: ApiPlaylistPushLicenseStatus, count: number): PushSummaryPart {
    return { key: status, text: `${count} ${status}`, value: `${count}`, label: status };
}

/**
 * Builds the right-hand summary of one host's header: `1 offline`, `1 failed`, then `n of N done`.
 *
 * @param licenses - Licenses of the host.
 * @returns The summary parts of the host.
 */
export function toHostSummaryParts(licenses: ApiPlaylistPushLicense[]): PushSummaryPart[] {
    const counts: PushStatusCounts = countPushStatuses(licenses);
    const parts: PushSummaryPart[] = [];
    for (const status of ['offline', 'failed'] as ApiPlaylistPushLicenseStatus[]) {
        if (counts[status]) parts.push(toStatusPart(status, counts[status]));
    }
    parts.push(toDonePart(counts));
    return parts;
}

/**
 * Summarises the licenses a Push Updates confirmation reaches.
 *
 * @param hosts - Hosts of Push Status.
 * @param licenseIds - Licenses the push targets, or null for every license.
 * @returns How many licenses and hosts it reaches and how many of those licenses are offline.
 */
export function summarizePushTarget(
    hosts: ApiPlaylistPushHost[],
    licenseIds: string[] | null,
): PushTargetSummary {
    const targeted: ApiPlaylistPushHost[] = licenseIds
        ? hosts
              .map((host: ApiPlaylistPushHost) => ({
                  ...host,
                  licenses: host.licenses.filter((license: ApiPlaylistPushLicense) =>
                      licenseIds.includes(license.licenseId),
                  ),
              }))
              .filter((host: ApiPlaylistPushHost) => host.licenses.length > 0)
        : hosts;
    const licenses: ApiPlaylistPushLicense[] = flattenPushLicenses(targeted);
    return {
        licenseCount: licenses.length,
        hostCount: targeted.length,
        offlineCount: licenses.filter(
            (license: ApiPlaylistPushLicense) => license.status === 'offline',
        ).length,
    };
}

/**
 * Pairs a host count with the singular or plural noun.
 *
 * @param count - Number of hosts.
 * @returns The count and noun, e.g. `1 host` or `3 hosts`.
 */
export function toHostLabel(count: number): string {
    return `${count} ${count === 1 ? 'host' : 'hosts'}`;
}

/**
 * Builds the offline warning of the Push Updates confirmation.
 *
 * @param offlineCount - Reached licenses whose device is offline.
 * @param licenseCount - Licenses the push reaches.
 * @returns The warning, with its lead in red, or an empty string when none is offline.
 */
export function toOfflineNotice(offlineCount: number, licenseCount: number): string {
    if (!offlineCount) return '';
    const verb: string = licenseCount === 1 ? 'is' : 'are';
    const noun: string = licenseCount === 1 ? 'license' : 'licenses';
    return `<span class="confirmation-modal__disclaimer-lead">${offlineCount} of ${licenseCount} ${noun} ${verb} offline.</span> Offline screens will update when they reconnect.`;
}

/**
 * Wraps text in the bold the confirmation draws the licenses and hosts in.
 *
 * @param text - Text to emphasise.
 * @returns The text in an emphasis span.
 */
export function toEmphasis(text: string): string {
    return `<span class="confirmation-modal__emphasis">${text}</span>`;
}

/**
 * Names what a push reaches for the confirmation's message: the licenses, and the hosts when known.
 *
 * @param licenseCount - Licenses the push reaches.
 * @param hostCount - Hosts they belong to, or null while unknown.
 * @returns E.g. `7 licenses across 3 hosts`, with the counts in bold.
 */
export function toPushTarget(licenseCount: number, hostCount: number | null): string {
    const licenses: string = toEmphasis(toLicenseLabel(licenseCount));
    return hostCount === null
        ? licenses
        : `${licenses} across ${toEmphasis(toHostLabel(hostCount))}`;
}

/** Date and time of the latest push, e.g. `Oct 26, 2026, 3:00 PM`. */
const PUSHED_AT_FORMAT: Intl.DateTimeFormat = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
});

/** Time a device last reported, e.g. `2:17:00 PM`. */
const UPDATED_AT_FORMAT: Intl.DateTimeFormat = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
});

/**
 * Formats the time of the latest push.
 *
 * @param iso - ISO timestamp.
 * @returns E.g. `Oct 26, 2026, 3:00 PM`.
 */
export function formatPushedAt(iso: string): string {
    return PUSHED_AT_FORMAT.format(new Date(iso));
}

/**
 * Formats the time a device last reported.
 *
 * @param iso - ISO timestamp.
 * @returns E.g. `2:17:00 PM`.
 */
export function formatUpdatedAt(iso: string): string {
    return UPDATED_AT_FORMAT.format(new Date(iso));
}
