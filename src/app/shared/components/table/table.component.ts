import { CommonModule, isPlatformBrowser } from '@angular/common';
import {
    AfterViewInit,
    ChangeDetectionStrategy,
    Component,
    computed,
    ContentChildren,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    Input,
    input,
    linkedSignal,
    OnDestroy,
    OnInit,
    output,
    PLATFORM_ID,
    QueryList,
    Renderer2,
    signal,
    TemplateRef,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Skeleton, Table, TableColumn, TableStateEvent, Toast } from '@ntv360/component-pantry';
import { NtvTableCellDirective } from '@shared/components/table/directives/ntv-cell.directive';
import { SVG_ICONS } from '@shared/constants';
import { CopyDirective } from '@shared/directives';
import { TableAction, TableTag } from '@shared/interfaces/table.interface';
import { getTableActionTooltip, isTableActionDisabled, Logger } from '@shared/utils';
import { TableActionsComponent } from './components/table-actions/table-actions.component';
import { TableActionService } from './components/table-actions/table-actions.service';

@Component({
    selector: 'app-table',
    standalone: true,
    imports: [Table, TableActionsComponent, CommonModule, CopyDirective, Skeleton, Toast],
    templateUrl: './table.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './table.component.scss',
    host: {
        '[class.table--fill-height]': 'fillHeight()',
        '[class.table--header-sm]': "tableHeaderHeight() === 'sm'",
        '[class.table--header-md]': "tableHeaderHeight() === 'md'",
        '[class.table--header-lg]': "tableHeaderHeight() === 'lg'",
    },
})
export class TableComponent implements OnInit, AfterViewInit, OnDestroy {
    /**
     * Minimum skeleton row count rendered during loading states.
     */
    private readonly MIN_SKELETON_ROWS = 12;

    /**
     * Pill colour used by `badge` cells whose value is absent from the column's `colorMap`.
     */
    private readonly DEFAULT_BADGE_COLOR = '#94A3B8';

    /**
     * Fallback width, in pixels, for the support columns when {@link supportColumnWidth} is
     * not a parseable length.
     */
    private readonly DEFAULT_SUPPORT_COLUMN_WIDTH: number = 50;

    /** Tooltip and accessible name for pantry's column settings gear, which ships without one. */
    private readonly COLUMN_SETTINGS_LABEL: string = 'Column visibility';

    /**
     * Cell types whose width is dictated by a fixed-size widget rather than by text.
     */
    private readonly HELD_COLUMN_TYPES: string[] = ['image', 'actions'];

    /** Width in pixels of pantry's trailing chevron column (`2.5rem`). */
    private readonly CHEVRON_COLUMN_WIDTH: number = 40;

    /**
     * Sum of the configured column widths from the last colgroup write, or null when a width
     * could not be read. Lets a resize that cannot change the layout skip the work.
     */
    private _colgroupTotal: number | null = null;

    /**
     * Watches the scroll container so the leftover width is redivided as the table resizes.
     */
    private _resizeObserver?: ResizeObserver;

    /**
     * Guards the one re-measure {@link syncColgroup} allows itself, so a container that keeps
     * reporting a new width cannot recurse.
     */
    private _remeasuringColgroup = false;

    /**
     * Flag indicating if the component is running in a browser environment.
     */
    public isBrowser = signal(isPlatformBrowser(inject(PLATFORM_ID)));

    /**
     * Table actions service responsible for the emitted clicks (if there are)
     */
    private _tableActionsService = inject(TableActionService);

    /**
     * Inject destroy ref to destroy subscriptions
     */
    private destroyRef = inject(DestroyRef);

    /**
     * Host element, used to locate the pantry table when writing the colgroup.
     */
    private hostRef: ElementRef<HTMLElement> = inject(ElementRef);

    /**
     * Renderer used for the colgroup writes so the component stays SSR-safe.
     */
    private renderer = inject(Renderer2);

    /**
     * List of templates passed from parent to customize specific columns.
     */
    @ContentChildren(NtvTableCellDirective)
    private _cellTemplates!: QueryList<NtvTableCellDirective>;

    /**
     * Cell templates handed over by a wrapper component rather than declared as direct content.
     *
     * @remarks A content query only matches content declared for *this* component, so
     * `ntvTableCell` templates written inside a wrapper such as `<app-table-panel>` never
     * reach {@link _cellTemplates}. Wrappers collect them from their own content and pass
     * them through here instead.
     */
    public cellTemplateRefs = input<readonly NtvTableCellDirective[]>([]);

    /**
     * Title of the table, displayed in the table header.
     */
    public tableTitle = input<string>('Data Table');

    /**
     * Flag indicating if the table should have checkboxes.
     */
    @Input() hasCheckBox: boolean = false;

    /**
     * Whether the leading `#` row-number column is rendered.
     *
     * @remarks
     * Defaults to `true` — it is what every list page in the app shows, and the column was
     * unconditional before this input existed. Set `false` on tables whose first column is
     * already an identifier (a thumbnail, a name), where the counter is noise.
     *
     * Read by {@link syncColgroup} as well as the template: the `<colgroup>` is positional,
     * so an index `<col>` that pantry is not rendering shifts every width one column left.
     */
    public hasIndex = input<boolean>(true);

    /**
     * Reference to the collection of SVG icon names used in the table.
     */
    public icons: Record<string, string> = SVG_ICONS;

    /**
     * Path to the SVG sprite file containing icons used in the table.
     */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /**
     * Height of the table container.
     *
     * @remarks
     * Ignored when {@link fillHeight} is set — the scrollport is then sized by the container
     * rather than by a value the caller has to keep in step with it.
     */
    public tableHeight = input<string>('700px');

    /**
     * Makes the scrollport fill the height its container gives this component.
     *
     * @remarks
     * For a table dropped into a card of a known height, where `tableHeight` would otherwise
     * have to restate that height minus the card's padding, minus pantry's 12px
     * `margin-bottom` on `.table-wrapper` — arithmetic that silently leaves dead space in the
     * card the moment any of those change.
     *
     * The caller owns the height: this only stretches to what it is given, so the host needs
     * a container that has one (a flex or grid parent of definite height, or an explicit
     * height on the host itself). Off by default — every other table sizes itself from
     * `tableHeight`.
     */
    public fillHeight = input<boolean>(false);

    /**
     * Size of the header row's cell padding.
     *
     * @remarks
     * Pantry's own `Table` exposes no header-height input — the header's rendered height is
     * just whatever its cells' padding/font-size add up to — so this app-level token controls
     * it instead via a CSS custom property (see `table.component.scss`). `match` (the default)
     * gives the header the same padding as the body cells (`paddingY` / `paddingX`); `sm` is the
     * older tight header (8px / 14px); `md` restores pantry's default; `lg` is a larger option.
     */
    public tableHeaderHeight = input<'match' | 'sm' | 'md' | 'lg'>('match');

    /**
     * Sizes the table to the space between its own top edge and the bottom of the viewport,
     * in place of the fixed {@link tableHeight}.
     *
     * @remarks
     * For pages the shell has pinned to the viewport through `LayoutService.setOverflowHidden`,
     * where a hardcoded height either strands empty space on a tall screen or pushes the
     * table's own scrollbar past the fold on a short one.
     *
     * `tableHeight` still applies until the first measurement lands, and on the server, where
     * there is no viewport to measure — give it a sensible pixel value rather than dropping it.
     */
    public fillAvailableHeight = input<boolean>(false);

    /**
     * Extra breathing room below the table when {@link fillAvailableHeight} is on, in pixels.
     *
     * @remarks
     * On top of the page's own spacing, which is measured rather than assumed — see
     * {@link bottomInsets}. Leave at zero unless the design asks for a deliberate gap.
     */
    public availableHeightGap = input<number>(0);

    /**
     * Floor for the measured height, so a table pushed far down the page stays usable and
     * scrolls the shell instead of collapsing to a sliver.
     */
    private readonly MIN_FILL_HEIGHT = 240;

    /**
     * Last measured remaining height, as a CSS length. Empty until the first measurement.
     */
    private filledHeight = signal<string>('');

