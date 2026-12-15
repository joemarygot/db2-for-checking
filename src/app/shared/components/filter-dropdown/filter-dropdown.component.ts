/** Angular imports */
import { ScrollDispatcher } from '@angular/cdk/scrolling';
import { NgClass, NgTemplateOutlet } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    effect,
    ElementRef,
    inject,
    input,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, Subject } from 'rxjs';

/** Component imports */
import { Button, Checkbox, Popover, PopoverPlacement } from '@ntv360/component-pantry';

/** Local imports */
import { TooltipDirective } from '@shared/directives/tooltip/tooltip.directive';
import { Debounce } from '@shared/interfaces/global.enum';

/** Shared empty row list, so a group without children hands the template a stable reference. */
const NO_ROWS: FilterOption[] = [];

export interface FilterOption {
    label: string;
    value?: string;
    icon?: string;
    checked?: boolean;
    expanded?: boolean;
    indeterminate?: boolean;
    id?: string;
    isRadio?: boolean;
    /**
     * Marks the option a radio group rests on, e.g. "All". It is shown as selected but is not an
     * active filter: it adds nothing to the trigger's badge and never gets a chip. Clearing the
     * filters puts the group back on it.
     */
    isDefault?: boolean;
    /**
     * Gives the group a search field above its rows. Typing narrows the rows by label, after a
     * short debounce, and the rows scroll inside {@link FilterDropdownComponent.searchListHeight}.
     */
    searchable?: boolean;
    /**
     * Marks the group's rows as still loading. The group shows {@link loadingLabel} in place of
     * its rows and hides its search field until the rows arrive.
     */
    loading?: boolean;
    /**
     * Shows a spinner in the group header in place of its expand toggle. Set it only while the
     * group first loads, so later refetches keep the toggle and only the rows show {@link loading}.
     */
    initializing?: boolean;
    /** Text shown while {@link loading} is set. Defaults to `Loading...`. */
    loadingLabel?: string;
    children?: FilterOption[];
}

@Component({
    selector: 'app-filter-dropdown',
    imports: [Button, Popover, Checkbox, NgClass, NgTemplateOutlet, TooltipDirective],
    templateUrl: './filter-dropdown.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './filter-dropdown.component.scss',
})
export class FilterDropdownComponent {
    /**
     * View Child for the popover
     */
    protected filterByPopover = viewChild<Popover>('filterByPopover');

    /**
     * Scroll Dispatcher for scroll event
     */
    private scrollDispatcher = inject(ScrollDispatcher);

    /** Guards the one-time wrap of the popover's own `calculatePosition`. */
    private isPositionPinned = false;

    constructor() {
        this.groupSearchInput$
            .pipe(debounceTime(this.groupSearchDebounceMs), takeUntilDestroyed())
            .subscribe(({ group, key, term }) => {
                this.groupSearchTerms.update((terms) => ({ ...terms, [key]: term }));
                this.groupSearchChange.emit({ group, term });
            });

        effect(() => {
            const popover = this.filterByPopover();
            if (popover) this.pinPopoverPlacement(popover);
        });

        this.scrollDispatcher
            .scrolled()
            .pipe(takeUntilDestroyed())
            .subscribe(() => {
                const popover = this.filterByPopover();
                if (popover?.isVisible()) {
                    (popover as any).calculatePosition();
                }
            });
    }

