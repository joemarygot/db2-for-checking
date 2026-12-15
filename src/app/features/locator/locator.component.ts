/** Angular Imports */
import { FormsModule } from '@angular/forms';
import {
    afterNextRender,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    signal,
    TemplateRef,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, Observable } from 'rxjs';

/** Third Party Imports */
import { Button, Input, Modal, Popover } from '@ntv360/component-pantry';
import type * as LType from 'leaflet';

/** Shared Imports */
import {
    AutocompleteComponent,
    AutocompleteConfig,
} from '@shared/components/autocomplete/autocomplete.component';

/** Core Imports */
import { LayoutService } from '@core/services/layout/layout.service';
import {
    ApiLocatorAdminTerritory,
    ApiLocatorDealer,
} from '@core/services/locator/locator.interfaces';
import { LocatorService } from '@core/services/locator/locator.service';

/** Layout Imports */
import { SubNavbarService } from '@layouts/main-layout/components/sub-navbar/sub-navbar.service';

/** Shared Imports */
import { ToastService } from '@shared';
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';

/** Shared Imports */
import { ColorPickerComponent } from '@shared/components/color-picker/color-picker.component';

/** Local Imports */
import { LocatorHostPopupComponent } from './components/locator-host-popup/locator-host-popup.component';
import { LocatorTerritoryPanelComponent } from './components/locator-territory-panel/locator-territory-panel.component';
import {
    LOCATOR_DEALER_FILTER_GROUPS,
    LOCATOR_DEFAULT_VIEW,
    LOCATOR_DRAFT_COLOR,
    LOCATOR_EMPTY_HOST_FILTERS,
    LOCATOR_FIT_MAX_ZOOM,
    LOCATOR_HOST_ZOOM,
    LOCATOR_LEFT_PANEL_WIDTH,
    LOCATOR_MERGE_COLORS,
    LOCATOR_PANEL_WIDTH,
    LOCATOR_TERRITORY_COLORS,
    LOCATOR_TERRITORY_FILTER_GROUPS,
    LOCATOR_TILE_ATTRIBUTION,
    LOCATOR_TILE_URL,
} from './constants/locator.constants';
import {
    LocatorDealerFilterKey,
    LocatorHostFilters,
    LocatorHostRow,
    LocatorMenuAction,
    LocatorMenuItem,
    LocatorPanelDealer,
    LocatorPickerOption,
    LocatorPoint,
} from './interfaces/locator.interfaces';
import {
    filterHostRows,
    formatArea,
    healthOf,
    clipRing,
    pinHtml,
    ringArea,
    ringCenter,
    ringsOverlap,
    ringsToPath,
    toHostRow,
} from './utils/locator.utils';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Mode of the Super Admin Locator. */
type LocatorMode = 'locator' | 'territory';

/** Dialog open on the Locator. */
type LocatorModal =
    | 'add'
    | 'no-dealer'
    | 'overlap'
    | 'review'
    | 'rename'
    | 'unassign'
    | 'unassign-many'
    | 'delete'
    | 'assign'
    | 'merge'
    | 'success';

/** Territory being drawn or reshaped. */
interface LocatorDraft {
    /** Drawing a new territory or editing an existing outline. */
    kind: 'draw' | 'edit';
    /** Territory being edited. */
    territoryId: string | null;
    /** Territory name. */
    name: string;
    /** Dealer of a new territory. */
    dealerId: string | null;
    /** Outline points. */
    points: [number, number][];
}

/** Territory kinds the visibility chips toggle. */
type LocatorVisibility = Record<'merged' | 'individual', boolean>;

/** Super Admin Locator: dealers and their territories, with territory editing. */
@Component({
    selector: 'app-locator',
    standalone: true,
    imports: [
        ModalCloseComponent,
        AutocompleteComponent,
        ColorPickerComponent,
        ConfirmationModalComponent,
        LocatorHostPopupComponent,
        LocatorTerritoryPanelComponent,
        Button,
        FormsModule,
        Input,
        Modal,
        Popover,
    ],
    templateUrl: './locator.component.html',
    styleUrl: './locator.component.scss',
    host: { '(document:keydown.escape)': 'onEscape()' },
})
export class LocatorComponent {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Dealers and territories. */
    private locatorService = inject(LocatorService);

    /** Info and error messages. */
    private toastService = inject(ToastService);

    /** Ends subscriptions and removes the map with the component. */
    private destroyRef = inject(DestroyRef);

    /** Pins the page to the viewport so the map card gets equal side padding. */
    private layoutService = inject(LayoutService);

    /** Projects the territory visibility chips into the sub-navbar. */
    private subNavbarService = inject(SubNavbarService);

    /** Element the map is drawn in. */
    private mapElement = viewChild.required<ElementRef<HTMLElement>>('map');

    /** Territory visibility chips shown in the sub-navbar. */
    private subNavBarContent = viewChild<TemplateRef<unknown>>('subNavBarContent');

    /** Path of the shared icon sprite. */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Colours offered when merging. */
    public mergeColors = LOCATOR_MERGE_COLORS;

    /** Leaflet, once loaded. */
    private leaflet = signal<typeof LType | null>(null);

    /** The map, once created. */
    private map = signal<LType.Map | null>(null);

    /** Layer holding the territories. */
    private territoryLayer?: LType.LayerGroup;

    /** Layer holding the host pins. */
    private pinLayer?: LType.LayerGroup;

    /** Mouse handler that suggests a new point along an edge while editing. */
    private editMove: ((event: LType.LeafletMouseEvent) => void) | null = null;

    /** Layer holding the territory being drawn or edited. */
    private draftLayer?: LType.LayerGroup;

    /** Outline being dragged, before the drag ends. */
    private livePoints: [number, number][] | null = null;

    /** Timer of the mode switch. */
    private switchTimer?: ReturnType<typeof setTimeout>;

    /** Every dealer. */
    public dealers = signal<ApiLocatorDealer[]>([]);

    /** Every territory. */
    public territories = signal<ApiLocatorAdminTerritory[]>([]);

    /** Whether the first load is running. */
    public isLoading = signal<boolean>(true);

    /** Whether a change is being saved. */
    public isSaving = signal<boolean>(false);

    /** Locator shows dealers' hosts; Territory edits territories. */
    public mode = signal<LocatorMode>('locator');

    /** Mode being switched to, while the switch overlay shows. */
    public switchingTo = signal<LocatorMode | null>(null);

    /** Whether the left panel lists its content. */
    public isPanelOpen = signal<boolean>(false);

    /** Dealer search text. */
    public dealerSearch = signal<string>('');

    /** Whether the dealer picker is open. */
    public isPickerOpen = signal<boolean>(false);

    /** Dealer list or its filters. */
    public pickerView = signal<'list' | 'filters'>('list');

    /** Applied dealer filters. */
    public dealerFilters = signal<Partial<Record<LocatorDealerFilterKey, string>>>({});

    /** Dealer filters being picked, before Apply. */
    public dealerFilterDraft = signal<Partial<Record<LocatorDealerFilterKey, string>>>({});

    /** Applied territory filters. */
    public territoryFilters = signal<Partial<Record<LocatorDealerFilterKey, string>>>({});

