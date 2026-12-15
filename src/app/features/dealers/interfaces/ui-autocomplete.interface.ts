import { ApiAdvertiser } from '@core/services/advertisers/advertisers.interface';
import { ApiDealer } from '@core/services/dealer/dealer.interface';
import { ApiHostLocation } from '@core/services/hosts/hosts.interfaces';

export type UiDealersAutocomplete = ApiDealer & {
    label: string;
    value: string;
    /** The dealer's `user.userId`, sent as `dealerId` by the media library user filter */
    userId?: string;
};

/**
 * Host option backing the dealer selection autocomplete.
 *
 * @remarks
 * `value` carries the `hostLocationId`, which is what `contentAssignments.hostLocationId`
 * expects on upload.
 */
export type UiHostsAutocomplete = ApiHostLocation & {
    label: string;
    value: string;
};

/**
 * Advertiser option backing the dealer selection autocomplete.
 *
 * @remarks
 * `value` carries the `advertiserId`, which is what `contentAssignments.advertiserId`
 * expects on upload.
 */
export type UiAdvertisersAutocomplete = ApiAdvertiser & {
    label: string;
    value: string;
};