    /**
     * Keeps the panel below its trigger instead of letting it flip above.
     *
     * @remarks
     * The pantry popover flips to the opposite side whenever the panel is taller than the space
     * left under the trigger, so scrolling the page far enough swings the whole filter tree over
     * the button. The panel already scrolls internally at {@link maxHeight}, so the flip buys
     * nothing and only moves the rows out from under the cursor. Its `calculatePosition` is wrapped
     * once — rather than handled on `shown` — because the popover calls it from its own open,
     * scroll and resize paths, and every one of them has to land on the same side.
     *
     * Only `bottom-*` placements are re-pinned; a consumer that asks for `top` or a side placement
     * keeps the pantry's own behaviour.
     *
     * @param popover - The wrapped pantry popover instance.
     * @returns {void}
     */
    private pinPopoverPlacement(popover: Popover): void {
        if (this.isPositionPinned) return;
        this.isPositionPinned = true;

        const internals = popover as unknown as {
            calculatePosition: () => void;
            triggerElement: () => HTMLElement | null;
            popoverContent: () => ElementRef<HTMLElement> | undefined;
        };
        const calculatePosition = internals.calculatePosition.bind(popover);

        internals.calculatePosition = (): void => {
            calculatePosition();

            const placement = this.popoverPlacement();
            if (!placement.startsWith('bottom') || popover.activePlacement() === placement) return;

            const trigger = internals.triggerElement();
            const content = internals.popoverContent()?.nativeElement;
            if (!trigger || !content) return;

            popover.activePlacement.set(placement);

            const rect = trigger.getBoundingClientRect();
            const left =
                placement === 'bottom-end'
                    ? rect.right - content.offsetWidth
                    : placement === 'bottom'
                      ? rect.left + (rect.width - content.offsetWidth) / 2
                      : rect.left;

            popover.positionStyles.set({
                position: 'fixed',
                top: `${rect.bottom + popover.mergedOffset()}px`,
                left: `${left}px`,
                zIndex: popover.mergedZIndex().toString(),
            });
        };
    }

    /**
     * Type of filter dropdown
     */
    public type = input<'default' | 'grouped' | 'tree'>('default');

    /**
     * Size of each option row's padding (`.popover__item`, shared by default/grouped/tree rows
     * and group headers alike).
     *
     * @remarks
     * Defaults to `sm`, this component's existing tight padding. `md` is a modest bump for a
     * dropdown that wants more breathing room between rows — pass it per-instance rather than
     * changing the shared default, since every other consumer of this component keeps `sm`.
     */
    public itemHeight = input<'sm' | 'md'>('sm');

    /**
     * CSS value for {@link itemHeight}, bound as an inline custom property on `<ntv-popover>`
     * (see the template) rather than read from a `:host()` class in the stylesheet.
     *
     * @remarks
     * Pantry's `Popover` reparents its content to `document.body` on `show()` (to escape
     * containing blocks like modals — see `Popover.show()` in `@ntv360/component-pantry`), which
     * detaches the popover's DOM subtree from this component's host element. A custom property
     * set on `:host` only cascades to elements still nested under it in the DOM, so once the
     * popover has been shown once it stops inheriting anything from `:host` for the rest of its
     * life. Setting the property directly on `<ntv-popover>` instead means it travels with the
     * element wherever `show()` reparents it, since the property lives on an actual ancestor of
     * every `.popover__item` rather than on a node that gets left behind.
     */
    protected itemPadding = computed(() => (this.itemHeight() === 'md' ? '0.625rem' : '0.35rem'));

    /**
     * Whether to use the `label` or `value` as the emitted value
     * Default is `true` (label)
     */
    public useLabelAsValue = input<boolean>(true);

    /**
     * Whether to show the "Filter by" label on the trigger button. Defaults to true.
     */
    public showLabel = input<boolean>(true);

    /**
     * Text shown on the trigger button when {@link showLabel} is set.
     *
     * @remarks
     * Defaults to `Filter by` so existing consumers are unaffected. Override where the
     * dropdown carries more than filters — the channels grid pairs one `Filter by` panel
     * with a `Sort by` panel.
     */
    public label = input<string>('Filter by');

    /**
     * Sprite symbol id for the trigger button icon.
     *
     * @remarks
     * Defaults to the `filter` funnel. Override to match the dropdown's contents.
     */
    public icon = input<string>('filter');

    /** Disables the trigger button, e.g. while a parent page is in a mode that locks filtering */
    public disabled = input<boolean>(false);

    /**
     * Fixed height of the trigger button, e.g. `40px`, to line it up with neighbouring toolbar
     * buttons. Empty keeps the button's own `xl` height.
     */
    public buttonHeight = input<string>('');

    /**
     * Dropdown options input
     */
    public dropdownOptions = input<FilterOption[]>();

    /**
     * Max height (in px) of the popover before it becomes scrollable
     */
    public maxHeight = input<number>(400);

    /** Controls the size of the popover width. Used to constraint the maximum width it can get*/
    public panelWidth = input<number | null>(null);

