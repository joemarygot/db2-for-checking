import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { UsersService } from '@core';

import { ActivityComponent } from './activity.component';

describe('ActivityComponent', () => {
    let fixture: ComponentFixture<ActivityComponent>;
    let getActivities: ReturnType<typeof vi.fn>;

    beforeEach(async () => {
        getActivities = vi.fn().mockReturnValue(
            of({
                data: [
                    {
                        activityId: 'a-1',
                        userId: 'user-1',
                        action: 'Signed in',
                        module: 'Account',
                        details: 'Signed in from a new browser',
                        createdAt: '2026-12-01T10:00:00.000Z',
                    },
                ],
            }),
        );

        await TestBed.configureTestingModule({
            imports: [ActivityComponent],
            providers: [
                provideZonelessChangeDetection(),
                {
                    provide: UsersService,
                    useValue: { getActivities } as unknown as UsersService,
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(ActivityComponent);
        fixture.componentRef.setInput('userId', 'user-1');
        await fixture.whenStable();
    });

    it('loads the activity of the given user', () => {
        expect(getActivities).toHaveBeenCalledWith('user-1');
    });

    it('renders the activity table', () => {
        expect(
            fixture.nativeElement.querySelector('[data-testid="single-user-activity"]'),
        ).not.toBeNull();
    });
});
