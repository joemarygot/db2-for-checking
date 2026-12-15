import { ApiPlaylistPushHost, ApiPlaylistPushLicense, ApiPlaylistPushLicenseStatus } from '@core';
import {
    countPushStatuses,
    filterPushLicenses,
    flattenPushLicenses,
    formatPushedAt,
    formatUpdatedAt,
    isPushInProgress,
    summarizePushTarget,
    toHostLabel,
    toHostSummaryParts,
    toOfflineNotice,
    toPushHostRows,
    toPushSummaryParts,
    toPushTarget,
} from './push-status.util';

const license = (
    licenseId: string,
    status: ApiPlaylistPushLicenseStatus,
): ApiPlaylistPushLicense => ({
    licenseId,
    licenseKey: `key-${licenseId}`,
    licenseAlias: null,
    screenId: `screen-${licenseId}`,
    screenName: `Screen ${licenseId}`,
    status,
    progress: null,
    message: null,
    updatedAt: null,
});

const host = (id: string, licenses: ApiPlaylistPushLicense[]): ApiPlaylistPushHost => ({
    hostLocationId: id,
    hostLocationName: `Host ${id}`,
    address: null,
    licenses,
});

/** Made-up push: 7 licenses over 3 hosts. */
const HOSTS: ApiPlaylistPushHost[] = [
    host('a', [license('1', 'done'), license('2', 'done')]),
    host('b', [license('3', 'done'), license('4', 'offline')]),
    host('c', [license('5', 'done'), license('6', 'failed'), license('7', 'updating')]),
];

describe('push-status util', () => {
    describe('counting', () => {
        it('counts every status and the total', () => {
            expect(countPushStatuses(flattenPushLicenses(HOSTS))).toEqual({
                total: 7,
                pending: 0,
                updating: 1,
                done: 4,
                offline: 1,
                failed: 1,
            });
        });

        it('is in progress while a license is pending or updating', () => {
            expect(isPushInProgress(countPushStatuses([license('1', 'updating')]))).toBe(true);
            expect(isPushInProgress(countPushStatuses([license('1', 'pending')]))).toBe(true);
            expect(
                isPushInProgress(countPushStatuses([license('1', 'done'), license('2', 'failed')])),
            ).toBe(false);
        });
    });

    describe('summaries', () => {
        it('names done first, then each other status that has licenses', () => {
            const parts = toPushSummaryParts(countPushStatuses(flattenPushLicenses(HOSTS)));

            expect(parts.map((part) => part.text)).toEqual([
                '4 of 7 done',
                '1 offline',
                '1 failed',
                '1 updating',
            ]);
        });

        it('leaves out statuses nobody is in', () => {
            const parts = toPushSummaryParts(countPushStatuses([license('1', 'done')]));

            expect(parts.map((part) => part.text)).toEqual(['1 of 1 done']);
        });

        it("puts a host's offline and failed first, then its own done tally", () => {
            const parts = toHostSummaryParts(HOSTS[2].licenses);

            expect(parts.map((part) => part.text)).toEqual(['1 failed', '1 of 3 done']);
        });
    });

    describe('filtering', () => {
        it('keeps the licenses of one status, or all of them', () => {
            const all = flattenPushLicenses(HOSTS);

            expect(filterPushLicenses(all, 'all')).toHaveLength(7);
            expect(filterPushLicenses(all, 'failed').map((item) => item.licenseId)).toEqual(['6']);
        });

        it('drops hosts with no matching license but keeps the summary of those that stay', () => {
            const rows = toPushHostRows(HOSTS, 'failed');

            expect(rows).toHaveLength(1);
            expect(rows[0].host.hostLocationId).toBe('c');
            expect(rows[0].licenses.map((item) => item.licenseId)).toEqual(['6']);
            expect(rows[0].summary.map((part) => part.text)).toEqual(['1 failed', '1 of 3 done']);
        });
    });

    describe('push target', () => {
        it('counts every license and host when nothing narrows the push', () => {
            expect(summarizePushTarget(HOSTS, null)).toEqual({
                licenseCount: 7,
                hostCount: 3,
                offlineCount: 1,
            });
        });

        it('counts only the ticked licenses, and the hosts they sit on', () => {
            expect(summarizePushTarget(HOSTS, ['1', '4'])).toEqual({
                licenseCount: 2,
                hostCount: 2,
                offlineCount: 1,
            });
        });

        it('words the licenses and hosts it reaches, in bold', () => {
            expect(toPushTarget(7, 3)).toBe(
                '<span class="confirmation-modal__emphasis">7 licenses</span> across <span class="confirmation-modal__emphasis">3 hosts</span>',
            );
            expect(toPushTarget(1, null)).toBe(
                '<span class="confirmation-modal__emphasis">1 license</span>',
            );
            expect(toHostLabel(1)).toBe('1 host');
        });

        it('warns about offline licenses, and stays silent when none is', () => {
            expect(toOfflineNotice(1, 7)).toContain('1 of 7 licenses are offline.');
            expect(toOfflineNotice(1, 1)).toContain('1 of 1 license is offline.');
            expect(toOfflineNotice(0, 7)).toBe('');
        });
    });

    describe('formatting', () => {
        it('writes the push time with its date, and a device report with its seconds', () => {
            expect(formatPushedAt('2026-10-26T12:00:00.000Z')).toMatch(
                /2026, \d{1,2}:\d{2}\s?(AM|PM)$/,
            );
            expect(formatUpdatedAt('2026-10-26T12:00:00.000Z')).toMatch(
                /^\d{1,2}:\d{2}:\d{2}\s?(AM|PM)$/,
            );
        });
    });
});
