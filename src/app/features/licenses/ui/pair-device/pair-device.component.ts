/** Angular Imports */
import { HttpErrorResponse } from '@angular/common/http';
import {
    Component,
    computed,
    DestroyRef,
    ElementRef,
    inject,
    input,
    linkedSignal,
    OnDestroy,
    output,
    signal,
    viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, switchMap, tap } from 'rxjs';

/** Third Party Imports */
import { Button } from '@ntv360/component-pantry';

/** Core Imports */
import { DeviceInfo, LicensesService } from '@core';

/** Shared Imports */
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
import { Logger } from '@shared/utils';

import { SavingModalComponent } from '@shared/components/modals/saving-modal/saving-modal.component';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';

/** Local Imports */
import { LinkDeviceTutorialModalComponent } from '../link-device-tutorial-modal/link-device-tutorial-modal.component';

/**
 * The screens this modal walks through while linking a license to a device.
 *
 * - `code` — the user is entering the pairing code shown on the device.
 * - `pairing` — the code was accepted; waiting for the device to check in.
 * - `paired` — a device attached itself to the license.
 * - `failed` — the code was rejected, or no device checked in before the timeout.
 */
export type PairDeviceStage = 'code' | 'pairing' | 'paired' | 'failed';

@Component({
    selector: 'app-pair-device',
    standalone: true,
    imports: [Button, ModalCloseComponent, SavingModalComponent, ConfirmationModalComponent, LinkDeviceTutorialModalComponent],
    templateUrl: './pair-device.component.html',
    styleUrl: './pair-device.component.scss',
})
export class PairDeviceComponent implements OnDestroy {
    /** Shared modal button configs. */
    public modalButtons = MODAL_BUTTONS;

    /** Clears up subscription on component destruction */
    private destroyRef = inject(DestroyRef);

    /** Service in managing licenses data and  API calls */
    private licensesService = inject(LicensesService);

    /** Reference to the digit input fields */
    private digitInputs = viewChildren<ElementRef<HTMLInputElement>>('digitInput');

    /** Whether the link device tutorial is open */
    protected readonly showTutorial = signal<boolean>(false);

    /**
     * Opens the link device tutorial.
     *
     * @param event - The click on the tutorial link.
     */
    protected onOpenTutorial(event: Event): void {
        event.preventDefault();
        this.showTutorial.set(true);
    }

    /** Controls modal visibility */
    public isOpen = input<boolean>(true);

    /** Number of digits in the code */
    public codeLength = input<number>(6);

    /** UUID of the license being linked: the one the code is linked to, and polled for completion. */
    public licenseId = input.required<string>();

    /** License alias, rendered on the success screen. */
    public licenseAlias = input<string>('');

    /** Emitted when the user closes / cancels the modal */
    public closed = output<void>();

    /** Emitted when the user submits a completed code */
    public submitted = output<string>();

    /** Emitted once a device has confirmed it attached itself to this license. */
    public paired = output<DeviceInfo>();

    /** Path to the SVG sprite file. */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** Which screen of the pairing flow is currently rendered. */
    protected stage = signal<PairDeviceStage>('code');

    /** Whether the failure screen is the rejected-code one (`code`) or a lost connection (`link`). */
    protected failedKind = signal<'code' | 'link'>('link');

    /** Name of the device the license was linked to, shown on the success screen. */
    protected deviceName = signal<string>('TV Display');

    /** Reason shown on the failure screen. */
    protected errorMessage = signal<string>('');

    /**
     * Rejection shown under the code boxes without leaving the code entry screen. Carries the
     * submit-side failures the user can act on from here — an invalid or expired code — while
     * anything that breaks after the code was accepted takes over the modal instead.
     */
    protected inlineError = signal<string>('');

    /** True while the `link` request is in flight, before the device hand-off begins. */
    protected isSubmitting = signal<boolean>(false);

    /**
     * The entered code, one character per box. Rebuilt whenever {@link codeLength} changes so the
     * box count and the backing array can never drift apart.
     */
    protected digits = linkedSignal<number, string[]>({
        source: this.codeLength,
        computation: (length) => Array(length).fill(''),
    });

