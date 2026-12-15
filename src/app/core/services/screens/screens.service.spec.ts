/** Angular Imports */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

/** Core Imports */
import { PaginatedResponse } from '@core/services/interfaces/pagination.interface';

/** Shared Imports */
import { SortOrder, TableFilter } from '@shared';

/** Feature Imports */
import { UIScreens } from '@features/screens/interfaces';

/** Local Imports */
import { CreateScreenZonePlaylistDto } from './screens.interfaces';
import { ScreensService } from './screens.service';

/** The zone assignment saved in the save tests. */
const ZONE_PLAYLIST: CreateScreenZonePlaylistDto = {
    screenId: 'screen-1',
    templateId: 'template-1',
    templateZoneId: 'zone-1',
    playlistId: 'playlist-1',
};

/** URL of the zone assignment's update endpoint. */
const UPDATE_URL = '/api/screen-zone-playlists/screen-1/template-1/zone-1';

/** Waits for `debounceTime(0)` and other next-tick work. */
const nextTick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

describe('ScreensService', () => {
    let service: ScreensService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting()],
        });
        service = TestBed.inject(ScreensService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => httpMock.verify());

    describe('saveScreenZonePlaylist', () => {
        it('[E26] updates an existing assignment, and creates it when the update finds nothing (404)', () => {
            let done = false;
            service.saveScreenZonePlaylist(ZONE_PLAYLIST, true).subscribe(() => (done = true));

            const update = httpMock.expectOne(UPDATE_URL);
            expect(update.request.method).toBe('PATCH');
            expect(update.request.body).toEqual({ playlistId: 'playlist-1' });
            update.flush(null, { status: 404, statusText: 'Not Found' });

            const create = httpMock.expectOne('/api/screen-zone-playlists');
            expect(create.request.method).toBe('POST');
            expect(create.request.body).toEqual(ZONE_PLAYLIST);
            create.flush({});

            expect(done).toBe(true);
        });

        it('[E27] creates a new assignment, updates it on 400 or 409, and passes any other error on', () => {
            let done = false;
            service.saveScreenZonePlaylist(ZONE_PLAYLIST, false).subscribe(() => (done = true));
            httpMock
                .expectOne('/api/screen-zone-playlists')
                .flush(null, { status: 409, statusText: 'Conflict' });
            httpMock.expectOne(UPDATE_URL).flush({});
            expect(done).toBe(true);

            done = false;
            service.saveScreenZonePlaylist(ZONE_PLAYLIST, false).subscribe(() => (done = true));
            httpMock
                .expectOne('/api/screen-zone-playlists')
                .flush(null, { status: 400, statusText: 'Bad Request' });
            httpMock.expectOne(UPDATE_URL).flush({});
            expect(done).toBe(true);

            let status = 0;
            service
                .saveScreenZonePlaylist(ZONE_PLAYLIST, false)
                .subscribe({ error: (error: { status: number }) => (status = error.status) });
            httpMock
                .expectOne('/api/screen-zone-playlists')
                .flush(null, { status: 500, statusText: 'Server Error' });
            httpMock.expectNone(UPDATE_URL);
            expect(status).toBe(500);
        });
    });

    describe('getScreensStream', () => {
        /** Subscribes to the stream for the given search term and returns what it emits. */
        const stream = (searchTerm: string): PaginatedResponse<UIScreens>[] => {
            const emitted: PaginatedResponse<UIScreens>[] = [];
            service
                .getScreensStream({
                    searchTerm$: of(searchTerm),
                    refreshTrigger$: of(0),
                    page$: of(1),
                })
                .subscribe((res) => emitted.push(res));
            return emitted;
        };

        it('[E28] maps screens to rows with "—" for blanks, and sends searchFields only with a search term', async () => {
            const emitted = stream('lobby');
            await nextTick();

            const req = httpMock.expectOne((r) => r.url === '/api/screens');
            expect(req.request.params.get('search')).toBe('lobby');
            expect(req.request.params.get('searchFields')).toBe('screenName,dealerAlias');
            req.flush({
                data: [
                    {
                        screenId: 'screen-1',
                        screenName: 'Lobby',
                        dealerAlias: 'Acme',
                        tags: [{ tagLabel: 'North' }, { tagLabel: '' }, { tagLabel: 'Promo' }],
                    },
                    { screenId: 'screen-2', screenName: '', tags: [] },
                ],
                meta: { pagination: { totalCount: 2, page: 1, limit: 10 } },
            });

            expect(emitted).toHaveLength(1);
            expect(emitted[0].total).toBe(2);
            expect(emitted[0].data[0]).toEqual(
                expect.objectContaining({
                    id: 'screen-1',
                    screenName: 'Lobby',
                    dealer: 'Acme',
                    host: '—',
                    creationDate: '—',
                    tags: 'North, Promo',
                }),
            );
            expect(emitted[0].data[1]).toEqual(
                expect.objectContaining({ screenName: '—', dealer: '—', tags: '—' }),
            );

            stream('');
            await nextTick();
            const unsearched = httpMock.expectOne((r) => r.url === '/api/screens');
            expect(unsearched.request.params.has('search')).toBe(false);
            expect(unsearched.request.params.has('searchFields')).toBe(false);
            unsearched.flush({ data: [], meta: { pagination: { totalCount: 0 } } });
        });

        it('[E29] emits an empty page when the screens request fails', async () => {
            const emitted = stream('');
            await nextTick();

            httpMock
                .expectOne((r) => r.url === '/api/screens')
                .flush(null, { status: 500, statusText: 'Server Error' });

            expect(emitted).toEqual([{ data: [], total: 0, page: 1, pageSize: 0 }]);
        });

        /** Streams one page holding the given screens and returns the mapped rows. */
        const rowsFor = async (screens: Record<string, unknown>[]): Promise<UIScreens[]> => {
            const emitted = stream('');
            await nextTick();
            httpMock
                .expectOne((r) => r.url === '/api/screens')
                .flush({ data: screens, meta: { pagination: { totalCount: screens.length } } });
            return emitted[0].data;
        };

        it('[NTV-678 AC3.3] keeps the API casing for screen name, dealer, host, template and created by', async () => {
            const [row] = await rowsFor([
                {
                    screenId: 'screen-1',
                    screenName: "KFC Test McDonald's ABC",
                    dealerAlias: 'NCTV',
                    hostLocationName: 'Starbucks Coffee Company',
                    templateName: '4K FS Template',
                    createdByName: 'Vince Cabunilas',
                },
            ]);

            expect(row).toEqual(
                expect.objectContaining({
                    screenName: "KFC Test McDonald's ABC",
                    dealer: 'NCTV',
                    host: 'Starbucks Coffee Company',
                    template: '4K FS Template',
                    createdBy: 'Vince Cabunilas',
                }),
            );
        });

        it('[NTV-678 AC3.6] capitalizes the first letter of the type and keeps the rest', async () => {
            const rows = await rowsFor([
                { screenId: 'a', screenTypeName: 'ad' },
                { screenId: 'b', screenTypeName: 'menu' },
                { screenId: 'c', screenTypeName: 'closed' },
                { screenId: 'd', screenTypeName: 'LCD Display' },
                { screenId: 'e', screenTypeName: 'LED Display' },
            ]);

            expect(rows.map((row) => row.type)).toEqual([
                'Ad',
                'Menu',
                'Closed',
                'LCD Display',
                'LED Display',
            ]);
        });

        it('[NTV-678 E1] shows "—" when the screen type is missing or blank', async () => {
            const rows = await rowsFor([
                { screenId: 'a' },
                { screenId: 'b', screenTypeName: null },
                { screenId: 'c', screenTypeName: '' },
                { screenId: 'd', screenTypeName: '   ' },
            ]);

            expect(rows.map((row) => row.type)).toEqual(['—', '—', '—', '—']);
        });

        it('[NTV-678 E2] trims spaces around the screen type', async () => {
            const [row] = await rowsFor([{ screenId: 'a', screenTypeName: '  menu  ' }]);

            expect(row.type).toBe('Menu');
        });

        it('[NTV-678 AC6] requests 10 screens per page by default', async () => {
            stream('');
            await nextTick();

            const req = httpMock.expectOne((r) => r.url === '/api/screens');
            expect(req.request.params.get('limit')).toBe('10');
            expect(req.request.params.get('page')).toBe('1');
            req.flush({ data: [], meta: { pagination: { totalCount: 0 } } });
        });
    });

    describe('getScreensStream header sort', () => {
        /** Builds the table state a header click reports. */
        const headerSort = (sortField: string, sortOrder: SortOrder): TableFilter => ({
            filters: {},
            page: 1,
            pageSize: 10,
            sortField,
            sortOrder,
        });

        /**
         * Streams once with the given header sort and returns the sort params sent to the API.
         * @param sort - The table state, or null for no header sort.
         * @returns The `sortBy` and `sortOrder` query params.
         */
        const sentSort = async (
            sort: TableFilter | null,
        ): Promise<{ sortBy: string | null; sortOrder: string | null }> => {
            service
                .getScreensStream({
                    searchTerm$: of(''),
                    refreshTrigger$: of(0),
                    page$: of(1),
                    sort$: of(sort),
                })
                .subscribe();
            await nextTick();

            const req = httpMock.expectOne((r) => r.url === '/api/screens');
            const sent = {
                sortBy: req.request.params.get('sortBy'),
                sortOrder: req.request.params.get('sortOrder'),
            };
            req.flush({ data: [], meta: { pagination: { totalCount: 0 } } });
            return sent;
        };

        it('[NTV-678 AC4] sends the API sortBy for each sortable column, ascending on the first click', async () => {
            const expected: Record<string, string> = {
                screenName: 'screenName',
                dealer: 'dealerAlias',
                host: 'hostLocationName',
                type: 'screenTypeName',
                template: 'templateName',
                creationDate: 'createdAt',
                createdBy: 'createdByName',
            };

            for (const [column, sortBy] of Object.entries(expected)) {
                expect(await sentSort(headerSort(column, SortOrder.ASC))).toEqual({
                    sortBy,
                    sortOrder: 'ASC',
                });
            }
        });

        it('[NTV-678 AC4.1] sends DESC when the column is clicked again', async () => {
            expect(await sentSort(headerSort('host', SortOrder.DESC))).toEqual({
                sortBy: 'hostLocationName',
                sortOrder: 'DESC',
            });
        });

        it('[NTV-678 E31] keeps createdAt DESC when no header sort is set', async () => {
            expect(await sentSort(null)).toEqual({ sortBy: 'createdAt', sortOrder: 'DESC' });
        });

        it('[NTV-678 E32] keeps the default sort for a column with no API sort field', async () => {
            expect(await sentSort(headerSort('tags', SortOrder.ASC))).toEqual({
                sortBy: 'createdAt',
                sortOrder: 'DESC',
            });
        });
    });

    describe('getScreenLicenseIds', () => {
        it('[E30] returns each linked license id once', () => {
            let ids: string[] = [];
            service.getScreenLicenseIds('screen-1').subscribe((res) => (ids = res));

            httpMock
                .expectOne((r) => r.url === '/api/license-screens')
                .flush({
                    data: [
                        { licenseId: 'license-a' },
                        { licenseId: 'license-a' },
                        { licenseId: 'license-b' },
                    ],
                    meta: { pagination: { totalCount: 3 } },
                });

            expect(ids).toEqual(['license-a', 'license-b']);
        });
    });

    describe('clearCache', () => {
        it('[E31] drops only the cached entries of the given screen', () => {
            const load = (screenId: string): void => {
                service.getScreenLicenseIds(screenId).subscribe();
            };
            const flushPending = (): void =>
                httpMock
                    .match((r) => r.url === '/api/license-screens')
                    .forEach((req) =>
                        req.flush({ data: [], meta: { pagination: { totalCount: 0 } } }),
                    );

            load('screen-1');
            load('screen-2');
            flushPending();

            service.clearCache('screen-1');
            load('screen-1');
            load('screen-2');

            const refetched = httpMock.match((r) => r.url === '/api/license-screens');
            expect(refetched).toHaveLength(1);
            expect(refetched[0].request.params.get('filters')).toContain('screen-1');
            refetched[0].flush({ data: [], meta: { pagination: { totalCount: 0 } } });
        });
    });

    describe('unassignLicenses', () => {
        it('[NTV-693 E1] posts the license ids to the unassign endpoint and returns the message', () => {
            let message = '';
            service
                .unassignLicenses('screen-1', { licenseIds: ['license-a', 'license-b'] })
                .subscribe((value) => (message = value));

            const req = httpMock.expectOne('/api/screens/screen-1/licenses/unassign');
            expect(req.request.method).toBe('POST');
            expect(req.request.body).toEqual({ licenseIds: ['license-a', 'license-b'] });
            req.flush({ data: { message: 'Licenses unassigned' } });

            expect(message).toBe('Licenses unassigned');
        });
    });

    describe('assignLicenses', () => {
        it('[NTV-693 E9] posts the license ids to the assign endpoint and returns the message', () => {
            let message = '';
            service
                .assignLicenses('screen-1', { licenseIds: ['license-a', 'license-b'] })
                .subscribe((value) => (message = value));

            const req = httpMock.expectOne('/api/screens/screen-1/licenses/assign');
            expect(req.request.method).toBe('POST');
            expect(req.request.body).toEqual({ licenseIds: ['license-a', 'license-b'] });
            req.flush({ data: { message: 'Licenses assigned' } });

            expect(message).toBe('Licenses assigned');
        });
    });
});