    /** Fixed height (in px) of a searchable group's list */
    public searchListHeight = input<number>(200);

    /**
     * Min width (in px) of the popover panel. Unset lets it size to its contents.
     *
     * @remarks
     * An input rather than something a consumer styles, for the same reason as
     * {@link panelClass}: the panel is not reachable from the consumer's stylesheet.
     */
    public minWidth = input<number | null>(null);

    /**
     * Extra class applied to the popover panel.
     *
     * @remarks
     * The pantry popover renders its panel at the body level, outside this component's host,
     * so a consumer's `::ng-deep` cannot reach it by descending from `app-filter-dropdown` —
     * the rule compiles with a host prefix that no longer matches anything. Opt into a panel
     * variant by name here and let this component's own (unencapsulated) stylesheet carry it.
     */
    public panelClass = input<string>('');

    /**
     * Grouped options input
     */
    public groupedOptions = input<FilterOption[]>();

    /**
     * Whether a node that has children gets its own checkbox beside the expand toggle.
     *
     * @remarks
     * Off by default, leaving a parent as a plain label — the licenses filter reads that way.
     * Turn it on where a parent is selectable in its own right. Cascading the selection down to
     * descendants stays with the consumer, which owns the tree; this input only decides what the
     * row renders. Top-level group headers are unaffected and never take a checkbox.
     */
    public checkableParents = input<boolean>(false);

    /**
     * Popover placement. Defaults to `bottom-start`
     */
    public popoverPlacement = input<PopoverPlacement>('bottom-start');

    /**
     * Whether a selection inside an `isRadio` group counts toward the trigger's badge.
     *
     * @remarks
     * On by default, because a radio group that starts empty only becomes checked once the
     * user picks something — a real filter, as in the licenses and dealers trees.
     *
     * Turn it off where a radio group has a non-empty default and therefore always has one
     * leaf checked: it would otherwise add a constant to the badge and read as an active
     * filter before the user has touched anything. The channels grid does this for its
     * sort-direction groups, which default to newest-first.
     */
    public countRadioSelections = input<boolean>(true);

    /**
     * Emit when an option is selected
     */
    public optionSelected = output<string | any>();

    /**
     * Emit when grouped options change
     */
    public groupedOptionsChanged = output<FilterOption[]>();

    /** Emit when a searchable group's search term settles, after the debounce.*/
    public groupSearchChange = output<{ group: FilterOption; term: string }>();

    /**
     * Emit when a tree node's checked state is toggled (tree mode)
     */
    public treeCheckedChange = output<{ node: FilterOption; checked: boolean }>();

    /**
     * Emit when a tree node's expand state is toggled (tree mode)
     */
    public treeExpandedChange = output<FilterOption>();

    /**
     * Emit when all filters are cleared
     */
    public clearAll = output<void>();

    /**
     * Ticks on every in-place option mutation so `selectedCount` recomputes.
     * Why: toggle handlers mutate `option.checked` in place, which does not
     * change the input signal reference.
     */
    private mutationTick = signal(0);

    /** Search term of every searchable group, keyed by {@link groupSearchKey}. */
    private groupSearchTerms = signal<Record<string, string>>({});

    /** Keystrokes of the group search fields, debounced before they reach {@link groupSearchTerms}. */
    private groupSearchInput$ = new Subject<{ group: FilterOption; key: string; term: string }>();

    /** Milliseconds a group search waits after the last keystroke before it filters. */
    private readonly groupSearchDebounceMs = Debounce.MS_250;

    /**
     * Rows of every searchable group that match its search term, keyed by {@link groupSearchKey}.
     *
     * @remarks
     * Computed rather than built in the template so each group hands the template the same array
     * until its term or options change, which keeps the template's bindings stable.
     */
    protected searchedGroupChildren = computed<Record<string, FilterOption[]>>(() => {
        const terms = this.groupSearchTerms();
        const rows: Record<string, FilterOption[]> = {};

        for (const group of this.groupedOptions() ?? []) {
            if (!group.searchable) continue;

            const key = this.groupSearchKey(group);
            const term = (terms[key] ?? '').trim().toLowerCase();
            const children = group.children ?? [];
            rows[key] = term
                ? children.filter((child) => this.matchesSearch(child, term))
                : children;
        }

        return rows;
    });

