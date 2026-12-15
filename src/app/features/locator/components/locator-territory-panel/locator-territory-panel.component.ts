/** Angular Imports */
import { DatePipe } from '@angular/common';
import {
    afterNextRender,
    Component,
    computed,
    effect,
    ElementRef,
    inject,
    Injector,
    input,
    model,
    output,
    signal,
} from '@angular/core';
import { Router } from '@angular/router';

/** Third Party Imports */
import { Button } from '@ntv360/component-pantry';

/** Core Imports */
import {
    ApiLocatorTerritory,
    LocatorLicenseState,
} from '@core/services/locator/dealer-locator.interfaces';

/** Shared Imports */
import { ToastService } from '@shared';
import {
    FilterDropdownComponent,
    FilterOption,
} from '@shared/components/filter-dropdown/filter-dropdown.component';

/** Local Imports */
import { LOCATOR_LICENSE_FILTERS } from '../../constants/locator.constants';
import {
    LocatorHealthFilter,
    LocatorHostFilters,
    LocatorHostRow,
    LocatorMenuAction,
    LocatorMenuItem,
    LocatorPanelDealer,
} from '../../interfaces/locator.interfaces';
import { detailRowsOf, filterHostRows, healthOf, toHostRow } from '../../utils/locator.utils';

/** Territory panel: details, license status and the hosts inside one territory. */
@Component({
    selector: 'app-locator-territory-panel',
    standalone: true,
    imports: [Button, DatePipe, FilterDropdownComponent],
    templateUrl: './locator-territory-panel.component.html',
    styleUrl: './locator-territory-panel.component.scss',
    host: { '(document:keydown.escape)': 'closeMenus()' },
})
export class LocatorTerritoryPanelComponent {
    /** Host element, searched for the expanded host row. */
    private hostElement = inject<ElementRef<HTMLElement>>(ElementRef);

    /** Injector for render hooks started from an effect. */
    private injector = inject(Injector);

    /** Opens the host page. */
    private router = inject(Router);

    /** Info messages. */
    private toastService = inject(ToastService);

    /** Line above the territory name. */
    public overline = input<string>('Territory');

    /** Territory shown. */
    public territory = input.required<ApiLocatorTerritory>();

    /** Dealers that own the territory; empty hides the line. */
    public dealers = input<LocatorPanelDealer[]>([]);

    /** Whether the territory has no dealer, which shows the Assign Dealer card. */
    public isUnassigned = input<boolean>(false);

    /** Entries of the territory menu; empty hides the menu. */
    public menuItems = input<LocatorMenuItem[]>([]);

    /** Whether host rows offer "navigate to area". */
    public canLocate = input<boolean>(true);

    /** Search and filters of the host list. */
    public filters = model.required<LocatorHostFilters>();

    /** Host expanded in the list. */
    public expandedKey = model<string | null>(null);

    /** Emits when the panel is closed. */
    public closed = output<void>();

    /** Emits a host to centre on the map. */
    public locate = output<LocatorHostRow>();

    /** Emits a picked menu action. */
    public menuAction = output<LocatorMenuAction>();

    /** Emits when Assign Dealer is clicked on an unassigned territory. */
    public assignDealer = output<void>();

    /** Path of the shared icon sprite. */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** License State choices of the Filter dropdown. */
    public licenseFilters = LOCATOR_LICENSE_FILTERS;

    /** Whether Territory details is open. */
    public isDetailsOpen = signal<boolean>(false);

    /** Whether the territory menu is open. */
    public isMenuOpen = signal<boolean>(false);

    /** Every host of the territory. */
    public allRows = computed<LocatorHostRow[]>(() => this.territory().hosts.map(toHostRow));

    /** Hosts after search and filters. */
    public rows = computed<LocatorHostRow[]>(() => filterHostRows(this.allRows(), this.filters()));

    /** Screen health of the territory. */
    public health = computed(() => healthOf(this.territory().hosts));