    /** Territory filters being picked, before Apply. */
    public territoryFilterDraft = signal<Partial<Record<LocatorDealerFilterKey, string>>>({});

    /** Dealers picked in Locator mode. */
    public selectedDealerIds = signal<string[]>([]);

    /** Territory kinds shown on the map. */
    public visibility = signal<LocatorVisibility>({ merged: true, individual: true });

    /** Territory opened in Locator mode. */
    public focusId = signal<string | null>(null);

    /** Territories picked in Territory mode. */
    public pickIds = signal<string[]>([]);

    /** Territory row under the pointer in the left list. */
    public hoverId = signal<string | null>(null);

    /** Territory search text. */
    public territorySearch = signal<string>('');

    /** Whether territory rows show checkboxes for merging. */
    public isChecklist = signal<boolean>(false);

    /** Whether the selection menu is open. */
    public isMenuOpen = signal<boolean>(false);

    /** Search and filters of the host list. */
    public hostFilters = signal<LocatorHostFilters>(LOCATOR_EMPTY_HOST_FILTERS);

    /** Host expanded in the list. */
    public expandedKey = signal<string | null>(null);

    /** Host whose pop-up is open on the map. */
    private popupKey = signal<string | null>(null);

    /** Where the pop-up is drawn. */
    public popupPoint = signal<LocatorPoint | null>(null);

    /** Dialog open on the Locator. */
    public modal = signal<LocatorModal | null>(null);

    /** Name typed in Add Territory. */
    public addName = signal<string>('');

    /** Settings of the Add Territory dealer picker. */
    public addDealerConfig: AutocompleteConfig = {
        searchable: true,
        multiple: false,
        label: 'Assign Dealer',
        placeholder: 'Search dealer name',
    };

    /** Text typed in the Add Territory dealer picker. */
    public addDealerSearch = signal<string>('');

    /** Dealer shown as picked in the Add Territory dealer picker. */
    public addDealerSelection = signal<{ label: string; value: string }[]>([]);

    /** Dealer picked in Add Territory. */
    public addDealerId = signal<string>('');

    /** Whether Add Territory shows the missing-name error. */
    public addError = signal<boolean>(false);

    /** Name typed in Rename Territory. */
    public renameValue = signal<string>('');

    /** Search text of Assign Dealer. */
    public assignSearch = signal<string>('');

    /** Dealer picked in Assign Dealer. */
    public assignPick = signal<string>('');

    /** Name typed in Merge Territory. */
    public mergeName = signal<string>('');

    /** Colour picked in Merge Territory. */
    public mergeColor = signal<string>(LOCATOR_MERGE_COLORS[0]);

    /** Whether the Merge Territory colour came from the custom picker. */
    public isCustomColor = computed<boolean>(() => !this.mergeColors.includes(this.mergeColor()));

    /** Territories a new outline overlaps. */
    public overlapWith = signal<string[]>([]);

    /** Title and text of the success dialog. */
    public success = signal<{ title: string; text: string } | null>(null);

    /** Territory being drawn or reshaped. */
    public draft = signal<LocatorDraft | null>(null);

    /** Whether Territory mode is on. */
    public isTerritoryMode = computed<boolean>(() => this.mode() === 'territory');

    /** Dealer choices of Add Territory, narrowed by the typed text. */
    public addDealerOptions = computed<{ label: string; value: string }[]>(() => {
        const term = this.addDealerSearch().trim().toLowerCase();
        return this.dealers()
            .filter((dealer) => dealer.name.toLowerCase().includes(term))
            .map((dealer) => ({ label: dealer.name, value: dealer.dealerId }));
    });

    /** Dealers by id. */
    private dealerById = computed<Map<string, ApiLocatorDealer>>(
        () => new Map(this.dealers().map((dealer) => [dealer.dealerId, dealer])),
    );

    /** Territories on the map. */
    public visibleTerritories = computed<ApiLocatorAdminTerritory[]>(() => {
        const visibility = this.visibility();
        const selected = this.selectedDealerIds();
        const picks = this.pickIds();
        const draft = this.draft();
        const isTerritoryMode = this.isTerritoryMode();

        return this.territories().filter((territory) => {
            if (territory.kind !== 'unassigned' && !visibility[territory.kind]) return false;
            if (draft?.kind === 'edit' && draft.territoryId === territory.territoryId) return false;
            const isSelected = territory.dealerIds.some((id) => selected.includes(id));
            if (!isTerritoryMode) return isSelected;
            return (
                isSelected ||
                territory.kind === 'unassigned' ||
                picks.includes(territory.territoryId)
            );
        });
    });

    /** Word after "Showing N" in the search dropdown. */
    public pickerNoun = computed<string>(() =>
        this.isTerritoryMode() ? 'Territories' : 'Dealers',
    );

    /** Chip groups of the filters for the current mode. */
    public pickerGroups = computed(() =>
        this.isTerritoryMode() ? LOCATOR_TERRITORY_FILTER_GROUPS : LOCATOR_DEALER_FILTER_GROUPS,
    );

    /** Rows of the search dropdown after search and filters. */
    public pickerOptions = computed<LocatorPickerOption[]>(() => {
        if (this.isTerritoryMode()) {
            const term = this.territorySearch().trim().toLowerCase();
            const picks = this.pickIds();
            const selected = this.selectedDealerIds();
            return this.territories()
                .filter(
                    (territory) =>
                        territory.name.toLowerCase().includes(term) &&
                        matchesTerritoryFilters(territory, this.territoryFilters()),
                )
                .map((territory) => ({
                    id: territory.territoryId,
                    name: territory.name,
                    isOn: territory.dealerIds.length
                        ? territory.dealerIds.some((id) => selected.includes(id))
                        : picks.includes(territory.territoryId),
                }));
        }
        const selected = this.selectedDealerIds();
        return this.matchDealers(this.dealerFilters()).map((dealer) => ({
            id: dealer.dealerId,
            name: dealer.name,
            isOn: selected.includes(dealer.dealerId),
        }));
    });

    /** Number of applied filters in the current mode. */
    public pickerFilterCount = computed<number>(
        () =>
            Object.values(
                this.isTerritoryMode() ? this.territoryFilters() : this.dealerFilters(),
            ).filter(Boolean).length,
    );

    /** Dealers picked in Locator mode, in pick order. */
    public selectedDealers = computed<ApiLocatorDealer[]>(() =>
        this.selectedDealerIds()
            .map((id) => this.dealerById().get(id))
            .filter((dealer): dealer is ApiLocatorDealer => !!dealer),
    );

    /** Territory rows of the left panel in Territory mode. */
    public territoryRows = computed(() => {
        const term = this.territorySearch().trim().toLowerCase();
        const picks = this.pickIds();
        const selected = this.selectedDealerIds();

        return this.visibleTerritories()
            .filter((territory) =>
                [territory.name, ...this.dealerNames(territory)]
                    .join(' ')
                    .toLowerCase()
                    .includes(term),
            )
            .map((territory) => {
                const owners = territory.dealerIds
                    .map((id) => this.dealerById().get(id))
                    .filter((dealer): dealer is ApiLocatorDealer => !!dealer);
                const picked = owners.filter((dealer) => selected.includes(dealer.dealerId)).length;
                return {
                    territory,
                    owners: owners.slice(0, 5),
                    isPicked: picks.includes(territory.territoryId),
                    more:
                        territory.kind === 'merged' && owners.length > 1
                            ? `${picked} of ${owners.length} dealers selected`
                            : '',
                };
            });
    });

