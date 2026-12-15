import { BusinessHourDay } from '@core';

interface AnyDeskField {
    label: 'ID' | 'PW';
    value: string | null | undefined;
}

/**
 * A license tag together with the pair of colours its chip renders with.
 *
 * @remarks The API sends one hex per tag; it paints the label directly and, at 12% opacity, the
 * fill behind it — so the chip needs no palette entry of its own. Both are resolved in the
 * license mapper rather than the template, which only binds them. Mirrors
 * `SingleDealerLicenseTag` on the single-dealer Licenses tab, which draws the same chip.
 */
export interface UILicenseTag {
    label: string;
    /** The tag's own hex colour, or the neutral fallback when it carries none. */
    color: string;
    /** `color` at 12% opacity, as `rgba()`. */
    background: string;
}

export interface UILicense {
    id: string;
    screenshot: string | undefined;
    displayStatus: string | undefined;
    licenseKey: string;
    licenseKeyStatus?: string | undefined;
    dealer: string | undefined;
    ownerId?: string;
    host: string | undefined;
    businessHours?: BusinessHourDay[];
    hostAddress?: string;
    hostTimezoneId?: number;
    /** Device MAC address reported by the player, from `ApiLicense.deviceInfo.macAddress`. */
    macAddress?: string | undefined;
    anydesk: AnyDeskField[];
    tags?: UILicenseTag[];
    alias: string | undefined;
    installationDate: string | Date | undefined;
    createdDate?: string | Date | undefined;
    screen?: string;
    screenId?: string;
    screenTypeId?: string;
    internetType?: string;
    internetSpeed?: string;
    lastStartup?: string;
    lastDisconnected?: string;
    installRequestDate?: string;
    installDateRaw?: string | null;
    installRequestDateRaw?: string | null;
}
