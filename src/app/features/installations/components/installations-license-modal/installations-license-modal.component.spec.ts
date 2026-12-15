import { Component, input, output, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Button, DatePicker, Modal } from '@ntv360/component-pantry';

import { ApiInstallation } from '@core/services/installations/installations.interfaces';

import { UIInstallation } from '../../interfaces/installations.interface';
import { mapInstallation, startOfDay } from '../../utils/installations.util';
import { InstallationsLicenseModalComponent } from './installations-license-modal.component';

@Component({ selector: 'ntv-modal', template: '<ng-content />' })
class ModalStub {
    isVisible = input<boolean>();
    size = input<string>();
    modalHeight = input<string>();
    modalWidth = input<string>();
    closeOnBackdrop = input<boolean>();
    showHeader = input<boolean>();
    showFooter = input<boolean>();
    modalClose = output<void>();
}

@Component({ selector: 'ntv-button', template: '<ng-content />' })
class ButtonStub {
    variant = input<string>();
    rounded = input<string>();
    size = input<string>();
    fullWidth = input<boolean>();
    disabled = input<boolean>();
    buttonClick = output<Event>();
}

@Component({ selector: 'ntv-date-picker', template: '' })
class DatePickerStub {
    placeholder = input<string>();
    fullWidth = input<boolean>();
    canSelectPrevDates = input<boolean>();
    previousDateSelect = input<Date | null>();
    selectDate = output<Date>();
}

const TODAY = startOfDay(new Date());

function installation(overrides: Partial<ApiInstallation> = {}): UIInstallation {
    const date = new Date(TODAY);
    date.setDate(date.getDate() + 2);
    date.setHours(12);
    return mapInstallation(
        {
            id: 'i1',
            licenseId: 'l1',
            licenseAlias: 'License #523',
            licenseKey: 'aaaa-bbbb',
            hostId: 'h1',
            hostName: 'Iron Works Gym',
            hostAddress: '1 Main St',
            dealerAlias: 'A-1',
            playerStatus: 'Not Paired',
            installationDate: date.toISOString(),
            requestDate: date.toISOString(),
            progress: {
                done: 2,
                total: 12,
                sections: [
                    { title: 'Pre-Install TV', done: 2, total: 2 },
                    { title: 'Pre-Install Player (Pi)', done: 0, total: 10 },
                ],
            },
            ...overrides,
        },
        TODAY,
    )!;
}

describe('InstallationsLicenseModalComponent', () => {
    let fixture: ComponentFixture<InstallationsLicenseModalComponent>;
    let component: InstallationsLicenseModalComponent;
    const query = (id: string): HTMLElement | null =>
        fixture.nativeElement.querySelector(`[data-testid="${id}"]`);

    async function create(row: UIInstallation): Promise<void> {
        fixture = TestBed.createComponent(InstallationsLicenseModalComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('installation', row);
        await fixture.whenStable();
    }

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [InstallationsLicenseModalComponent],
            providers: [provideZonelessChangeDetection()],
        })
            .overrideComponent(InstallationsLicenseModalComponent, {
                remove: { imports: [Button, DatePicker, Modal] },
                add: { imports: [ButtonStub, DatePickerStub, ModalStub] },
            })
            .compileComponents();
    });

    it('previews the checklist progress with one row per section', async () => {
        await create(installation());
        expect(query('installations-license-modal-progress')?.textContent).toContain('17%');
        expect(query('installations-license-modal-progress')?.textContent).toContain('In Progress');
        expect(query('installations-license-modal-sections')?.querySelectorAll('li').length).toBe(
            2,
        );
    });

    it('shows an empty state that asks for a checklist when the license has none', async () => {
        await create(installation({ progress: { done: 0, total: 0, sections: [] } }));
        expect(query('installations-license-modal-no-checklist')?.textContent).toContain(
            'No Installation Checklist Yet',
        );
        expect(query('installations-license-modal-progress')).toBeNull();
        expect(query('installations-license-modal-go')?.textContent).toContain(
            'Add Installation Checklist',
        );
    });

    it('hides Reschedule for an installed license', async () => {
        await create(installation({ playerStatus: 'Online' }));
        expect(query('installations-license-modal-reschedule')).toBeNull();
        expect(query('installations-license-modal-go')).not.toBeNull();
    });

    it('switches to the date picker and back', async () => {
        await create(installation());
        component.step.set('reschedule');
        await fixture.whenStable();
        expect(query('installations-license-modal-picker')).not.toBeNull();
        expect(query('installations-license-modal-progress')).toBeNull();

        component.pickedDate.set(new Date());
        component['backToPreview']();
        await fixture.whenStable();
        expect(component.step()).toBe('preview');
        expect(component.pickedDate()).toBeNull();
    });

    it('keeps Reschedule off until a different day is picked', async () => {
        const row = installation();
        await create(row);
        component.step.set('reschedule');
        expect(component['canConfirm']()).toBe(false);

        component.pickedDate.set(new Date(row.installationDate));
        await fixture.whenStable();
        expect(component['canConfirm']()).toBe(false);
        expect(query('installations-license-modal-same-day')).not.toBeNull();

        const other = new Date(row.installationDate);
        other.setDate(other.getDate() + 1);
        component.pickedDate.set(other);
        expect(component['canConfirm']()).toBe(true);
    });

    it('emits the picked date when Reschedule is requested', async () => {
        await create(installation());
        const emitted: Date[] = [];
        component.rescheduleRequested.subscribe((date) => emitted.push(date));
        const picked = new Date(TODAY);
        picked.setDate(picked.getDate() + 5);
        component.pickedDate.set(picked);
        component['requestReschedule']();
        expect(emitted).toEqual([picked]);
    });
});
