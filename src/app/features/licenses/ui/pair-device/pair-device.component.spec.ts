import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NEVER, of, throwError } from 'rxjs';
import type { Mock } from 'vitest';

import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';

import { LicensesService } from '@core/services/licenses/licenses.service';

import { PairDeviceComponent } from './pair-device.component';

describe('PairDeviceComponent', () => {
    let component: PairDeviceComponent;
    let fixture: ComponentFixture<PairDeviceComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [PairDeviceComponent],
            providers: [provideHttpClient(), provideHttpClientTesting()],
        }).compileComponents();

        fixture = TestBed.createComponent(PairDeviceComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('licenseId', 'license-1');
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should start on the code entry stage with an empty code', () => {
        expect(component['stage']()).toBe('code');
        expect(component['digits']()).toEqual(['', '', '', '', '', '']);
        expect(component['isComplete']()).toBe(false);
    });

    it('should fall back to a generic device name until the link reply names one', () => {
        expect(component['pairedTitle']()).toBe('Linked with TV Display');
    });

    describe('submitting a code', () => {
        let link: Mock;
        let poll: Mock;

        /** Types the given code into the boxes, leaving any boxes past its end empty. */
        const enterCode = (code: string): void => {
            component['digits'].set(Array.from({ length: 6 }, (_, index) => code.charAt(index)));
        };

        beforeEach(() => {
            const licensesService = TestBed.inject(LicensesService);
            link = vi.spyOn(licensesService, 'linkLicenseToDevice').mockReturnValue(of({}));
            poll = vi.spyOn(licensesService, 'pollLicenseDevicePairing').mockReturnValue(NEVER);
        });

        it('links the code to this license through the link endpoint', () => {
            enterCode('DJ8BWB');

            component['onSubmit']();

            expect(link).toHaveBeenCalledTimes(1);

            expect(link).toHaveBeenCalledWith('license-1', { code: 'DJ8BWB' });
        });

        it('moves on to waiting for the device once the code is accepted', () => {
            enterCode('DJ8BWB');

            component['onSubmit']();

            expect(component['stage']()).toBe('pairing');
            expect(poll).toHaveBeenCalledTimes(1);
            expect(poll).toHaveBeenCalledWith('license-1');
        });

        it('does not submit an incomplete code', () => {
            enterCode('DJ8');

            component['onSubmit']();

            expect(link).not.toHaveBeenCalled();
        });

        it('shows the Code Not Found screen when the code is rejected', () => {
            link.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
            enterCode('DJ8BWB');

            component['onSubmit']();

            expect(component['stage']()).toBe('failed');
            expect(component['failedKind']()).toBe('code');
            expect(component['errorMessage']()).toContain('invalid or has expired');
            expect(poll).not.toHaveBeenCalled();
        });

        it('lets the user try again with an empty code after a rejection', () => {
            link.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
            enterCode('DJ8BWB');
            component['onSubmit']();

            component['onRetry']();

            expect(component['stage']()).toBe('code');
            expect(component['digits']().every((digit) => digit === '')).toBe(true);
        });

        describe('once the device links', () => {
            const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
            const successModal = (): HTMLElement | null =>
                host().querySelector('[data-testid="code-modal-paired"]');

            beforeEach(async () => {
                link.mockReturnValue(of({ status: 'accepted', deviceName: 'TV Display 301' }));
                poll.mockReturnValue(of({ serialKey: 'SN-1' } as any));
                enterCode('DJ8BWB');

                component['onSubmit']();
                await fixture.whenStable();
            });

            it('swaps the code modal for the shared success modal', () => {
                expect(component['stage']()).toBe('paired');
                expect(host().querySelector('[data-testid="code-modal"]')).toBeNull();
                expect(successModal()).not.toBeNull();
                expect(successModal()?.textContent).toContain('Linked with TV Display 301');
                expect(successModal()?.textContent).toContain('A Player is now linked to this license.');
                expect(successModal()?.textContent).toContain('Ok');
            });

            it('shows it as a success with the brand-gradient Ok button', () => {
                const modal = fixture.debugElement.query(By.directive(ConfirmationModalComponent))
                    .componentInstance as ConfirmationModalComponent;

                expect(modal.type()).toBe('success');
                expect(modal.primaryConfirm()).toBe(true);
                expect(modal.confirmText()).toBe('Ok');
            });

            it('closes on Done', () => {
                const closed = vi.fn().mockName('closed');
                component.closed.subscribe(closed);

                component['onDone']();

                expect(closed).toHaveBeenCalledTimes(1);
            });
        });
    });
});
