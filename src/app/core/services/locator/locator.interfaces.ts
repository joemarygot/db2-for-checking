/** Local Imports */
import { ApiLocatorTerritory } from './dealer-locator.interfaces';

/** Delivery risk of a dealer. */
export type LocatorDealerRisk = 'on-track' | 'at-risk' | 'high-risk';

/** Proposed. A dealer as `GET /api/locator/dealers` returns it. */
export interface ApiLocatorDealer {
    /** Dealer id. */
    dealerId: string;
    /** Dealer name. */
    name: string;
    /** Two-letter initials for the avatar. */
    initials: string;
    /** Proposed. Address of the dealer's picture; null shows the initials. */
    logoUrl: string | null;
    /** Colour of the dealer's avatar and territory dot. */
    color: string;
    /** Whether the dealer is active. */
    isActive: boolean;
    /** Number of hosts. */
    hostCount: number;
    /** Number of licenses. */
    licenseCount: number;
    /** Licenses playing. */
    onlineCount: number;
    /** Licenses pending. */
    pendingCount: number;
    /** Licenses offline. */
    offlineCount: number;
    /** Delivery risk. */
    risk: LocatorDealerRisk;
    /** Months since the dealer joined. */
    ageMonths: number;
    /** Share of licenses not assigned to a host, 0 to 100. */
    unassignedPercent: number;
}

/** Proposed. A territory with its dealers, as `GET /api/locator/territories` returns it. */
export interface ApiLocatorAdminTerritory extends ApiLocatorTerritory {
    /** Ids of the dealers that own the territory; empty when unassigned. */
    dealerIds: string[];
    /** Colour picked when merging; null uses the colour of the kind. */
    color: string | null;
}

/** Proposed. Body of `POST /api/locator/territories`. */
export interface CreateLocatorTerritoryDto {
    /** Territory name. */
    name: string;
    /** Dealer that owns it; null leaves it unassigned. */
    dealerId: string | null;
    /** Outline as `[latitude, longitude]` points. */
    ring: [number, number][];
}

/** Proposed. Body of `PATCH /api/locator/territories/:id`. Only sent fields change. */
export interface UpdateLocatorTerritoryDto {
    /** New name. */
    name?: string;
    /** New outline as `[latitude, longitude]` points. */
    ring?: [number, number][];
    /** New owner; null unassigns the territory. */
    dealerId?: string | null;
}

/** Proposed. Body of `POST /api/locator/territories/merge`. */
export interface MergeLocatorTerritoriesDto {
    /** Territories to merge; at least two. */
    territoryIds: string[];
    /** Name of the merged territory. */
    name: string;
    /** Colour of the merged territory. */
    color: string;
}

/** Proposed. Body of `POST /api/locator/territories/unassign`. */
export interface UnassignLocatorTerritoriesDto {
    /** Territories to unassign. */
    territoryIds: string[];
}
