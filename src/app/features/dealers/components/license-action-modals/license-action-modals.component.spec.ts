import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Subject } from 'rxjs';
import type { Mock } from 'vitest';

import { DeviceControlTriggerResult } from '@core/services/device-control/device-control.interface';
import { DeviceControlService } from '@core/services/device-control/device-control.service';
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
import { SavingModalComponent } from '@shared/components/modals/saving-modal/saving-modal.component';

import {
    DEALER_LICENSE_ACTION_COPY,
    DEALER_LICENSE_ACTION_FAILURE,
    DEALER_LICENSE_ACTION_MIN_PROGRESS_MS,
} from '../../constants/single-dealer-license-actions.constants';
import {
    DealerLicenseAction,
    DealerLicenseActionRequest,
} from '../../interfaces/dealer-license-action.interfaces';
import { LicenseActionModalsComponent } from './license-action-modals.component';

/** Receipt of a command the API dispatched to the device. */
const DISPATCHED: DeviceControlTriggerResult = {
    ack: { reqId: 'req-1', message: 'ok' },
    skipped: [],
};

describe('LicenseActionModalsComponent', () => {
    let fixture: ComponentFixture<LicenseActionModalsComponent>;
    let component: LicenseActionModalsComponent;
    let response$: Subject<DeviceControlTriggerResult>;
    let trigger: Mock<(eventKey: string, licenseIds: string[]) => unknown>;
    let closed: Mock<() => void>;

    /** Mounts the flow for an action. */
    function mount(action: DealerLicenseAction = 'reboot-player'): void {
        const request: DealerLicenseActionRequest = { action, licenseId: 'lic-1' };
        fixture = TestBed.createComponent(LicenseActionModalsComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('request', request);
        closed = vi.fn();
        component.closed.subscribe(() => closed());
        fixture.detectChanges();
    }

    /** Answers the pending device-control request and lets the in-progress floor run out. */
    function respond(result: DeviceControlTriggerResult | Error): void {
        if (result instanceof Error) response$.error(result);
        else {
            response$.next(result);
            response$.complete();
        }
        vi.advanceTimersByTime(DEALER_LICENSE_ACTION_MIN_PROGRESS_MS);
        fixture.detectChanges();
    }

    /** The confirmation modal currently on screen, or null. */
    const confirmModal = (): ConfirmationModalComponent | null =>
        fixture.debugElement.query(By.directive(ConfirmationModalComponent))?.componentInstance ??
        null;

    /** The in-progress modal currently on screen, or null. */
    const progressModal = (): SavingModalComponent | null =>
        fixture.debugElement.query(By.directive(SavingModalComponent))?.componentInstance ?? null;

    /** Fires the output of the confirmation modal on screen. */
    function emit(output: 'confirm' | 'cancel' | 'modalClose'): void {
        fixture.debugElement
            .query(By.directive(ConfirmationModalComponent))
            .triggerEventHandler(output);
        fixture.detectChanges();
    }

    afterEach(() => {
        vi.useRealTimers();
    });

    beforeEach(() => {
        vi.useFakeTimers();
        response$ = new Subject<DeviceControlTriggerResult>();
        trigger = vi.fn().mockReturnValue(response$);

        TestBed.configureTestingModule({
            imports: [LicenseActionModalsComponent],
            providers: [
                provideZonelessChangeDetection(),
                { provide: DeviceControlService, useValue: { trigger } },
            ],
        });
    });

    it('[NTV-566 AC2] opens a confirmation modal with the action copy', () => {
        mount('reboot-player');

        expect(confirmModal()?.title()).toBe(
            DEALER_LICENSE_ACTION_COPY['reboot-player'].confirmTitle,
        );
        expect(confirmModal()?.message()).toBe(
            DEALER_LICENSE_ACTION_COPY['reboot-player'].confirmMessage,
        );
        expect(confirmModal()?.showCancelButton()).toBe(true);
        expect(trigger).not.toHaveBeenCalled();
    });

    it('[NTV-566 AC2] Cancel closes the modal without performing the action', () => {
        mount();

        emit('cancel');

        expect(closed).toHaveBeenCalledTimes(1);
        expect(trigger).not.toHaveBeenCalled();
    });

    it('[NTV-566 AC3] Reboot Player sends `reboot` for the license, like single license Reboot Pi', () => {
        mount('reboot-player');

        emit('confirm');

        expect(trigger).toHaveBeenCalledWith('reboot', ['lic-1']);
    });

    it('[NTV-566 AC3] Screenshot sends its own event', () => {
        mount('screenshot');

        emit('confirm');

        expect(trigger).toHaveBeenCalledWith('captureScreenshot', ['lic-1']);
    });

    it('[NTV-566 AC3] shows a button-less in-progress modal until the command is sent', () => {
        mount('reboot-player');

        emit('confirm');

        expect(progressModal()).not.toBeNull();
        expect(progressModal()?.icon()).toBe('power');
        expect(progressModal()?.title()).toBe('Rebooting Player, Please wait...');
        expect(confirmModal()).toBeNull();
        expect(fixture.nativeElement.querySelector('button')).toBeNull();
        expect(closed).not.toHaveBeenCalled();
    });

    it('[NTV-566 AC5] the Screenshot in-progress modal shows its icon and a one-line text', () => {
        mount('screenshot');

        emit('confirm');

        expect(progressModal()?.icon()).toBe('screenshot');
        expect(progressModal()?.title()).toBe('Screenshot in progress, Please wait...');
        expect(progressModal()?.message()).toBe('');
    });

    it('[NTV-566 AC4] shows a success modal once the command is dispatched, and Ok closes it', () => {
        mount('reboot-player');
        emit('confirm');

        respond(DISPATCHED);

        expect(progressModal()).toBeNull();
        expect(confirmModal()?.type()).toBe('success');
        expect(confirmModal()?.title()).toBe('Reboot Player Successful');
        expect(confirmModal()?.message()).toBe('Click OK to continue');
        expect(confirmModal()?.confirmText()).toBe('Ok');
        expect(confirmModal()?.gradientAction()).toBe(true);
        expect(confirmModal()?.showCancelButton()).toBe(false);

        emit('confirm');

        expect(closed).toHaveBeenCalledTimes(1);
    });

    it('[NTV-566 AC3] keeps "Rebooting Player, Please wait..." up for the minimum time before success', () => {
        mount('reboot-player');
        emit('confirm');

        response$.next(DISPATCHED);
        response$.complete();
        vi.advanceTimersByTime(DEALER_LICENSE_ACTION_MIN_PROGRESS_MS - 1);
        fixture.detectChanges();

        expect(progressModal()?.title()).toBe('Rebooting Player, Please wait...');
        expect(confirmModal()).toBeNull();

        vi.advanceTimersByTime(1);
        fixture.detectChanges();

        expect(progressModal()).toBeNull();
        expect(confirmModal()?.title()).toBe('Reboot Player Successful');
    });

    it('[NTV-566 AC4] the Screenshot success modal reads "Screenshot Successful"', () => {
        mount('screenshot');
        emit('confirm');

        respond(DISPATCHED);

        expect(confirmModal()?.title()).toBe('Screenshot Successful');
    });

    it('[NTV-566 AC5] each action has its own confirmation, progress and success copy', () => {
        const copies = Object.values(DEALER_LICENSE_ACTION_COPY);

        (['confirmTitle', 'progressText', 'successTitle'] as const).forEach((key) => {
            expect(new Set(copies.map((copy) => copy[key])).size).toBe(copies.length);
        });
    });

    it('[NTV-566 AC3] the in-progress modal has no close output, so clicks cannot dismiss it', () => {
        mount('screenshot');
        emit('confirm');

        const savingModal = fixture.debugElement.query(By.directive(SavingModalComponent));
        savingModal.nativeElement.click();
        savingModal.triggerEventHandler('modalClose');
        fixture.detectChanges();

        expect(progressModal()).not.toBeNull();
        expect(closed).not.toHaveBeenCalled();
    });

    it('[NTV-566 AC5] Reboot Pi has its own confirmation, progress and success copy', () => {
        mount('reboot-pi');

        expect(confirmModal()?.title()).toBe('Reboot Pi');
        expect(confirmModal()?.message()).toBe(
            'Are you sure you want to reboot the Pi linked to this license?',
        );

        emit('confirm');
        expect(progressModal()?.title()).toBe('Rebooting Pi, Please wait...');

        respond(DISPATCHED);
        expect(confirmModal()?.title()).toBe('Reboot Pi Successful');
    });

    it('[NTV-566 E4] Reboot Pi sends `reboot` for the license', () => {
        mount('reboot-pi');

        emit('confirm');

        expect(trigger).toHaveBeenCalledWith('reboot', ['lic-1']);
    });

    it('[NTV-566 E5] closing the result modal any way emits closed', () => {
        mount('reboot-player');
        emit('confirm');
        respond(DISPATCHED);

        emit('modalClose');

        expect(closed).toHaveBeenCalledTimes(1);
    });

    it('shows a failure modal when the request fails', () => {
        mount('reboot-player');
        emit('confirm');

        respond(new Error('500'));

        expect(confirmModal()?.type()).toBe('error');
        expect(confirmModal()?.message()).toBe(DEALER_LICENSE_ACTION_FAILURE.failed);
    });

    it('shows a failure modal when the API skipped the license', () => {
        mount('reboot-player');
        emit('confirm');

        respond({ skipped: [{ licenseId: 'lic-1', reason: 'no device' }] });

        expect(confirmModal()?.type()).toBe('error');
        expect(confirmModal()?.message()).toBe(DEALER_LICENSE_ACTION_FAILURE.notDispatched);
    });
});
