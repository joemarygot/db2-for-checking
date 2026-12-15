import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';

import { ApiDealerInformation } from '@core/services/dealer/dealer.interface';
import { DealerService } from '@core/services/dealer/dealer.service';
import { HostFilterParams } from '@core/services/hosts/hosts.interfaces';
import {
    HOST_FILTER_AGE_GROUP_ID,
    HOST_FILTER_DEALER_GROUP_ID,
    HOST_FILTER_LICENSE_GROUP_ID,
    HOST_FILTER_TREE,
} from '@features/hosts/constants/host-filter.constants';
import { Logger } from '@shared/utils';

import {
    FilterDropdownComponent,
    FilterOption,
} from '../filter-dropdown/filter-dropdown.component';
import { HostFilterComponent } from './host-filter.component';

/** Resolves after the given number of milliseconds, to wait out the real debounce. */
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Builds a dealer record carrying only the fields the filter reads. */
const dealer = (userId: string, alias: string, businessName: string): ApiDealerInformation =>
    ({ user: { userId }, clientInformation: { alias, businessName } }) as ApiDealerInformation;

/** Wraps dealers in the list response shape. */
const page = (dealers: ApiDealerInformation[]) => ({
    data: dealers,
    meta: {
        pagination: {
            totalCount: dealers.length,
            page: 1,
            limit: 100,
            totalPages: 1,
            hasNextPage: false,
            hasPreviousPage: false,
        },
    },
});