    /** Maximum width the popover can grow at most */
    protected popoverMaxWidth = computed<string>(() => {
        const width = this.panelWidth();
        return width ? `${width + 24}px` : '320px';
    });

    /** Minimum width the popover can shrink to at most */
    protected popoverMinWidth = computed<string>(() => {
        const width = this.panelWidth();
        return width ? `${width + 24}px` : '200px';
    });

    /**
     * Number of currently selected filters. Counts leaf selections so
     * auto-checked parents in tree/grouped mode don't double-count.
     *
     * @remarks Under {@link checkableParents} a parent carries its own checkbox and is ticked by
     * the user rather than cascaded into, so it counts as a selection in its own right. Without
     * the flag a parent is only ever checked as a side effect of its children and is skipped, as
     * before.
     */
    protected selectedCount = computed<number>(() => {
        this.mutationTick();
        const countRadios = this.countRadioSelections();
        const countParents = this.checkableParents();

        const countLeaves = (opts: FilterOption[] | undefined, parentIsRadio = false): number => {
            if (!opts) return 0;
            return opts.reduce((acc, opt) => {
                if (opt.children?.length) {
                    const own = countParents && opt.checked ? 1 : 0;
                    return acc + own + countLeaves(opt.children, !!opt.isRadio);
                }
                // `isRadio` lives on the parent, so a leaf's mode comes from its group.
                if (parentIsRadio && !countRadios) return acc;
                if (opt.isDefault) return acc;
                return acc + (opt.checked ? 1 : 0);
            }, 0);
        };

        if (this.type() === 'default') return countLeaves(this.dropdownOptions());
        return countLeaves(this.groupedOptions());
    });

    /**
     * Flat list of checked nodes for the chips strip.
     *
     * @remarks Under {@link checkableParents} a checked parent contributes its own chip before its
     * children are walked, so a group ticked in its own right is removable from the strip like any
     * leaf. Without the flag a parent has no checkbox and only its leaves can appear, as before.
     *
     * @remarks Top-level group headers never carry a checkbox in either mode, so they cannot be
     * checked and never reach the strip.
     */
    public activeFilterChips = computed<
        { label: string; groupLabel?: string; option: FilterOption }[]
    >(() => {
        this.mutationTick();
        const includeParents = this.checkableParents();

        type Chip = { label: string; groupLabel?: string; option: FilterOption };

        /**
         * `section` is the top-level group the row sits under; `trail` is every group between it
         * and the row. A nested row is named by its trail — "Assigned Offline" for a sub-range of
         * Offline — so the chip says where in the branch the selection was made. A row sitting
         * directly under a section has no trail and falls back to the section itself.
         */
        const collectLeaves = (
            opts: FilterOption[],
            section?: string,
            trail: string[] = [],
        ): Chip[] =>
            opts.flatMap((opt) => {
                const groupLabel = trail.length ? trail.join(' ') : section;

                if (opt.children?.length) {
                    const own =
                        includeParents && opt.checked
                            ? [{ label: opt.label, groupLabel, option: opt }]
                            : [];
                    const childSection = section ?? opt.label;
                    const childTrail = section ? [...trail, opt.label] : trail;
                    return [...own, ...collectLeaves(opt.children, childSection, childTrail)];
                }

                return opt.checked && !opt.isDefault
                    ? [{ label: opt.label, groupLabel, option: opt }]
                    : [];
            });

        if (this.type() === 'default') {
            return [];
        }
        return collectLeaves(this.groupedOptions() || []);
    });

    /**
     * On option click
     * Resolves the value to emit based on the `useLabelAsValue` input
     * Defaults to using the label instead of the value as the emitted value
     * @param {string} option The option that was clicked
     */
    protected onOptionClick(option: FilterOption): void {
        if (this.type() === 'default') {
            const options = this.dropdownOptions() || [];
            options.forEach((opt) => (opt.checked = false));
            option.checked = true;
            this.mutationTick.update((v) => v + 1);
        }
        if (this.useLabelAsValue()) this.optionSelected.emit(option.label);
        else this.optionSelected.emit(option.value);
    }

