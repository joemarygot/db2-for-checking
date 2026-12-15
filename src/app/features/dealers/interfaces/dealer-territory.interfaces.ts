/** A license listed under a host in the Territory tab. */
export interface UiTerritoryLicense {
    /** License id */
    id: string;
    /** License name, e.g. "License # 10" */
    name: string;
    /** Whether the license is online, drives the dot colour */
    isOnline: boolean;
}

/** A host of the dealer, as listed in the Territory tab's Host section. */
export interface UiTerritoryHost {
    /** Host id */
    id: string;
    /** Host name */
    name: string;
    /** Whether the host is active, drives the pin colour and status badge */
    isActive: boolean;
    /** Full address of the host */
    address: string;
    /** Business category, e.g. "Tourist Attraction" */
    category: string;
    /** Weekly hours as returned by the API (object or JSON string) */
    businessHours: unknown;
    /** Number of licenses assigned to the host */
    licenseCount: number;
    /** Latitude of the host, or null when unknown */
    latitude: number | null;
    /** Longitude of the host, or null when unknown */
    longitude: number | null;
}

/** The dealer's territory. */
export interface UiDealerTerritory {
    /** Territory name */
    territoryName: string;
    /** State the territory sits in */
    state: string;
    /** Longitude of the shape's center, or null when no shape was saved */
    longitude: number | null;
    /** Latitude of the shape's center, or null when no shape was saved */
    latitude: number | null;
    /** Area of the shape in km², or null when no shape was saved */
    totalAreaKm2: number | null;
    /** ISO timestamp the territory was created */
    createdAt: string;
    /** Shape corners as `[latitude, longitude]` pairs; empty when no shape was saved */
    coordinates: number[][];
}

/** One row of the territory's General Information card. */
export interface TerritoryInfoRow {
    /** `data-testid` of the row */
    testId: string;
    /** Label on the left, e.g. "Territory Name" */
    label: string;
    /** Value on the right, or the em-dash placeholder */
    value: string;
}

/** One day of a host's operation hours, ready for rendering. */
export interface TerritoryHoursRow {
    /** Full day name */
    day: string;
    /** Hours as `10:00 AM - 08:00 PM`, `Closed` or `Open 24 hours` */
    hours: string;
}

/** A host as rendered in the Territory tab: the host plus its derived display values. */
export interface TerritoryHostCard {
    /** Host id */
    id: string;
    /** Host name */
    name: string;
    /** Whether the host is active */
    isActive: boolean;
    /** Status badge text */
    status: 'Active' | 'Inactive';
    /** Full address */
    address: string;
    /** Business category, or the em dash placeholder */
    category: string;
    /** License count text, e.g. `2 License(s)` is built from this */
    licenseCount: number;
    /** Operation hours, Monday to Sunday */
    hours: TerritoryHoursRow[];
    /** Coordinates as `lat, lng`, or the em dash placeholder */
    coordinates: string;
}