    /**
     * Height actually handed to the pantry table.
     */
    public resolvedTableHeight = computed(() => {
        const filled = this.filledHeight();
        return this.fillAvailableHeight() && filled ? filled : this.tableHeight();
    });

    /**
     * Floor width for the table element itself, e.g. `'1750px'`.
     *
     * @remarks
     * Only meaningful under fixed table layout, where `width: 100%` otherwise crushes every
     * column into the viewport and defeats the wrapper's horizontal scroll. Setting this to
     * the sum of the column widths lets the table lay out at its natural size and scroll
     * instead. Leave unset for tables that genuinely fit.
     */
    public tableMinWidth = input<string>('auto');

    /** Shrinks columns to fit the container instead of scrolling. See {@link fitWidths}. */
    public fitToWidth = input<boolean>(false);

    /** Narrowest a column is squeezed to under {@link fitToWidth}, in pixels. */
    private readonly MIN_FIT_COLUMN_WIDTH: number = 64;

    /**
     * Vertical padding for table body cells.
     */
    public paddingY = input<string>('14px');

    /**
     * Horizontal padding for table body cells.
     */
    public paddingX = input<string>('15px');

    /**
     * Width of the support columns — the checkbox and row-index cells pantry renders ahead of
     * the data columns.
     *
     * @remarks
     * Both are optional and rendered only when asked for: the checkbox column follows
     * {@link hasCheckBox}, the index column follows the `hasIndex` flag the template passes to
     * pantry. Whichever are present share this width, so the two stay square with each other.
     *
     * Give it a `px` length. It is parsed back to a number for the `<colgroup>` that
     * {@link syncColgroup} writes, which is what actually sizes the columns under fixed layout;
     * a unit that cannot be read as pixels falls back to
     * {@link DEFAULT_SUPPORT_COLUMN_WIDTH} there while still reaching the stylesheet.
     */
    public supportColumnWidth = input<string>('50px');

    /**
     * {@link supportColumnWidth} as a number, for the `<colgroup>` width arithmetic.
     */
    private supportColumnWidthPx = computed(() => {
        const parsed = Number.parseFloat(this.supportColumnWidth());
        return Number.isFinite(parsed) ? parsed : this.DEFAULT_SUPPORT_COLUMN_WIDTH;
    });

    /**
     * Column definitions for the table.
     */
    public columns = input<TableColumn[]>([]);

    /**
     * Whether the table can honour its configured column widths exactly.
     *
     * @remarks
     * Only fixed table layout obeys `width`; under the default auto layout a column can
     * never render narrower than its widest cell's min-content width, so `width` degrades
     * to a hint. Fixed layout reads its widths from the *first* header row, which grouped
     * columns don't populate — their leaves live in a second row behind a `colspan` cell
     * that carries no width — so grouping opts the table back into auto layout rather than
     * silently collapsing those columns to an equal share.
     */
    public useFixedLayout = computed(() => !this.columns().some((col) => col.children?.length));

    /**
     * Whether the scrollport shrinks to its rows and only scrolls once they pass
     * {@link tableHeight}, instead of holding that height as empty space.
     */
    public shrinkToContent = computed(
        () => !this.fillHeight() && !this.fillAvailableHeight() && this.tableHeight() !== 'auto',
    );

    /**
     * Value handed to the pantry table's `defaultMinWidth`.
     *
     * @remarks
     * Pantry stamps `min-width: ${defaultMinWidth}px` inline onto every column that doesn't
     * declare its own, defaulting to 100 — which silently overrides any narrower `width` and
     * is why small columns never shrank. Under fixed layout the column's `width` is already
     * authoritative, so the floor is pure interference and drops to 0; auto-layout tables
     * keep pantry's default, since there the floor is the only thing stopping columns from
     * collapsing to their content.
     */
    public resolvedDefaultMinWidth = computed(() => (this.useFixedLayout() ? 0 : 100));

    /**
     * Whether to show the table column settings controller. Defaults to `true`
     */
    public showColumnSettings = input<boolean>(true);

    /**
     * Minimum visible columns in column settings — the entries the panel lists, so Actions
     * counts while the checkbox and # columns (left out of the panel) do not; pantry's
     * `minColumnHide`. Defaults to 5, pantry's own default.
     */
    public minColumnHide = input<number>(5);

    /**
     * Whether to show the filter icons in the table header. Defaults to `false`
     */
    public filterEnabled = input<boolean>(false);

    /**
     * Whether an ungrouped header renders pantry's inline up/down sort arrows rather than the
     * filter funnel.
     *
     * @remarks
     * Pantry picks one of three header branches, and only two of them draw the arrow. A table
     * whose columns declare `children` takes the grouped branch, which draws it for any column
     * marked sortable and ignores everything here — that is why the dealers list has arrows
     * without asking for them. A flat table takes one of the other two, chosen by whether a
     * `#header` content template was supplied: with one, each header cell gets the funnel and a
     * sort button buried in its popover; without one, it gets the inline arrow instead.
     *
     * So this works by *withholding* that template. Nothing is lost by doing so — pantry only
     * ever renders it for draggable columns, which nothing in this app enables, and both flat
     * branches print the header text the same way. What it does cost is the funnel, so leave this
     * off for a table whose columns filter through the popover (`filterType: 'text' | 'select' |
     * 'number'`); those keep the funnel and sort from inside it.
     */
    public sortArrows = input<boolean>(false);

    /**
     * Data to be displayed in the table.
     */
    public data = input<any[]>([]);

    /**
     * Total data length for the pagination
     */
    public totalDataLength = input<number>(0);

    /**
     * Legend entries rendered beside the table title.
     */
    public tableTags = input<TableTag[]>([]);

    /**
     * Row field whose value drives the leading colour rail. Empty disables the rail.
     */
    public rowAccentField = input<string>('');

    /**
     * Maps a {@link rowAccentField} value to the rail colour.
     */
    public rowAccentColors = input<Record<string, string>>({});

    /**
     * Template rendered in a full-width row beneath the row whose id is {@link expandedRowId}.
     * Omitted by default, so tables without expandable rows are unchanged.
     *
     * @remarks The template receives the row as both `$implicit` and `row`. Opening and
     * closing is the feature's job: it owns {@link expandedRowId} and toggles it from
     * {@link rowToggle}, emitted by the {@link rowChevron} column.
     */
    public rowDetailTemplate = input<TemplateRef<any> | null>(null);

    /** Id of the row whose {@link rowDetailTemplate} is open, or `null` while all are closed. */
    public expandedRowId = input<unknown>(null);

    /** Row field holding the row id that {@link expandedRowId} is compared against. */
    public rowIdField = input<string>('id');

    /** Adds pantry's trailing chevron column that emits {@link rowToggle} per row. */
    public rowChevron = input<boolean>(false);

    /** Draws pantry's thin vertical divider between header cells. */
    public headerDividers = input<boolean>(false);

    /**
     * Column `field`s that currently have a filter applied, from any source.
     *
     * @remarks
     * Supplied by the feature rather than derived here: filters arrive from the page's own
     * filter dropdown, whose option ids are query-param keys (`totalLicenses`) rather than
     * column fields, and only the feature knows that mapping.
     */
    public filteredFields = input<string[]>([]);

    /**
     * Leaf columns that are being filtered on while hidden from view.
     *
     * @remarks
     * Reported per leaf and labelled with its group (`Licenses - Online`), matching how the
     * column-visibility panel names them, so the warning points at something the user can
     * actually find and re-enable.
     *
     * Empty while the inner table is absent — it lives behind the browser/skeleton guard, and an
     * absent table reads as "nothing visible", which would otherwise report every filtered column
     * as hidden for the tick it takes to come back.
     */
    public hiddenFilteredColumns = computed(() => {
        const table = this.ntvTable();
        if (!table) return [];

        const filtered = new Set(this.filteredFields());
        if (!filtered.size) return [];

        const visible = new Set(table.visibleColumns().map((c) => c.field));
        return this.labelledLeafColumns().filter(
            (col) => filtered.has(col.field) && !visible.has(col.field),
        );
    });

