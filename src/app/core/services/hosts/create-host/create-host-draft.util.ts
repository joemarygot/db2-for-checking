/** Third Party Imports */
import { v4 as uuidv4 } from 'uuid';

/** Local Imports */
import { BusinessDayHours, HostDetails, SearchHostPlace } from './create-host.interfaces';

/** Legacy per-period hour data (`{ hour, minute, second }`). */
interface HourData {
    hour: number;
    minute: number;
    second: number;
}

/** Legacy store-hours period shape. */
interface StoreHourPeriod {
    id: string;
    day_id: number;
    open: string;
    close: string;
    openingHourData: HourData;
    closingHourData: HourData;
}

/** Legacy per-day store-hours shape. */
interface StoreHour {
    id: number;
    label: string;
    day: string;
    periods: StoreHourPeriod[];
    status: boolean;
}

/** The `createHost` step content (host details + optional search block). */
export interface CreateHostContent {
    hostDetails: Record<string, unknown>;
    searchHostPlace?: SearchHostPlace;
}

/** The full draft payload sent to / logged for the Form Drafts API. */
export interface FormDraft {
    formDraftTypeId: number;
    formDraftContentRaw: {
        createHost: CreateHostContent;
        reviewInformation: {
            isTerritoryConfirmationChecked: { isChecked: boolean; confirmationDate: string };
        };
        setInstallationDate: unknown[];
        createScreen: {
            screenZonePlaylists: unknown[];
            contentsToCreate: unknown[];
            playlistsToCreate: unknown[];
        };
        metadata: { title: string; description: string };
        createdAt: string;
        dateUpdated: string;
    };
    timeZone: string;
}

/**
 * Splits a 24-hour `HH:mm` string into a 12-hour display string and `{hour,minute,second}`.
 *
 * @param value - A 24-hour `HH:mm` string (e.g. `'22:00'`).
 * @returns The 12-hour display (`'10:00 PM'`) and the raw hour data.
 */
function splitTime(value: string): { display: string; data: HourData } {
    const [rawHour, rawMinute] = String(value ?? '').split(':');
    const hour = Number(rawHour) || 0;
    const minute = Number(rawMinute) || 0;
    const period = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 === 0 ? 12 : hour % 12;
    return {
        display: `${hour12}:${String(minute).padStart(2, '0')} ${period}`,
        data: { hour, minute, second: 0 },
    };
}

/**
 * Builds a legacy store-hours period from a 24-hour open/close pair.
 *
 * @param open - 24-hour `HH:mm` opening time.
 * @param close - 24-hour `HH:mm` closing time.
 * @param dayId - The owning day index.
 * @returns The legacy period entry.
 */
function toPeriod(open: string, close: string, dayId: number): StoreHourPeriod {
    const opening = splitTime(open);
    const closing = splitTime(close);
    return {
        id: uuidv4(),
        day_id: dayId,
        open: opening.display,
        close: closing.display,
        openingHourData: opening.data,
        closingHourData: closing.data,
    };
}

/**
 * Maps the editor's seven-day {@link BusinessDayHours} into the legacy `storeHours` shape.
 *
 * @param days - The business-hours configuration.
 * @returns The legacy store-hours array.
 */
function toStoreHours(days: BusinessDayHours[]): StoreHour[] {
    return days.map((day, index) => ({
        id: index,
        label: day.abbr,
        day: day.day,
        periods: day.is24Hours
            ? [toPeriod('00:00', '23:59', index)]
            : day.periods.map((period) => toPeriod(period.open, period.close, index)),
        status: day.enabled,
    }));
}

/**
 * Builds the `createHost` step content from the live host-details draft.
 *
 * @remarks
 * The search-derived keys (`logo`, `isCityValidated`, `selectedLocation` and the
 * `searchHostPlace` block) are only included once a Places search has been made —
 * when {@link search} is `null`, none of those keys appear.
 *
 * @param details - The current host-details draft.
 * @param search - The selected place, or `null` if no search was performed.
 * @param logo - The place logo URL (search-derived).
 * @returns The mapped `createHost` content.
 */
function buildCreateHost(
    details: HostDetails,
    search: SearchHostPlace | null,
    logo: string,
): CreateHostContent {
    const hostDetails: Record<string, unknown> = {
        businessName: details.businessName,
        generalCategory: details.generalCategory,
        category: details.category,
        latitude: details.latitude,
        longitude: details.longitude,
        address: details.address,
        city: details.city,
        cityFullName: details.cityFullName,
        state: details.state,
        region: details.region,
        postalCode: details.postalCode,
        timezone: details.timezone,
        storeHours: toStoreHours(details.businessHours),
        dealerId: details.dealerId,
        contactPerson: details.contactPerson,
        contactNumber: details.contactNumber,
    };

    if (!search) {
        return { hostDetails };
    }

    return {
        hostDetails: {
            ...hostDetails,
            logo,
            isCityValidated: true,
            selectedLocation: '',
        },
        searchHostPlace: search,
    };
}

/**
 * Builds the full Form-Drafts payload from the live draft.
 *
 * @remarks
 * Each wizard step is its own keyed object under `formDraftContentRaw`. Only
 * `createHost` is populated today; the other steps emit their empty default shapes
 * until their phases land.
 *
 * @param details - The current host-details draft.
 * @param search - The selected place, or `null` if no search was performed.
 * @param logo - The place logo URL (search-derived).
 * @param createdAt - The draft creation timestamp (ISO).
 * @returns The full draft envelope.
 */
export function buildFormDraft(
    details: HostDetails,
    search: SearchHostPlace | null,
    logo: string,
    createdAt: string,
): FormDraft {
    return {
        formDraftTypeId: 1,
        formDraftContentRaw: {
            createHost: buildCreateHost(details, search, logo),
            reviewInformation: {
                isTerritoryConfirmationChecked: { isChecked: false, confirmationDate: '' },
            },
            setInstallationDate: [],
            createScreen: {
                screenZonePlaylists: [],
                contentsToCreate: [],
                playlistsToCreate: [],
            },
            metadata: { title: 'Untitled Installation', description: 'Installation in progress' },
            createdAt,
            dateUpdated: new Date().toISOString(),
        },
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
}