describe('HostFilterComponent', () => {
    let fixture: ComponentFixture<HostFilterComponent>;
    let component: HostFilterComponent;
    let dealerService: { getAllReplacement: ReturnType<typeof vi.fn> };
    let emitted: HostFilterParams[];

    /** Bound filter tree, as the dropdown receives it. */
    const tree = (): FilterOption[] => component['filterTreeOptions']();

    /** Reads a group of the bound tree by id. */
    const group = (id: string): FilterOption => tree().find((node) => node.id === id)!;

    /** Wrapped dropdown instance. */
    const dropdown = (): FilterDropdownComponent => component.filterDropdownRef()!;

    /** Picks a radio leaf in a preset group through the dropdown, as a click would. */
    const pickRadio = (groupId: string, leafId: string): void => {
        const parent = dropdown()
            .groupedOptions()!
            .find((node) => node.id === groupId)!;
        const leaf = parent.children!.find((child) => child.id === leafId)!;
        dropdown()['onTreeRadioChange'](leaf, parent);
        fixture.detectChanges();
    };

    /** Ticks a dealer leaf through the dropdown, as a click would. */
    const tickDealer = (leafId: string): void => {
        const parent = dropdown()
            .groupedOptions()!
            .find((node) => node.id === HOST_FILTER_DEALER_GROUP_ID)!;
        const leaf = parent.children!.find((child) => child.id === leafId)!;
        dropdown()['onTreeCheckedChange'](leaf, true);
        fixture.detectChanges();
    };

    async function create(): Promise<void> {
        fixture = TestBed.createComponent(HostFilterComponent);
        component = fixture.componentInstance;
        emitted = [];
        component.selectionChange.subscribe((params) => emitted.push(params));
        fixture.detectChanges();
        await fixture.whenStable();
    }

    beforeEach(async () => {
        dealerService = {
            getAllReplacement: vi
                .fn()
                .mockReturnValue(
                    of(page([dealer('d-1', 'Alpha', 'Alpha LLC'), dealer('d-2', 'Beta', '')])),
                ),
        };

        await TestBed.configureTestingModule({
            imports: [HostFilterComponent],
            providers: [
                provideZonelessChangeDetection(),
                { provide: DealerService, useValue: dealerService as unknown as DealerService },
            ],
        }).compileComponents();

        await create();
    });

    it('[NTV-644 AC2] emits the picked license range as totalLicenses', async () => {
        pickRadio(HOST_FILTER_LICENSE_GROUP_ID, 'host-license-0-5');
        await sleep(350);

        expect(emitted.at(-1)).toEqual({
            totalLicenses: 'licenses_0_5',
            monthAsHost: null,
            dealerIds: [],
        });
    });

    it('[NTV-644 AC3] makes both preset groups single-select', () => {
        expect(group(HOST_FILTER_LICENSE_GROUP_ID).isRadio).toBe(true);
        expect(group(HOST_FILTER_AGE_GROUP_ID).isRadio).toBe(true);
    });

    it('[NTV-644 AC3] keeps only the latest license range when a second one is picked', async () => {
        pickRadio(HOST_FILTER_LICENSE_GROUP_ID, 'host-license-0-5');
        pickRadio(HOST_FILTER_LICENSE_GROUP_ID, 'host-license-6-10');
        await sleep(350);

        const checked = group(HOST_FILTER_LICENSE_GROUP_ID)
            .children!.filter((child) => child.checked)
            .map((child) => child.id);
        expect(checked).toEqual(['host-license-6-10']);
        expect(emitted.at(-1)?.totalLicenses).toBe('licenses_6_10');
    });

    it('[NTV-644 AC4] lists 0 - 5, 6 - 10 and 11 and Above license ranges in order', () => {
        const children = HOST_FILTER_TREE.find(
            (node) => node.id === HOST_FILTER_LICENSE_GROUP_ID,
        )!.children!;

        expect(children.map((child) => child.label)).toEqual([
            '0 - 5 Licenses',
            '6 - 10 Licenses',
            '11 and Above Licenses',
        ]);
        expect(children.map((child) => child.filterValue)).toEqual([
            'licenses_0_5',
            'licenses_6_10',
            'licenses_11_plus',
        ]);
    });

    it('[NTV-644 AC5] lists 0 - 3, 4 - 9 and Above 10 months age ranges in order', () => {
        const children = HOST_FILTER_TREE.find(
            (node) => node.id === HOST_FILTER_AGE_GROUP_ID,
        )!.children!;

        expect(children.map((child) => child.label)).toEqual([
            '0 - 3 months',
            '4 - 9 months',
            'Above 10 months',
        ]);
        expect(children.map((child) => child.filterValue)).toEqual([
            'months_0_3',
            'months_4_9',
            'months_10_plus',
        ]);
    });

    it('[NTV-644 AC5] emits the picked age range as monthAsHost', async () => {
        pickRadio(HOST_FILTER_AGE_GROUP_ID, 'host-age-4-9');
        await sleep(350);

        expect(emitted.at(-1)?.monthAsHost).toBe('months_4_9');
    });

    it('[NTV-644 AC6] lists the loaded dealers in the dealer group', () => {
        const dealers = group(HOST_FILTER_DEALER_GROUP_ID);

        expect(dealers.searchable).toBe(true);
        expect(dealers.isRadio).toBeFalsy();
        expect(dealers.children!.map((child) => child.value)).toEqual(['d-1', 'd-2']);
    });

    it('[NTV-644 AC6] emits every ticked dealer in dealerIds', async () => {
        tickDealer('host-dealer-d-1');
        tickDealer('host-dealer-d-2');
        await sleep(350);

        expect(emitted.at(-1)?.dealerIds).toEqual(['d-1', 'd-2']);
    });

    it('[NTV-644 AC7] removing one chip emits the selection without that item', async () => {
        pickRadio(HOST_FILTER_LICENSE_GROUP_ID, 'host-license-11-plus');
        tickDealer('host-dealer-d-1');
        await sleep(350);

        const licenseLeaf = dropdown()
            .groupedOptions()!
            .find((node) => node.id === HOST_FILTER_LICENSE_GROUP_ID)!
            .children!.find((child) => child.id === 'host-license-11-plus')!;
        dropdown().onRemoveFilter(licenseLeaf);
        fixture.detectChanges();
        await sleep(350);

        expect(emitted.at(-1)).toEqual({
            totalLicenses: null,
            monthAsHost: null,
            dealerIds: ['d-1'],
        });
    });

    it('[NTV-644 AC7] Clear All emits an empty selection', async () => {
        pickRadio(HOST_FILTER_AGE_GROUP_ID, 'host-age-0-3');
        tickDealer('host-dealer-d-2');
        await sleep(350);

        dropdown().onClearAll();
        fixture.detectChanges();
        await sleep(350);

        expect(emitted.at(-1)).toEqual({ totalLicenses: null, monthAsHost: null, dealerIds: [] });
    });

    it('[NTV-644 E1] emits only the last of several quick changes, once', async () => {
        pickRadio(HOST_FILTER_LICENSE_GROUP_ID, 'host-license-0-5');
        pickRadio(HOST_FILTER_LICENSE_GROUP_ID, 'host-license-6-10');
        pickRadio(HOST_FILTER_AGE_GROUP_ID, 'host-age-0-3');
        await sleep(100);
        expect(emitted).toHaveLength(0);

        await sleep(300);
        expect(emitted).toHaveLength(1);
        expect(emitted[0]).toEqual({
            totalLicenses: 'licenses_6_10',
            monthAsHost: 'months_0_3',
            dealerIds: [],
        });
    });

    it('[NTV-644 E2] leaves the dealer list empty and stops loading when the lookup fails', async () => {
        vi.spyOn(Logger, 'error').mockImplementation(() => undefined);
        dealerService.getAllReplacement.mockReturnValue(throwError(() => new Error('boom')));
        await create();

        const dealers = group(HOST_FILTER_DEALER_GROUP_ID);
        expect(dealers.children).toBeUndefined();
        expect(dealers.loading).toBe(false);
        expect(dealers.initializing).toBe(false);
    });

    it('[NTV-644 E3] sends a dealer group search as search and searchFields', () => {
        dealerService.getAllReplacement.mockClear();

        component['onGroupSearch']({ group: group(HOST_FILTER_DEALER_GROUP_ID), term: 'alp' });

        expect(dealerService.getAllReplacement).toHaveBeenCalledWith({
            page: 1,
            limit: 100,
            search: 'alp',
            searchFields: ['clientInformation.alias', 'clientInformation.businessName'],
        });
    });

    it('[NTV-644 E3] ignores a search from a group other than dealers', () => {
        dealerService.getAllReplacement.mockClear();

        component['onGroupSearch']({ group: group(HOST_FILTER_LICENSE_GROUP_ID), term: 'x' });

        expect(dealerService.getAllReplacement).not.toHaveBeenCalled();
    });

    it('[NTV-644 E4] keeps a ticked dealer listed after a search drops it', () => {
        tickDealer('host-dealer-d-1');
        dealerService.getAllReplacement.mockReturnValue(of(page([dealer('d-2', 'Beta', '')])));

        component['onGroupSearch']({ group: group(HOST_FILTER_DEALER_GROUP_ID), term: 'beta' });
        fixture.detectChanges();

        const children = group(HOST_FILTER_DEALER_GROUP_ID).children!;
        expect(children.map((child) => child.value)).toEqual(['d-2', 'd-1']);
        expect(children.find((child) => child.value === 'd-1')?.checked).toBe(true);
    });

    it('[NTV-644 E5] reset unticks every option without emitting', async () => {
        pickRadio(HOST_FILTER_LICENSE_GROUP_ID, 'host-license-0-5');
        tickDealer('host-dealer-d-1');
        await sleep(350);
        const emittedBefore = emitted.length;

        component.reset();
        fixture.detectChanges();
        await sleep(350);

        const anyChecked = (nodes: FilterOption[]): boolean =>
            nodes.some((node) => node.checked || anyChecked(node.children ?? []));
        expect(anyChecked(tree())).toBe(false);
        expect(emitted).toHaveLength(emittedBefore);
    });

    it('[NTV-644 E6] shows the dealer header spinner only until the first load', async () => {
        const pending = new Subject<ReturnType<typeof page>>();
        dealerService.getAllReplacement.mockReturnValue(pending);
        await create();

        expect(group(HOST_FILTER_DEALER_GROUP_ID).initializing).toBe(true);
        expect(group(HOST_FILTER_DEALER_GROUP_ID).loading).toBe(true);

        pending.next(page([dealer('d-9', 'Gamma', 'Gamma Inc')]));
        pending.complete();

        expect(group(HOST_FILTER_DEALER_GROUP_ID).initializing).toBe(false);
        expect(group(HOST_FILTER_DEALER_GROUP_ID).loading).toBe(false);
    });

    it('[NTV-644 E6] labels a dealer by alias and business name, skipping an empty part', () => {
        const labels = group(HOST_FILTER_DEALER_GROUP_ID).children!.map((child) => child.label);

        expect(labels).toEqual(['Alpha Alpha LLC', 'Beta']);
    });
});
