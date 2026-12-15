import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TemplateRef } from '@angular/core';
import { of } from 'rxjs';

import { HostFilterParams } from '@core/services/hosts/hosts.interfaces';
import { HostsService } from '@core/services/hosts/hosts.service';
import { HostFilterComponent } from '@shared/components/host-filter/host-filter.component';

import { AuthService } from '@core/services/auth/auth.service';
import { HOSTS_COLUMNS } from './constants/hosts-table.constants';
import { HostsComponent } from './hosts.component';

const readSubNavBarContent = (component: HostsComponent): TemplateRef<void> | undefined =>
    (component as unknown as Record<string, () => TemplateRef<void> | undefined>)[
        'subNavBarContent'
    ]();

/** Empty hosts page, as the list endpoint returns it. */
const EMPTY_PAGE = {
    data: [],
    meta: {
        pagination: {
            totalCount: 0,
            page: 1,
            limit: 10,
            totalPages: 0,
            hasNextPage: false,
            hasPreviousPage: false,
        },
    },
};

/** Filter state with nothing selected. */
const NO_FILTERS: HostFilterParams = { totalLicenses: null, monthAsHost: null, dealerIds: [] };

describe('HostsComponent', () => {
    let component: HostsComponent;
    let fixture: ComponentFixture<HostsComponent>;
    let getAll: ReturnType<typeof vi.spyOn>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [HostsComponent],
            providers: [provideHttpClient(), provideHttpClientTesting()],
        }).compileComponents();

        const hostsService = TestBed.inject(HostsService);
        getAll = vi.spyOn(hostsService, 'getAll').mockReturnValue(of(EMPTY_PAGE) as never);

        fixture = TestBed.createComponent(HostsComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('[NTV-647 AC10] HOSTS_COLUMNS has no programmaticId column', () => {
        expect(HOSTS_COLUMNS.some((column) => column.field === 'programmaticId')).toBe(false);
    });

    it('[NTV-647 AC10] HOSTS_COLUMNS labels the licenses column "Total Licenses"', () => {
        const column = HOSTS_COLUMNS.find((c) => c.field === 'totalLicenses');
        expect(column?.header).toBe('Total Licenses');
    });

    it('[NTV-644 AC1] loads the full host list with no filter on first load', () => {
        expect(getAll).toHaveBeenCalledTimes(1);
        expect(getAll.mock.calls[0][1]).toEqual(NO_FILTERS);
    });

    it('[NTV-644 AC8] refetches from page 1 with the narrowed selection when a filter is removed', () => {
        component['page'].set(3);
        const reduced: HostFilterParams = { ...NO_FILTERS, dealerIds: ['d-1'] };

        component['onHostFiltersChanged'](reduced);

        const [query, filters] = getAll.mock.calls.at(-1)!;
        expect(filters).toEqual(reduced);
        expect(query.page).toBe(1);
        expect(component['page']()).toBe(1);
    });

    it('[NTV-644 AC8] refetches with no filter once every filter is cleared', () => {
        component['onHostFiltersChanged']({
            totalLicenses: 'licenses_0_5',
            monthAsHost: 'months_0_3',
            dealerIds: ['d-1'],
        });

        component['onHostFiltersChanged'](NO_FILTERS);

        expect(getAll.mock.calls.at(-1)![1]).toEqual(NO_FILTERS);
    });

    it('[NTV-644 E12] table reset clears the hosts filter and refetches with no filter', () => {
        const hostFilter = fixture.debugElement.query(
            (el) => el.componentInstance instanceof HostFilterComponent,
        ).componentInstance as HostFilterComponent;
        const reset = vi.spyOn(hostFilter, 'reset');
        component['onHostFiltersChanged']({ ...NO_FILTERS, monthAsHost: 'months_4_9' });

        component['onTableReset']();

        expect(reset).toHaveBeenCalled();
        expect(component['hostFilters']()).toEqual(NO_FILTERS);
        expect(getAll.mock.calls.at(-1)![1]).toEqual(NO_FILTERS);
    });
});

describe('HostsComponent - dealer-scoped visibility', () => {
    let fixture: ComponentFixture<HostsComponent>;

    async function createWithDealerScoped(isDealerScoped: boolean): Promise<ComponentFixture<HostsComponent>> {
        TestBed.configureTestingModule({
            imports: [HostsComponent],
        });
        TestBed.overrideProvider(AuthService, {
            useValue: { isDealerScoped: () => isDealerScoped },
        });
        await TestBed.compileComponents();

        const createdFixture = TestBed.createComponent(HostsComponent);
        createdFixture.detectChanges();
        return createdFixture;
    }

    afterEach(() => {
        TestBed.resetTestingModule();
    });

    it('[NTV-647 AC5] hides the Show Analytics button for a dealer-scoped user', async () => {
        fixture = await createWithDealerScoped(true);
        const component = fixture.componentInstance;
        const view = readSubNavBarContent(component)!.createEmbeddedView(undefined);
        view.detectChanges();
        const root = view.rootNodes[0] as HTMLElement;
        expect(root.querySelector('[data-testid="show-analytics-btn"]')).toBeNull();
    });

    it('[NTV-647 AC5] shows the Show Analytics button for a non-dealer-scoped user', async () => {
        fixture = await createWithDealerScoped(false);
        const component = fixture.componentInstance;
        const view = readSubNavBarContent(component)!.createEmbeddedView(undefined);
        view.detectChanges();
        const root = view.rootNodes[0] as HTMLElement;
        expect(root.querySelector('[data-testid="show-analytics-btn"]')).not.toBeNull();
    });
});
