import {
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    contentChildren,
    input,
    output,
    viewChild,
} from '@angular/core';
import { TableColumn, TableStateEvent } from '@ntv360/component-pantry';
import { FilterDropdownComponent } from '@shared/components/filter-dropdown/filter-dropdown.component';
import { NtvTableCellDirective } from '@shared/components/table/directives/ntv-cell.directive';
import { TableComponent } from '@shared/components/table/table.component';
import { ExternalFilterChip, TableToolbarButton } from '@shared/interfaces/table-toolbar.interface';
import { TableTag } from '@shared/interfaces/table.interface';
import { TableToolbarComponent } from '../table-toolbar/table-toolbar.component';

@Component({
    selector: 'app-table-panel',
    standalone: true,
    imports: [TableComponent, TableToolbarComponent],
    templateUrl: './table-panel.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './table-panel.component.scss',
})
export class TablePanelComponent {
    /**
     * `ntvTableCell` templates declared by the caller inside `<app-table-panel>`.
     *
     * @remarks Forwarded to the inner `<app-table>`, which cannot see them itself —
     * a content query never matches content declared for an outer component.
     */
    protected cellTemplates = contentChildren(NtvTableCellDirective);

    /**
     * `<app-filter-dropdown>` declared by the caller inside the panel's toolbar slot.
     *
     * @remarks Forwarded to `<app-table-toolbar>` for the same reason as {@link cellTemplates}: the
     * toolbar's own content query cannot reach a node declared for this panel, so without the
     * hand-off its active-filter chips row never renders.
     */
    protected filterDropdown = contentChild(FilterDropdownComponent);

    /** Reference to the panel's toolbar, so a host can empty its search box. */
    private toolbar = viewChild(TableToolbarComponent);

    /** Reference to the app-table component, whose visible columns a host reads to export what the table shows. */
    private table = viewChild(TableComponent);

    /**
     * Data columns the table currently shows, in render order, without the actions column.
     *
     * @remarks Follows the table's Column Visibility settings, so a host exporting the table writes
     * only the columns the user has left on. Empty until the inner table has rendered.
     */
    public exportColumns = computed<TableColumn[]>(() => this.table()?.exportColumns() ?? []);

    /**
     * Filter dropdown handed down by a wrapper that owns the projection, e.g. a page whose filter
     * control is itself wrapped in another component (`app-license-filter`) rather than declaring
     * `<app-filter-dropdown>` directly inside this panel.
     *
     * @remarks A content query only matches nodes declared in the same template, so a dropdown
     * nested inside a wrapper component is invisible to {@link filterDropdown}. The wrapper's own
     * consumer queries it there and passes it here instead — see `LicenseFilterComponent.filterDropdownRef`.
     */
    public filterDropdownRef = input<FilterDropdownComponent | undefined>(undefined);

    /**
     * The filter dropdown backing the chips row, from whichever of the two routes supplied it.
     */
    protected activeFilterDropdown = computed<FilterDropdownComponent | undefined>(
        () => this.filterDropdownRef() ?? this.filterDropdown(),
    );

    /**
     * Column definitions for the licenses table.
     */
    public columns = input<TableColumn[]>([]);

    /**
     * Row data for the licenses table.
     */
    public data = input<any[]>([]);

    /**
     * Total row count across all pages, driving the footer count and the Show More button.
     *
     * @remarks Must be the API's total, not `data().length` — leaving it at `0` renders
     * "Showing 0 out of 0 items" and suppresses Show More.
     */
    public totalDataLength = input<number>(0);

    /**
     * Toolbar button definitions passed to the table toolbar.
     */
    public toolbarButtons = input<TableToolbarButton[]>([]);

    /**
     * Chips contributed by controls the panel does not own — a timezone dropdown, a date range —
     * rendered in the toolbar's active-filter row beside the filter dropdown's own chips.
     *
     * @remarks Forwarded straight to `<app-table-toolbar>`, which has no way to reach a control
     * projected through this panel. Each chip carries its own `onRemove`, so clearing it is the
     * caller's business rather than the toolbar's.
     */
    public additionalChips = input<ExternalFilterChip[]>([]);

