/** Core Imports */
import { ApiHostAdvertiser } from '@core/services/hosts/hosts.interfaces';

/** Feature Imports */
import { UiHostAdvertiser } from '../interface/host-advertisers.interface';

/**
 * Maps a host advertiser from the API to a table row.
 *
 * @param advertiser - The advertiser as the API returns it.
 * @returns The row the Advertisers tab renders.
 */
export function mapHostAdvertiserToUi(advertiser: ApiHostAdvertiser): UiHostAdvertiser {
    return {
        id: advertiser.advertiserId,
        advertiserName: advertiser.businessName,
        category: advertiser.category || '—',
        city: advertiser.city || '—',
        state: advertiser.state || '—',
        content: advertiser.contentCount,
        dateCreated: new Date(advertiser.createdAt).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        }),
        status: advertiser.isActive ? 'active' : 'inactive',
    };
}
