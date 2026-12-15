/** Core Imports */
import { DeviceControlEventName } from '@core';

/** Local Imports */
import {
    DealerLicenseAction,
    DealerLicenseActionCopy,
} from '../interfaces/dealer-license-action.interfaces';

/** Three-dot menu item name → the action it runs. Names not listed run no license action. */
export const DEALER_LICENSE_ACTION_BY_NAME: Partial<Record<string, DealerLicenseAction>> = {
    Screenshot: 'screenshot',
    'Reboot Pi': 'reboot-pi',
    'Reboot Player': 'reboot-player',
};

/**
 * Action → the `eventKey` `POST /api/device-control` expects.
 *
 * @remarks Reboot Player and Reboot Pi both send `reboot`, the same command the single license
 * page's Reboot Pi (Device) sends: the backend has no player-only reboot, and `reboot` restarts the
 * device the player runs on. Screenshot is PulseCore's `captureScreenshot`. A full `Record`, so a
 * new action fails to compile until it is given an event key.
 */
export const DEALER_LICENSE_ACTION_EVENT_KEYS: Record<DealerLicenseAction, DeviceControlEventName> =
    {
        screenshot: 'captureScreenshot',
        'reboot-pi': 'reboot',
        'reboot-player': 'reboot',
    };

/** Confirmation, in-progress and success copy per action (NTV-566 UAC 2–5). */
export const DEALER_LICENSE_ACTION_COPY: Record<DealerLicenseAction, DealerLicenseActionCopy> = {
    screenshot: {
        confirmTitle: 'Take Screenshot',
        confirmMessage: 'Are you sure you want to take a screenshot of this license?',
        progressText: 'Screenshot in progress, Please wait...',
        progressIcon: 'screenshot',
        successTitle: 'Screenshot Successful',
    },
    'reboot-pi': {
        confirmTitle: 'Reboot Pi',
        confirmMessage: 'Are you sure you want to reboot the Pi linked to this license?',
        progressText: 'Rebooting Pi, Please wait...',
        progressIcon: 'power',
        successTitle: 'Reboot Pi Successful',
    },
    'reboot-player': {
        confirmTitle: 'Reboot Player',
        confirmMessage: 'Are you sure you want to reboot the player linked to this license?',
        progressText: 'Rebooting Player, Please wait...',
        progressIcon: 'power',
        successTitle: 'Reboot Player Successful',
    },
};

/**
 * Shortest time the in-progress modal stays up, in milliseconds.
 *
 * @remarks The API answers almost at once, so without a floor the "Rebooting Player, Please
 * wait..." modal would flash and vanish before the success modal. Matches the 2-second floor the
 * dealer page gives its saving modal.
 */
export const DEALER_LICENSE_ACTION_MIN_PROGRESS_MS: number = 2000;

/** Body of the success modal, shared by every action. */
export const DEALER_LICENSE_ACTION_SUCCESS_MESSAGE: string = 'Click OK to continue';

/** Failure copy of the result modal, shared by every action. */
export const DEALER_LICENSE_ACTION_FAILURE = {
    /** Title of the failure modal */
    title: 'Action Failed',
    /** The request failed */
    failed: 'The action could not be completed. Please try again.',
    /** The API refused to send it, for example no device is registered to the license */
    notDispatched: 'The action could not be sent. The license may have no device registered.',
} as const;
