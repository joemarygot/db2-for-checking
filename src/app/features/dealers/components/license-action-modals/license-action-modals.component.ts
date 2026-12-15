/** Angular Imports */
import { Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/** Third Party Imports */
import { catchError, map, Observable, of } from 'rxjs';

/** Core Imports */
import { DeviceControlEventName, DeviceControlService } from '@core';

/** Shared Imports */
import { ConfirmationModalComponent, SavingModalComponent } from '@shared/components';
import { withMinimumDuration } from '@shared/utils';

/** Local Imports */
import {
    DEALER_LICENSE_ACTION_COPY,
    DEALER_LICENSE_ACTION_EVENT_KEYS,
    DEALER_LICENSE_ACTION_FAILURE,
    DEALER_LICENSE_ACTION_MIN_PROGRESS_MS,
    DEALER_LICENSE_ACTION_SUCCESS_MESSAGE,
} from '../../constants/single-dealer-license-actions.constants';
import {
    DealerLicenseActionCopy,
    DealerLicenseActionRequest,
    DealerLicenseActionStage,
} from '../../interfaces/dealer-license-action.interfaces';

/**
 * Modal flow of a license action from the single dealer Licenses tab: confirmation, then a
 * button-less in-progress modal while the command is sent, then a success or failure result.
 *
 * @remarks The parent mounts it with a {@link DealerLicenseActionRequest} and unmounts it when
 * {@link closed} fires, so one instance runs one action and always starts at the confirmation. The command goes out through
 * `POST /api/device-control` and, like the single license page's Reboot Pi (Device), succeeds once
 * the API confirms it was dispatched to the device.
 */
@Component({
    selector: 'app-license-action-modals',
    imports: [ConfirmationModalComponent, SavingModalComponent],
    templateUrl: './license-action-modals.component.html',
})
export class LicenseActionModalsComponent {
    /** Injected device-control service that sends the command to the device. */
    private deviceControlService = inject(DeviceControlService);

    /** Injected DestroyRef for automated cleanup of RxJS subscriptions. */
    private destroyRef = inject(DestroyRef);

    /** The action to confirm and run. */
    public request = input.required<DealerLicenseActionRequest>();

    /** Emits once the flow is over: cancelled, or its result modal was closed. */
    public closed = output<void>();

    /** Where the flow is: confirming, running, or showing the result. */
    public stage = signal<DealerLicenseActionStage>('confirm');

    /** Failure message of the result modal, or null when the action succeeded. */
    public failureMessage = signal<string | null>(null);

    /** Copy of the requested action. */
    public copy = computed<DealerLicenseActionCopy>(
        () => DEALER_LICENSE_ACTION_COPY[this.request().action],
    );

    /** Title of the result modal. */
    public resultTitle = computed<string>(() =>
        this.failureMessage() ? DEALER_LICENSE_ACTION_FAILURE.title : this.copy().successTitle,
    );

    /** Body of the result modal. */
    public resultMessage = computed<string>(
        () => this.failureMessage() ?? DEALER_LICENSE_ACTION_SUCCESS_MESSAGE,
    );

    /** Closes the flow without acting. */
    public onCancel(): void {
        this.closed.emit();
    }

    /** Sends the confirmed action to the device and shows the in-progress modal until it is sent. */
    public onConfirm(): void {
        const { action, licenseId } = this.request();

        this.stage.set('progress');
        this.runAction(DEALER_LICENSE_ACTION_EVENT_KEYS[action], licenseId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((failure) => this.finish(failure));
    }

    /** Closes the result modal and the flow. */
    public onResultClose(): void {
        this.closed.emit();
    }

    /**
     * Sends the command to the license's device.
     *
     * @param eventKey - Event to send.
     * @param licenseId - License the event is sent to.
     * @returns Observable emitting once: null when the command was dispatched, or the failure
     * message to show when the API skipped the license or the request failed.
     */
    private runAction(
        eventKey: DeviceControlEventName,
        licenseId: string,
    ): Observable<string | null> {
        return this.deviceControlService.trigger(eventKey, [licenseId]).pipe(
            withMinimumDuration(DEALER_LICENSE_ACTION_MIN_PROGRESS_MS),
            map((receipt) => (receipt.ack ? null : DEALER_LICENSE_ACTION_FAILURE.notDispatched)),
            catchError(() => of(DEALER_LICENSE_ACTION_FAILURE.failed)),
        );
    }

    /**
     * Moves the flow to the result modal.
     *
     * @param failure - Failure message, or null when the action succeeded.
     */
    private finish(failure: string | null): void {
        this.failureMessage.set(failure);
        this.stage.set('result');
    }
}