    /**
     * Clears the current selection for default type
     */
    protected onClearDefault(event: Event): void {
        event.stopPropagation();
        const options = this.dropdownOptions() || [];
        options.forEach((opt) => (opt.checked = false));
        this.mutationTick.update((v) => v + 1);
        this.optionSelected.emit('');
    }

    /**
     * Feeds a searchable group's search field text into the debounced filter.
     *
     * @param group - The searchable group the field belongs to.
     * @param event - The input event carrying the field's text.
     */
    protected onGroupSearch(group: FilterOption, event: Event): void {
        const term = (event.target as HTMLInputElement).value;
        this.groupSearchInput$.next({ group, key: this.groupSearchKey(group), term });
    }

    /**
     * Key a group's search term is stored under: its id, or its label when it has none.
     *
     * @param group - The group to key.
     * @returns The key of the group's search term.
     */
    protected groupSearchKey(group: FilterOption): string {
        return group.id ?? group.label;
    }

    /**
     * Rows a group renders beneath its header, narrowed by its search term when it is searchable.
     *
     * @param group - The group whose rows to read.
     * @returns The rows to render.
     */
    protected rowsOf(group: FilterOption): FilterOption[] {
        return group.searchable
            ? this.searchedGroupChildren()[this.groupSearchKey(group)]
            : (group.children ?? NO_ROWS);
    }

    /**
     * Whether a node's label, or any label beneath it, contains a search term.
     *
     * @param node - The node to test.
     * @param term - The lowercased search term.
     * @returns True when the node or one of its descendants matches.
     */
    private matchesSearch(node: FilterOption, term: string): boolean {
        return (
            node.label.toLowerCase().includes(term) ||
            (node.children ?? []).some((child) => this.matchesSearch(child, term))
        );
    }

    /**
     * Toggle group expansion
     *
     * @remarks
     * Expansion is presentation state and leaves the selection untouched, so this
     * deliberately does not emit `groupedOptionsChanged` — consumers treat that as a
     * filter change and refetch on it. Listen to `treeExpandedChange` instead.
     *
     * @param {FilterOption} group The group to toggle
     */
    protected onGroupToggle(group: FilterOption): void {
        group.expanded = !group.expanded;
        this.treeExpandedChange.emit(group);
    }

    /**
     * Toggle option selection
     * @param {FilterOption} option The option to toggle
     */
    protected onOptionToggle(option: FilterOption): void {
        option.checked = !option.checked;
        this.mutationTick.update((v) => v + 1);
        const checkedItems = this.getCheckedItems(this.groupedOptions() || []);
        this.groupedOptionsChanged.emit(checkedItems);
    }

    /**
     * Handles the checked state change for a node in the tree structure.
     * Updates the node state and emits the change events.
     *
     * @remarks
     * Toggling a node that has children — Offline, Assigned — drops every selection beneath it and
     * collapses it, in both directions. Ticking the parent means "all of it, whatever the
     * sub-range", so a sub-range left ticked underneath would contradict it and linger in the
     * chips row; unticking it must not leave its sub-range behind as an orphaned filter either.
     *
     * Either direction then hands the selection one step along the branch: ticking a row drops
     * the group above it ({@link clearCheckedParent}), unticking one falls back to that group
     * ({@link promoteToParent}), so the branch always narrows or widens rather than emptying.
     *
     * @param {FilterOption} node - The filter option node being toggled
     * @param {boolean} checked - The new checked state of the node
     */
    protected onTreeCheckedChange(node: FilterOption, checked: boolean): void {
        node.checked = checked;

        if (node.children?.length) {
            this.clearDescendants(node);
            node.expanded = false;
        }

        if (checked) this.clearCheckedParent(node);
        else this.promoteToParent(node);

        this.mutationTick.update((v) => v + 1);
        const checkedItems = this.getCheckedItems(this.groupedOptions() || []);
        this.groupedOptionsChanged.emit(checkedItems);
        this.treeCheckedChange.emit({ node, checked });

        if (node.children?.length) this.treeExpandedChange.emit(node);
    }

