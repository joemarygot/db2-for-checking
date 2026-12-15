/** Core Imports */
import { ApiAdvertiser } from '@core/services/advertisers/advertisers.interface';

/** Local Imports */
import { SingleDealerAdvertiserRow } from './dealer-advertisers-tab.interfaces';

/**
 * Maps an advertiser record to a table row.
 *
 * @param advertiser - Advertiser record.
 * @returns The row, with `'—'` for missing values.
 */
export function mapDealerAdvertiserToRow(advertiser: ApiAdvertiser): SingleDealerAdvertiserRow {
    const created = advertiser.createdAt ? new Date(advertiser.createdAt) : null;

    return {
        id: advertiser.advertiserId,
        advertiserName: advertiser.businessName,
        isActive: advertiser.isActive ?? true,
        totalAssets: advertiser.contentCount ?? 0,
        address: advertiser.address || '—',
        city: advertiser.city || '—',
        state: advertiser.state || '—',
        dateCreated: created
            ? created.toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
              })
            : '—',
        postalCode: advertiser.zip || '—',
        category: advertiser.category || '—',
    };
}
