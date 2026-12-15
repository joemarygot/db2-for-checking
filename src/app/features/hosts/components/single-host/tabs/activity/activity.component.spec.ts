/** Angular Imports */
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { combineLatest, debounceTime, Observable, of, throwError } from 'rxjs';

/** Core Imports */
import {
    ActivityEntityFeedStreamConfig,
    ActivityLogFilters,
    ActivityLogsService,
    ApiActivityFeedPage,
    ApiActivityFeedRow,
    UsersService,
} from '@core';

/** Shared Imports */
import { FilterOption } from '@shared';

/** Local Imports */
import { ActivityComponent } from './activity.component';

/** Resolves after the given number of milliseconds, to let effects and streams flush. */
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Builds a feed page with `count` rows, newest first. */
function buildPage(count: number, nextCursor?: string, totalCount?: number): ApiActivityFeedPage {
    return {
        data: Array.from({ length: count }, (_, i): ApiActivityFeedRow => ({
            eventId: `evt-${i}`,
            logId: `AL-${i}`,
            itemType: 'activity',
            time: '2026-10-01T21:41:00Z',
            activityCode: 'hosts_update',
            action: 'Update',
            module: 'Hosts',
            actor: { name: 'Joe Admin', role: 'Super Admin' },
            target: { type: 'host_location', uuid: 'host-1', name: 'Acme' },
            organization: {},
            ip: '192.168.3.243',
            device: 'Google Chrome · Windows',
            details:
                i === 0
                    ? { changed: { Name: ['Old', 'New'] } }
                    : i === 1
                      ? { changed: { updated_by: ['user-1', 'user-2'] } }
                      : {},
        })),
        meta: { limit: 10, nextCursor, totalCount },
    };
}

