import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    inject,
    OnInit,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, of } from 'rxjs';

import { ApiGetAllResponse } from '@core';
import { LicensesService } from '@core/services/licenses/licenses.service';
import { ApiPlayerVersion } from '@core/services/player/player.interfce';
import { FILTER_BY_TREE } from '@features/licenses/constants/filter-by.constants';
import { FilterDropdownComponent, FilterOption, Logger } from '@shared';

/**
 * @public
 * @description Reusable "Filter by" control for license data. Wraps the shared
 * `app-filter-dropdown` in `type="grouped"` mode with the Licenses page's own filter tree —
 * License Status, Order By, and the Player UI / Player Server version groups it fetches for
 * itself — and emits a flat checked-id map whenever the selection changes. Used by both the
 * Licenses page and the single dealer page's Licenses tab, so both filter the exact same license
 * data through the exact same options.
 */
@Component({
    selector: 'app-license-filter',
    standalone: true,
    imports: [FilterDropdownComponent],
    templateUrl: './license-filter.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
})
export class LicenseFilterComponent implements OnInit {
    /** Destroy ref used to tear down the player-versions fetch with `takeUntilDestroyed`. */
    private destroyRef = inject(DestroyRef);

    /** Licenses API service, used to fetch the distinct Player UI / Server versions in use. */
    private licensesService = inject(LicensesService);

    /**
     * The wrapped `app-filter-dropdown` instance, exposed so a page hosting this
     * component can forward it to `app-table-toolbar` / `app-table-panel`'s `filterDropdownRef`
     * input for the active-filter chips row and its Clear-all button.
     * @remarks Those components discover a directly-projected `app-filter-dropdown` through a
     * content query, which only sees nodes declared in the *consumer's own* template — it cannot
     * reach one nested one level deeper inside this component's own template. This `viewChild`
     * is the hand-off that makes the chips row work again through that extra layer.
     */
    public filterDropdownRef = viewChild(FilterDropdownComponent);

    /**
     * The static base tree of filter options (License Status, Order By, etc.).
     * @remarks Fixed to the Licenses page's own tree rather than accepted as an input — every
     * consumer (Licenses, single dealer's Licenses tab) filters the same license data through the
     * same options, so there is nothing for a caller to vary.
     */
    private baseTree: FilterOption[] = FILTER_BY_TREE as FilterOption[];

    /** Distinct Player UI versions returned by the API, backing the "Player UI" filter group. */
    private playerUiVersions = signal<string[]>([]);

    /** Distinct Player Server versions returned by the API, backing the "Player Server" filter group. */
    private playerServerVersions = signal<string[]>([]);

    /** Map of filter node IDs to their checked status. */
    private filterCheckedMap = signal<Record<string, boolean>>({});

    /** Map of parent filter node IDs to their expanded/collapsed status. */
    private filterExpandedMap = signal<Record<string, boolean>>({});

    /**
     * Emits the full map of checked filter IDs — `{ [nodeId]: true }` for every
     * ticked leaf — every time the user changes the selection in the dropdown.
     */
    public selectionChange = output<Record<string, boolean>>();

    /**
     Dynamically built tree comprising the static base tree plus the Player UI
     * and Player Server version groups, once their versions have been fetched.
     */
    private fullTree = computed<FilterOption[]>(() => [
        ...this.baseTree,
        ...this.buildVersionGroup('player-ui', 'Player UI', this.playerUiVersions()),
        ...this.buildVersionGroup('player-server', 'Player Server', this.playerServerVersions()),
    ]);

    /**
     * Computed `FilterOption` tree for the shared `app-filter-dropdown` component.
     * Mirrors {@link fullTree} merged with the current checked/expanded signal state, so every
     * node's `checked` / `expanded` flags stay in sync with user interaction without mutating the
     * underlying tree.
     */
    public filterTreeOptions = computed<FilterOption[]>(() => {
        const checkedMap = this.filterCheckedMap();
        const expandedMap = this.filterExpandedMap();

        const mapNodes = (nodes: FilterOption[]): FilterOption[] =>
            nodes.map((n) => ({
                ...n,
                checked: !!checkedMap[n.id!],
                expanded: expandedMap[n.id!] ?? false,
                children: n.children?.length ? mapNodes(n.children) : undefined,
            }));

        return mapNodes(this.fullTree());
    });

    /**
     * Seeds the default expanded state (every parent collapsed) from the static base
     * tree, then kicks off the Player UI / Server versions fetch.
     * @returns {void}
     */
    ngOnInit(): void {
        this.filterExpandedMap.set(this.buildDefaultExpandedMap(this.baseTree));
        this.getPlayerVersions();
    }

