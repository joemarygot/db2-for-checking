import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';

import { ApiUser, ApiUserSessions, UsersService } from '@core';

import { SingleUserComponent } from './single-user.component';

const USER: ApiUser = {
    userId: 'user-1',
    username: 'jordan.lee',
    emailAddress: 'jordan.lee@example.com',
    firstName: 'Jordan',
    lastName: 'Lee',
    contactNumber: '5550001234',
    auth0UserId: 'auth0|1',
    statusId: 1,
    organizationIdSignin: 'org-1',
    createdAt: '2025-03-10T00:00:00.000Z',
    createdBy: 'System',
    emailVerified: true,
    userClientAssignments: [{ clientTypeId: 'type-1', roleName: 'Super Admin', roleId: 'role-1' }],
};

const SESSIONS: ApiUserSessions = { userId: 'user-1', deviceCount: 2, lastLocation: 'Denver, USA' };

describe('SingleUserComponent', () => {
    let fixture: ComponentFixture<SingleUserComponent>;
    let service: {
        getUserById: ReturnType<typeof vi.fn>;
        getSessions: ReturnType<typeof vi.fn>;
        update: ReturnType<typeof vi.fn>;
        setAccountStatus: ReturnType<typeof vi.fn>;
        signOutSessions: ReturnType<typeof vi.fn>;
        initiateAuth0VerifiedEmailChange: ReturnType<typeof vi.fn>;
        getActivities: ReturnType<typeof vi.fn>;
    };

    const query = (testId: string): HTMLElement | null =>
        fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);

    beforeEach(async () => {
        service = {
            getUserById: vi.fn().mockReturnValue(of({ data: USER })),
            getSessions: vi.fn().mockReturnValue(of({ data: SESSIONS })),
            update: vi.fn().mockReturnValue(of(USER)),
            setAccountStatus: vi.fn().mockReturnValue(of({ data: { ...USER, disabled: true } })),
            signOutSessions: vi.fn().mockReturnValue(of({ data: { ...SESSIONS, deviceCount: 0 } })),
            initiateAuth0VerifiedEmailChange: vi.fn().mockReturnValue(of({ data: {} })),
            getActivities: vi.fn().mockReturnValue(of({ data: [] })),
        };

        await TestBed.configureTestingModule({
            imports: [SingleUserComponent],
            providers: [
                provideZonelessChangeDetection(),
                { provide: UsersService, useValue: service as unknown as UsersService },
                {
                    provide: ActivatedRoute,
                    useValue: { paramMap: of(convertToParamMap({ id: 'user-1' })) },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(SingleUserComponent);
        await fixture.whenStable();
    });

    it('shows the name, role and status in the header', () => {
        expect(query('single-user-name')?.textContent).toContain('Jordan Lee');
        expect(query('single-user-role')?.textContent).toContain('Super Admin');
        expect(query('single-user-status')?.textContent).toContain('Active');
    });

    it('lists the device count under Active Session', () => {
        expect(query('single-user-session-row')?.textContent).toContain('2 devices signed in');
    });

    it('keeps Save out of reach until editing starts and a name is present', async () => {
        expect(query('single-user-save')).toBeNull();
        query('single-user-edit')?.querySelector('button')?.click();
        await fixture.whenStable();
        expect(query('single-user-save')).not.toBeNull();
    });

    it('opens the Change Email dialog', async () => {
        query('single-user-change-email')?.querySelector('button')?.click();
        await fixture.whenStable();
        expect(query('single-user-change-email-dialog')).not.toBeNull();
    });

    it('disables the sign out button once nobody is signed in', async () => {
        service.getSessions.mockReturnValue(of({ data: { ...SESSIONS, deviceCount: 0 } }));
        fixture = TestBed.createComponent(SingleUserComponent);
        await fixture.whenStable();
        const button = query('single-user-sign-out')?.querySelector('button');
        expect(button?.disabled).toBe(true);
    });

    it('shows Profile and Activity tabs for a Super Admin', () => {
        const labels = [...fixture.nativeElement.querySelectorAll('.ntv-tabs__tab')].map(
            (tab: HTMLElement) => tab.textContent?.trim(),
        );
        expect(labels).toEqual(['Profile', 'Activity']);
    });

    it('adds a Dealers tab between Profile and Activity for a Dealer Admin', async () => {
        service.getUserById.mockReturnValue(
            of({
                data: {
                    ...USER,
                    userClientAssignments: [
                        { clientTypeId: 'type-1', roleName: 'Dealer Admin', roleId: 'role-2' },
                    ],
                },
            }),
        );
        fixture = TestBed.createComponent(SingleUserComponent);
        await fixture.whenStable();
        const labels = [...fixture.nativeElement.querySelectorAll('.ntv-tabs__tab')].map(
            (tab: HTMLElement) => tab.textContent?.trim(),
        );
        expect(labels).toEqual(['Profile', 'Dealers', 'Activity']);
    });
});