    /**
     * Toast copy naming the hidden columns the active filters are narrowing.
     */
    public hiddenFilterMessage = computed(() => {
        const labels = this.hiddenFilteredColumns().map((col) => col.label);
        if (!labels.length) return '';

        const columns = labels.join(', ');
        return labels.length === 1
            ? `Filtering on a hidden column: your active filters apply to ${columns}, which is hidden from this table.`
            : `Filtering on hidden columns: your active filters apply to ${columns}, which are hidden from this table.`;
    });

    /**
     * Every leaf column paired with the label the visibility panel shows for it.
     */
    private labelledLeafColumns = computed(() => this.flattenWithLabels(this.columns()));

    /** Data columns the table currently shows, in render order, without the actions column. */
    public exportColumns = computed<TableColumn[]>(() =>
        (this.ntvTable()?.visibleColumns() ?? this.visibleLeafColumns(this.columns())).filter(
            (col) => this.getColProp(col, 'type') !== 'actions',
        ),
    );

    /**
     * Fields whose hidden-while-filtered warning the user has already seen out.
     *
     * @remarks
     * Tracked per field rather than per warning, so re-arranging column visibility around an
     * already-acknowledged column stays silent: hiding some unrelated column re-runs the check,
     * but every field it turns up is one the user has already been told about.
     *
     * Linked to whether any filter is applied at all, which clears the record the moment the
     * filters are, so re-applying a filter to a still-hidden column warns again. Nothing else
     * resets it — in particular a change in what is hidden does not, since that case is covered
     * by the new field simply not being in the record yet.
     */
    private acknowledgedHiddenFields = linkedSignal<boolean, Set<string>>({
        source: () => this.filteredFields().length > 0,
        computation: () => new Set<string>(),
    });

    /**
     * At most one key identifying the warning currently worth showing.
     *
     * @remarks
     * A list rather than a boolean so the template can render it with `@for ... track`: the
     * key changes whenever the set of hidden filtered columns does, which destroys and
     * recreates the toast. An `@if` would keep the same instance alive and only swap its
     * message, leaving the auto-close timer running from the *first* warning — hide a second
     * column late in the countdown and the new message would flash for the remainder.
     *
     * Empty while every hidden filtered column is one the user has already been warned about —
     * see {@link acknowledgedHiddenFields}. Hiding a further filtered column, or re-applying a
     * filter after clearing it, puts an unacknowledged field back in the set and warns again.
     */
    public hiddenFilterToastKeys = computed(() => {
        const hidden = this.hiddenFilteredColumns();
        if (!hidden.length) return [];

        const acknowledged = this.acknowledgedHiddenFields();
        if (hidden.every((col) => acknowledged.has(col.field))) return [];

        return [this.hiddenFilterKey(hidden)];
    });

    /**
     * Whether the table is in a loading state.
     */
    public loading = input<boolean>(false);

    /**
     * True while a column sort or filter is re-fetching data for an already-rendered table.
     *
     * @remarks
     * Suppresses the full skeleton swap (see {@link showSkeleton}) and shows the lightweight
     * overlay instead (see {@link resolvedLoadingOverlay}), so sort/filter interactions refresh
     * the rows in place rather than re-rendering the whole table — column widths, scroll
     * position, and any in-progress filter UI all stay put. Leave this false (and drive
     * `loading` instead) only for the table's very first load, where there's nothing on
     * screen yet to preserve.
     */
    public isColumnFiltering = input<boolean>(false);

    /**
     * Shows an animated overlay on top of the existing table (used for show-more and filter loads).
     */
    public loadingOverlay = input<boolean>(false);

    /**
     * Internal loading state for show-more interactions.
     */
    private _showMoreLoading = signal<boolean>(false);

    /**
     * Tracks whether the parent loading signal flipped true during a show-more cycle.
     * Prevents the reset effect from firing on the same tick the show-more started,
     * before the parent has set its loading flag.
     */
    private _showMoreSawLoading = false;

    /**
     * Final overlay visibility combining the parent's `loadingOverlay` input, internal
     * show-more loading, and column filtering/sorting.
     * Suppressed while the skeleton is visible to avoid showing two loaders at once.
     */
    public resolvedLoadingOverlay = computed(
        () =>
            !this.showSkeleton() &&
            (this.loadingOverlay() || this._showMoreLoading() || this.isColumnFiltering()),
    );

    /**
     * Whether to show pantry's own item count and load-more control.
     *
     * @remarks
     * Switch this off on pages that render {@link PaginationInfoComponent} themselves, which
     * is the design's wording and styling rather than pantry's fixed copy.
     */
    public showItemCount = input<boolean>(true);

    /**
     * Whether pantry keeps the Actions column locked in Column Visibility. Off by default, so it
     * toggles like any other column. The checkbox and # columns aren't listed there at all —
     * `hasCheckBox` / `hasIndex` alone decide them (see `showSupportColumnsInSettings` in the
     * template).
     */
    public lockPinnedColumns = input<boolean>(true);

    /**
     * Emits when an action button is clicked.
     * Contains the action name and the row data.
     */
    public actionClick = output<{ action: string; row: any }>();

    /**
     * Emits when a clickable cell (hasRedirect: true) is clicked.
     * Contains the field name, cell value, and row data.
     */
    public cellClick = output<{ field: string; value: any; row: any }>();

    /**
     * Emits when row selection changes.
     * Contains an array of selected row data.
     */
    public selectionChange = output<any[]>();

    /**
     * Emits when the show more button is clicked.
     */
    public showMoreRequested = output<void>();

    /** Emits the {@link rowIdField} value of the row whose chevron was clicked. */
    public rowToggle = output<unknown>();

    /**
     * Emits when the table's state (filters, sort, pagination) changes.
     */
    public tableStateChange = output<any>();

    /**
     * Emits when the header's refresh/reset button is clicked, with the cleared state (no
     * filters, no sort).
     */
    public resetClick = output<TableStateEvent>();

    /**
     * Carries the active sort direction across column changes.
     *
     * @remarks
     * The pantry table resets to `asc` whenever the sorted field changes, so switching
     * from "Age descending" to another column silently drops back to ascending. With this
     * enabled the previous direction is re-applied to the newly picked column instead.
     * Off by default so existing tables keep the pantry behaviour.
     */
    public stickySortOrder = input<boolean>(false);

    /**
     * Direction forced the first time a column is sorted.
     *
     * @remarks
     * Pantry starts every newly picked column at `asc`. On a list that already arrives in
     * ascending order that first click changes nothing visible — the numeric columns in
     * particular open on a run of zeroes either way — so it reads as a broken control.
     * Setting `'desc'` makes the first click always surface the largest values; clicking
     * again toggles back to `asc` as usual. Takes precedence over {@link stickySortOrder}.
     * `null` keeps the pantry behaviour.
     */
    public newColumnSortOrder = input<'asc' | 'desc' | null>(null);

    /**
     * Live pantry table instance, used to re-drive sorting through its public `onSort`.
     */
    private ntvTable = viewChild(Table);

    /**
     * Set while a corrective `onSort` call is in flight so the intermediate emission
     * (the one still carrying the reset `asc`) is swallowed instead of forwarded.
     */
    private isReapplyingSortOrder = false;

    /**
     * Internal signal to hold the minimum duration timer state.
     */
    private _manualLoading = signal<boolean>(false);

    /**
     * Displayed loading state, computed from the loading input and the minimum duration timer.
     */
    public minDurationLoading = computed(() => this.loading() || this._manualLoading());

    /**
     * Skeleton visibility — suppressed while a show-more append is in flight, or while a
     * column sort/filter is refreshing the data (`isColumnFiltering`), so existing rows stay
     * visible and only the overlay loader shows instead of swapping the whole table out.
     */
    public showSkeleton = computed(
        () => this.minDurationLoading() && !this._showMoreLoading() && !this.isColumnFiltering(),
    );

    /**
     * Stores the last rendered data-row count so skeleton rows can match
     * the currently displayed number of table rows while loading.
     */
    private _lastRenderedRowCount = signal<number>(0);

    /** Tracks when the loading state was last triggered. */
    private _loadingStartTime = 0;

