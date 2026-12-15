import {
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    input,
    output,
    viewChild,
} from '@angular/core';
import { Button, Popover } from '@ntv360/component-pantry';
import { SVG_ICONS } from '@shared/constants';
import { DisabledTooltipDirective } from '@shared/directives';
import { getFilterChipBackground, getFilterChipColor } from '@shared/utils';

import { ExternalFilterChip, SearchbarComponent, TableToolbarButton } from '@shared';
import { FilterDropdownComponent } from '@shared/components/filter-dropdown/filter-dropdown.component';

/**
 * Name of the button that carries the house export styling.
 */
const EXPORT_BUTTON_NAME = 'Export';

/**
 * The house look for the Export button: the plain secondary variant, which the global
 * `.btn--secondary` override paints grey at rest and accent red on hover and while pressed.
 *
 * @remarks The three colour keys are explicitly blanked rather than left out. They are spread over
 * whatever the feature passed, and a `customColor` or `textColor` surviving from a feature's own
 * config would pin the button red again — `textColor` especially, since the template writes it as
 * an inline `style.color` on the label.
 */
const EXPORT_BTN_CONFIG: Partial<TableToolbarButton> = {
    variant: 'secondary',
    color: undefined,
    customColor: undefined,
    textColor: undefined,
};

@Component({
    selector: 'app-table-toolbar',
    standalone: true,
    imports: [Button, SearchbarComponent, Popover, DisabledTooltipDirective],
    templateUrl: './table-toolbar.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './table-toolbar.component.scss',
})

/**
 * This component will be used in the table to display the toolbar.
 * Searchbar, filter, Bulk actions and export button.
 * */
export class TableToolbarComponent {
    /**
     * Reference to navbar icon constants.
     */
    public icons: Record<string, string> = SVG_ICONS;

    /** Reference to the toolbar's searchbar, kept so a host can empty it. */
    private searchbar = viewChild(SearchbarComponent);

    /**
     * Reference to a projected FilterDropdownComponent, used to render the active-filter chips row.
     */
    protected filterDropdown = contentChild(FilterDropdownComponent);

    /**
     * Filter dropdown handed down by a wrapper that owns the projection, e.g. `<app-table-panel>`.
     *
     * @remarks A content query only matches nodes declared in the same template, so a dropdown that
     * reaches this toolbar through a second `<ng-content>` is invisible to {@link filterDropdown}.
     * The wrapper queries it instead and passes it here, which is all the chips row needs.
     */
    public filterDropdownRef = input<FilterDropdownComponent | undefined>(undefined);

    /**
     * The filter dropdown backing the chips row, from whichever of the two routes supplied it.
     */
    protected activeFilterDropdown = computed<FilterDropdownComponent | undefined>(
        () => this.filterDropdownRef() ?? this.filterDropdown(),
    );

    /**
     * Additional chips from outside components (e.g. timezone dropdown) to display in the chips row.
     */
    public additionalChips = input<ExternalFilterChip[]>([]);

    /**
     * Placeholder text for the search bar.
     */
    public placeholder = input<string>('Search Content Data');

    /**
     * Seeds the searchbar's displayed value on first render (e.g. a `search` term restored from
     * the URL on page refresh). Changing this after init does not re-sync the searchbar — it is
     * a one-time seed, not a two-way binding; the searchbar owns its value from then on.
     */
    public initialSearchValue = input<string>('');

    /**
     * List of dynamic buttons to display in the toolbar.
     */
    public buttons = input<TableToolbarButton[]>([]);

    /**
     * Buttons the toolbar renders, with the house styling for named buttons applied.
     *
     * @remarks
     * Export is the same action on every table, so its look is owned here rather than restated
     * in each feature's button config — where it had drifted between a filled `accent` and a
     * plain `secondary`. A feature can still add its own `disabled`, `icon` or `iconSize`; only
     * the colour keys are overridden, and a `variant` a feature sets on its own Export is
     * deliberately ignored.
     */
    protected resolvedButtons = computed<TableToolbarButton[]>(() =>
        this.buttons().map((button) =>
            button.buttonName === EXPORT_BUTTON_NAME ? { ...button, ...EXPORT_BTN_CONFIG } : button,
        ),
    );

