import { ComponentFixture, TestBed } from '@angular/core/testing';

import { FilterDropdownComponent, FilterOption } from './filter-dropdown.component';

/** Mirrors the licenses tree's Assigned > Offline > sub-range branch. */
const buildTree = (): FilterOption[] => [
    {
        id: 'license-status',
        label: 'License Status',
        children: [
            {
                id: 'assigned',
                label: 'Assigned',
                children: [
                    { id: 'assigned:online', label: 'Online' },
                    {
                        id: 'assigned:offline',
                        label: 'Offline',
                        isRadio: true,
                        expanded: true,
                        children: [
                            { id: 'offline:5_days', label: '5 days' },
                            { id: 'offline:6_30_days', label: '6-30 days' },
                        ],
                    },
                ],
            },
        ],
    },
];

describe('FilterDropdownComponent', () => {
    let component: FilterDropdownComponent;
    let fixture: ComponentFixture<FilterDropdownComponent>;

    /** Reads a node out of the bound tree by id. */
    const nodeById = (nodes: FilterOption[], id: string): FilterOption => {
        for (const node of nodes) {
            if (node.id === id) return node;
            if (node.children?.length) {
                const found = nodeById(node.children, id);
                if (found) return found;
            }
        }
        return undefined as unknown as FilterOption;
    };

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [FilterDropdownComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(FilterDropdownComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('parent selection in a grouped tree', () => {
        let tree: FilterOption[];

        beforeEach(async () => {
            tree = buildTree();
            fixture.componentRef.setInput('type', 'grouped');
            fixture.componentRef.setInput('checkableParents', true);
            fixture.componentRef.setInput('groupedOptions', tree);
            fixture.detectChanges();
            await fixture.whenStable();
        });

        it('clears sub-range selections when the parent is ticked', () => {
            const offline = nodeById(tree, 'assigned:offline');
            nodeById(tree, 'offline:6_30_days').checked = true;

            component['onTreeCheckedChange'](offline, true);

            expect(offline.checked).toBe(true);
            expect(nodeById(tree, 'offline:6_30_days').checked).toBe(false);
        });

        it('clears sub-range selections when the parent is unticked', () => {
            const offline = nodeById(tree, 'assigned:offline');
            offline.checked = true;
            nodeById(tree, 'offline:5_days').checked = true;

            component['onTreeCheckedChange'](offline, false);

            expect(nodeById(tree, 'offline:5_days').checked).toBe(false);
        });

        it('falls back to the group above when a row is unticked', () => {
            const assigned = nodeById(tree, 'assigned');
            const offline = nodeById(tree, 'assigned:offline');
            component['onTreeCheckedChange'](offline, true);

            component['onTreeCheckedChange'](offline, false);

            expect(offline.checked).toBe(false);
            expect(assigned.checked).toBe(true);
        });

        it('has nothing to fall back to when a row under a section is unticked', () => {
            const assigned = nodeById(tree, 'assigned');
            const section = nodeById(tree, 'license-status');
            component['onTreeCheckedChange'](assigned, true);

            component['onTreeCheckedChange'](assigned, false);

            expect(assigned.checked).toBe(false);
            expect(section.checked).toBeFalsy();
            expect(component.activeFilterChips()).toEqual([]);
        });

        it('collapses the parent and reports it, so the host map follows', () => {
            const offline = nodeById(tree, 'assigned:offline');
            const expanded: FilterOption[] = [];
            component.treeExpandedChange.subscribe((node) => expanded.push(node));

            component['onTreeCheckedChange'](offline, true);

            expect(offline.expanded).toBe(false);
            expect(expanded).toContain(offline);
        });

        it('clears the whole branch when Assigned itself is ticked', () => {
            const assigned = nodeById(tree, 'assigned');
            nodeById(tree, 'assigned:offline').checked = true;
            nodeById(tree, 'offline:5_days').checked = true;

            component['onTreeCheckedChange'](assigned, true);

            expect(nodeById(tree, 'assigned:offline').checked).toBe(false);
            expect(nodeById(tree, 'offline:5_days').checked).toBe(false);
        });

        it('drops the cleared sub-range from the emitted selection', () => {
            const offline = nodeById(tree, 'assigned:offline');
            nodeById(tree, 'offline:6_30_days').checked = true;
            let emitted: FilterOption[] = [];
            component.groupedOptionsChanged.subscribe((options) => (emitted = options));

            component['onTreeCheckedChange'](offline, true);

            const flatIds: string[] = [];
            const collect = (nodes: FilterOption[]): void => {
                for (const node of nodes) {
                    if (node.id) flatIds.push(node.id);
                    if (node.children?.length) collect(node.children);
                }
            };
            collect(emitted);

            expect(flatIds).toContain('assigned:offline');
            expect(flatIds).not.toContain('offline:6_30_days');
        });

        it('falls back to the parent when it is collapsed over a ticked sub-range', () => {
            const offline = nodeById(tree, 'assigned:offline');
            const subRange = nodeById(tree, 'offline:6_30_days');
            component['onTreeRadioChange'](subRange, offline);
            let emittedSelection = false;
            component.groupedOptionsChanged.subscribe(() => (emittedSelection = true));

            component['onTreeExpandToggle'](offline, new Event('click'));

            expect(offline.expanded).toBe(false);
            expect(subRange.checked).toBe(false);
            expect(offline.checked).toBe(true);
            expect(emittedSelection).toBe(true);
            expect(component.activeFilterChips().map((chip) => chip.option)).toEqual([offline]);
        });

        it('leaves the selection alone when a branch is expanded', () => {
            const offline = nodeById(tree, 'assigned:offline');
            const subRange = nodeById(tree, 'offline:6_30_days');
            component['onTreeRadioChange'](subRange, offline);
            offline.expanded = false;
            let emittedSelection = false;
            component.groupedOptionsChanged.subscribe(() => (emittedSelection = true));

            component['onTreeExpandToggle'](offline, new Event('click'));

            expect(offline.expanded).toBe(true);
            expect(subRange.checked).toBe(true);
            expect(emittedSelection).toBe(false);
        });

        it('drops the parent tick when a sub-range is picked under it', () => {
            const offline = nodeById(tree, 'assigned:offline');
            const subRange = nodeById(tree, 'offline:6_30_days');
            component['onTreeCheckedChange'](offline, true);
            expect(offline.checked).toBe(true);

            component['onTreeRadioChange'](subRange, offline);

            expect(subRange.checked).toBe(true);
            expect(offline.checked).toBe(false);
            expect(component['hasCheckedDescendant'](offline)).toBe(true);
        });

        it('clears the whole chain above a picked sub-range, not only its parent', () => {
            const assigned = nodeById(tree, 'assigned');
            const offline = nodeById(tree, 'assigned:offline');
            const subRange = nodeById(tree, 'offline:5_days');
            assigned.checked = true;
            offline.checked = true;

            component['onTreeRadioChange'](subRange, offline);

            expect(offline.checked).toBe(false);
            expect(assigned.checked).toBe(false);
            expect(component.activeFilterChips().map((chip) => chip.option)).toEqual([subRange]);
        });

        it('names a nested chip by its trail of groups', () => {
            const offline = nodeById(tree, 'assigned:offline');
            const subRange = nodeById(tree, 'offline:6_30_days');

            component['onTreeRadioChange'](subRange, offline);

            const chip = component.activeFilterChips().find((c) => c.option === subRange);
            expect(chip?.groupLabel).toBe('Assigned Offline');
            expect(chip?.label).toBe('6-30 days');
        });

        it('names a row sitting directly under a section by that section', () => {
            const assigned = nodeById(tree, 'assigned');

            component['onTreeCheckedChange'](assigned, true);

            const chip = component.activeFilterChips().find((c) => c.option === assigned);
            expect(chip?.groupLabel).toBe('License Status');
        });

        it('reports a ticked sub-range on its parent, but not the parent ticked alone', () => {
            const offline = nodeById(tree, 'assigned:offline');

            expect(component['hasCheckedDescendant'](offline)).toBe(false);

            nodeById(tree, 'offline:5_days').checked = true;
            expect(component['hasCheckedDescendant'](offline)).toBe(true);
            expect(component['hasCheckedDescendant'](nodeById(tree, 'assigned'))).toBe(true);
        });
    });

    describe('a radio group that rests on a default option', () => {
        let groups: FilterOption[];

        beforeEach(async () => {
            groups = [
                {
                    label: 'Content Type',
                    expanded: true,
                    isRadio: true,
                    children: [
                        {
                            id: 'type:all',
                            label: 'All',
                            value: 'all',
                            checked: true,
                            isDefault: true,
                        },
                        { id: 'type:block', label: 'Block', value: 'block' },
                    ],
                },
            ];
            fixture.componentRef.setInput('type', 'grouped');
            fixture.componentRef.setInput('groupedOptions', groups);
            fixture.detectChanges();
            await fixture.whenStable();
        });

        it('adds nothing to the badge or the chips while it rests on the default', () => {
            expect(component['selectedCount']()).toBe(0);
            expect(component.activeFilterChips()).toEqual([]);
        });

        it('keeps the default out of the badge and chips when it is picked again', () => {
            const all = nodeById(groups, 'type:all');

            component['onTreeRadioChange'](all, groups[0]);

            expect(component['selectedCount']()).toBe(0);
            expect(component.activeFilterChips()).toEqual([]);
        });

        it('counts and shows a chip for any other option', () => {
            const block = nodeById(groups, 'type:block');

            component['onTreeRadioChange'](block, groups[0]);

            expect(component['selectedCount']()).toBe(1);
            expect(component.activeFilterChips().map((chip) => chip.label)).toEqual(['Block']);
            expect(nodeById(groups, 'type:all').checked).toBe(false);
        });

        it('goes back to the default when the chip is removed', () => {
            const block = nodeById(groups, 'type:block');
            component['onTreeRadioChange'](block, groups[0]);

            component.onRemoveFilter(block);

            expect(nodeById(groups, 'type:all').checked).toBe(true);
            expect(component['selectedCount']()).toBe(0);
        });

        it('goes back to the default when all filters are cleared', () => {
            component['onTreeRadioChange'](nodeById(groups, 'type:block'), groups[0]);

            component.onClearAll();

            expect(nodeById(groups, 'type:all').checked).toBe(true);
            expect(nodeById(groups, 'type:block').checked).toBe(false);
            expect(component['selectedCount']()).toBe(0);
        });
    });

    describe('searchable, loading and sized groups', () => {
        /** Resolves after the given number of milliseconds, to wait out the real debounce. */
        const sleep = (ms: number): Promise<void> =>
            new Promise((resolve) => setTimeout(resolve, ms));

        /** Builds a searchable dealer group with the given rows and flags. */
        const dealerGroup = (overrides: Partial<FilterOption> = {}): FilterOption => ({
            id: 'dealers',
            label: 'Dealers',
            searchable: true,
            expanded: true,
            children: [
                { id: 'd-1', label: 'Alpha Signs' },
                { id: 'd-2', label: 'Beta Media' },
                { id: 'd-3', label: 'Alphabet Co' },
            ],
            ...overrides,
        });

        /** Binds the groups and opens the popover so its panel renders. */
        async function render(groups: FilterOption[]): Promise<void> {
            fixture.componentRef.setInput('type', 'grouped');
            fixture.componentRef.setInput('groupedOptions', groups);
            fixture.detectChanges();
            const trigger = fixture.nativeElement.querySelector('ntv-button') as HTMLElement;
            component['filterByPopover']()!.show(trigger);
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();
        }

        it('[NTV-644 E9] narrows a searchable group by label after the debounce and emits the term', async () => {
            const group = dealerGroup();
            await render([group]);
            const emitted: { group: FilterOption; term: string }[] = [];
            component.groupSearchChange.subscribe((event) => emitted.push(event));

            component['onGroupSearch'](group, { target: { value: 'alpha' } } as unknown as Event);
            expect(component['rowsOf'](group)).toHaveLength(3);

            await sleep(300);

            expect(component['rowsOf'](group).map((row) => row.id)).toEqual(['d-1', 'd-3']);
            expect(emitted).toEqual([{ group, term: 'alpha' }]);
        });

        it('[NTV-644 E10] shows the loading label in place of the rows while a group loads', async () => {
            await render([dealerGroup({ loading: true, loadingLabel: 'Loading dealers...' })]);

            expect(document.body.querySelector('.popover__empty')?.textContent?.trim()).toBe(
                'Loading dealers...',
            );
        });

        it('[NTV-644 E10] falls back to "Loading..." when no loading label is given', async () => {
            await render([dealerGroup({ loading: true })]);

            expect(document.body.querySelector('.popover__empty')?.textContent?.trim()).toBe(
                'Loading...',
            );
        });

        it('[NTV-644 E10] shows "No results" when a searchable group has no rows', async () => {
            await render([dealerGroup({ children: [] })]);

            expect(document.body.querySelector('.popover__empty')?.textContent?.trim()).toBe(
                'No results',
            );
        });

        it('[NTV-644 E10] shows a header spinner instead of the toggle while a group initializes', async () => {
            await render([dealerGroup({ initializing: true, loading: true })]);

            expect(document.body.querySelector('.popover__spinner')).not.toBeNull();
            expect(document.body.querySelector('.popover__toggle')).toBeNull();
        });

        it('[NTV-644 E11] sizes the popover to panelWidth plus 24px', () => {
            fixture.componentRef.setInput('panelWidth', 280);

            expect(component['popoverMinWidth']()).toBe('304px');
            expect(component['popoverMaxWidth']()).toBe('304px');
        });

        it('[NTV-644 E11] falls back to 200px min and 320px max with no panelWidth', () => {
            expect(component['popoverMinWidth']()).toBe('200px');
            expect(component['popoverMaxWidth']()).toBe('320px');
        });
    });
});
