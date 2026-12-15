/** Core Imports */
import { ApiDealerLicense, DealerUserInfo } from '@core/services/dealer/dealer.interface';
import { ApiHostLocation } from '@core/services/hosts/hosts.interfaces';
import { ApiLicense } from '@core/services/licenses/licenses.interfaces';

/** Local Imports */
import { DEVICES_MOCK_LICENSES } from './devices.mock';

/** What a dealer's license rows are built from. */
export interface MockDealerFleet {
    /** The dealer's user block. */
    owner: DealerUserInfo;
    /** The dealer's host locations. */
    hosts: ApiHostLocation[];
    /** Total licenses the dealer owns. */
    total: number;
}

/**
 * Builds the licenses of one dealer by placing seeded players under the dealer's own hosts.
 *
 * @param fleet - Dealer, hosts and license count.
 * @returns The dealer's license rows. License ids are shared with `/api/licenses`.
 */
export function buildDealerLicenses(fleet: MockDealerFleet): ApiDealerLicense[] {
    const { owner, hosts, total } = fleet;
    const slots: ApiHostLocation[] = hosts.flatMap((host) =>
        Array.from({ length: host.totalLicenses ?? 0 }, () => host),
    );

    return DEVICES_MOCK_LICENSES.slice(0, total).map((license: ApiLicense, index) => {
        const host: ApiHostLocation | undefined = slots[index];
        const paired = !!license.deviceInfo?.macAddress;
        const online = !!host && !!license.deviceStatus?.playerStatus;
        const metric = license.internetMetric;

        return {
            ...license,
            ownerId: owner.userId,
            owner,
            dealer: `${owner.firstName} ${owner.lastName}`,
            hostLocationId: host?.hostLocationId ?? null,
            hostLocation: host ?? null,
            alias: host ? (license.alias ?? `License #${101 + index}`) : '',
            state: !host ? 'unassigned' : online ? 'online' : paired ? 'offline' : 'pending',
            internetMetric: metric
                ? {
                      ...metric,
                      downloadMbps: Number(metric.downloadMbps),
                      uploadMbps: Number(metric.uploadMbps),
                      pingMs: Number(metric.pingMs),
                  }
                : null,
        } as unknown as ApiDealerLicense;
    });
}
