import { DeviceControlEventName } from '@core';
import { SVG_ICONS } from '@shared/constants';
import { LicenseAction, LicenseActionItem } from '../interfaces';

/**
 * Items displayed in the single-license "Take Actions" popover, in render order.
 */
export const LICENSE_ACTION_ITEMS: LicenseActionItem[] = [
    { label: 'Check Status', action: 'check-status', icon: SVG_ICONS.infoCircle },
    { label: 'Sync Content', action: 'sync-content', icon: SVG_ICONS.cloudUpload },
    { label: 'Reboot Pi (Device)', action: 'reboot-pi', icon: SVG_ICONS.arrowRotate },
    { label: 'Unlink Device', action: 'unlink-license', icon: SVG_ICONS.close },
];

/**
 * Confirmation modal titles, keyed by pending action.
 *
 * @remarks
 * Typed as a full `Record`, so adding a {@link LicenseAction} fails to compile until every
 * map here has an entry for it — the `switch` these replaced fell through to an empty string.
 */
export const LICENSE_ACTION_MODAL_TITLES: Record<LicenseAction, string> = {
    'check-status': 'Check Status',
    'sync-content': 'Sync Content',
    'reboot-pi': 'Reboot Pi',
    'unlink-license': 'Unlink Device',
};

/**
 * Confirmation modal bodies, keyed by pending action.
 */
export const LICENSE_ACTION_MODAL_MESSAGES: Record<LicenseAction, string> = {
    'check-status':
        'Are you sure you want to check the status of the devices linked to this license?',
    'sync-content': 'Are you sure you want to sync content to the devices linked to this license?',
    'reboot-pi': 'Are you sure you want to reboot the Pi linked to this license?',
    'unlink-license':
        'Are you sure you want to unlink the device from this license? The device will stop pulling content until it is linked again.',
};

/**
 * Success modal titles, keyed by completed action.
 */
export const LICENSE_ACTION_SUCCESS_TITLES: Record<LicenseAction, string> = {
    'check-status': 'Status Updated',
    'sync-content': 'Sync Content Initiated',
    'reboot-pi': 'Pi Reboot Initiated',
    'unlink-license': 'Device Unlinked',
};

/**
 * Success modal bodies, keyed by completed action.
 */
export const LICENSE_ACTION_SUCCESS_MESSAGES: Record<LicenseAction, string> = {
    'check-status':
        'Device status retrieved successfully. Pi and Player status are now up to date.',
    'sync-content': 'The sync content command has been sent to the devices.',
    'reboot-pi': 'The Pi reboot command has been sent.',
    'unlink-license': 'The device has been unlinked from this license.',
};

/**
 * Maps a "Take Actions" command to the `eventKey` `POST /api/device-control` expects
 * (NTV-493 — see `LicensesService.sendDeviceControlCommand`).
 *
 * @remarks
 * Deliberately a partial map: per the backend team, only Reboot Pi (`reboot` — reboots the Pi
 * device itself, not just the player software) is a functional fire-and-forget command so far.
 * Check Status isn't listed because it runs its own `gatherTelemetry` -> WS `done` ->
 * `getTelemetry` chain (see `LicensesService.triggerGatherTelemetry`/`getTelemetry`).
 * `sync-content` and `reboot-player` have no backend event yet, so they're left out rather than
 * guessed at. `onConfirmAction` falls back to the old no-op behavior for any action missing
 * here.
 */
export const DEVICE_CONTROL_EVENT_MAP: Partial<Record<LicenseAction, DeviceControlEventName>> = {
    'reboot-pi': 'reboot',
    'unlink-license': 'unlinkLicense',
};

/**
 * Result modal messages for Check Status outcomes other than a plain success.
 */
export const CHECK_STATUS_RESULT_MESSAGES = {
    /** PulseCore answered but had no reading for the device */
    noReading: 'No status was reported for this device, so nothing was updated.',
    /** 404 — the license has no device registered */
    notRegistered:
        'No device is registered to this license yet, so its status could not be checked.',
    /** 400 — the device isn't an AirWave player */
    unsupported: "This license's device doesn't support status checks.",
    /** Any other failure */
    failed: 'Failed to retrieve device status. Please try again.',
    /** PulseCore is still in its cooldown, so no new check ran and the last saved reading is shown */
    cooledDown:
        'A status check ran recently and the device is still in its cooldown, so no new check ran. The last saved reading is shown.',
} as const;

/**
 * Inline messages shown under the Run Speedtest button when a run does not end in a fresh reading.
 */
export const SPEEDTEST_RESULT_MESSAGES = {
    /** PulseCore's 5-minute cooldown applied, so the last saved reading is shown */
    cooledDown: 'A speedtest ran recently, showing the last result.',
    /** The device did not report back in time, or reported a failure */
    noReading: 'The speedtest did not finish. Please try again.',
    /** 404 — the license has no device registered */
    notRegistered: 'No device is registered to this license yet, so no speedtest can run.',
    /** 400 — the device isn't an AirWave player */
    unsupported: "This license's device doesn't support speedtests.",
    /** 403 — the user may not dispatch device actions */
    forbidden: "You don't have permission to run a speedtest.",
    /** Any other failure */
    failed: 'Failed to run the speedtest. Please try again.',
} as const;