    /** Minimum duration to show the skeleton (in milliseconds). */
    private readonly MIN_LOADING_TIME = 2000;

    /** Holds the column field of the last sort order */
    private lastSortField = signal<string | null>(null);

    /** Holds the direction of the last sort order */
    private lastSortOrder = signal<'asc' | 'desc'>('asc');

    /**
     * Skeleton row indices rendered during loading state.
     * Uses current displayed count (or last rendered count) to avoid fixed placeholders.
     */
    public skeletonRowIndices = computed(() => {
        const currentDataRowCount = this.data().length;
        const resolvedRowCount =
            currentDataRowCount > 0 ? currentDataRowCount : this._lastRenderedRowCount();
        const rowCount = Math.max(this.MIN_SKELETON_ROWS, resolvedRowCount);

        return Array.from({ length: rowCount }, (_, index) => index);
    });

    constructor() {
        effect(() => {
            const isLoading = this.loading();
            const isShowMore = this._showMoreLoading();
            const isColumnFiltering = this.isColumnFiltering();

            // Column sorting/filtering never engages the minimum-duration skeleton latch —
            // same treatment as show-more — so a fast sort/filter response can't leave
            // `showSkeleton` stuck true off a stale `loading` pulse after `isColumnFiltering`
            // has already gone back to false.
            if (isShowMore || isColumnFiltering) {
                this._manualLoading.set(false);
                return;
            }

            if (isLoading) {
                this._manualLoading.set(true);
                this._loadingStartTime = Date.now();
            } else {
                const elapsedTime = Date.now() - this._loadingStartTime;
                const remainingTime = Math.max(0, this.MIN_LOADING_TIME - elapsedTime);

                if (remainingTime > 0) {
                    setTimeout(() => {
                        this._manualLoading.set(false);
                    }, remainingTime);
                } else {
                    this._manualLoading.set(false);
                }
            }
        });

        effect(() => {
            const isColumnFiltering = this.isColumnFiltering();
            const isOverlay = this.loadingOverlay();

            if (!this._showMoreLoading()) {
                this._showMoreSawLoading = false;
                return;
            }

            if (isColumnFiltering || isOverlay) {
                this._showMoreSawLoading = true;
                return;
            }

            if (this._showMoreSawLoading) {
                this._showMoreLoading.set(false);
                this._showMoreSawLoading = false;
            }
        });

        effect(() => {
            const isLoading = this.minDurationLoading();
            const currentDataRowCount = this.data().length;

            if (!isLoading && currentDataRowCount > 0) {
                this._lastRenderedRowCount.set(currentDataRowCount);
            }
        });

        // Rebuild whenever the column set changes, rows arrive, or the table is swapped back
        // in after the skeleton. Deferred a microtask so the effect reads the signals but
        // writes only once Angular has finished rendering the table it needs to find.
        //
        // `data()` is read purely as a trigger: on a cold load the first pass finds no table
        // at all (the skeleton is showing), so the sync depends on being re-run once the real
        // table exists. Keying on the skeleton alone leaves a hole wherever rows land without
        // that transition — hydration, or a cached response resolving before it engages.
        effect(() => {
            this.columns();
            this.showSkeleton();
            this.data();
            this.hasIndex();
            this.fitToWidth();

            // Read so the effect re-runs when the settings panel hides or shows a column.
            // That state lives inside the pantry table and is never written back to the
            // `columns` input, so nothing else here would notice it changing.
            this.ntvTable()?.visibleColumns();

            // Same for the checkbox and index columns, which pantry tracks through their own
            // signals rather than through `visibleColumns()`.
            this.ntvTable()?.checkboxColumnVisible();
            this.ntvTable()?.indexColumnVisible();

            if (!this.isBrowser()) return;

            queueMicrotask(() => {
                this.syncColgroup();
                this.labelColumnSettingsTrigger();
            });
        });

        effect((onCleanup) => {
            if (!this.isBrowser() || !this.fillAvailableHeight()) return;

            onCleanup(this.observeAvailableHeight());
        });
    }

    /** Titles pantry's column settings gear and its native button for screen readers. */
    private labelColumnSettingsTrigger(): void {
        const gear = this.hostRef.nativeElement.querySelector<HTMLElement>(
            '.column-settings > ntv-button.column-settings-trigger:last-of-type',
        );
        if (!gear) return;

        this.renderer.setAttribute(gear, 'title', this.COLUMN_SETTINGS_LABEL);
        const button = gear.querySelector('button');
        if (button) this.renderer.setAttribute(button, 'aria-label', this.COLUMN_SETTINGS_LABEL);
    }

    /**
     * Writes a `<colgroup>` into the pantry table so the configured column widths survive.
     *
     * @remarks
     * Pantry binds `width`/`min-width`/`max-width` inline on each `<th>`, but every header
     * cell also carries `ntvExpandableColumn`, whose `ngOnChanges` calls
     * `cleanupExpandableColumn()` on the first change — including when the feature was never
     * enabled, which is always, since `expandableColumn` is fed by `_columnsShrunk()`. That
     * cleanup does `removeStyle(el, 'width' | 'min-width' | 'max-width')`, so Angular writes
     * the widths and the directive deletes them microseconds later. The `<th>` ends up with
     * an empty `style` attribute and the column falls back to sizing on content, which is why
     * columns visibly resize as sorting changes which rows are on screen.
     *
     * `<col>` elements sit outside the header cells, so the directive cannot reach them, and
     * column widths declared there are authoritative for the table. Rebuilt rather than
     * patched, since column visibility and ordering can both change.
     */
    private syncColgroup(): void {
        const wrapper = this.hostRef.nativeElement.querySelector<HTMLElement>('.table-wrapper');
        const table = wrapper?.querySelector<HTMLTableElement>(':scope > table.table');
        if (!wrapper || !table) return;

        this.observeWrapperWidth(wrapper);

        const previous = table.querySelector('colgroup[data-app-table-colgroup]');
        if (previous) this.renderer.removeChild(table, previous);

        // Pantry's own list of the leaf columns it is currently rendering, in render order.
        // Deriving from the `columns` input instead would go stale the moment the settings
        // panel hides a column — that state is internal to the table (and restored from
        // localStorage on load), so our input still describes every column. A `<colgroup>` is
        // positional, so one extra `<col>` shifts every width onto the wrong column.
        const leaves = this.ntvTable()?.visibleColumns() ?? this.visibleLeafColumns(this.columns());
        if (!leaves.length) return;

        // Pantry renders its own checkbox and index cells ahead of the data columns, both
        // sized by `supportColumnWidth` (see its CSS rule) — but only while they are showing,
        // so the `<colgroup>` must follow them, or it gets one `<col>` too many and every width
        // lands a column to the left. Read from pantry rather than from `hasCheckBox` /
        // `hasIndex()`, which only say whether a table offers them, not whether they render.
        const supportWidth = this.supportColumnWidthPx();
        const leadingWidths = [
            ...(this.isCheckboxColumnShown() ? [supportWidth] : []),
            ...(this.isIndexColumnShown() ? [supportWidth] : []),
        ];
        const trailingWidths = this.rowChevron() ? [this.CHEVRON_COLUMN_WIDTH] : [];

        const widths = leaves.map((col) => Number.parseFloat(this.getColProp(col, 'width')));

        // A column with an unreadable width cannot take part in the arithmetic, so the whole
        // table falls back to letting the stylesheet size it.
        if (widths.some((width) => !Number.isFinite(width))) {
            this._colgroupTotal = null;
            this.writeColgroup(
                table,
                leadingWidths,
                leaves.map((col) => this.getColProp(col, 'width')),
                trailingWidths,
            );
            this.renderer.removeStyle(table, 'width');
            this.renderer.removeStyle(table, 'min-width');
            return;
        }

        const total = [...leadingWidths, ...widths, ...trailingWidths].reduce(
            (sum, width) => sum + width,
            0,
        );
        const sharing = leaves.filter((col) => !this.holdsWidth(col)).length;

        // Leftover is measured against the scroll container, not the table: the table is what
        // this method sizes, so reading it back would feed the previous pass's answer in.
        // Floored so the columns can never sum past the container on a fractional share — a
        // couple of stray pixels are enough to raise a scrollbar over a table that fits.
        const available = wrapper.clientWidth;
        const fitted = this.fitWidths(leaves, widths, available - (total - this.sum(widths)));
        const fittedTotal = total - this.sum(widths) + this.sum(fitted);
        const share = sharing ? Math.floor(Math.max(0, available - fittedTotal) / sharing) : 0;

        this.writeColgroup(
            table,
            leadingWidths,
            leaves.map((col, index) => {
                const width = fitted[index]!;
                return `${this.holdsWidth(col) ? width : width + share}px`;
            }),
            trailingWidths,
        );

        // Fixed layout needs a *definite* width to divide up. The stylesheet falls back to
        // `max-content`, which measures the cells — so one long unbroken value inflates the
        // table and the surplus is handed back to the columns, reintroducing exactly the
        // content sensitivity the colgroup removes.
        this._colgroupTotal = total;
        this.renderer.setStyle(table, 'width', `${Math.max(available, fittedTotal)}px`);
        this.renderer.setStyle(table, 'min-width', `${fittedTotal}px`);

        // Widening the columns can be what pushes the rows past `tableHeight`, and the vertical
        // scrollbar that then appears takes its width out of the container — leaving the table
        // a scrollbar too wide and scrolling sideways over what looks like ample room. The
        // second pass divides the leftover that actually remains. Bounded to one retry: the
        // observer covers any later change.
        if (!this._remeasuringColgroup && wrapper.clientWidth !== available) {
            this._remeasuringColgroup = true;
            try {
                this.syncColgroup();
            } finally {
                this._remeasuringColgroup = false;
            }
        }
    }