    /** Text of an empty territory list. */
    public territoryEmptyText = computed<string>(() =>
        this.selectedDealerIds().length
            ? 'No territories match your search.'
            : 'Select dealers in Locator to see their territories here.',
    );

    /** Territories picked in Territory mode. */
    public pickedTerritories = computed<ApiLocatorAdminTerritory[]>(() =>
        this.pickIds()
            .map((id) => this.territories().find((territory) => territory.territoryId === id))
            .filter((territory): territory is ApiLocatorAdminTerritory => !!territory),
    );

    /** Last picked territory, the one the single-territory menu acts on. */
    private lastPicked = computed<ApiLocatorAdminTerritory | null>(
        () => this.pickedTerritories().at(-1) ?? null,
    );

    /** Territory shown in the right panel. */
    public panelTerritory = computed<ApiLocatorAdminTerritory | null>(() => {
        if (this.isTerritoryMode()) {
            return this.pickedTerritories().length === 1 ? this.pickedTerritories()[0] : null;
        }
        return (
            this.territories().find((territory) => territory.territoryId === this.focusId()) ?? null
        );
    });

    /** Dealers of the panel territory. */
    public panelDealers = computed<LocatorPanelDealer[]>(() =>
        (this.panelTerritory()?.dealerIds ?? [])
            .map((id) => this.dealerById().get(id))
            .filter((dealer): dealer is ApiLocatorDealer => !!dealer)
            .map((dealer) => ({ name: dealer.name, color: dealer.color })),
    );

    /** Summary and comparison of several picked territories. */
    public multi = computed(() => {
        const picked = this.pickedTerritories();
        if (!this.isTerritoryMode() || picked.length < 2) return null;

        const rows = picked.map((territory) => {
            const health = healthOf(territory.hosts);
            const share = health.total ? health.playing / health.total : 0;
            const owners = territory.dealerIds.map((id) => this.dealerById().get(id));
            return {
                territory,
                dealer: this.dealerNames(territory).join(', ') || 'Unassigned',
                color: owners.length === 1 ? (owners[0]?.color ?? '') : '',
                hosts: territory.hosts.length,
                playing: health.playing,
                total: health.total,
                state: !health.total
                    ? 'inactive'
                    : share >= 0.85
                      ? 'online'
                      : share >= 0.6
                        ? 'pending'
                        : 'offline',
            };
        });
        const owners = new Set(
            picked.map((territory) => [...territory.dealerIds].sort().join('|')),
        );

        return {
            rows,
            hosts: rows.reduce((sum, row) => sum + row.hosts, 0),
            playing: rows.reduce((sum, row) => sum + row.playing, 0),
            total: rows.reduce((sum, row) => sum + row.total, 0),
            area: formatArea(picked.reduce((sum, territory) => sum + territory.areaSquareKm, 0)),
            isMixed: owners.size > 1,
        };
    });

    /** Whether the right panel is open. */
    public isRightOpen = computed<boolean>(() => !!this.panelTerritory() || !!this.multi());

    /** Entries of the territory menu. */
    public menuItems = computed<LocatorMenuItem[]>(() => {
        const last = this.lastPicked();
        if (!this.isTerritoryMode() || !last) return [];
        if (this.pickedTerritories().length > 1) {
            return [
                {
                    action: 'merge',
                    label: `Merge ${this.pickedTerritories().length} Territories`,
                    icon: 'merge',
                    isDanger: false,
                },
                {
                    action: 'unassign-many',
                    label: 'Unassign Selected',
                    icon: 'quick-unassign',
                    isDanger: true,
                },
            ];
        }
        return [
            { action: 'rename', label: 'Rename Territory', icon: 'pencil-edit', isDanger: false },
            { action: 'edit', label: 'Edit Boundaries', icon: 'map-folded', isDanger: false },
            {
                action: 'assign',
                label: last.kind === 'unassigned' ? 'Assign Dealer' : 'Reassign Territory',
                icon: 'user-plus',
                isDanger: false,
            },
            { action: 'delete', label: 'Delete Territory', icon: 'trash', isDanger: true },
        ];
    });

    /** Whether Merge shows instead of Add Territory. */
    public canMerge = computed<boolean>(() => this.isChecklist() && this.pickIds().length >= 2);

    /** Names of the picked territories. */
    public pickNames = computed<string[]>(() =>
        this.pickedTerritories().map((territory) => territory.name),
    );

    /** Whether the Assign Dealer modal is changing an owner that already exists. */
    public isReassign = computed<boolean>(() => {
        const territory = this.lastPicked() ?? this.panelTerritory();
        return !!territory && territory.kind !== 'unassigned';
    });

    /** Dealers listed in Assign Dealer. */
    public assignList = computed<ApiLocatorDealer[]>(() => {
        const term = this.assignSearch().trim().toLowerCase();
        return this.dealers().filter((dealer) => dealer.name.toLowerCase().includes(term));
    });

    /** Outline previews of Merge Territory. */
    public mergeThumbs = computed(() =>
        this.pickedTerritories().map((territory) => ({
            name: territory.name,
            path: ringsToPath(territory.rings),
        })),
    );

    /** Measures of the drawn outline shown in Review Territory Details. */
    public review = computed(() => {
        const draft = this.draft();
        if (!draft || draft.points.length < 3) return null;
        const [latitude, longitude] = ringCenter(draft.points);
        return {
            name: draft.name,
            state: 'Texas',
            latitude,
            longitude,
            area: formatArea(Math.round(ringArea(draft.points) * 10) / 10),
        };
    });

    /** Hosts of the opened territory after search and filters; the map shows the same ones. */
    private hostRows = computed<LocatorHostRow[]>(() => {
        const territory = this.panelTerritory();
        if (this.isTerritoryMode() || !territory) return [];
        return filterHostRows(territory.hosts.map(toHostRow), this.hostFilters());
    });

    /** Host shown in the map pop-up. */
    public popupRow = computed<LocatorHostRow | null>(() => {
        const host = this.panelTerritory()?.hosts.find((item) => item.hostKey === this.popupKey());
        return host ? toHostRow(host) : null;
    });

    /** Loads the data, then the map, and keeps the map drawn. */
    constructor() {
        this.layoutService.setOverflowHidden(true);
        this.load();
        afterNextRender(() => {
            const content = this.subNavBarContent();
            if (content) this.subNavbarService.setContent(content);
            this.loadMap();
        });
        effect(() => this.drawTerritories());
        effect(() => this.drawPins());
        effect(() => this.drawDraft());
        this.destroyRef.onDestroy(() => {
            this.subNavbarService.clearContent();
            this.layoutService.setOverflowHidden(false);
            this.map()?.remove();
            clearTimeout(this.switchTimer);
        });
    }