    /**
     * Placeholder text for the toolbar search input.
     */
    public placeholder = input<string>('Search...');

    /**
     * Optional title shown in the table header.
     */
    public tableTitle = input<string>('Data Table');

    /**
     * Legend entries rendered beside the table title, forwarded to the inner `<app-table>`.
     */
    public tableTags = input<TableTag[]>([]);

    /** Vertical padding of the cells, forwarded to the inner table. */
    public paddingY = input<string>('14px');

    /** Row field whose value drives the leading colour rail, forwarded to the inner table. */
    public rowAccentField = input<string>('');

    /** Rail colour per {@link rowAccentField} value, forwarded to the inner table. */
    public rowAccentColors = input<Record<string, string>>({});

    /**
     * CSS height value for the table container.
     */
    public tableHeight = input<string>('700px');

    /** Shrinks the text columns to fit the container instead of scrolling sideways. */
    public fitToWidth = input<boolean>(false);

    /**
     * Whether to render the row-selection checkboxes.
     */
    public hasCheckBox = input<boolean>(false);

    /**
     * Whether the column visibility settings control is shown on the table.
     */
    public showColumnSettings = input<boolean>(true);

    /**
     * Whether the inner table filters its rows in place.
     *
     * @remarks Client-side only, and inert on a server-paginated table — one that binds
     * {@link totalDataLength} keeps whatever rows it was handed. It does not gate the header sort
     * controls; those come from the column config and {@link sortArrows}.
     */
    public filterEnabled = input<boolean>(false);

    /**
     * Whether an ungrouped header renders the inline up/down sort arrows rather than the filter
     * funnel. Required for a flat table's sortable columns to show an arrow at all.
     */
    public sortArrows = input<boolean>(false);

    /** Draws pantry's thin vertical divider between header cells. */
    public headerDividers = input<boolean>(false);

    /**
     * Whether the active sort direction carries over when the sorted column changes.
     */
    public stickySortOrder = input<boolean>(false);

    /**
     * Direction forced the first time a column is sorted, or `null` to keep the table's own.
     */
    public newColumnSortOrder = input<'asc' | 'desc' | null>(null);

    /**
     * Whether the table is in a loading state.
     */
    public loading = input<boolean>(false);

    /**
     * Shows a spinner over the existing rows instead of the skeleton, for show-more and filter loads.
     *
     * @remarks Required whenever {@link showMoreRequested} is handled: the inner table only clears
     * its internal show-more flag after it has seen this go true and back to false. Leaving it
     * unbound strands the overlay on screen once the appended rows land.
     */
    public loadingOverlay = input<boolean>(false);

    /**
     * Emitted when a toolbar action button is clicked.
     * Carries the button's action name.
     */
    public toolbarAction = output<string>();

    /**
     * Emitted when the search value changes.
     */
    public searchValueChange = output<string>();

    /**
     * Emitted when the table row selection changes.
     */
    public selectionChange = output<any[]>();

    /**
     * Emitted when a redirectable table cell is clicked.
     */
    public cellClick = output<{ field: string; value: any; row: any }>();

    /**
     * Emitted when an inline table action button is clicked.
     */
    public actionClick = output<{ action: string; row: any }>();

    /**
     * Emitted when the table's Show More button is clicked, asking for the next page.
     */
    public showMoreRequested = output<void>();

    /**
     * Emitted when the table's state (sort, pagination) changes.
     */
    public tableStateChange = output<any>();

    /** Emitted when the table's refresh button is clicked, with the cleared state. */
    public resetClick = output<TableStateEvent>();

    /**
     * Empties the toolbar's search box without emitting a search, for a host that resets its own
     * search state and reloads itself.
     */
    public clearSearch(): void {
        this.toolbar()?.clearSearch();
    }
}
