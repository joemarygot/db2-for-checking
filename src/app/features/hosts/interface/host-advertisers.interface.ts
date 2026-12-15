/** Status of an advertiser row, which drives its leading rail colour. */
export type HostAdvertiserStatus = 'active' | 'inactive';

/** One row of the Advertisers tab on a host. */
export interface UiHostAdvertiser {
    /** Advertiser id. */
    id: string;
    /** Business name of the advertiser. */
    advertiserName: string;
    /** Business category, or an em dash when unknown. */
    category: string;
    /** City, or an em dash when unknown. */
    city: string;
    /** State code, or an em dash when unknown. */
    state: string;
    /** Images and videos the advertiser owns. */
    content: number;
    /** Creation date as `MMM D, YYYY`. */
    dateCreated: string;
    /** Whether the advertiser is active. */
    status: HostAdvertiserStatus;
}
