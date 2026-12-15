/** One row of the single dealer Advertisers table. */
export interface SingleDealerAdvertiserRow {
    /** Advertiser id. */
    id: string;
    /** Business name. */
    advertiserName: string;
    /** Whether the advertiser is active. */
    isActive: boolean;
    /** Images and videos the advertiser owns. */
    totalAssets: number;
    /** Street address. */
    address: string;
    /** City. */
    city: string;
    /** State code. */
    state: string;
    /** Formatted creation date. */
    dateCreated: string;
    /** ZIP code. */
    postalCode: string;
    /** Business category. */
    category: string;
}
