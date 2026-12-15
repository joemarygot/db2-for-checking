/** Playback state of one license on the Locator. */
export type LocatorLicenseState = 'playing' | 'pending' | 'offline' | 'not-installed';

/** One territory, several merged into one, or one with no dealer. */
export type LocatorTerritoryKind = 'individual' | 'merged' | 'unassigned';

/** Proposed. A territory of the signed-in dealer, as `GET /api/locator/my-territories` returns it. */
export interface ApiLocatorTerritory {
    /** Territory id. */
    territoryId: string;
    /** Territory name. */
    name: string;
    /** One territory, several merged into one, or one with no dealer. */
    kind: LocatorTerritoryKind;
    /** State name. */
    state: string;
    /** Area in square kilometres. */
    areaSquareKm: number;
    /** Centre latitude. */
    latitude: number;
    /** Centre longitude. */
    longitude: number;
    /** ISO creation date. */
    createdAt: string;
    /** ISO time the player check-ins were read. */
    healthCheckedAt: string;
    /** Outline rings as `[latitude, longitude]` points. */
    rings: [number, number][][];
    /** Hosts inside the territory. */
    hosts: ApiLocatorHost[];
}

/** Proposed. A host inside a territory. */
export interface ApiLocatorHost {
    /** Unique key of the pin. */
    hostKey: string;
    /** Host location id that opens the host page; null for hosts without a page. */
    hostLocationId: string | null;
    /** Host name. */
    name: string;
    /** Category. */
    category: string;
    /** Whether the host is active. */
    isActive: boolean;
    /** Street address. */
    address: string;
    /** City. */
    city: string;
    /** State code. */
    state: string;
    /** ZIP code. */
    zip: string;
    /** Latitude. */
    latitude: number;
    /** Longitude. */
    longitude: number;
    /** Photo address; null when there is none. */
    photoUrl: string | null;
    /** Opening hours, Monday first. */
    businessHours: ApiLocatorHours[];
    /** Licenses assigned to the host. */
    licenses: ApiLocatorLicense[];
}

/** Proposed. Opening hours of one day. */
export interface ApiLocatorHours {
    /** Day name. */
    day: string;
    /** Hours, e.g. `10:00 AM - 08:00 PM`, or `Closed`. */
    hours: string;
}

/** Proposed. One license of a host. */
export interface ApiLocatorLicense {
    /** License id. */
    licenseId: string;
    /** License label. */
    alias: string;
    /** Playback state. */
    state: LocatorLicenseState;
}
