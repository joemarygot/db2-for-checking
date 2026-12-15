import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import { ActivityLogFilters } from './activity-logs.interfaces';
import { ActivityLogsService } from './activity-logs.service';

/** Resolves after the given number of milliseconds, to wait out the stream's real debounce. */
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe('ActivityLogsService', () => {
    let service: ActivityLogsService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                provideZonelessChangeDetection(),
                provideHttpClient(),
                provideHttpClientTesting(),
            ],
        });
        service = TestBed.inject(ActivityLogsService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => httpMock.verify());

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    it('[E5] getFeedStream emits an empty page instead of erroring when the request fails', async () => {
        const filters$ = new BehaviorSubject<ActivityLogFilters>({});
        const cursor$ = new BehaviorSubject<string | null>(null);
        const refreshTrigger$ = new BehaviorSubject<number>(0);
        let page: { data: unknown[]; meta: { limit: number } } | undefined;

        service
            .getFeedStream({ filters$, cursor$, refreshTrigger$, limit: 10 })
            .subscribe((p) => (page = p));
        await sleep(50);

        const req = httpMock.expectOne((r) => r.url === '/api/activity-logs/feed');
        req.flush('boom', { status: 500, statusText: 'Server Error' });

        expect(page).toEqual({ data: [], meta: { limit: 10 } });
    });

    it('getEntityFeedStream calls the entity route with the fixed filters, limit and cursor', async () => {
        const uuid$ = new BehaviorSubject<string>('host-1');
        const cursor$ = new BehaviorSubject<string | null>('abc');

        service
            .getEntityFeedStream({
                type: 'host_location',
                uuid$,
                cursor$,
                filters: { sort: 'desc' },
                limit: 10,
            })
            .subscribe();
        await sleep(50);

        const req = httpMock.expectOne(
            (r) => r.url === '/api/activity-logs/entity/host_location/host-1',
        );
        expect(req.request.params.get('sort')).toBe('desc');
        expect(req.request.params.get('limit')).toBe('10');
        expect(req.request.params.get('cursor')).toBe('abc');
        req.flush({ data: [], meta: { limit: 10 } });
    });

    it('[E4] getEntityFeedStream falls back to an empty page instead of erroring', async () => {
        const uuid$ = new BehaviorSubject<string>('host-1');
        const cursor$ = new BehaviorSubject<string | null>(null);
        let page: { data: unknown[]; meta: { limit: number } } | undefined;

        service
            .getEntityFeedStream({ type: 'host_location', uuid$, cursor$, limit: 10 })
            .subscribe((p) => (page = p));
        await sleep(50);

        const req = httpMock.expectOne(
            (r) => r.url === '/api/activity-logs/entity/host_location/host-1',
        );
        req.flush('boom', { status: 500, statusText: 'Server Error' });

        expect(page).toEqual({ data: [], meta: { limit: 10 } });
    });

    it('[E5] getEntityFeedStream omits the cursor param on the first page', async () => {
        const uuid$ = new BehaviorSubject<string>('host-1');
        const cursor$ = new BehaviorSubject<string | null>(null);

        service
            .getEntityFeedStream({ type: 'host_location', uuid$, cursor$, limit: 10 })
            .subscribe();
        await sleep(50);

        const req = httpMock.expectOne(
            (r) => r.url === '/api/activity-logs/entity/host_location/host-1',
        );
        expect(req.request.params.has('cursor')).toBe(false);
        req.flush({ data: [], meta: { limit: 10 } });
    });

    it('getEntityFeedStream sends the picked filters with the fixed ones and refetches on change', async () => {
        const uuid$ = new BehaviorSubject<string>('host-1');
        const cursor$ = new BehaviorSubject<string | null>(null);
        const filters$ = new BehaviorSubject<ActivityLogFilters>({ search: 'Acme' });
        const url = '/api/activity-logs/entity/host_location/host-1';

        service
            .getEntityFeedStream({
                type: 'host_location',
                uuid$,
                cursor$,
                filters$,
                filters: { sort: 'desc' },
                limit: 10,
            })
            .subscribe();
        await sleep(50);

        const first = httpMock.expectOne((r) => r.url === url);
        expect(first.request.params.get('search')).toBe('Acme');
        expect(first.request.params.get('sort')).toBe('desc');
        first.flush({ data: [], meta: { limit: 10 } });

        filters$.next({ module: 'Hosts', action: 'Update' });
        await sleep(50);

        const second = httpMock.expectOne((r) => r.url === url);
        expect(second.request.params.get('module')).toBe('Hosts');
        expect(second.request.params.get('action')).toBe('Update');
        expect(second.request.params.has('search')).toBe(false);
        second.flush({ data: [], meta: { limit: 10 } });
    });
});