    /**
     * Switches between Locator and Territory mode.
     *
     * @param mode - Mode to show.
     */
    public setMode(mode: LocatorMode): void {
        if (this.mode() === mode || this.switchingTo() || this.draft()) return;
        this.switchingTo.set(mode);
        this.closePopup();
        this.switchTimer = setTimeout(() => {
            this.mode.set(mode);
            this.switchingTo.set(null);
            this.focusId.set(null);
            this.pickIds.set([]);
            this.expandedKey.set(null);
            this.isMenuOpen.set(false);
            if (mode === 'territory') this.isPanelOpen.set(true);
        }, 1100);
    }

    /**
     * Shows or hides a territory kind.
     *
     * @param kind - Kind to toggle.
     */
    public toggleVisibility(kind: keyof LocatorVisibility): void {
        this.visibility.update((current) => ({ ...current, [kind]: !current[kind] }));
    }

    /** Opens or closes the left panel. */
    public togglePanel(): void {
        this.isPanelOpen.update((isOpen) => !isOpen);
        this.isPickerOpen.set(false);
    }

    /**
     * Updates the dealer or territory search.
     *
     * @param event - Input of the search box.
     */
    public onSearch(event: Event): void {
        const value = (event.target as HTMLInputElement).value;
        if (this.isTerritoryMode()) {
            this.territorySearch.set(value);
        } else {
            this.dealerSearch.set(value);
        }
        this.isPickerOpen.set(true);
    }

    /** Opens the search dropdown when the search gets focus. */
    public onSearchFocus(): void {
        this.isPickerOpen.set(true);
    }

    /** Closes the search dropdown and opens the panel when something is picked. */
    public closePicker(): void {
        this.isPickerOpen.set(false);
        this.pickerView.set('list');
        if (this.selectedDealerIds().length || this.pickIds().length) this.isPanelOpen.set(true);
    }

    /**
     * Adds or removes a dealer from the selection.
     *
     * @param dealerId - Dealer id.
     */
    public toggleDealer(dealerId: string): void {
        this.selectedDealerIds.update((ids) =>
            ids.includes(dealerId) ? ids.filter((id) => id !== dealerId) : [...ids, dealerId],
        );
    }

