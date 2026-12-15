/**
 * Represents the data structure for a host record displayed in the dashboard table.
 * Used for managing host details, location information, and license counts.
 */
export interface UiHostTable {
    /** Unique identifier for the host location. */
    id: string;
    /** The display name of the host business or location. */
    hostName: string;
    /** The full name of the dealer or owner associated with this host. */
    dealerName: string;
    /** Optional unique identifier for the dealer, used for profile redirection. */
    dealerId?: string;
    /** The primary street address of the location. */
    address: string;
    /** The city name. */
    city: string;
    /** The state or province code. */
    state: string;
    /** The postal or ZIP code. */
    postalCode: string;
    /** The human-readable name of the local timezone. */
    timezone: string;
    /** The total number of active licenses currently assigned to this host. */
    totalLicenses: number;
    /** Host status, drives the row's leading accent rail. */
    status: HostTableStatus;
}

/** Host status keys used for the table's row accent. */
export type HostTableStatus = 'active' | 'inactive';

/** * Represents a single ranked entry in the Top Hosts analytics list.
 * Used to display high-performing hosts based on license volume.
 */
export interface TopHostEntry {
    id: string;
    rank: number;
    name: string;
    licenses: number;
}

/** * Structured data used to populate analytics charts (e.g., ApexCharts or Chart.js).
 * Coordinates time-based categories with their corresponding numerical values.
 */
export interface HostChartData {
    categories: string[];
    monthly: number[];
    cumulative: number[];
}
