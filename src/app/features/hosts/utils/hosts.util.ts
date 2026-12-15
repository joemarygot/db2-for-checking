/** Angular Imports */
import { HttpErrorResponse } from '@angular/common/http';

/** Core imports */
import { DeviceControlTriggerResult } from '@core';
import {
    ApiErrorWithMessage,
    HostGraphApexInstance,
    SingleHostActionResultModal,
    SingleHostErrorVariant,
} from '../interface';

/**
 * Whether an HTTP error body carries a readable `message` string.
 *
 * @param value - The `error` payload of an `HttpErrorResponse`.
 * @returns True when `value` is an object with a string `message`.
 */
export function isApiErrorWithMessage(value: unknown): value is ApiErrorWithMessage {
    return (
        typeof value === 'object' &&
        value !== null &&
        'message' in value &&
        typeof value.message === 'string'
    );
}

/**
 * Whether a chart instance exposes the live ApexCharts config (`w.config`) with the axes the
 * hosts analytics graph patches.
 *
 * @param value - The ng-apexcharts chart instance.
 * @returns True when `value.w.config` has `chart`, `xaxis` and a `yaxis` array.
 */
export function isHostGraphApexInstance(value: unknown): value is HostGraphApexInstance {
    if (typeof value !== 'object' || value === null || !('w' in value)) return false;

    const w: unknown = value.w;
    if (typeof w !== 'object' || w === null || !('config' in w)) return false;

    const config: unknown = w.config;
    return (
        typeof config === 'object' &&
        config !== null &&
        'chart' in config &&
        'xaxis' in config &&
        'yaxis' in config &&
        Array.isArray(config.yaxis)
    );
}

/**
 * @public
 * @description Picks the single-host error state for a failed host load: missing or malformed ids show 404, forbidden ones 403, anything else 500.
 * @param error - The error the host request failed with
 * @returns The error state to show
 */
export function toSingleHostErrorVariant(error: unknown): SingleHostErrorVariant {
    const status = error instanceof HttpErrorResponse ? error.status : 0;
    if (status === 400 || status === 404) return '404';
    if (status === 401 || status === 403) return '403';
    return '500';
}

/** Pairs a license count with the singular or plural noun, e.g. `1 license`.
 * @param count - Number of licenses
 * @returns The count and noun
 */
export function toHostLicenseLabel(count: number): string {
    return `${count} ${count === 1 ? 'license' : 'licenses'}`;
}

/** Builds the result modal for a Reboot from the device-control receipt.
 * @param licenseCount - Licenses the reboot targeted
 * @param receipt - Dispatch ack and the licenses skipped
 * @returns An error when nothing was sent, a warning when some were skipped, success otherwise
 */
export function toRebootResultModal(
    licenseCount: number,
    receipt: DeviceControlTriggerResult,
): SingleHostActionResultModal {
    const skippedCount = receipt.skipped.length;
    const sentCount = licenseCount - skippedCount;
    const skippedNote = skippedCount
        ? ` ${toHostLicenseLabel(skippedCount)} skipped without a supported player.`
        : '';

    if (!receipt.ack || sentCount <= 0)
        return {
            type: 'error',
            title: 'Reboot Not Sent',
            message: skippedCount
                ? `${toHostLicenseLabel(skippedCount)} skipped without a supported player, so no reboot was sent.`
                : 'This host has no licenses to reboot.',
        };
    if (skippedCount)
        return {
            type: 'warning',
            title: 'Reboot Partially Sent',
            message: `Reboot sent to ${toHostLicenseLabel(sentCount)}.${skippedNote}`,
        };
    return {
        type: 'success',
        title: 'Reboot Sent',
        message: `Reboot sent to ${toHostLicenseLabel(sentCount)}.`,
    };
}