    /** True once every box holds a character, gating the submit button. */
    protected isComplete = computed(() => this.digits().every((d) => d.trim().length === 1));

    /** True while the code is being submitted or the pairing poll is running. */
    protected isBusy = computed(() => this.isSubmitting() || this.stage() === 'pairing');

    /** Title of the success modal, naming the linked device. */
    protected pairedTitle = computed(() => `Linked with ${this.deviceName()}`);

    /**
     * Handle for the in-flight submit + poll chain, so it can be torn down when the user cancels
     * out of a pairing that has not resolved yet.
     */
    private pairingSubscription: Subscription | null = null;

    /**
     * Which half of the link chain a failure came out of, so it can be routed to the right screen:
     * `submit` keeps the user on the code boxes, `poll` hands the modal to the failure screen.
     */
    private linkPhase: 'submit' | 'poll' = 'submit';

    /** Stops any pairing poll still running when the modal is destroyed.*/
    ngOnDestroy(): void {
        this.stopPairing();
    }

    /**
     * Records a typed character and advances focus to the next box.
     *
     * @remarks
     * Only the last typed character survives, so overtyping a filled box replaces it instead of
     * being rejected. Non-alphanumerics are dropped and the rest is upper-cased to match the code
     * shown on the device.
     *
     * @param event - The `input` event from the digit box.
     * @param index - Position of that box within the code.
     */
    onDigitInput(event: Event, index: number): void {
        const inputEl = event.target as HTMLInputElement;
        const value = inputEl.value
            .replace(/[^a-zA-Z0-9]/g, '')
            .slice(-1)
            .toUpperCase();
        inputEl.value = value;
        this.inlineError.set('');

        this.digits.update((current) => {
            const next = [...current];
            next[index] = value;
            return next;
        });

        if (value && index < this.codeLength() - 1) {
            this.focusInput(index + 1);
        }
    }

    /**
     * Steps focus back a box when backspace is pressed on an already-empty one, so a run of
     * backspaces clears the code instead of stalling.
     *
     * @param event - The `keydown` event from the digit box.
     * @param index - Position of that box within the code.
     */
    onKeyDown(event: KeyboardEvent, index: number): void {
        if (event.key === 'Backspace' && !this.digits()[index] && index > 0) {
            this.focusInput(index - 1);
        }
    }

    /**
     * Spreads a pasted code across the boxes, filling from the first one and truncating anything
     * past {@link codeLength}. Focus lands on the first still-empty box.
     *
     * @param event - The `paste` event carrying the clipboard text.
     */
    onPaste(event: ClipboardEvent): void {
        event.preventDefault();
        this.inlineError.set('');
        const pasted = event.clipboardData?.getData('text') ?? '';
        const chars = pasted
            .replace(/[^a-zA-Z0-9]/g, '')
            .toUpperCase()
            .split('')
            .slice(0, this.codeLength());

        this.digits.update((current) => {
            const next = [...current];
            chars.forEach((char, i) => {
                next[i] = char;
            });
            return next;
        });

        const nextIndex = Math.min(chars.length, this.codeLength() - 1);
        this.focusInput(nextIndex);
    }

    /**
     * Moves focus to a digit box, doing nothing if the index is out of range.
     * @param index - Position of the box to focus.
     */
    private focusInput(index: number): void {
        const inputRef = this.digitInputs()[index];
        inputRef?.nativeElement.focus();
    }

    /** Closes the modal, abandoning any pairing still in flight.*/
    onCancel(): void {
        this.stopPairing();
        this.closed.emit();
    }