    /**
     * Ticks or unticks a row of the search dropdown.
     *
     * @param id - Dealer or territory id.
     */
    public togglePickerOption(id: string): void {
        if (!this.isTerritoryMode()) {
            this.toggleDealer(id);
            return;
        }
        const territory = this.territories().find((item) => item.territoryId === id);
        if (territory?.dealerIds.length) {
            const isOn = territory.dealerIds.some((dealerId) =>
                this.selectedDealerIds().includes(dealerId),
            );
            this.selectedDealerIds.update((ids) =>
                isOn
                    ? ids.filter((dealerId) => !territory.dealerIds.includes(dealerId))
                    : [
                          ...ids,
                          ...territory.dealerIds.filter((dealerId) => !ids.includes(dealerId)),
                      ],
            );
            return;
        }
        this.pickIds.update((ids) =>
            ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id],
        );
    }

    /** Opens the filters of the search dropdown with the applied ones. */
    public openPickerFilters(): void {
        if (this.isTerritoryMode()) {
            this.territoryFilterDraft.set({ ...this.territoryFilters() });
        } else {
            this.dealerFilterDraft.set({ ...this.dealerFilters() });
        }
        this.pickerView.set('filters');
    }

    /**
     * Picks a filter chip; picking it again or All clears the group.
     *
     * @param key - Filter group.
     * @param value - Picked value, empty for All.
     */
    public pickPickerFilter(key: LocatorDealerFilterKey, value: string): void {
        const update = (draft: Partial<Record<LocatorDealerFilterKey, string>>) => {
            const next = { ...draft };
            if (!value || next[key] === value) {
                delete next[key];
            } else {
                next[key] = value;
            }
            return next;
        };
        if (this.isTerritoryMode()) {
            this.territoryFilterDraft.update(update);
        } else {
            this.dealerFilterDraft.update(update);
        }
    }

    /**
     * Tells whether a filter chip is picked.
     *
     * @param key - Filter group.
     * @param value - Chip value, empty for All.
     * @returns True when picked.
     */
    public isPickerFilterOn(key: LocatorDealerFilterKey, value: string): boolean {
        const current = (
            this.isTerritoryMode() ? this.territoryFilterDraft() : this.dealerFilterDraft()
        )[key];
        return value ? current === value : !current;
    }

    /** Applies the filters and returns to the list. */
    public applyPickerFilters(): void {
        if (this.isTerritoryMode()) {
            this.territoryFilters.set({ ...this.territoryFilterDraft() });
        } else {
            this.dealerFilters.set({ ...this.dealerFilterDraft() });
        }
        this.pickerView.set('list');
    }

    /** Clears the filters being picked. */
    public clearPickerFilters(): void {
        if (this.isTerritoryMode()) {
            this.territoryFilterDraft.set({});
        } else {
            this.dealerFilterDraft.set({});
        }
    }

    /** Clears every ticked row of the search dropdown. */
    public clearPickerSelection(): void {
        this.pickIds.set([]);
        this.clearDealers();
    }

    /** Clears the selected dealers. */
    public clearDealers(): void {
        this.selectedDealerIds.set([]);
        this.focusId.set(null);
        this.closePopup();
    }

    /**
     * Removes a dealer card.
     *
     * @param dealer - Dealer to remove.
     */
    public removeDealer(dealer: ApiLocatorDealer): void {
        this.toggleDealer(dealer.dealerId);
        const territory = this.firstTerritoryOf(dealer.dealerId);
        if (territory && territory.territoryId === this.focusId()) this.closeFocus();
    }

    /**
     * Opens the dealer's first territory.
     *
     * @param dealer - Dealer to show.
     */
    public goToDealer(dealer: ApiLocatorDealer): void {
        const territory = this.firstTerritoryOf(dealer.dealerId);
        if (territory) {
            this.pickTerritory(territory.territoryId, false);
        } else {
            this.toastService.info(`${dealer.name} has no territory yet`);
        }
    }

    /**
     * Tells whether a dealer card's territory is open.
     *
     * @param dealer - Dealer card.
     * @returns True when open.
     */
    public isDealerFocused(dealer: ApiLocatorDealer): boolean {
        const territory = this.firstTerritoryOf(dealer.dealerId);
        return !!territory && territory.territoryId === this.focusId();
    }

    /**
     * Opens a territory in Locator mode, or picks it in Territory mode.
     *
     * @param territoryId - Territory id.
     * @param isShift - Whether Shift was held, which adds to the selection.
     */
    public pickTerritory(territoryId: string, isShift: boolean): void {
        const territory = this.territories().find((item) => item.territoryId === territoryId);
        if (!territory || this.draft()) return;
        this.resetHosts();

        if (!this.isTerritoryMode()) {
            this.focusId.set(territoryId);
            this.fitTo(territory.rings);
            return;
        }

        this.isMenuOpen.set(false);
        if (isShift) {
            this.isChecklist.set(true);
            this.pickIds.update((ids) =>
                ids.includes(territoryId)
                    ? ids.filter((id) => id !== territoryId)
                    : [...ids, territoryId],
            );
        } else {
            this.pickIds.set([territoryId]);
            this.fitTo(territory.rings);
        }
    }

    /**
     * Ticks or unticks a territory row.
     *
     * @param territoryId - Territory id.
     * @param isChecked - New state.
     */
    public checkTerritory(territoryId: string, isChecked: boolean): void {
        this.pickIds.update((ids) =>
            isChecked ? [...ids, territoryId] : ids.filter((id) => id !== territoryId),
        );
    }

    /**
     * Turns the territory checklist on or off.
     *
     * @param event - Change of the switch.
     */
    public onChecklist(event: Event): void {
        this.isChecklist.set((event.target as HTMLInputElement).checked);
    }

    /** Clears the territories shown in Territory mode, which clears the dealer selection. */
    public clearTerritories(): void {
        this.selectedDealerIds.set([]);
        this.pickIds.set([]);
        this.focusId.set(null);
        this.closePopup();
    }

    /** Closes the right panel. */
    public closeFocus(): void {
        if (this.isTerritoryMode()) {
            this.pickIds.set([]);
        } else {
            this.focusId.set(null);
        }
        this.closePopup();
        this.expandedKey.set(null);
    }

    /**
     * Removes a territory from the comparison.
     *
     * @param territoryId - Territory id.
     */
    public removePick(territoryId: string): void {
        this.pickIds.update((ids) => ids.filter((id) => id !== territoryId));
    }

    /**
     * Runs a territory menu action.
     *
     * @param action - Picked action.
     */
    public runMenu(action: LocatorMenuAction): void {
        this.isMenuOpen.set(false);
        const last = this.lastPicked();
        if (!last) return;

        switch (action) {
            case 'rename':
                this.renameValue.set(last.name);
                this.modal.set('rename');
                break;
            case 'edit':
                this.isPanelOpen.set(false);
                this.draft.set({
                    kind: 'edit',
                    territoryId: last.territoryId,
                    name: last.name,
                    dealerId: null,
                    points: last.rings[0].map((point) => [...point] as [number, number]),
                });
                this.toastService.info('Drag the points to reshape the territory');
                break;
            case 'assign':
                this.openAssign();
                break;
            case 'unassign':
                this.modal.set('unassign');
                break;
            case 'unassign-many':
                this.modal.set('unassign-many');
                break;
            case 'delete':
                this.modal.set('delete');
                break;
            case 'merge':
                this.openMerge();
                break;
        }
    }

    /** Opens Add Territory. */
    public openAdd(): void {
        this.addName.set('');
        this.addDealerId.set('');
        this.addDealerSelection.set([]);
        this.addDealerSearch.set('');
        this.addError.set(false);
        this.modal.set('add');
    }

    /**
     * Updates the name typed in Add Territory.
     *
     * @param event - Input of the name box.
     */
    public onAddName(event: Event): void {
        this.addName.set((event.target as HTMLInputElement).value);
        this.addError.set(false);
    }

    /**
     * Updates the dealer picked in Add Territory.
     *
     * @param option - Picked dealer, or null when cleared.
     */
    public onAddDealer(option: { label: string; value: string } | null): void {
        this.addDealerId.set(option?.value ?? '');
    }

    /** Checks Add Territory and starts drawing, or warns that no dealer is picked. */
    public proceedAdd(): void {
        if (!this.addName().trim()) {
            this.addError.set(true);
            return;
        }
        if (!this.addDealerId()) {
            this.modal.set('no-dealer');
            return;
        }
        this.startDraw();
    }

    /** Starts drawing the new territory on the map. */
    public startDraw(): void {
        this.modal.set(null);
        this.isPanelOpen.set(false);
        this.pickIds.set([]);
        this.draft.set({
            kind: 'draw',
            territoryId: null,
            name: this.addName().trim(),
            dealerId: this.addDealerId() || null,
            points: [],
        });
        this.toastService.info(
            'Click the first point (or Finish) to close the shape.',
            'Click on the map to add points',
        );
    }

    /** Removes the last drawn point. */
    public undoPoint(): void {
        this.draft.update((draft) =>
            draft ? { ...draft, points: draft.points.slice(0, -1) } : draft,
        );
    }

    /** Stops drawing or editing without saving. */
    public cancelDraft(): void {
        this.draft.set(null);
        this.modal.set(null);
        this.isPanelOpen.set(true);
    }

    /** Finishes the drawn outline, checking for overlaps, or saves an edited one. */
    public finishDraft(): void {
        const draft = this.draft();
        if (!draft || draft.points.length < 3) {
            this.toastService.warning('Add at least 3 points to make a territory');
            return;
        }
        if (draft.kind === 'edit') {
            this.saveDraft();
            return;
        }
        const overlaps = this.territories().filter((territory) =>
            territory.rings.some((ring) => ringsOverlap(draft.points, ring)),
        );
        if (overlaps.length) {
            this.overlapWith.set(overlaps.map((territory) => territory.name));
            this.modal.set('overlap');
        } else {
            this.modal.set('review');
        }
    }

    /** Clears the drawn points to draw again. */
    public redraw(): void {
        this.draft.update((draft) => (draft ? { ...draft, points: [] } : draft));
        this.modal.set(null);
    }

    /** Cuts the overlapping parts off the drawn outline, adding corners along the other borders. */
    public clipOverlap(): void {
        const draft = this.draft();
        if (!draft) return;
        const rings = this.territories().flatMap((territory) => territory.rings);
        const points = clipRing(draft.points, rings);
        if (!points) {
            this.toastService.warning('Too much of the shape overlaps to clip it. Modify it instead.');
            return;
        }
        this.draft.set({ ...draft, points });
        this.modal.set('review');
        this.toastService.info('Overlapping areas clipped');
    }

    /** Saves the drawn or edited outline. */
    public saveDraft(): void {
        const draft = this.draft();
        if (!draft) return;
        const request =
            draft.kind === 'edit' && draft.territoryId
                ? this.locatorService.update(draft.territoryId, { ring: draft.points })
                : this.locatorService.create({
                      name: draft.name,
                      dealerId: draft.dealerId,
                      ring: draft.points,
                  });
        const isEdit = draft.kind === 'edit';

        this.save(request, (territory) => {
            this.draft.set(null);
            this.isPanelOpen.set(true);
            this.pickIds.set([territory.territoryId]);
            this.done(
                isEdit ? 'Territory Modified' : 'Territory Added',
                isEdit
                    ? 'Your changes have been saved successfully.'
                    : `“${territory.name}” is now on the map.`,
            );
        });
    }

    /**
     * Updates the name typed in Rename Territory.
     *
     * @param event - Input of the name box.
     */
    public onRename(event: Event): void {
        this.renameValue.set((event.target as HTMLInputElement).value);
    }

    /** Whether Rename can be clicked. */
    public canRename(): boolean {
        const name = this.renameValue().trim();
        return !!name && name !== this.lastPicked()?.name;
    }

    /** Saves the new territory name. */
    public doRename(): void {
        const last = this.lastPicked();
        const name = this.renameValue().trim();
        if (!last || !name) return;
        this.save(this.locatorService.update(last.territoryId, { name }), () =>
            this.done('Territory Renamed', `It’s now called “${name}”.`),
        );
    }

    /** Removes the dealers from the picked territories. */
    public doUnassign(): void {
        const ids = this.pickIds();
        const request =
            ids.length > 1
                ? this.locatorService.unassign({ territoryIds: ids })
                : this.locatorService.update(ids[0], { dealerId: null });
        this.save<unknown>(request, () =>
            this.done(
                ids.length > 1 ? 'Territories Unassigned' : 'Territory Unassigned',
                'They stay on the map as unassigned territories.',
            ),
        );
    }

    /** Deletes the picked territory. */
    public doDelete(): void {
        const last = this.lastPicked();
        if (!last) return;
        this.save(this.locatorService.delete(last.territoryId), () => {
            this.pickIds.set([]);
            this.done('Territory Deleted', `“${last.name}” was removed from the map.`);
        });
    }

    /** Opens Assign Dealer. */
    public openAssign(): void {
        this.assignSearch.set('');
        this.assignPick.set('');
        this.modal.set('assign');
    }

    /**
     * Updates the search of Assign Dealer.
     *
     * @param event - Input of the search box.
     */
    public onAssignSearch(event: Event): void {
        this.assignSearch.set((event.target as HTMLInputElement).value);
    }

    /**
     * Picks a dealer in Assign Dealer, or unpicks it.
     *
     * @param dealerId - Dealer id.
     */
    public pickAssign(dealerId: string): void {
        this.assignPick.update((current) => (current === dealerId ? '' : dealerId));
    }

    /** Assigns the picked dealer to the territory. */
    public doAssign(): void {
        const territory = this.lastPicked() ?? this.panelTerritory();
        const dealerId = this.assignPick();
        if (!territory || !dealerId) return;
        const name = this.dealerById().get(dealerId)?.name ?? 'The dealer';
        this.save(this.locatorService.update(territory.territoryId, { dealerId }), () => {
            if (!this.selectedDealerIds().includes(dealerId)) {
                this.selectedDealerIds.update((ids) => [...ids, dealerId]);
            }
            this.done(
                this.isReassign() ? 'Territory Reassigned' : 'Dealer Assigned',
                `${name} now owns this territory.`,
            );
        });
    }

    /** Opens Merge Territory with a suggested name. */
    public openMerge(): void {
        this.mergeName.set(this.pickNames().slice(0, 2).join(' + '));
        this.mergeColor.set(LOCATOR_MERGE_COLORS[0]);
        this.modal.set('merge');
    }

    /**
     * Updates the name typed in Merge Territory.
     *
     * @param event - Input of the name box.
     */
    public onMergeName(event: Event): void {
        this.mergeName.set((event.target as HTMLInputElement).value);
    }

    /** Merges the picked territories. */
    public doMerge(): void {
        const ids = this.pickIds();
        const name = this.mergeName().trim();
        if (ids.length < 2 || !name) return;
        this.save(
            this.locatorService.merge({ territoryIds: ids, name, color: this.mergeColor() }),
            (territory) => {
                this.pickIds.set([territory.territoryId]);
                this.isChecklist.set(false);
                this.done('Territories Merged', `${ids.length} territories are now “${name}”.`);
            },
        );
    }

    /** Closes the open dialog. */
    public closeModal(): void {
        this.modal.set(null);
        this.success.set(null);
    }

    /**
     * Centres the map on a host and opens its pop-up.
     *
     * @param row - Host row.
     * @param zoomIn - Whether to zoom to street level.
     */
    public showHost(row: LocatorHostRow, zoomIn: boolean): void {
        const map = this.map();
        if (!map) return;
        const zoom = zoomIn ? Math.max(map.getZoom(), LOCATOR_HOST_ZOOM) : map.getZoom();
        const centre = map
            .project([row.host.latitude, row.host.longitude], zoom)
            .subtract([0, 210]);
        this.popupKey.set(row.host.hostKey);
        this.expandedKey.set(row.host.hostKey);
        map.flyTo(map.unproject(centre, zoom), zoom, { duration: 0.6 });
        this.placePopup();
    }

    /** Closes the host pop-up. */
    public closePopup(): void {
        this.popupKey.set(null);
        this.popupPoint.set(null);
    }

    /** Zooms in one step. */
    public zoomIn(): void {
        this.map()?.zoomIn();
    }

    /** Zooms out one step. */
    public zoomOut(): void {
        this.map()?.zoomOut();
    }

    /** Fits the map to every territory on it. */
    public fitAll(): void {
        this.fitTo(
            this.visibleTerritories().flatMap((territory) => territory.rings),
            9,
        );
    }

    /** Closes the panels and returns to the starting view. */
    public resetView(): void {
        this.focusId.set(null);
        this.pickIds.set([]);
        this.closePopup();
        this.map()?.setView(LOCATOR_DEFAULT_VIEW.center, LOCATOR_DEFAULT_VIEW.zoom);
    }

    /** Closes the pop-up, menus and picker, or the open dialog. */
    public onEscape(): void {
        if (this.modal() && this.modal() !== 'success') {
            this.modal.set(null);
            return;
        }
        this.closePopup();
        this.isPickerOpen.set(false);
        this.isMenuOpen.set(false);
    }

    /**
     * Lists the names of a territory's dealers.
     *
     * @param territory - Territory.
     * @returns The dealer names.
     */
    public dealerNames(territory: ApiLocatorAdminTerritory): string[] {
        return territory.dealerIds
            .map((id) => this.dealerById().get(id)?.name ?? '')
            .filter(Boolean);
    }

    /** Loads the dealers and territories. */
    private load(): void {
        forkJoin({
            dealers: this.locatorService.getDealers(),
            territories: this.locatorService.getTerritories(),
        })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: ({ dealers, territories }) => {
                    this.dealers.set(dealers);
                    this.territories.set(territories);
                    this.isLoading.set(false);
                },
                error: () => {
                    this.isLoading.set(false);
                    this.toastService.error(
                        'The Locator could not be loaded. Reload the page to try again.',
                    );
                },
            });
    }

    /**
     * Sends a change, reloads the data and runs the follow-up.
     *
     * @param request - Change to send.
     * @param next - Runs with the reply once the data is reloaded.
     */
    private save<T>(request: Observable<T>, next: (reply: T) => void): void {
        this.modal.set(null);
        this.isMenuOpen.set(false);
        this.isSaving.set(true);
        request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (reply) => {
                forkJoin({
                    dealers: this.locatorService.getDealers(),
                    territories: this.locatorService.getTerritories(),
                })
                    .pipe(takeUntilDestroyed(this.destroyRef))
                    .subscribe(({ dealers, territories }) => {
                        this.dealers.set(dealers);
                        this.territories.set(territories);
                        this.isSaving.set(false);
                        next(reply);
                    });
            },
            error: () => {
                this.isSaving.set(false);
                this.toastService.error('The change could not be saved. Please try again.');
            },
        });
    }

    /**
     * Shows the success dialog.
     *
     * @param title - Dialog title.
     * @param text - Dialog text.
     */
    private done(title: string, text: string): void {
        this.success.set({ title, text });
        this.modal.set('success');
    }

    /**
     * Lists the dealers that match the search and filters.
     *
     * @param filters - Dealer filters.
     * @returns The dealers.
     */
    private matchDealers(
        filters: Partial<Record<LocatorDealerFilterKey, string>>,
    ): ApiLocatorDealer[] {
        const term = this.dealerSearch().trim().toLowerCase();
        return this.dealers().filter(
            (dealer) =>
                dealer.name.toLowerCase().includes(term) && matchesDealerFilters(dealer, filters),
        );
    }

    /**
     * Finds the first territory a dealer owns.
     *
     * @param dealerId - Dealer id.
     * @returns The territory, or undefined.
     */
    private firstTerritoryOf(dealerId: string): ApiLocatorAdminTerritory | undefined {
        return this.territories().find((territory) => territory.dealerIds.includes(dealerId));
    }

    /** Clears the host search, filters and pop-up. */
    private resetHosts(): void {
        this.closePopup();
        this.expandedKey.set(null);
        this.hostFilters.set(LOCATOR_EMPTY_HOST_FILTERS);
    }

    /** Loads Leaflet and creates the map. */
    private loadMap(): void {
        void import('leaflet').then((module) => {
            const L = ('default' in module ? module.default : module) as typeof LType;
            const map = L.map(this.mapElement().nativeElement, {
                zoomControl: false,
                minZoom: 4,
                maxZoom: 19,
                zoomSnap: 0.5,
            }).setView(LOCATOR_DEFAULT_VIEW.center, LOCATOR_DEFAULT_VIEW.zoom);
            L.tileLayer(LOCATOR_TILE_URL, {
                maxZoom: 20,
                attribution: LOCATOR_TILE_ATTRIBUTION,
            }).addTo(map);
            this.territoryLayer = L.layerGroup().addTo(map);
            this.pinLayer = L.layerGroup().addTo(map);
            this.draftLayer = L.layerGroup().addTo(map);
            map.on('click', (event: LType.LeafletMouseEvent) => this.onMapClick(event.latlng));
            map.on('move zoom', () => this.placePopup());
            this.leaflet.set(L);
            this.map.set(map);
        });
    }

    /**
     * Adds a point while drawing, or closes the pop-up.
     *
     * @param latlng - Clicked position.
     */
    private onMapClick(latlng: LType.LatLng): void {
        const draft = this.draft();
        if (draft?.kind === 'draw' && !this.modal()) {
            const point: [number, number] = [+latlng.lat.toFixed(5), +latlng.lng.toFixed(5)];
            this.draft.set({ ...draft, points: [...draft.points, point] });
            return;
        }
        this.closePopup();
    }

    /** Draws the territories in the style of the current mode. */
    private drawTerritories(): void {
        const L = this.leaflet();
        const list = this.visibleTerritories();
        const isTerritoryMode = this.isTerritoryMode();
        const focusId = this.focusId();
        const picks = this.pickIds();
        const hoverId = this.hoverId();
        if (!L || !this.map() || !this.territoryLayer) return;
        this.territoryLayer.clearLayers();

        list.forEach((territory) => {
            const color =
                territory.kind === 'merged' && territory.color
                    ? territory.color
                    : LOCATOR_TERRITORY_COLORS[territory.kind];
            const isFocused = territory.territoryId === focusId;
            const isPicked = picks.includes(territory.territoryId);
            const isHovered = territory.territoryId === hoverId;
            const style: LType.PathOptions = isTerritoryMode
                ? {
                      color,
                      weight: isPicked ? 2.5 : 1.5,
                      fillColor: color,
                      fillOpacity: isPicked ? 0.78 : isHovered ? 0.3 : 0.12,
                  }
                : { color, weight: isFocused ? 4 : 2, fillOpacity: 0 };
            const polygon = L.polygon(
                territory.rings.map((ring) => [ring]),
                style,
            ).addTo(this.territoryLayer!);

            if (isTerritoryMode) {
                polygon.bindTooltip(territory.name, {
                    direction: 'top',
                    className: 'locator-tooltip',
                    offset: [0, -4],
                });
                polygon.on('mouseover', () => {
                    if (!isPicked) polygon.setStyle({ fillColor: color, fillOpacity: 0.3 });
                });
                polygon.on('mouseout', () => {
                    polygon.setStyle({ fillOpacity: style.fillOpacity });
                });
            } else if (!isFocused) {
                polygon.bindTooltip(territory.name, { direction: 'top', sticky: true });
            }
            polygon.on('click', (event: LType.LeafletMouseEvent) => {
                L.DomEvent.stopPropagation(event);
                if (this.draft()) {
                    this.onMapClick(event.latlng);
                    return;
                }
                this.pickTerritory(territory.territoryId, event.originalEvent.shiftKey);
            });
        });
    }

    /** Draws a pin for every listed host of the opened territory. */
    private drawPins(): void {
        const L = this.leaflet();
        const rows = this.hostRows();
        const selected = this.popupKey() ?? this.expandedKey();
        if (!L || !this.map() || !this.pinLayer) return;
        this.pinLayer.clearLayers();

        rows.forEach((row) => {
            const isSelected = row.host.hostKey === selected;
            L.marker([row.host.latitude, row.host.longitude], {
                icon: L.divIcon({
                    className: 'locator-marker',
                    html: pinHtml(row, isSelected),
                    iconSize: [30, 40],
                    iconAnchor: [15, 40],
                }),
                title: row.host.name,
                riseOnHover: true,
                zIndexOffset: isSelected ? 1000 : 0,
            })
                .on('click', (event) => {
                    L.DomEvent.stopPropagation(event);
                    this.showHost(row, false);
                })
                .addTo(this.pinLayer!);
        });
    }

    /** Draws the territory being drawn or edited. */
    private drawDraft(): void {
        const L = this.leaflet();
        const draft = this.draft();
        const map = this.map();
        if (!L || !map || !this.draftLayer) return;
        this.draftLayer.clearLayers();
        map.getContainer().classList.toggle('locator-map--drawing', draft?.kind === 'draw');
        if (!draft) return;

        const points = draft.points;
        const line = { color: LOCATOR_DRAFT_COLOR, weight: 2, interactive: false };
        let polygon: LType.Polygon | null = null;
        if (points.length >= 3) {
            polygon = L.polygon(points, {
                ...line,
                fillColor: LOCATOR_DRAFT_COLOR,
                fillOpacity: 0.18,
                dashArray: draft.kind === 'draw' ? '6 6' : undefined,
            }).addTo(this.draftLayer);
        } else if (points.length === 2) {
            L.polyline(points, { ...line, dashArray: '6 6' }).addTo(this.draftLayer);
        }

        if (this.editMove) {
            map.off('mousemove', this.editMove);
            this.editMove = null;
        }
        if (draft.kind === 'edit' && points.length >= 3) {
            const layer = this.draftLayer;
            let edge = -1;
            const ghost = L.marker([0, 0], {
                keyboard: false,
                title: 'Click to add a point',
                zIndexOffset: 500,
                icon: L.divIcon({
                    className: 'locator-midpoint',
                    iconSize: [14, 14],
                    iconAnchor: [7, 7],
                }),
            }).on('click', (event) => {
                L.DomEvent.stopPropagation(event);
                const position = ghost.getLatLng();
                const after = edge;
                layer.removeLayer(ghost);
                this.draft.update((current) => {
                    if (!current || after < 0) return current;
                    const inserted = [...current.points];
                    inserted.splice(after + 1, 0, [
                        +position.lat.toFixed(5),
                        +position.lng.toFixed(5),
                    ]);
                    return { ...current, points: inserted };
                });
            });

            this.editMove = (event: LType.LeafletMouseEvent): void => {
                const target = event.originalEvent.target as HTMLElement | null;
                if (target?.closest('.locator-midpoint, .locator-vertex')) return;
                const cursor = map.latLngToLayerPoint(event.latlng);
                let best: { index: number; point: LType.Point; distance: number } | null = null;
                points.forEach((point, index) => {
                    const start = map.latLngToLayerPoint(point);
                    const end = map.latLngToLayerPoint(points[(index + 1) % points.length]);
                    const closest = L.LineUtil.closestPointOnSegment(cursor, start, end);
                    const distance = cursor.distanceTo(closest);
                    const isNearVertex =
                        closest.distanceTo(start) < 14 || closest.distanceTo(end) < 14;
                    if (!isNearVertex && (!best || distance < best.distance)) {
                        best = { index, point: closest, distance };
                    }
                });
                const found = best as {
                    index: number;
                    point: LType.Point;
                    distance: number;
                } | null;
                if (!found || found.distance > 12) {
                    if (layer.hasLayer(ghost)) layer.removeLayer(ghost);
                    return;
                }
                edge = found.index;
                ghost.setLatLng(map.layerPointToLatLng(found.point));
                if (!layer.hasLayer(ghost)) ghost.addTo(layer);
            };
            map.on('mousemove', this.editMove);
        }

        points.forEach((point, index) => {
            if (draft.kind === 'edit') {
                L.marker(point, {
                    draggable: true,
                    keyboard: false,
                    zIndexOffset: 1000,
                    title: 'Alt + Click to delete this point',
                    icon: L.divIcon({
                        className: 'locator-vertex',
                        iconSize: [14, 14],
                        iconAnchor: [7, 7],
                    }),
                })
                    .on('click', (event) => {
                        L.DomEvent.stopPropagation(event);
                        if (!(event.originalEvent as MouseEvent).altKey) return;
                        this.draft.update((current) => {
                            if (!current || current.points.length <= 3) return current;
                            return {
                                ...current,
                                points: current.points.filter((_, item) => item !== index),
                            };
                        });
                    })
                    .on('drag', (event) => {
                        const position = (event.target as LType.Marker).getLatLng();
                        const next = [...(this.livePoints ?? this.draft()?.points ?? [])];
                        next[index] = [position.lat, position.lng];
                        this.livePoints = next;
                        polygon?.setLatLngs(next);
                    })
                    .on('dragend', () => {
                        const next = this.livePoints;
                        this.livePoints = null;
                        if (!next) return;
                        this.draft.update((current) =>
                            current
                                ? {
                                      ...current,
                                      points: next.map(
                                          ([lat, lng]) =>
                                              [+lat.toFixed(5), +lng.toFixed(5)] as [
                                                  number,
                                                  number,
                                              ],
                                      ),
                                  }
                                : current,
                        );
                    })
                    .addTo(this.draftLayer!);
                return;
            }
            const isFirst = index === 0 && points.length >= 3;
            const vertex = L.circleMarker(point, {
                radius: isFirst ? 7 : 5,
                color: LOCATOR_DRAFT_COLOR,
                weight: 2,
                fillColor: '#FFFFFF',
                fillOpacity: 1,
            }).addTo(this.draftLayer!);
            if (isFirst) {
                vertex.bindTooltip('Click to finish', { direction: 'top' });
                vertex.on('click', (event) => {
                    L.DomEvent.stopPropagation(event);
                    this.finishDraft();
                });
            }
        });
    }

    /**
     * Fits the map to outlines, leaving room for the open panels.
     *
     * @param rings - Outlines to show.
     * @param maxZoom - Highest zoom.
     */
    private fitTo(rings: [number, number][][], maxZoom = LOCATOR_FIT_MAX_ZOOM): void {
        const L = this.leaflet();
        const map = this.map();
        if (!L || !map || !rings.length) return;
        const isRightOpen = this.isTerritoryMode() ? this.pickIds().length > 0 : !!this.focusId();

        map.invalidateSize();
        map.flyToBounds(L.latLngBounds(rings.flat()), {
            paddingTopLeft: [this.isPanelOpen() ? LOCATOR_LEFT_PANEL_WIDTH : 80, 60],
            paddingBottomRight: [isRightOpen ? LOCATOR_PANEL_WIDTH : 80, 60],
            duration: 0.8,
            maxZoom,
        });
    }

    /** Keeps the pop-up above its pin. */
    private placePopup(): void {
        const map = this.map();
        const row = this.popupRow();
        if (!map || !row) {
            this.popupPoint.set(null);
            return;
        }
        const point = map.latLngToContainerPoint([row.host.latitude, row.host.longitude]);
        this.popupPoint.set({ x: point.x, y: point.y });
    }
}