    /** Button icon placement. Either 'left' or 'right' */
    public buttonIconPlacement = input<'left' | 'right'>('right');

    /**
     * Debounce time for the search input. Default is `500ms`.
     */
    public debounceTime = input<number>(500);

    /**
     * Disables enter-key/triggered search event handling for specific pages.
     */
    public disableEnterSearch = input<boolean>(false);

    /**
     * Emitted when a dynamic button is clicked.
     * Returns the button name/action.
     */
    public actionClick = output<string>();

    /**
     * Emitted when the bulk delete button is clicked.
     */
    public bulkDelete = output<void>();

    /**
     * Emitted when the export button is clicked.
     */
    public export = output<void>();

    /**
     * Emitted when the reset button is clicked.
     */
    public reset = output<void>();

    /**
     * Emitted when the search value changes.
     */
    public searchValueChange = output<string>();

    /**
     * Emitted when the search button is clicked.
     */
    public searchButtonClick = output<void>();

    /**
     * Timeout id used for debouncing the value of search input
     */
    private searchTimeout: ReturnType<typeof setTimeout> | null = null;

    /**
     * Empties the search box, dropping a term still waiting on the debounce.
     *
     * @remarks Does not emit `searchValueChange` — a host that clears the search this way resets
     * its own search state and reloads itself.
     */
    public clearSearch(): void {
        clearTimeout(this.searchTimeout!);
        this.searchTimeout = null;
        this.searchbar()?.clear();
    }

    /**
     * Triggers when the search value changes. Debounces the value by `debounceTime` ms.
     * @param value - Search value
     */
    public onSearchValueChange(value: string): void {
        clearTimeout(this.searchTimeout!);
        this.searchTimeout = setTimeout(() => {
            this.searchValueChange.emit(value);
        }, this.debounceTime());
    }

    /**
     * @public
     * @description Handles enter/search-triggered callback from searchbar.
     * @returns void
     */
    public onSearchButtonClick(): void {
        if (this.disableEnterSearch()) {
            return;
        }

        this.searchButtonClick.emit();
    }

    /**
     * Base colour for a chip's group — its label and border, bound to `--chip-color`.
     *
     * @param groupLabel - The chip's group label, if it carries one.
     * @returns A hex colour from the shared filter-chip palette.
     */
    protected chipColor(groupLabel?: string): string {
        return getFilterChipColor(groupLabel);
    }

    /**
     * Background tint for a chip's group, bound to `--chip-bg`.
     *
     * @param groupLabel - The chip's group label, if it carries one.
     * @returns The group's base colour at the shared chip background opacity.
     */
    protected chipBackground(groupLabel?: string): string {
        return getFilterChipBackground(groupLabel);
    }

    /**
     * @protected
     * @description Clears all active filter chips from dropdown and external sources.
     * @returns void
     */
    protected onClearAllChips(): void {
        this.activeFilterDropdown()?.onClearAll();
        this.additionalChips().forEach((chip) => chip.onRemove());
    }

    /**
     * Handles a click on a button in the mobile popover.
     * @param action - Action name
     */
    protected onPopoverAction(action: string): void {
        this.onActionClick(action);
    }

    /**
     * Handles dynamic button clicks.
     * @param action - Action name
     */
    public onActionClick(action: string): void {
        this.actionClick.emit(action);

        // Backward compatibility for specific outputs
        if (action.toLowerCase().includes('delete')) {
            this.bulkDelete.emit();
        } else if (action.toLowerCase().includes('export')) {
            this.export.emit();
        } else if (action.toLowerCase().includes('reset')) {
            this.reset.emit();
        }
    }
}