    /**
     * Submits the entered code and, on acceptance, starts waiting for the device to check in.
     *
     * @remarks
     * The `link` ack only confirms PulseCore took delivery of the request. Completion is
     * detected separately, by polling `device-info` until the device writes its `serialKey`.
     *
     * The code screen stays up until that ack lands, so a rejected code can be reported inline
     * against the boxes the user is still looking at. Only once the code is accepted does the
     * modal move on to the linking screen, where a later failure takes the whole panel over.
     */
    onSubmit(): void {
        if (!this.isComplete() || this.isBusy()) return;

        const code = this.digits().join('');
        const licenseId = this.licenseId();

        this.submitted.emit(code);
        this.errorMessage.set('');
        this.inlineError.set('');
        this.linkPhase = 'submit';
        this.isSubmitting.set(true);
        this.stage.set('pairing');

        this.stopPairing();
        this.pairingSubscription = this.licensesService
            .linkLicenseToDevice(licenseId, { code })
            .pipe(
                tap((ack) => {
                    if (ack?.deviceName) this.deviceName.set(ack.deviceName);
                    this.linkPhase = 'poll';
                    this.isSubmitting.set(false);
                    this.stage.set('pairing');
                }),
                switchMap(() => this.licensesService.pollLicenseDevicePairing(licenseId)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (deviceInfo) => {
                    this.stage.set('paired');
                    this.paired.emit(deviceInfo);
                },
                error: (err: unknown) => {
                    Logger.error('PairDeviceComponent', 'Device linking failed:', err);
                    this.isSubmitting.set(false);

                    if (this.linkPhase === 'submit') {
                        const status = err instanceof HttpErrorResponse ? err.status : 0;
                        const isCodeProblem = status === 400 || status === 404 || status === 410;
                        this.failedKind.set(isCodeProblem ? 'code' : 'link');
                        this.errorMessage.set(
                            isCodeProblem
                                ? 'The code you entered is either invalid or has expired.'
                                : this.resolveSubmitErrorMessage(err),
                        );
                        this.stage.set('failed');
                        return;
                    }

                    this.failedKind.set('link');
                    this.errorMessage.set(this.resolveLinkErrorMessage(err));
                    this.stage.set('failed');
                },
            });
    }

    /** Returns to the code entry screen with a cleared code so the user can try again.*/
    onRetry(): void {
        this.stopPairing();
        this.errorMessage.set('');
        this.inlineError.set('');
        this.isSubmitting.set(false);
        this.digits.set(Array(this.codeLength()).fill(''));
        this.stage.set('code');
        this.focusInput(0);
    }

    /** Dismisses the success screen.*/
    onDone(): void {
        this.closed.emit();
    }

    /** Tears down the in-flight submit + poll chain, if one is running.*/
    private stopPairing(): void {
        this.pairingSubscription?.unsubscribe();
        this.pairingSubscription = null;
    }

    /**
     * Turns a rejected `link` call into the message shown under the code boxes.
     *
     * @remarks
     * The expired branch reads `410`, the conventional status for a resource that has aged out.
     * PulseCore has not confirmed which status it returns for a code past its ten-minute window,
     * so `404` still covers "expired or unknown" until that contract is pinned down.
     *
     * @param err - The error thrown by the submit call.
     */
    private resolveSubmitErrorMessage(err: unknown): string {
        if (err instanceof HttpErrorResponse) {
            if (err.status === 410) {
                return 'That code has expired. Restart the player to get a new code, then enter it here.';
            }
            if (err.status === 404) {
                return 'That code is invalid. No device is waiting with that code — check the characters on the screen, or restart the player for a new code if the old one expired.';
            }
            if (err.status === 400) {
                return 'That code is invalid. Double-check the characters on the screen and try again.';
            }
            if (err.status === 401 || err.status === 403) {
                return 'You do not have permission to link a device to this license.';
            }
        }

        return 'Something went wrong while submitting the code. Please try again.';
    }

    /**
     * Turns a failure that landed after the code was accepted into the message on the failure
     * screen — a device that never checked in, or a connection that dropped mid-link.
     *
     * @param err - The error thrown by the pairing poll.
     */
    private resolveLinkErrorMessage(err: unknown): string {
        if (err instanceof HttpErrorResponse) {
            return 'Linking failed while talking to the device. Check that it is powered on and online, then try again.';
        }

        return 'The device did not connect in time. Check that it is powered on and online, then try again.';
    }
}
