import type { MockedObject } from 'vitest';
/** Angular Imports */
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { combineLatest, Observable, of, switchMap, throwError } from 'rxjs';

/** Core Imports */
import { ApiHostLocation } from '@core/services/hosts/hosts.interfaces';
import { HostsService } from '@core/services/hosts/hosts.service';
import { PaginatedResponse } from '@core/services/interfaces';
import { BaseQueryParams, SortOrder, TableFilter } from '@shared';
import { FilterOption } from '@shared/components/filter-dropdown/filter-dropdown.component';
import { QueryFilter } from '@shared/interfaces/filter-operator.interface';

/** Local Imports */
import { DealerHostsTabComponent } from './dealer-hosts-tab.component';

/** One request the fake hosts stream answered, as the component built it. */
interface StreamRequest {
    dealerId: string | null;
    searchTerm: string;
    filters: QueryFilter;
    page: number;
    limit: number;
    sort: Pick<BaseQueryParams, 'sortBy' | 'sortOrder'>;
}

/** Builds a host record, overridable per test. */
function buildHost(id: string, overrides: Partial<ApiHostLocation> = {}): ApiHostLocation {
    return {
        hostLocationId: id,
        hostLocationName: `Host ${id}`,
        addressLine1: '1 Main St',
        city: 'Austin',
        state: 'TX',
        zip: '73301',
        totalLicenses: 1,
        statusId: 1,
        ...overrides,
    } as ApiHostLocation;
}

/** Answers a request by paging through the given dataset, as the real endpoint would. */
function paginated(
    dataset: ApiHostLocation[],
): (req: StreamRequest) => Observable<PaginatedResponse<ApiHostLocation>> {
    return (req) => {
        const start = (req.page - 1) * req.limit;
        return of({
            data: dataset.slice(start, start + req.limit),
            total: dataset.length,
            page: req.page,
            pageSize: req.limit,
        });
    };
}

/** Default dataset: one Active, one Inactive host — enough for every test but the pagination one. */
const DEFAULT_DATASET = [buildHost('h-1', { statusId: 1 }), buildHost('h-2', { statusId: 2 })];