    /**
     * Clears the checked state of every node beneath the given one.
     *
     * @param {FilterOption} node - The node whose descendants are cleared; the node itself is left alone.
     * @returns {void}
     */
    private clearDescendants(node: FilterOption): void {
        for (const child of node.children ?? []) {
            child.checked = false;
            child.indeterminate = false;
            this.clearDescendants(child);
        }
    }

    /**
     * Clears the checked state of every group above the given node.
     *
     * @remarks
     * A selection replaces every broader filter it sits under rather than adding to it: picking
     * "6-30 days" under Assigned > Offline means offline *for that range*, so both Offline's and
     * Assigned's own ticks are dropped and each falls back to its greyed branch mark. Without this
     * every id up the chain reaches the API, and the ancestors widen the very result the sub-range
     * was picked to narrow — and their rows read as selected (red) alongside the actual selection.
     *
     * Walks the whole ancestor chain, not just the immediate parent: a grandparent left ticked is
     * still a broader filter contradicted by the narrower pick underneath it.
     *
     * @param {FilterOption} node - The node whose ancestors are cleared; the node itself is left alone.
     * @returns {void}
     */
    private clearCheckedParent(node: FilterOption): void {
        const ancestors = this.findAncestors(node);
        if (!ancestors) return;

        for (const ancestor of ancestors) {
            ancestor.checked = false;
            ancestor.indeterminate = false;
        }
    }

    /**
     * Hands the given node's selection up to the group directly above it.
     *
     * @remarks
     * Clearing a row falls back to the broader filter it sat under rather than to nothing:
     * unticking Offline leaves Assigned as the selection. Stops below the top-level sections,
     * which carry no checkbox of their own and so could never be untangled by the user.
     *
     * @param {FilterOption} node - The node just cleared.
     * @returns {void}
     */
    private promoteToParent(node: FilterOption): void {
        const parent = this.findAncestors(node)?.at(-1);
        if (!parent || !this.findAncestors(parent)?.length) return;

        parent.checked = true;
        parent.indeterminate = false;
    }

    /**
     * Walks the tree for the given node and reports the groups above it.
     *
     * @remarks
     * `FilterOption` carries no parent link, so the path is recovered by search. Matched by
     * reference — the rows handed to the handlers are the very objects in {@link groupedOptions}.
     *
     * @param {FilterOption} target - The node to locate.
     * @param {FilterOption[]} nodes - Nodes being searched; defaults to the whole tree.
     * @param {FilterOption[]} trail - Groups walked through to reach `nodes`.
     * @returns {FilterOption[] | null} The node's ancestors, outermost first, or null when it isn't found.
     */
    private findAncestors(
        target: FilterOption,
        nodes: FilterOption[] = this.groupedOptions() ?? [],
        trail: FilterOption[] = [],
    ): FilterOption[] | null {
        for (const node of nodes) {
            if (node === target) return trail;

            if (node.children?.length) {
                const found = this.findAncestors(target, node.children, [...trail, node]);
                if (found) return found;
            }
        }

        return null;
    }

    /**
     * Whether any node beneath the given one is checked.
     *
     * @remarks
     * Drives the row's emphasized label: a parent with a ticked sub-range reads as applied even
     * though its own box is clear. Kept as a method rather than a computed because it is asked per
     * rendered row.
     *
     * @param {FilterOption} node - The node to inspect.
     * @returns {boolean} True when at least one descendant is checked.
     */
    protected hasCheckedDescendant(node: FilterOption): boolean {
        return (node.children ?? []).some(
            (child) => !!child.checked || this.hasCheckedDescendant(child),
        );
    }

    /**
     * Handles radio selection for nodes that belong to a radio group.
     * Unchecks all sibling nodes in the parent group.
     *
     * @remarks
     * The group directly above it is cleared too — see {@link clearCheckedParent} — so picking a
     * sub-range after its parent leaves only the sub-range selected.
     *
     * @param {FilterOption} node - The selected radio option
     * @param {FilterOption} parent - The parent group containing the radio options
     */
    protected onTreeRadioChange(node: FilterOption, parent: FilterOption): void {
        if (parent.children) {
            parent.children.forEach((child) => (child.checked = false));
        }
        node.checked = true;
        this.clearCheckedParent(node);
        this.mutationTick.update((v) => v + 1);
        const checkedItems = this.getCheckedItems(this.groupedOptions() || []);
        this.groupedOptionsChanged.emit(checkedItems);
        this.treeCheckedChange.emit({ node, checked: true });
    }