    /**
     Builds a filter group listing one checkbox per player version.
     * @remarks Leaf ids are namespaced with the group's own id (`${id}-${version}`) so the Player
     * UI and Player Server lists can share a version number without colliding in
     * {@link filterCheckedMap}, which is keyed by id alone.
     * @param id - Group id, also the id prefix for its leaves.
     * @param label - Group header text.
     * @param versions - Version strings returned by the API.
     * @returns A single-group array, or an empty one when there are no versions.
     */
    private buildVersionGroup(id: string, label: string, versions: string[]): FilterOption[] {
        if (!versions.length) return [];

        return [
            {
                id,
                label,
                children: versions.map((version) => ({
                    id: `${id}-${version}`,
                    label: version,
                    value: version,
                })),
            },
        ];
    }

    /**
        Fetches distinct Player UI and Player Server versions from the API and stores
     * them, which in turn feeds {@link fullTree}'s two version groups.
     * @remarks Each source falls back to an empty list on failure — `forkJoin` discards the whole
     * result the moment one input errors, so without this a failed UI-version request would also
     * drop the server versions. Automatically unsubscribes when the component is destroyed via
     * `takeUntilDestroyed`.
     * @returns {void}
     */
    private getPlayerVersions(): void {
        forkJoin({
            uiVersions: this.licensesService.getLicensePlayerUiVersions().pipe(
                catchError((error: unknown) => {
                    Logger.error(
                        'LicenseFilterComponent',
                        'Error fetching player UI versions:',
                        error,
                    );
                    return of<ApiGetAllResponse<ApiPlayerVersion> | null>(null);
                }),
            ),
            serverVersions: this.licensesService.getLicensePlayerServerVersions().pipe(
                catchError((error: unknown) => {
                    Logger.error(
                        'LicenseFilterComponent',
                        'Error fetching player server versions:',
                        error,
                    );
                    return of<ApiGetAllResponse<ApiPlayerVersion> | null>(null);
                }),
            ),
        })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(({ uiVersions, serverVersions }) => {
                this.playerUiVersions.set(uiVersions?.data ?? []);
                this.playerServerVersions.set(serverVersions?.data ?? []);
            });
    }

    /**
     *  Handler for selection changes emitted by the shared filter dropdown tree.
     * Rebuilds the checked map from the active state of every node, then emits it via
     * {@link selectionChange}.
     * @remarks Reads the whole option tree back on every change rather than reacting to individual
     * toggles: the dropdown has already applied its own radio semantics — clearing sibling leaves
     * before it emits — so rebuilding the map from the emitted tree keeps single-select groups
     * single-select without this component re-deriving it. Replaces {@link filterCheckedMap}
     * wholesale, since an id missing from the emission means unchecked.
     * @param options - The full option tree in its post-change state, as emitted by
     * `app-filter-dropdown`.
     */
    public onFilterOptionClick(options: FilterOption[]): void {
        const checked: Record<string, boolean> = {};

        const collect = (nodes: FilterOption[]): void => {
            for (const node of nodes) {
                if (node.id && node.checked) checked[node.id] = true;
                if (node.children?.length) collect(node.children);
            }
        };
        collect(options);

        this.filterCheckedMap.set(checked);
        this.selectionChange.emit(checked);
    }

    /**
     * Unticks every option and collapses every group, as on a fresh load.
     *
     * @remarks Does not emit {@link selectionChange}: a host that resets this way is also resetting
     * its own copy of the selection and reloads itself.
     */
    public reset(): void {
        this.filterCheckedMap.set({});
        this.filterExpandedMap.set(this.buildDefaultExpandedMap(this.baseTree));
    }

    /**
        Handler for expand/collapse toggle events in the filter tree.
     * @remarks Reads the state off the emitted node rather than flipping the map's own value: the
     * dropdown also collapses a parent outright when its checkbox is toggled, which a blind flip
     * would turn back into an expand.
     * @param node - The UI node whose expand/collapse state was toggled.
     */
    public onTreeExpandToggle(node: FilterOption): void {
        if (node.id) {
            this.filterExpandedMap.update((map) => ({
                ...map,
                [node.id!]: !!node.expanded,
            }));
        }
    }

    /**
     * Builds a default state map where all parent nodes are initially collapsed.
     * @param nodes - The tree of nodes to walk, depth first.
     * @returns A key-value map of parent node IDs to collapsed state (`false`).
     */
    private buildDefaultExpandedMap(nodes: FilterOption[]): Record<string, boolean> {
        const map: Record<string, boolean> = {};
        for (const node of nodes) {
            if (node.children?.length) {
                map[node.id!] = false;
                Object.assign(map, this.buildDefaultExpandedMap(node.children));
            }
        }
        return map;
    }
}