    /**
     * Whether pantry is rendering its checkbox column right now — the input until the pantry
     * table exists.
     *
     * @returns True while the checkbox cells are on screen.
     */
    private isCheckboxColumnShown(): boolean {
        return this.ntvTable()?.checkboxColumnVisible() ?? this.hasCheckBox;
    }

    /**
     * Whether pantry is rendering its index column right now — the input until the pantry
     * table exists.
     *
     * @returns True while the index cells are on screen.
     */
    private isIndexColumnShown(): boolean {
        return this.ntvTable()?.indexColumnVisible() ?? this.hasIndex();
    }

    /**
     * Whether a column must render at exactly its configured width.
     *
     * @remarks
     * A column that cuts its text at a character count (`truncateLimit`) is sized to fit that
     * many characters, so widening it only strands the ellipsis with dead space beside it.
     * Image and action cells are fixed-size widgets that gain nothing from extra room.
     * Everything else shares the leftover.
     *
     * @param col - The column definition.
     * @returns True when the column keeps its configured width.
     */
    private holdsWidth(col: TableColumn): boolean {
        if ((this.getColProp(col, 'truncateLimit') ?? 0) > 0) return true;
        return this.HELD_COLUMN_TYPES.includes(this.getColumnType(col) ?? '');
    }

    /**
     * Shrinks the unpinned columns to fit the room left for them when {@link fitToWidth} is on.
     *
     * @description Takes slack above each `minWidth` first, so roomy columns give way first.
     * @param leaves - The rendered data columns, in order.
     * @param widths - Their configured pixel widths, in the same order.
     * @param room - Width available to the data columns, after the support columns.
     * @returns The widths to render, in the same order.
     */
    private fitWidths(leaves: TableColumn[], widths: number[], room: number): number[] {
        const deficit = this.sum(widths) - room;
        if (!this.fitToWidth() || deficit <= 0) return widths;

        const floors = widths.map((width, index) => {
            const col = leaves[index]!;
            if (this.holdsWidth(col)) return width;

            const declared = Number.parseFloat(this.getColProp(col, 'minWidth'));
            const floor = Number.isFinite(declared) ? declared : this.MIN_FIT_COLUMN_WIDTH;
            return Math.min(width, floor);
        });

        // Stage 1: shrink toward each floor in proportion to slack; nothing ellipsizes yet.
        // Rounding up keeps the columns from summing past the container.
        const slack = this.sum(widths) - this.sum(floors);
        if (deficit <= slack) {
            const ratio = deficit / slack;
            return widths.map(
                (width, index) => width - Math.ceil((width - floors[index]!) * ratio),
            );
        }

        // Stage 2: scale unheld floors by one ratio, down to MIN_FIT_COLUMN_WIDTH; text ellipsizes.
        const held = this.sum(widths.filter((_, index) => this.holdsWidth(leaves[index]!)));
        const flexible = this.sum(floors) - held;
        if (!flexible) return floors;

        const ratio = Math.max(0, room - held) / flexible;
        return floors.map((floor, index) =>
            this.holdsWidth(leaves[index]!)
                ? floor
                : Math.max(this.MIN_FIT_COLUMN_WIDTH, Math.floor(floor * ratio)),
        );
    }

    /**
     * Adds up a list of widths.
     *
     * @param widths - Pixel widths.
     * @returns Their sum.
     */
    private sum(widths: number[]): number {
        return widths.reduce((total, width) => total + width, 0);
    }

    /**
     * Builds and inserts the `<colgroup>`.
     *
     * @param table - The table element to write into.
     * @param leadingWidths - Pixel widths of pantry's checkbox/index columns.
     * @param widths - CSS length per leaf column, or nullish to leave one auto-sized.
     * @param trailingWidths - Pixel widths of pantry's chevron column.
     */
    private writeColgroup(
        table: HTMLTableElement,
        leadingWidths: number[],
        widths: (string | undefined)[],
        trailingWidths: number[],
    ): void {
        const colgroup = this.renderer.createElement('colgroup');
        this.renderer.setAttribute(colgroup, 'data-app-table-colgroup', '');

        for (const width of leadingWidths) this.appendCol(colgroup, `${width}px`);
        for (const width of widths) this.appendCol(colgroup, width);
        for (const width of trailingWidths) this.appendCol(colgroup, `${width}px`);

        this.renderer.insertBefore(table, colgroup, table.firstChild);
    }

    /**
     * Appends a single `<col>` to a colgroup.
     *
     * @param colgroup - The colgroup being built.
     * @param width - CSS length for the column, or nullish to leave it auto-sized.
     */
    private appendCol(colgroup: HTMLElement, width?: string | null): void {
        const col = this.renderer.createElement('col');
        if (width) this.renderer.setStyle(col, 'width', width);
        this.renderer.appendChild(colgroup, col);
    }

    /**
     * Records the columns the warning currently names as seen, whether it was closed by hand or
     * timed out on its own.
     */
    public dismissHiddenFilterWarning(): void {
        const seen = this.hiddenFilteredColumns().map((col) => col.field);
        this.acknowledgedHiddenFields.update((acknowledged) => {
            const next = new Set(acknowledged);
            for (const field of seen) next.add(field);
            return next;
        });
    }

    /** Clears the sort, column filters, hidden columns and checked rows back to the table's defaults. */
    public resetToDefault(): void {
        this.lastSortField.set(null);
        this.lastSortOrder.set('asc');
        const table = this.ntvTable();
        if (!table) return;
        table.clearFilters();
        table.resetColumns();
        this.clearSelection(table);
    }

    /**
     * @private
     * @description Unticks every checked row on the current page through the table's select-all toggle.
     * @param table - Pantry table holding the selection
     */
    private clearSelection(table: Table): void {
        if (!table.selectedRows().length) return;
        if (!table.selectAll()) table.toggleSelectAll();
        table.toggleSelectAll();
    }

    /**
     * Stable identity for a set of hidden filtered columns.
     *
     * @param columns - The columns the warning is describing.
     * @returns Their fields joined, used to tell one warning from the next.
     */
    private hiddenFilterKey(columns: { field: string }[]): string {
        return columns.map((col) => col.field).join(',');
    }

