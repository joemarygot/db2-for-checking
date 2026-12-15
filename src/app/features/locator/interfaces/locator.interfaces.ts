/** Core Imports */
import {
    ApiLocatorHost,
    LocatorLicenseState,
} from '@core/services/locator/dealer-locator.interfaces';

/** Connection state of a host pin. */
export type LocatorHostStatus = 'online' | 'pending' | 'offline' | 'inactive';

/** Health count the host list is narrowed to. */
export type LocatorHealthFilter = LocatorLicenseState;

/** Active state of a host, as the Status filter lists it. */
export type LocatorActiveFilter = 'Active' | 'Inactive';

/** A host as the panel list and the map show it. */
export interface LocatorHostRow {
    /** The host record. */
    host: ApiLocatorHost;
    /** Connection state. */
    status: LocatorHostStatus;
    /** City, state and ZIP. */
    cityLine: string;
    /** Street address with the city line. */
    addressLine: string;
    /** `latitude, longitude`. */
    coordinates: string;
}

/** Search and filters of the host list; the map shows the same hosts. */
export interface LocatorHostFilters {
    /** Health count picked in License Status; null shows every host. */
    health: LocatorHealthFilter | null;
    /** Text matched against the host name and license labels. */
    search: string;
    /** Categories picked in the Filter dropdown. */
    categories: string[];
    /** Active states picked in the Filter dropdown. */
    statuses: LocatorActiveFilter[];
    /** License states picked in the Filter dropdown. */
    licenseStates: LocatorLicenseState[];
}

/** Screen position inside the map, in pixels. */
export interface LocatorPoint {
    /** Distance from the left. */
    x: number;
    /** Distance from the top. */
    y: number;
}

/** A dealer named in the territory panel. */
export interface LocatorPanelDealer {
    /** Dealer name. */
    name: string;
    /** Dealer colour. */
    color: string;
}

/** Action of the territory menu. */
export type LocatorMenuAction =
    'rename' | 'edit' | 'assign' | 'unassign' | 'delete' | 'merge' | 'unassign-many';

/** One entry of the territory menu. */
export interface LocatorMenuItem {
    /** Action run on click. */
    action: LocatorMenuAction;
    /** Label. */
    label: string;
    /** Sprite icon id. */
    icon: string;
    /** Whether the entry is destructive. */
    isDanger: boolean;
}

/** One chip group of the dealer filters. */
export interface LocatorDealerFilterGroup {
    /** Filter key. */
    key: LocatorDealerFilterKey;
    /** Group title. */
    title: string;
    /** Choices as `[value, label]`. */
    options: [string, string][];
}

/** Keys of the dealer filters. */
export type LocatorDealerFilterKey = 'risk' | 'age' | 'unassigned' | 'hosts' | 'licenses' | 'type';

/** One row of the search dropdown: a dealer in Locator mode, a territory in Territory mode. */
export interface LocatorPickerOption {
    /** Dealer or territory id. */
    id: string;
    /** Name shown. */
    name: string;
    /** Whether the row is ticked. */
    isOn: boolean;
}
