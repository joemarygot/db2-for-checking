/** Host Status the Hosts tab filters by. */
export type SingleDealerHostStatusFilter = 'all' | 'active' | 'inactive';

/** Mapped UI shape of one row of the single-dealer Hosts table. */
export interface SingleDealerHostRow {
    id: string;
    /** 1-based position in the loaded rows. */
    hostName: string;
    address: string;
    city: string;
    state: string;
    postalCode: string;
    licenseCount: number;
    status: 'Active' | 'Inactive';
}