    /**
     * Flattens the column tree to leaves, prefixing each label with its group.
     *
     * @param cols - Column definitions, possibly containing groups.
     * @param parentHeader - Header of the enclosing group, when there is one.
     * @returns Leaf fields paired with a display label such as `Licenses - Online`.
     */
    private flattenWithLabels(
        cols: TableColumn[],
        parentHeader?: string,
    ): { field: string; label: string }[] {
        return cols.flatMap((col) => {
            const header: string = this.getColProp(col, 'header') ?? col.field;

            if (col.children?.length) return this.flattenWithLabels(col.children, header);

            return [
                { field: col.field, label: parentHeader ? `${parentHeader} - ${header}` : header },
            ];
        });
    }

    /**
     * Flattens the column tree to the leaves the table actually renders.
     *
     * @remarks
     * Grouped columns contribute their children, not themselves — the parent is only a
     * spanning header cell and occupies no column of its own.
     *
     * @param cols - Column definitions, possibly containing groups.
     * @returns Visible leaf columns in render order.
     */
    private visibleLeafColumns(cols: TableColumn[]): TableColumn[] {
        return cols.flatMap((col) => {
            if (this.getColProp(col, 'visible') === false) return [];
            return col.children?.length ? this.visibleLeafColumns(col.children) : [col];
        });
    }

    /**
     * Subscribe to event emitted by the table actions component since we can't really use
     * output in this case since the emitted output goes to the ntv-table instead of in the app-table component
     * where we render the app-actions-table component
     * And hanles event emitting directly
     */
    public ngOnInit(): void {
        this._tableActionsService.actionClick
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((event: { action: string; row: any }) => {
                this.onActionClick(event.action, event.row);
            });
    }

    /**
     * Measures the space the scrollable rows can take before running past the viewport.
     *
     * @remarks
     * Measured from `.table-wrapper` rather than from this component's host, because
     * `tableHeight` sizes only that wrapper: the title bar and legend above it, and the item
     * count and show-more control below it, sit outside the number pantry is given. Measuring
     * the host instead hands the wrapper the *whole* remaining height and the surrounding
     * chrome then pushes the last rows past the fold.
     *
     * The chrome below the wrapper is derived as the gap between the two bottom edges, which
     * survives the write: growing the wrapper moves both edges by the same amount.
     */
    private measureAvailableHeight(): void {
        const host = this.hostRef.nativeElement;
        const wrapper = host.querySelector<HTMLElement>('.table-wrapper');

        // No wrapper while the skeleton stands in for the table. Falling back to the host's own
        // top overshoots by the chrome, which the re-measure on swap-in then corrects.
        const rect = (wrapper ?? host).getBoundingClientRect();
        const below = wrapper ? Math.max(0, host.getBoundingClientRect().bottom - rect.bottom) : 0;

        const next = Math.round(
            Math.max(
                this.MIN_FILL_HEIGHT,
                window.innerHeight -
                    rect.top -
                    below -
                    this.spaceBelow(host) -
                    this.availableHeightGap(),
            ),
        );

        // The height written here changes the layout the next measurement reads, so an
        // unconditional write would let sub-pixel drift feed itself.
        const current = Number.parseFloat(this.filledHeight());
        if (Number.isFinite(current) && Math.abs(current - next) < 1) return;

        this.filledHeight.set(`${next}px`);
    }

    /**
     * Sums everything standing between an element's bottom edge and the bottom of the viewport.
     *
     * @remarks
     * Walks the ancestor chain collecting each element's own bottom margin, its parent's bottom
     * padding and border, and the full height of any sibling rendered after it — a pagination
     * footer sitting below the table, say — plus the flex or grid gap each of those siblings
     * costs. Without it the table is sized as though it ran to the viewport edge, and whatever
     * follows it is pushed out of sight by exactly that much.
     *
     * Out-of-flow siblings are skipped: a loading overlay has a height but takes no space.
     *
     * @param from - Element to measure downwards from.
     * @returns Total space below, in pixels.
     */
    private spaceBelow(from: HTMLElement): number {
        let total = 0;

        for (
            let element: HTMLElement | null = from;
            element && element !== document.documentElement;
            element = element.parentElement
        ) {
            const parent = element.parentElement;
            if (!parent) break;

            const style = getComputedStyle(element);
            const parentStyle = getComputedStyle(parent);

            total +=
                (Number.parseFloat(style.marginBottom) || 0) +
                (Number.parseFloat(parentStyle.paddingBottom) || 0) +
                (Number.parseFloat(parentStyle.borderBottomWidth) || 0);

            const gap = Number.parseFloat(parentStyle.rowGap) || 0;
            for (
                let sibling = element.nextElementSibling;
                sibling;
                sibling = sibling.nextElementSibling
            ) {
                const siblingStyle = getComputedStyle(sibling);
                if (siblingStyle.position === 'absolute' || siblingStyle.position === 'fixed') {
                    continue;
                }

                const height = sibling.getBoundingClientRect().height;
                if (!height) continue;

                total +=
                    height +
                    gap +
                    (Number.parseFloat(siblingStyle.marginTop) || 0) +
                    (Number.parseFloat(siblingStyle.marginBottom) || 0);
            }
        }

        return total;
    }