describe('ActivityComponent', () => {
    let component: ActivityComponent;
    let fixture: ComponentFixture<ActivityComponent>;
    let streamConfig: ActivityEntityFeedStreamConfig | undefined;
    let pages: ApiActivityFeedPage[];
    let lastFilters: ActivityLogFilters | undefined;

    beforeEach(async () => {
        pages = [buildPage(10, 'cursor-2', 12), buildPage(2, undefined, 12)];
        lastFilters = undefined;
        const service = {
            getEntityFeedStream: vi.fn((config: ActivityEntityFeedStreamConfig) => {
                streamConfig = config;
                return new Observable<ApiActivityFeedPage>((subscriber) => {
                    const sub = combineLatest([
                        config.filters$ ?? of<ActivityLogFilters>({}),
                        config.cursor$,
                    ])
                        .pipe(debounceTime(0))
                        .subscribe(([filters, cursor]) => {
                            lastFilters = filters;
                            subscriber.next(cursor ? pages[1] : pages[0]);
                        });
                    return () => sub.unsubscribe();
                });
            }),
            getMeta: vi
                .fn()
                .mockReturnValue(
                    of({ modules: ['Hosts', 'Licenses'], actions: ['Update', 'Create'] }),
                ),
        } as unknown as ActivityLogsService;
        const usersService = {
            getUserById: vi.fn((id: string) =>
                id === 'user-1'
                    ? of({ data: { firstName: 'Jane', lastName: 'Doe' } })
                    : throwError(() => new Error('not found')),
            ),
        } as unknown as UsersService;

        await TestBed.configureTestingModule({
            imports: [ActivityComponent],
            providers: [
                provideZonelessChangeDetection(),
                { provide: ActivityLogsService, useValue: service },
                { provide: UsersService, useValue: usersService },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(ActivityComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('hostId', 'host-1');
        fixture.detectChanges();
        await sleep(20);
        fixture.detectChanges();
    });

    it('requests the host_location entity feed for the host, newest first, 10 per page', async () => {
        let uuid: string | undefined;
        streamConfig?.uuid$.subscribe((value) => (uuid = value));
        await sleep(20);

        expect(streamConfig?.type).toBe('host_location');
        expect(streamConfig?.filters).toEqual({ sort: 'desc' });
        expect(streamConfig?.limit).toBe(10);
        expect(uuid).toBe('host-1');
    });

    it('renders the first page and the "Showing X of Y items" footer', () => {
        const el: HTMLElement = fixture.nativeElement;

        expect(el.querySelectorAll('[data-testid="activity-row"]').length).toBe(10);
        expect(el.querySelector('[data-testid="pagination-info-count"]')?.textContent).toContain(
            'Showing 10 of 12 items',
        );
    });

    it('Show More appends the next page', async () => {
        component.onShowMore();
        await sleep(20);
        fixture.detectChanges();

        expect(component.activities().length).toBe(12);
        expect(component.nextCursor()).toBeNull();
    });

    it('chevron click expands a row and a second click collapses it', () => {
        const row = (): HTMLElement =>
            fixture.nativeElement.querySelector('[data-testid="activity-row"]');

        row().click();
        fixture.detectChanges();
        expect(
            fixture.nativeElement.querySelector('[data-testid="activity-details"]'),
        ).toBeTruthy();

        row().click();
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[data-testid="activity-details"]')).toBeNull();
    });

    it('shows updated_by as the user full name, falling back to the id when the lookup fails', () => {
        expect(component.activities()[1].details.changes).toEqual([
            'Updated By: Jane Doe → user-2',
        ]);
        expect(TestBed.inject(UsersService).getUserById).toHaveBeenCalledTimes(2);
    });

    it('renders each change as label, struck previous value and new value', () => {
        component.toggleRow(component.activities()[0].id);
        fixture.detectChanges();
        const el: HTMLElement = fixture.nativeElement;
        const field = el.querySelector('[data-testid="activity-change-field"]');

        expect(field?.querySelector('.activity__label')?.textContent?.trim()).toBe('Name');
        expect(
            field?.querySelector('[data-testid="activity-change-previous"]')?.classList,
        ).toContain('activity__previous');
        expect(field?.querySelector('[data-testid="activity-change-previous"]')?.textContent).toBe(
            'Old',
        );
        expect(field?.querySelector('[data-testid="activity-change-next"]')?.textContent).toBe(
            'New',
        );
    });

    it('shows field changes, or the no-changes text when none', () => {
        const [first, , third] = component.activities();

        expect(first.details.changes).toEqual(['Name: Old → New']);
        expect(third.details.changes).toEqual([]);

        component.toggleRow(third.id);
        fixture.detectChanges();
        expect(
            fixture.nativeElement.querySelector('[data-testid="activity-changes-section"]')
                ?.textContent,
        ).toContain('No field changes recorded');
    });

    it('roleClass and actionClass fall back to default for unknown values', () => {
        expect(component.roleClass('Unknown Role')).toBe('activity__tag--default');
        expect(component.actionClass('Unknown Action')).toBe('activity__tag--default');
    });

    it('formats Date & Time as MM/DD/YY hh:mm AM/PM', () => {
        expect(component.activities()[0].dateTime).toMatch(
            /^\d{2}\/\d{2}\/\d{2} \d{2}:\d{2} (AM|PM)$/,
        );
    });

    it('shows the empty state when the host has no activity', async () => {
        pages = [buildPage(0)];
        fixture = TestBed.createComponent(ActivityComponent);
        fixture.componentRef.setInput('hostId', 'host-2');
        fixture.detectChanges();
        await sleep(20);
        fixture.detectChanges();

        expect(
            fixture.nativeElement.querySelector('[data-testid="activity-state-row"]')?.textContent,
        ).toContain('No activities found');
    });

    it('shows skeleton rows instead of the table while the first page loads', () => {
        const loading = TestBed.createComponent(ActivityComponent);
        loading.componentRef.setInput('hostId', 'host-3');
        loading.detectChanges();
        const el: HTMLElement = loading.nativeElement;

        expect(el.querySelectorAll('[data-testid="activity-skeleton-row"]').length).toBe(10);
        expect(el.querySelector('[data-testid="activity-row"]')).toBeNull();
        expect(el.querySelector('[data-testid="activity-state-row"]')).toBeNull();
    });

    it('renders the search toolbar with the Module and Action filter', () => {
        const el: HTMLElement = fixture.nativeElement;

        expect(el.querySelector('[data-testid="activity-toolbar"] app-searchbar')).toBeTruthy();
        expect(el.querySelector('[data-testid="activity-filter"]')).toBeTruthy();
        expect(component.filterOptions().map((group) => group.label)).toEqual(['Module', 'Action']);
    });

    it('keeps the table and the filter when the filter values fail to load', async () => {
        const service = TestBed.inject(ActivityLogsService);
        vi.mocked(service.getMeta).mockReturnValue(throwError(() => new Error('boom')));

        const failed = TestBed.createComponent(ActivityComponent);
        failed.componentRef.setInput('hostId', 'host-4');
        failed.detectChanges();
        await sleep(20);
        failed.detectChanges();

        expect(failed.componentInstance.filterOptions().map((group) => group.label)).toEqual([
            'Module',
            'Action',
        ]);
        expect(failed.nativeElement.querySelectorAll('[data-testid="activity-row"]').length).toBe(
            10,
        );
    });

    it('sends the search term and reloads from the first page behind the skeleton', async () => {
        component.onShowMore();
        await sleep(20);
        fixture.detectChanges();

        component.onSearch('  Acme  ');
        fixture.detectChanges();
        expect(component.isLoading()).toBe(true);
        expect(
            fixture.nativeElement.querySelectorAll('[data-testid="activity-skeleton-row"]').length,
        ).toBe(10);

        await sleep(20);
        fixture.detectChanges();

        expect(lastFilters?.search).toBe('Acme');
        expect(component.activities().length).toBe(10);
        expect(component.isLoading()).toBe(false);
    });

    it('ignores search terms under the minimum length', async () => {
        component.onSearch('a');
        await sleep(20);

        expect(lastFilters?.search).toBeUndefined();
        expect(component.isLoading()).toBe(false);
    });

    it('sends the checked module and action, and "All" clears a section', async () => {
        const groups = (module: string, action: string): FilterOption[] =>
            [
                { label: 'Module', children: [{ id: 'module', value: module, checked: true }] },
                { label: 'Action', children: [{ id: 'action', value: action, checked: true }] },
            ] as FilterOption[];

        component.onFilterChange(groups('Hosts', 'Update'));
        await sleep(20);
        expect(lastFilters).toEqual(expect.objectContaining({ module: 'Hosts', action: 'Update' }));

        component.onFilterChange(groups('all', 'Update'));
        await sleep(20);
        expect(lastFilters?.module).toBeUndefined();
        expect(lastFilters?.action).toBe('Update');
    });

    it('[E3] does not refetch a user name already resolved from an earlier page', async () => {
        const usersService = TestBed.inject(UsersService);
        vi.mocked(usersService.getUserById).mockClear();

        component.onShowMore();
        await sleep(20);
        fixture.detectChanges();

        expect(usersService.getUserById).not.toHaveBeenCalled();
    });

    it('[E9] onShowMore is a no-op when there is no next cursor', async () => {
        component.onShowMore();
        await sleep(20);
        fixture.detectChanges();
        expect(component.activities().length).toBe(12);
        expect(component.nextCursor()).toBeNull();

        component.onShowMore();
        await sleep(20);
        fixture.detectChanges();

        expect(component.activities().length).toBe(12);
    });
});