describe('DealerHostsTabComponent', () => {
    /** Lets the component's signal-to-observable hops settle. */
    function settle(fixture: ComponentFixture<DealerHostsTabComponent>): void {
        fixture.detectChanges();
        TestBed.tick();
        fixture.detectChanges();
    }

    /** Checked groups the Filter by dropdown would emit for a single Host Status pick. */
    function hostStatusChecked(value: 'all' | 'active' | 'inactive'): FilterOption[] {
        return [
            {
                label: 'Host Status',
                children: [{ label: value, value, id: 'hostStatus', checked: true }],
            },
        ];
    }

    /** Creates the component wired to a fake hosts stream, and records every request it made. */
    async function createComponent(
        respond: (req: StreamRequest) => Observable<PaginatedResponse<ApiHostLocation>> = paginated(
            DEFAULT_DATASET,
        ),
    ): Promise<{
        fixture: ComponentFixture<DealerHostsTabComponent>;
        component: DealerHostsTabComponent;
        requests: StreamRequest[];
    }> {
        const requests: StreamRequest[] = [];

        const hostsService = {
            getDealerHostsStream: vi
                .fn()
                .mockImplementation((config: Record<string, Observable<unknown>>) =>
                    combineLatest([
                        config['dealerId$'] as Observable<string | null>,
                        config['searchTerm$'] as Observable<string>,
                        config['filters$'] as Observable<QueryFilter>,
                        config['page$'] as Observable<number>,
                        config['limit$'] as Observable<number>,
                        config['sort$'] as Observable<
                            Pick<BaseQueryParams, 'sortBy' | 'sortOrder'>
                        >,
                    ]).pipe(
                        switchMap(([dealerId, searchTerm, filters, page, limit, sort]) => {
                            const req: StreamRequest = {
                                dealerId,
                                searchTerm,
                                filters,
                                page,
                                limit,
                                sort,
                            };
                            requests.push(req);
                            return respond(req);
                        }),
                    ),
                ),
        } as unknown as MockedObject<HostsService>;

        await TestBed.configureTestingModule({
            imports: [DealerHostsTabComponent],
            providers: [
                provideZonelessChangeDetection(),
                { provide: HostsService, useValue: hostsService },
            ],
        }).compileComponents();

        const fixture = TestBed.createComponent(DealerHostsTabComponent);
        fixture.componentRef.setInput('dealerId', 'dealer-1');
        settle(fixture);

        return { fixture, component: fixture.componentInstance, requests };
    }

    it('[NTV-517 AC1.1] defines the Host List columns in order', async () => {
        const { component } = await createComponent();

        expect(component.hostColumns.map((col) => col.field)).toEqual([
            'hostName',
            'address',
            'city',
            'state',
            'postalCode',
            'licenseCount',
            'status',
        ]);
        expect(component.hostColumns.map((col) => col.header)).toEqual([
            'Host Name',
            'Address',
            'City',
            'State',
            'Postal Code',
            'License Count',
            'Status',
        ]);
    });

    it('[NTV-517 AC1.2] requests the dealer id given on the dealerId input', async () => {
        const { requests } = await createComponent();

        expect(requests[0].dealerId).toBe('dealer-1');
    });

    it('[NTV-517 AC2.1] shows Active/Inactive rows mapped from the host status id', async () => {
        const { component } = await createComponent();

        expect(component.hostsData().map((row) => row.status)).toEqual(['Active', 'Inactive']);
    });

    it('[NTV-517 AC3.1] requests the first page at the default page size of 10', async () => {
        const { requests } = await createComponent();

        expect(requests[0]).toMatchObject({ page: 1, limit: 10 });
    });

    it('[NTV-517 AC3.2] onShowMore appends the next page onto the currently loaded rows', async () => {
        const dataset = Array.from({ length: 12 }, (_, i) => buildHost(`h-${i + 1}`));
        const { component, fixture } = await createComponent(paginated(dataset));

        expect(component.hostsData()).toHaveLength(10);

        component.onShowMore();
        settle(fixture);

        expect(component.hostsData()).toHaveLength(12);
        expect(component.hostsData().map((row) => row.id)).toEqual(
            dataset.map((h) => h.hostLocationId),
        );
    });

    it('[NTV-517 AC3.2] onShowMore does nothing once every host is already loaded', async () => {
        const { component, fixture, requests } = await createComponent();

        component.onShowMore();
        settle(fixture);

        expect(requests.length).toBe(1);
    });

    it('[NTV-517 AC4.1] maps a column header sort to its API sortBy field', async () => {
        const { component, fixture, requests } = await createComponent();

        component.onTableStateChange({
            filters: {},
            page: 1,
            pageSize: 10,
            sortField: 'licenseCount',
            sortOrder: SortOrder.ASC,
        });
        settle(fixture);

        expect(requests.at(-1)!.sort).toEqual({ sortBy: 'totalLicenses', sortOrder: 'asc' });
    });

    it('[NTV-517 AC4.2] clicking sort again reverses the order', async () => {
        const { component, fixture, requests } = await createComponent();

        component.onTableStateChange({
            filters: {},
            page: 1,
            pageSize: 10,
            sortField: 'licenseCount',
            sortOrder: SortOrder.ASC,
        });
        settle(fixture);

        component.onTableStateChange({
            filters: {},
            page: 1,
            pageSize: 10,
            sortField: 'licenseCount',
            sortOrder: SortOrder.DESC,
        });
        settle(fixture);

        expect(requests.at(-1)!.sort).toEqual({ sortBy: 'totalLicenses', sortOrder: 'desc' });
    });

    it('[NTV-517 AC5.1] has the five-field search placeholder', async () => {
        const { component } = await createComponent();

        expect(component.searchPlaceholder).toBe(
            'Search Host Name, Address, City, State, & Postal Code',
        );
    });

    it('[NTV-517 AC5.2] ignores a search term shorter than the minimum length', async () => {
        const { component, fixture, requests } = await createComponent();

        component.onSearch('ab');
        settle(fixture);

        expect(component.searchTerm()).toBe('');
        expect(requests.length).toBe(1);
    });

    it('[NTV-517 AC6.1] rests the Host Status filter on All by default', async () => {
        const { component } = await createComponent();

        expect(component.statusFilter()).toBe('all');
    });

    it('[NTV-517 AC6.2] maps a checked Active option to the active filter', async () => {
        const { component, fixture } = await createComponent();

        component.onStatusFilterChange(hostStatusChecked('active'));
        settle(fixture);

        expect(component.statusFilter()).toBe('active');
    });

    it('[NTV-517 AC6.3] sends statusId _eq the active id when filtering Active', async () => {
        const { component, fixture, requests } = await createComponent();

        component.onStatusFilterChange(hostStatusChecked('active'));
        settle(fixture);

        expect(requests.at(-1)!.filters).toEqual({ statusId: { _eq: 1 } });
    });

    it('[NTV-517 AC6.3] sends statusId _ne the active id when filtering Inactive', async () => {
        const { component, fixture, requests } = await createComponent();

        component.onStatusFilterChange(hostStatusChecked('inactive'));
        settle(fixture);

        expect(requests.at(-1)!.filters).toEqual({ statusId: { _ne: 1 } });
    });

    it('[NTV-517 AC6.3] sends no statusId filter for All', async () => {
        const { component, fixture, requests } = await createComponent();

        component.onStatusFilterChange(hostStatusChecked('active'));
        settle(fixture);
        component.onStatusFilterChange(hostStatusChecked('all'));
        settle(fixture);

        expect(requests.at(-1)!.filters).toEqual({});
    });

    it('[NTV-517 E5] ignores resubmitting the same search term', async () => {
        const { component, fixture, requests } = await createComponent();

        component.onSearch('front');
        settle(fixture);
        const countAfterFirstSearch = requests.length;

        component.onSearch('front');
        settle(fixture);

        expect(requests.length).toBe(countAfterFirstSearch);
    });

    it('[NTV-517 E6] ignores reselecting the same Host Status', async () => {
        const { component, fixture, requests } = await createComponent();
        const countBefore = requests.length;

        component.onStatusFilterChange(hostStatusChecked('all'));
        settle(fixture);

        expect(requests.length).toBe(countBefore);
    });

    it('[NTV-517 E7] ignores a repeated identical sort', async () => {
        const { component, fixture, requests } = await createComponent();
        const event: TableFilter = {
            filters: {},
            page: 1,
            pageSize: 10,
            sortField: 'licenseCount',
            sortOrder: SortOrder.ASC,
        };

        component.onTableStateChange(event);
        settle(fixture);
        const countAfterFirstSort = requests.length;

        component.onTableStateChange({ ...event });
        settle(fixture);

        expect(requests.length).toBe(countAfterFirstSort);
    });

    it('[NTV-517 E8] clears the loading signals when the stream errors fatally', async () => {
        const { component, fixture } = await createComponent(() =>
            throwError(() => new Error('boom')),
        );
        settle(fixture);

        expect(component.isLoading()).toBe(false);
        expect(component.isShowMoreLoading()).toBe(false);
    });
});