/**
 * Tells whether a dealer passes every applied filter.
 *
 * @param dealer - Dealer.
 * @param filters - Applied filters.
 * @returns True when it passes.
 */
function matchesDealerFilters(
    dealer: ApiLocatorDealer,
    filters: Partial<Record<LocatorDealerFilterKey, string>>,
): boolean {
    const inRange = (value: number, range: string | undefined): boolean =>
        !range ||
        (range === '0-5' && value <= 5) ||
        (range === '6-10' && value >= 6 && value <= 10) ||
        (range === '10+' && value > 10);
    const age = filters.age;
    const unassigned = filters.unassigned;

    return (
        (!filters.risk || dealer.risk === filters.risk) &&
        (!age ||
            (age === '0-3' && dealer.ageMonths <= 3) ||
            (age === '4-9' && dealer.ageMonths >= 4 && dealer.ageMonths <= 9) ||
            (age === '10+' && dealer.ageMonths >= 10)) &&
        (!unassigned ||
            (unassigned === 'lt20' && dealer.unassignedPercent < 20) ||
            (unassigned === 'gt10' && dealer.unassignedPercent > 10) ||
            (unassigned === 'gt20' && dealer.unassignedPercent > 20)) &&
        inRange(dealer.hostCount, filters.hosts) &&
        inRange(dealer.licenseCount, filters.licenses)
    );
}

/**
 * Tells whether a territory passes every applied filter.
 *
 * @param territory - Territory.
 * @param filters - Applied filters.
 * @returns True when it passes.
 */
function matchesTerritoryFilters(
    territory: ApiLocatorAdminTerritory,
    filters: Partial<Record<LocatorDealerFilterKey, string>>,
): boolean {
    const inRange = (value: number, range: string | undefined): boolean =>
        !range ||
        (range === '0-5' && value <= 5) ||
        (range === '6-10' && value >= 6 && value <= 10) ||
        (range === '10+' && value > 10);
    const licenses = territory.hosts.reduce((sum, host) => sum + host.licenses.length, 0);

    return (
        (!filters.type || territory.kind === filters.type) &&
        inRange(territory.hosts.length, filters.hosts) &&
        inRange(licenses, filters.licenses)
    );
}
