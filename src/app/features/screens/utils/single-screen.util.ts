/** Core Imports */
import { ApiDeviceTelemetry, ApiLicense } from '@core';

/** Feature Imports */
import { ONLINE_TELEMETRY_VALUES } from '@features/licenses/constants';

/** Shared Imports */
import { capitalizeFirst, hexToRgba } from '@shared/utils';

/** Local Imports */
import {
    SINGLE_SCREEN_ACTIVE_LICENSE_STATUS,
    SINGLE_SCREEN_HEALTHY_SPEED_COLOR,
    SINGLE_SCREEN_INACTIVE_LICENSE_STATUS,
    SINGLE_SCREEN_LICENSE_STATUS_COLORS,
    SINGLE_SCREEN_LOW_SPEED_COLOR,
    SINGLE_SCREEN_LOW_SPEED_MBPS,
    SINGLE_SCREEN_SPEED_BG_OPACITY,
    SINGLE_SCREEN_UNASSIGNED_LICENSE_STATUS,
} from '../constants/single-screen.constants';
import {
    SingleScreenLicenseRow,
    SingleScreenSpeedCell,
} from '../interfaces/single-screen.interface';

/**
 * Maps a download reading to the Internet Speed badge: green at or above
 * {@link SINGLE_SCREEN_LOW_SPEED_MBPS}, red below it, uncoloured when nothing was measured.
 *
 * @param mbps - Megabits per second from the license's `internetMetric`.
 * @returns The badge's label and colours.
 */
export function toSpeedCell(mbps: number | string | null | undefined): SingleScreenSpeedCell {
    const value = mbps == null || mbps === '' ? NaN : Number(mbps);
    if (!Number.isFinite(value)) return { label: '—', color: null, background: null };

    const color =
        value < SINGLE_SCREEN_LOW_SPEED_MBPS
            ? SINGLE_SCREEN_LOW_SPEED_COLOR
            : SINGLE_SCREEN_HEALTHY_SPEED_COLOR;
    return {
        label: `${value.toFixed(2)} Mbps`,
        color,
        background: hexToRgba(color, SINGLE_SCREEN_SPEED_BG_OPACITY),
    };
}

/**
 * Maps an API license to a License List row.
 *
 * @param license - The raw license.
 * @param status - The license's status (`Active`, `Inactive`, `Pending` or `Unassigned`), which
 * colours the dot beside its key.
 * @returns The table row.
 */
export function toSingleScreenLicenseRow(
    license: ApiLicense,
    status: string | undefined,
): SingleScreenLicenseRow {
    const rowStatus =
        status && SINGLE_SCREEN_LICENSE_STATUS_COLORS[status]
            ? status
            : SINGLE_SCREEN_UNASSIGNED_LICENSE_STATUS;
    return {
        id: license.licenseId ?? '',
        licenseKey: license.licenseKey ?? '—',
        status: rowStatus,
        statusColor: toStatusColor(rowStatus),
        alias: license.alias || '—',
        internetType: license.internetMetric?.internetType || '—',
        internetSpeed: toSpeedCell(license.internetMetric?.downloadMbps),
        isActivated: !!license.isActivated,
    };
}

/**
 * Whether a telemetry status reading means online.
 *
 * @param value - The raw reading, e.g. `'Online'` or `'running'`.
 * @returns True for any of the values the single license page reads as online.
 */
function isOnlineReading(value: string | undefined): boolean {
    return ONLINE_TELEMETRY_VALUES.has((value ?? '').trim().toLowerCase());
}

/**
 * Colour of a license's status dot.
 *
 * @param status - The license's status.
 * @returns The status colour, or the Unassigned grey for an unknown status.
 */
function toStatusColor(status: string): string {
    return (
        SINGLE_SCREEN_LICENSE_STATUS_COLORS[status] ??
        SINGLE_SCREEN_LICENSE_STATUS_COLORS[SINGLE_SCREEN_UNASSIGNED_LICENSE_STATUS] ??
        ''
    );
}

/**
 * Reads a license's status from its device's live telemetry.
 *
 * @param currentStatus - The status the row already shows.
 * @param telemetry - The device's latest `getTelemetry` reading.
 * @returns Unassigned unchanged; otherwise Active when both the Pi and the player are online, and
 * Inactive when either is not.
 */
function toLiveStatus(currentStatus: string, telemetry: ApiDeviceTelemetry): string {
    if (currentStatus === SINGLE_SCREEN_UNASSIGNED_LICENSE_STATUS) return currentStatus;

    const isPlaying =
        isOnlineReading(telemetry.piStatus) && isOnlineReading(telemetry.playerStatus?.value);
    return isPlaying ? SINGLE_SCREEN_ACTIVE_LICENSE_STATUS : SINGLE_SCREEN_INACTIVE_LICENSE_STATUS;
}

/**
 * Overlays a device's live telemetry onto a License List row's status dot, Internet Type and
 * Internet Speed.
 *
 * @remarks The dot follows `LicensesService.mapToUI`: Active only when both the Pi and the player
 * are online, Inactive otherwise. An Unassigned license keeps its status, since that one is about
 * the assignment rather than the device.
 *
 * @param row - The row built from the license's stored data.
 * @param telemetry - The device's latest `getTelemetry` reading.
 * @returns The row with each reading the telemetry carries; the stored value is kept otherwise.
 */
export function applyTelemetryToRow(
    row: SingleScreenLicenseRow,
    telemetry: ApiDeviceTelemetry,
): SingleScreenLicenseRow {
    const internetType = telemetry.connectionType?.value?.trim();
    const downloadMbps = telemetry.speedtest?.downloadMbps;
    const status = toLiveStatus(row.status, telemetry);

    return {
        ...row,
        status,
        statusColor: toStatusColor(status),
        internetType: internetType ? capitalizeFirst(internetType) : row.internetType,
        internetSpeed:
            typeof downloadMbps === 'number' ? toSpeedCell(downloadMbps) : row.internetSpeed,
    };
}

/**
 * Reads the notes the Single Screen page keeps in a screen's metadata.
 *
 * @param metadata - The screen's metadata.
 * @returns The notes, or an empty string when there are none.
 */
export function readScreenNotes(metadata: Record<string, unknown> | null | undefined): string {
    const notes = metadata?.['notes'];
    return typeof notes === 'string' ? notes : '';
}