    /**
     * Recursive node mode: toggle a node's expanded state.
     *
     * @remarks
     * Collapsing a node folds its sub-range away and falls back to the node itself: the range is
     * dropped and the node takes its place as the selection, so Offline collapsed over a ticked
     * "5 days" filters on Offline outright rather than on a range no longer visible. That makes
     * the collapse a selection change, so this is the one expand path that also emits
     * `groupedOptionsChanged` — expanding, and collapsing a branch with nothing ticked under it,
     * still emit `treeExpandedChange` alone. See {@link onGroupToggle} for why expansion normally
     * must not report a selection.
     */
    protected onTreeExpandToggle(node: FilterOption, event: Event): void {
        event.stopPropagation();
        node.expanded = !node.expanded;

        const replacesSelection = !node.expanded && this.hasCheckedDescendant(node);
        if (replacesSelection) {
            this.clearDescendants(node);
            node.checked = true;
            this.clearCheckedParent(node);
        }

        this.mutationTick.update((v) => v + 1);
        this.treeExpandedChange.emit(node);

        if (replacesSelection) {
            this.groupedOptionsChanged.emit(this.getCheckedItems(this.groupedOptions() || []));
            this.treeCheckedChange.emit({ node, checked: true });
        }
    }

    /**
     * Removes a specific filter by unchecking it and updating the selection state.
     *
     * @param {FilterOption} option - The filter option to be removed
     */
    public onRemoveFilter(option: FilterOption): void {
        option.checked = false;
        this.restoreDefaults(this.groupedOptions() || []);
        this.mutationTick.update((v) => v + 1);
        const checkedItems = this.getCheckedItems(this.groupedOptions() || []);
        this.groupedOptionsChanged.emit(checkedItems);
        this.treeCheckedChange.emit({ node: option, checked: false });
    }

    /**
     * Puts every radio group that has nothing checked back on its default option.
     *
     * @param {FilterOption[]} opts - The options to walk, groups included.
     */
    private restoreDefaults(opts: FilterOption[]): void {
        opts.forEach((opt) => {
            if (!opt.children?.length) return;
            if (opt.isRadio && !opt.children.some((child) => child.checked)) {
                const fallback = opt.children.find((child) => child.isDefault);
                if (fallback) fallback.checked = true;
            }
            this.restoreDefaults(opt.children);
        });
    }

    /**
     * Clears all selected filters across the entire structure.
     * Resets checked and indeterminate states for all options and children, then puts radio
     * groups that have a default option back on it.
     */
    public onClearAll(): void {
        const clearRecursive = (opts: FilterOption[]) => {
            opts.forEach((opt) => {
                opt.checked = false;
                opt.indeterminate = false;
                if (opt.children?.length) clearRecursive(opt.children);
            });
        };
        clearRecursive(
            this.type() === 'default' ? this.dropdownOptions() || [] : this.groupedOptions() || [],
        );
        this.restoreDefaults(this.groupedOptions() || []);
        this.mutationTick.update((v) => v + 1);
        this.groupedOptionsChanged.emit([]);
        this.clearAll.emit();
    }

    /**
     * Recursively traverses the filter options to find and return all items that are currently checked.
     *
     * @param {FilterOption[]} options - The array of filter options to scan
     * @returns {FilterOption[]} An array of checked filter options, including their checked descendants
     */
    private getCheckedItems(options: FilterOption[]): FilterOption[] {
        return options.flatMap((opt) => {
            // Recursively get checked items from children
            const checkedChildren = opt.children ? this.getCheckedItems(opt.children) : [];

            // Include this option if:
            // 1. It's checked itself, OR
            // 2. It has checked descendants
            if (opt.checked || checkedChildren.length > 0) {
                return [
                    {
                        ...opt,
                        children: checkedChildren.length > 0 ? checkedChildren : undefined,
                    },
                ];
            }

            return [];
        });
    }
}