    /**
     * Starts watching for anything that moves the table's top edge or changes the viewport.
     *
     * @remarks
     * Every ancestor is observed, not just the host: a `ResizeObserver` reports size changes
     * rather than position ones, and the table's top moves because something *above* it grew
     * — stats cards arriving, an analytics panel expanding, a filter-chip row appearing.
     * Measurements are coalesced into an animation frame so a burst of mutations costs one
     * layout read.
     *
     * @returns Teardown for the observer and listener.
     */
    private observeAvailableHeight(): () => void {
        let frame = 0;
        const schedule = (): void => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => this.measureAvailableHeight());
        };

        const observer = new ResizeObserver(schedule);
        for (
            let element: HTMLElement | null = this.hostRef.nativeElement;
            element;
            element = element.parentElement
        ) {
            observer.observe(element);
        }

        window.addEventListener('resize', schedule);
        schedule();

        return () => {
            cancelAnimationFrame(frame);
            observer.disconnect();
            window.removeEventListener('resize', schedule);
        };
    }

    /**
     * Writes the colgroup for a table that was already rendered by the time the effects ran.
     */
    public ngAfterViewInit(): void {
        if (this.isBrowser()) this.syncColgroup();
    }

    /**
     * Releases the scroll container observer when the table goes away.
     *
     * @remarks
     * The observer is attached lazily from {@link syncColgroup} rather than a lifecycle hook, so
     * nothing else is holding a handle on it to tear it down. Its callback closes over this
     * component and re-enters {@link syncColgroup}, so a destroyed table left observed keeps
     * re-measuring a wrapper that is no longer on screen.
     */
    public ngOnDestroy(): void {
        this._resizeObserver?.disconnect();
    }

    /**
     * Redivides the leftover width whenever the scroll container resizes.
     *
     * @remarks
     * The share each column receives is a function of the container width, so a viewport
     * change, a collapsing sidebar or a newly shown column all invalidate it. Work is skipped
     * while the container stays narrower than the configured total, where there is no leftover
     * to divide and the answer cannot move — which also stops the observer chasing the
     * scrollbar it causes to appear at that boundary.
     *
     * Attached from {@link syncColgroup} rather than a lifecycle hook: the table only exists
     * once the skeleton gives way, so a hook that runs earlier finds nothing to observe and
     * the container's width is never watched at all.
     *
     * @param wrapper - The table's scroll container.
     */
    private observeWrapperWidth(wrapper: HTMLElement): void {
        if (this._resizeObserver || typeof ResizeObserver === 'undefined') return;

        let lastWidth = wrapper.clientWidth;
        this._resizeObserver = new ResizeObserver(() => {
            const width = wrapper.clientWidth;
            if (width === lastWidth) return;

            const total = this._colgroupTotal;
            const stayedOverflowing = total !== null && lastWidth <= total && width <= total;
            lastWidth = width;

            if (stayedOverflowing && !this.fitToWidth()) return;

            this.syncColgroup();
        });
        this._resizeObserver.observe(wrapper);
    }

    /**
     * Handles row selection changes from the internal ntv-table.
     * @param selectedRows - The array of currently selected rows
     */
    public onSelectionChange<T>(selectedRows: T[]): void {
        this.selectionChange.emit(selectedRows);
    }

    /**
     * Handles show-more requests and enables lightweight overlay mode.
     */
    public onShowMoreRequest(): void {
        this._showMoreLoading.set(true);
        this.showMoreRequested.emit();
    }

    /**
     * Forwards pantry table state, optionally overriding the direction a new column opens on.
     *
     * @remarks
     * When the sorted field changed and the emitted direction doesn't match the one
     * {@link resolveNewColumnOrder} asks for, the emission is swallowed and `onSort` is called
     * a second time for the same field. That takes pantry's toggle branch and flips it to the
     * intended direction, so only the corrected state reaches the parent — one request, and
     * pantry's own sort signals stay accurate so the header icon still reads correctly.
     *
     * `onSort` is present at runtime but absent from the published typings, hence the cast
     * and the callable check; if it ever disappears the event is forwarded unchanged.
     *
     * @param event - The state payload emitted by the pantry table.
     */
    public onTableStateChange(event: any): void {
        const sortField: string | null = event?.sortField ?? null;
        const sortOrder: 'asc' | 'desc' = event?.sortOrder ?? 'asc';

        // TODO: temporary sort tracing — remove once the header sorts are confirmed working.
        Logger.log('TableComponent', 'pantry emitted state:', {
            sortField,
            sortOrder,
            lastSortField: this.lastSortField(),
            isReapplying: this.isReapplyingSortOrder,
        });

        if (!sortField) {
            Logger.log('TableComponent', 'forwarding (no sort column picked)');
            this.tableStateChange.emit(event);
            return;
        }

        if (this.isReapplyingSortOrder) {
            this.isReapplyingSortOrder = false;
        } else {
            const intended =
                sortField === this.lastSortField() ? null : this.resolveNewColumnOrder();

            if (intended && sortOrder !== intended) {
                const table = this.ntvTable() as unknown as { onSort?: (field: string) => void };

                if (typeof table?.onSort === 'function') {
                    Logger.log(
                        'TableComponent',
                        `swallowed; re-sorting "${sortField}" as ${intended}`,
                    );
                    this.isReapplyingSortOrder = true;
                    queueMicrotask(() => table.onSort!(sortField));
                    return;
                }

                Logger.warn(
                    'TableComponent',
                    'pantry table unavailable, forwarding uncorrected sort:',
                    { sortField, sortOrder, intended },
                );
            }
        }

        Logger.log('TableComponent', 'forwarding sort:', { sortField, sortOrder });
        this.lastSortField.set(sortField);
        this.lastSortOrder.set(sortOrder);
        this.tableStateChange.emit(event);
    }

    /**
     * Handles the header's refresh/reset button, then forwards it.
     *
     * @remarks
     * The pantry has already cleared the column filters and the sort. This also returns the
     * columns to their default visibility, unticks the selected rows, and forgets the sort the
     * table was carrying across column changes, so the table is back to how it is on a fresh load
     * and no page has to wire that up itself.
     *
     * @param event - The cleared state emitted by the pantry table.
     */
    public onResetClick(event: TableStateEvent): void {
        // A refresh is already running (the button is switched off, but not for the keyboard).
        if (this.resolvedLoadingOverlay() || this.minDurationLoading()) return;

        this.lastSortField.set(null);
        this.lastSortOrder.set('asc');

        const table = this.ntvTable();
        if (table) {
            table.resetColumns();
            this.clearSelection(table);
        }

        this.resetClick.emit(event);
    }

    /**
     * Direction a newly picked sort column should land on, or `null` to accept pantry's.
     *
     * @returns The forced direction, the carried-over one, or `null` when neither applies.
     */
    private resolveNewColumnOrder(): 'asc' | 'desc' | null {
        return this.newColumnSortOrder() ?? (this.stickySortOrder() ? this.lastSortOrder() : null);
    }

    /**
     * Handles action button click.
     * @param action - The action name/icon
     * @param row - The row data
     */
    public onActionClick(
        action: { name: string; icon: string; color: string; size: number } | string,
        row: any,
    ): void {
        const actionName = typeof action === 'string' ? action : action.name;
        this.actionClick.emit({ action: actionName, row });
    }

    /** Whether a row action is disabled for this row.
     * @param action - The row action
     * @param row - The row data
     * @returns True when the action's `disabledWhenEmpty` field is empty on the row
     */
    public isActionDisabled(action: TableAction, row: object): boolean {
        return isTableActionDisabled(action, row);
    }

    /** The tooltip for a row action on this row.
     * @param action - The row action
     * @param row - The row data
     * @returns Why the action is disabled, or its name when it is enabled
     */
    public getActionTooltip(action: TableAction, row: object): string {
        const tooltip = getTableActionTooltip(action, row);
        return tooltip.charAt(0).toUpperCase() + tooltip.slice(1);
    }

    /**
     * Handles clickable cell click.
     * @param field - The column field name
     * @param value - The cell value
     * @param row - The row data
     */
    public onCellClick(field: string, value: any, row: any): void {
        this.cellClick.emit({ field, value, row });
    }

    /**
     * Gets a custom template for a specific column field if it exists.
     * @param field The field name of the column.
     * @returns The TemplateRef if found, otherwise undefined.
     */
    public getCustomTemplate(field: string): TemplateRef<any> | undefined {
        const ownTemplate = this._cellTemplates?.find((item) => item.columnName() === field);
        return (
            ownTemplate?.template ??
            this.cellTemplateRefs().find((item) => item.columnName() === field)?.template
        );
    }

    /**
     * Checks if a value is an array.
     * @param val The value to check.
     * @returns True if the value is an array, false otherwise.
     */
    public isArray(val: any): boolean {
        return Array.isArray(val);
    }

    /**
     * Checks if a value is an object (and not null and not an array).
     * @param val The value to check.
     * @returns True if the value is a plain object, false otherwise.
     */
    public isObject(val: any): boolean {
        return val !== null && typeof val === 'object' && !Array.isArray(val);
    }

    /**
     * Maximum number of action icons rendered inline in a table actions column before the
     * remaining actions collapse into the `app-table-actions` overflow ("more") popover.
     *
     * @remarks
     * Defaults to `3`, preserving the table's original behaviour (an actions column with 3 or
     * fewer entries rendered every icon inline; a 4th collapsed the trailing entries into the
     * overflow menu). Lower it to force actions behind the overflow menu even when the column
     * has 3 or fewer entries — e.g. the playlists table's Actions column, which always shows a
     * single Delete icon plus a 3-dot menu holding Edit / Clone / Push Updates.
     */
    public maxVisibleActions = input<number>(3);

    /**
     * Resolves how many icons to show inline in a table actions column; anything past
     * {@link maxVisibleActions} renders inside the `app-table-actions` overflow popover instead
     * (see the template's `actions` column case).
     */
    public resolveTableActionsCount(actions: TableAction[]): TableAction[] {
        const maxVisible = this.maxVisibleActions();
        return actions.length > maxVisible ? actions.slice(0, maxVisible) : actions;
    }

    /**
     * Determines whether a column should be exempt from first-letter capitalization.
     * Columns whose field or header contains "alias" (case-insensitive) keep their
     * original casing.
     *
     * @param col - The column definition.
     * @returns True when the column is an alias column.
     */
    public isAliasColumn(col: TableColumn): boolean {
        const field = (col.field ?? '').toLowerCase();
        const header = (this.getColProp(col, 'header') ?? '').toString().toLowerCase();
        return field.includes('alias') || header.includes('alias');
    }

    /**
     * Determines whether a column's cell text should skip the table's default
     * sentence-case display (first letter capitalized, rest lowercased).
     *
     * @remarks
     * True for alias columns (see {@link isAliasColumn}) and for any column that opts out
     * explicitly via `noCapitalize` — e.g. License Key or MAC Address, whose values are
     * identifiers that must render exactly as stored rather than being sentence-cased.
     *
     * @param col - The column definition.
     * @returns True when the column's casing should be left alone.
     */
    public isNoCapitalizeColumn(col: TableColumn): boolean {
        return this.isAliasColumn(col) || !!this.getColProp(col, 'noCapitalize');
    }

    /**
     * Determines whether a column's cell text should render in per-word title case instead of
     * the table's default sentence case.
     *
     * @param col - The column definition.
     * @returns True when the column opts in via `titleCase`.
     */
    public isTitleCaseColumn(col: TableColumn): boolean {
        return !!this.getColProp(col, 'titleCase');
    }

    /**
     * Safely gets the type of a column.
     * @param col The column to check.
     * @returns The type of the column if it exists.
     */
    public getColumnType(col: TableColumn): string | undefined {
        return (col as any).type;
    }

    /**
     * Caps how wide a body cell's content is allowed to get.
     *
     * @remarks
     * Under auto table layout a column resolves to the widest of its cells' *max-content*
     * sizes, and the column config only reaches the `<th>` — so long values in the body
     * decide the width and the column visibly resizes as sorting changes which rows show.
     * A max-width on the content wrapper clamps that contribution (the intrinsic
     * contribution of a box is clamped by its own max-width), which pins the column without
     * needing fixed table layout — that would break the grouped headers, whose leaf columns
     * live in a second header row that fixed layout never reads.
     *
     * The cell's horizontal padding is subtracted so the rendered column matches the
     * configured `width` rather than overshooting it by one gutter. A column that shares the
     * leftover width renders wider than its setting, so clamping it there would strand the
     * ellipsis mid-cell — those are left unclamped and `td > .truncate` ellipsises them on the
     * cell edge instead.
     *
     * @param col - The column definition.
     * @returns A CSS length, or `null` for columns that declare no width.
     */
    public getCellContentMaxWidth(col: TableColumn): string | null {
        const width = this.getColProp(col, 'width');
        if (!width || !this.holdsWidth(col)) return null;
        return `calc(${width} - 2 * var(--padding-x))`;
    }

    /**
     * Safely gets a property of a column.
     * @param col The column to check.
     * @param prop The property name to get.
     * @returns The value of the property if it exists.
     */
    public getColProp(col: TableColumn, prop: string): any {
        return (col as any)[prop];
    }

    /**
     * Resolves a cell's value from a row, following dot-separated paths.
     *
     * @remarks
     * Grouped columns address nested API shapes directly (`licenses.total`) rather than
     * requiring the feature to flatten them into synthetic keys first. Plain field names
     * still resolve in a single step, so existing columns are unaffected.
     *
     * @param rowData - The current row's data object.
     * @param col - The column definition supplying the field path.
     * @returns The resolved value, or `undefined` if any segment is nullish.
     */
    public getCellValue(rowData: any, col: TableColumn): any {
        const field = col.field;
        if (!field.includes('.')) return rowData?.[field];
        return field.split('.').reduce((acc: any, key: string) => acc?.[key], rowData);
    }

    /**
     * Resolves the pill text colour for a `badge` cell.
     *
     * @remarks
     * The `colorMap` lookup is case-insensitive because status labels reach the table
     * straight from the API, which is inconsistent about casing. Absent a `bgColorMap`
     * entry (see {@link getBadgeBackground}), this colour also drives the pill background
     * at 10% alpha.
     *
     * @param rowData - The current row's data object.
     * @param col - The column definition supplying `colorMap` / `color`.
     * @returns The resolved colour, falling back to slate for unmapped values.
     */
    public getBadgeColor(rowData: any, col: TableColumn): string {
        const value = this.getTooltipText(rowData, col).trim().toLowerCase();
        const colorMap: Record<string, string> | undefined = this.getColProp(col, 'colorMap');
        const matched = Object.keys(colorMap ?? {}).find((key) => key.toLowerCase() === value);

        if (matched) return colorMap![matched];

        return this.getColProp(col, 'color') ?? this.DEFAULT_BADGE_COLOR;
    }

    /**
     * Resolves the pill background colour for a `badge` cell.
     *
     * @remarks
     * Looks up `bgColorMap` the same case-insensitive way as {@link getBadgeColor}'s
     * `colorMap`. Falls back to a 10%-alpha tint of the resolved text colour when the
     * column sets no `bgColorMap` — the table's original badge styling.
     *
     * @param rowData - The current row's data object.
     * @param col - The column definition supplying `bgColorMap`.
     * @returns The resolved background colour.
     */
    public getBadgeBackground(rowData: any, col: TableColumn): string {
        const value = this.getTooltipText(rowData, col).trim().toLowerCase();
        const bgColorMap: Record<string, string> | undefined = this.getColProp(col, 'bgColorMap');
        const matched = Object.keys(bgColorMap ?? {}).find((key) => key.toLowerCase() === value);

        if (matched) return bgColorMap![matched];

        return this.getBadgeColor(rowData, col) + '1A';
    }

    /**
     * Resolves the leading rail colour for a row.
     *
     * @remarks
     * The pantry table only paints the rail on rows it renders itself; the custom body
     * template bypasses that, so the `--row-accent` custom property is set here instead.
     *
     * @param rowData - The current row's data object.
     * @returns The mapped colour, or `null` when the row has no accent.
     */
    public getRowAccentColor(rowData: any): string | null {
        const field = this.rowAccentField();
        if (!field) return null;

        const key = rowData?.[field];
        return typeof key === 'string' ? (this.rowAccentColors()[key] ?? null) : null;
    }

    /**
     * Whether a row's detail row is open.
     *
     * @param rowData - The current row's data object.
     * @returns True when the row's id matches {@link expandedRowId}.
     */
    public isRowExpanded(rowData: any): boolean {
        const expanded = this.expandedRowId();
        return expanded !== null && rowData?.[this.rowIdField()] === expanded;
    }

    /**
     * Emits the clicked row's id through {@link rowToggle}.
     *
     * @param rowData - The row whose chevron was clicked.
     */
    public onRowChevronClick(rowData: Record<string, unknown>): void {
        this.rowToggle.emit(rowData?.[this.rowIdField()]);
    }

    /**
     * Returns true only when the cell value will be rendered with an ellipsis,
     * i.e. `truncateLimit` is set on the column and the resolved text exceeds it.
     *
     * @param rowData - The current row's data object.
     * @param col - The column definition.
     */
    public isTextTruncated(rowData: any, col: TableColumn): boolean {
        const limit: number = this.getColProp(col, 'truncateLimit') ?? 0;
        if (!limit) return false;
        return this.getTooltipText(rowData, col).length > limit;
    }

    /**
     * Returns the tooltip display text for a cell, handling arrays, objects, and primitives.
     *
     * Object resolution order: `label → value → name → JSON fallback`
     *
     * @param rowData - The current row's data object.
     * @param col - The column definition containing the `field` to look up.
     * @returns A human-readable string, or `''` if the value is nullish.
     */
    public getTooltipText(rowData: any, col: TableColumn): string {
        const val = this.getCellValue(rowData, col);
        if (this.isArray(val)) {
            return val
                .map((item: any) => {
                    if (this.isObject(item)) {
                        return item.label || item.value || item.name || JSON.stringify(item);
                    }
                    return item;
                })
                .join(', ');
        }
        if (this.isObject(val)) {
            return val.label || val.name || val.id || JSON.stringify(val);
        }
        return val?.toString() || '';
    }

    /**
     * Whether a cell value is worth rendering.
     *
     * @param val The value to check.
     * @returns False for nullish, empty-string and empty-array values.
     */
    public hasValue(val: any): boolean {
        if (val === null || val === undefined || val === '') return false;
        if (Array.isArray(val) && val.length === 0) return false;
        return true;
    }

    /**
     * Truncates the provided text to a specified limit.
     *
     * @param text The text to truncate.
     * @param limit The maximum number of characters. `0` leaves the text intact.
     * @returns The truncated text with an ellipsis if it exceeds the limit, or `'--'` when the
     * value is empty.
     */
    public truncateText(text: any, limit: number = 0): string {
        if (text === null || text === undefined || text === '') return '--';
        const str = text.toString();
        if (limit === 0) return str;
        return str.length > limit ? str.slice(0, limit) + '...' : str;
    }
}