    /** Rows of Territory details. */
    public detailRows = computed(() => detailRowsOf(this.territory()));

    /** Line under the territory name. */
    public meta = computed<string>(() => {
        const territory = this.territory();
        return `${territory.state} · ${territory.areaSquareKm.toLocaleString('en-US')} km²`;
    });

    /** Host count beside the Hosts heading. */
    public hostCountLabel = computed<string>(() => {
        const shown = this.rows().length;
        const total = this.allRows().length;
        if (shown !== total) return `${shown} of ${total}`;
        return `${total} host${total === 1 ? '' : 's'}`;
    });

    /** Categories of the territory's hosts. */
    public categories = computed<string[]>(() =>
        [...new Set(this.allRows().map((row) => row.host.category))].sort(),
    );

    /** Groups of the Filter dropdown: license status and host category. */
    public filterOptions = computed<FilterOption[]>(() => {
        const filters = this.filters();
        return [
            {
                label: 'Status',
                children: this.licenseFilters.map((state) => ({
                    label: state.label,
                    value: state.value,
                    checked: filters.licenseStates.includes(state.value),
                })),
            },
            {
                label: 'Category',
                children: this.categories().map((category) => ({
                    label: category,
                    value: category,
                    checked: filters.categories.includes(category),
                })),
            },
        ];
    });

    /**
     * Narrows the hosts by the typed text.
     *
     * @param event - Input of the search box.
     */
    public onSearch(event: Event): void {
        const search = (event.target as HTMLInputElement).value;
        this.filters.update((filters) => ({ ...filters, search }));
    }

    /**
     * Narrows the hosts to one health count, or clears it on a second click.
     *
     * @param health - Clicked count.
     */
    public toggleHealth(health: LocatorHealthFilter): void {
        this.filters.update((filters) => ({
            ...filters,
            health: filters.health === health ? null : health,
        }));
    }

    constructor() {
        effect(() => {
            const key = this.expandedKey();
            if (!key) return;
            afterNextRender(
                () => {
                    this.hostElement.nativeElement
                        .querySelector(`[data-host-key="${key}"]`)
                        ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                },
                { injector: this.injector },
            );
        });
    }

    /**
     * Applies the choices ticked in the Filter dropdown.
     *
     * @param groups - Groups of the dropdown with their ticked rows.
     */
    public onFilterChange(groups: FilterOption[]): void {
        const ticked = (label: string): string[] =>
            (groups.find((group) => group.label === label)?.children ?? [])
                .filter((child) => child.checked)
                .map((child) => child.value ?? child.label);
        this.filters.update((filters) => ({
            ...filters,
            licenseStates: ticked('Status') as LocatorLicenseState[],
            categories: ticked('Category'),
        }));
    }

    /**
     * Expands or collapses a host in the list.
     *
     * @param hostKey - Host key.
     */
    public toggleHost(hostKey: string): void {
        this.expandedKey.update((current) => (current === hostKey ? null : hostKey));
    }

    /**
     * Runs a menu action.
     *
     * @param action - Picked action.
     */
    public runMenu(action: LocatorMenuAction): void {
        this.isMenuOpen.set(false);
        this.menuAction.emit(action);
    }

    /**
     * Opens a host's page, or says that a sample host has none.
     *
     * @param hostLocationId - Host id, null for sample hosts.
     */
    public openHostPage(hostLocationId: string | null): void {
        if (hostLocationId) {
            void this.router.navigate(['/hosts', hostLocationId]);
        } else {
            this.toastService.info('This sample host has no details page');
        }
    }

    /** Closes the menu. */
    public closeMenus(): void {
        this.isMenuOpen.set(false);
    }
}

/**
 * Adds a value to a list, or removes it when present.
 *
 * @param list - Current list.
 * @param value - Value to toggle.
 * @returns The new list.
 */
function toggled<T>(list: T[], value: T): T[] {
    return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}
