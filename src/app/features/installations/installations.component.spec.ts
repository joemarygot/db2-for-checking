import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { AuthService } from '@core';
import {
    ApiInstallation,
    ApiInstallationProgress,
} from '@core/services/installations/installations.interfaces';
import { InstallationsService } from '@core/services/installations/installations.service';

import { InstallationsComponent } from './installations.component';

function inDays(days: number): string {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + days);
    return date.toISOString();
}

const NO_PROGRESS: ApiInstallationProgress = { done: 0, total: 4, sections: [] };

const ROWS: ApiInstallation[] = [
    {
        id: 'a',
        licenseId: 'l1',
        licenseAlias: 'License #1',
        licenseKey: 'k1',
        hostId: 'h1',
        hostName: 'Iron Works Gym',
        hostAddress: '1 Main St',
        dealerAlias: 'A-1',
        playerStatus: 'Not Paired',
        installationDate: inDays(0),
        requestDate: inDays(-5),
        progress: NO_PROGRESS,
    },
    {
        id: 'b',
        licenseId: 'l2',
        licenseAlias: 'License #2',
        licenseKey: 'k2',
        hostId: 'h2',
        hostName: 'Old Diner',
        hostAddress: '2 Main St',
        dealerAlias: 'B-2',
        playerStatus: 'Not Paired',
        installationDate: inDays(-60),
        requestDate: inDays(-70),
        progress: NO_PROGRESS,
    },
];

describe('InstallationsComponent', () => {
    let fixture: ComponentFixture<InstallationsComponent>;
    let component: InstallationsComponent;
    let reschedule: ReturnType<typeof vi.fn>;

    beforeEach(async () => {
        reschedule = vi.fn().mockReturnValue(of({}));
        await TestBed.configureTestingModule({
            imports: [InstallationsComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideRouter([]),
                {
                    provide: InstallationsService,
                    useValue: { getAll: vi.fn().mockReturnValue(of(ROWS)), reschedule },
                },
                {
                    provide: AuthService,
                    useValue: { isDealerScoped: () => false, userTraits: () => null },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(InstallationsComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('opens on the calendar with today selected', () => {
        expect(component.view()).toBe('calendar');
        expect(component.selectedDay()).not.toBeNull();
        expect(component.panelLicenseCount()).toBe(1);
        expect(component.panelHostCount()).toBe(1);
    });

    it('counts expired installations for the shortcut', () => {
        expect(component.expiredCount()).toBe(1);
    });

    it('opens the list filtered to Expired from the shortcut', () => {
        component.openExpired();
        expect(component.view()).toBe('list');
        expect(component.listRows().map((row) => row.id)).toEqual(['b']);
    });

    it('drops the Expired filter when going back to the calendar', () => {
        component.openExpired();
        component.setView('calendar');
        expect(component.listRows().length).toBe(2);
    });

    it('closes the day panel', () => {
        component.closePanel();
        expect(component.selectedDay()).toBeNull();
    });

    describe('reschedule flow', () => {
        function openOnToday(): void {
            const row = component.panelGroups()[0].rows[0];
            component.openLicenseModal(row);
        }

        it('opens the license modal on the preview step', () => {
            openOnToday();
            expect(component.modalRow()?.id).toBe('a');
            expect(component.modalStep()).toBe('preview');
        });

        it('shows the confirmation only once a date is picked', () => {
            openOnToday();
            component.askToReschedule();
            expect(component.isConfirmingReschedule()).toBe(false);

            component.pickedDate.set(new Date(inDays(5)));
            component.askToReschedule();
            expect(component.isConfirmingReschedule()).toBe(true);
            expect(component.rescheduleMessage()).toContain('License #1');
        });

        it('goes back to the date step when the confirmation is cancelled', () => {
            openOnToday();
            component.pickedDate.set(new Date(inDays(5)));
            component.askToReschedule();
            component.cancelReschedule();
            expect(component.isConfirmingReschedule()).toBe(false);
            expect(component.modalStep()).toBe('reschedule');
            expect(component.pickedDate()).not.toBeNull();
        });

        it('saves the date and opens the calendar on the new day', () => {
            const target = new Date(inDays(5));
            openOnToday();
            component.pickedDate.set(target);
            component.askToReschedule();
            component.confirmReschedule();

            expect(reschedule).toHaveBeenCalledWith('l1', {
                installDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
            });
            expect(component.modalRow()).toBeNull();
            expect(component.view()).toBe('calendar');
            expect(component.selectedDay()?.getDate()).toBe(target.getDate());
            expect(component.panelGroups()[0].rows[0].id).toBe('a');
        });
    });

    describe('upcoming chips', () => {
        it('narrows the list and clears the date window', () => {
            component.setView('list');
            component.onDatesChange({ start: new Date(), end: new Date() });
            component.onUpcomingChip('week');
            expect(component.selectedDateRange()).toBeNull();
            expect(component.listRows().map((row) => row.id)).toEqual(['a']);

            component.onUpcomingChip('next3');
            expect(component.listRows().map((row) => row.id)).toEqual(['a']);
        });

        it('clears every filter and reloads on refresh', () => {
            const service = TestBed.inject(InstallationsService) as unknown as {
                getAll: ReturnType<typeof vi.fn>;
            };
            service.getAll.mockClear();
            component.setView('list');
            component.onSearch('iron');
            component.onUpcomingChip('next3');
            component.onTableReset();
            expect(component.searchTerm()).toBe('');
            expect(component.upcomingFilter()).toBe('all');
            expect(component.selectedDateRange()).toBeNull();
            expect(service.getAll).toHaveBeenCalledTimes(1);
        });

        it('resets to All when a date window is picked', () => {
            component.onUpcomingChip('week');
            component.onDatesChange({ start: new Date(), end: new Date() });
            expect(component.upcomingFilter()).toBe('all');
        });
    });
});
