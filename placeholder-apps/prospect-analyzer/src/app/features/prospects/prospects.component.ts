/** Angular Imports */
import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, HostListener, computed, inject, signal } from '@angular/core';

/** Local Imports */
import { IconComponent } from '../../shared/icon/icon.component';
import {
    DUMMY_PROSPECTS,
    SORT_OPTIONS,
    STAT_CARDS,
    TABLE_COLUMNS,
    VIEW_TABS,
} from './prospects.constants';
import {
    UIProspect,
    UISortOption,
    UIStatCard,
    UIViewTab,
} from './prospects.interfaces';

/** Dashboard of found businesses: summary cards, view tabs, toolbar and the Business Found table. */
@Component({
    selector: 'app-prospects',
    standalone: true,
    imports: [DatePipe, DecimalPipe, IconComponent, NgTemplateOutlet],
    templateUrl: './prospects.component.html',
    styleUrl: './prospects.component.scss',
})
export class ProspectsComponent {
    private el = inject(ElementRef<HTMLElement>);

    /** Signed-in user's first and last name. Made-up person. */
    public userName = 'Alex Morgan';

    /** Summary cards above the table. */
    public statCards: UIStatCard[] = STAT_CARDS;

    /** View tabs above the table. */
    public tabs: UIViewTab[] = VIEW_TABS;

    /** Options of the Sort by menu. */
    public sortOptions: UISortOption[] = SORT_OPTIONS;

    /** Column headings of the table. */
    public columns: string[] = TABLE_COLUMNS;

    /** Number of filters applied. Dummy value. */
    public activeFilterCount = 3;

    /** Selected view tab. */
    public activeTab = signal<UIViewTab['id']>('list');

    /** Text typed in the search box. */
    public searchTerm = signal<string>('');

    /** Selected sort order. */
    public sortId = signal<UISortOption['id']>('searched');

    /** Whether the Sort by menu is open. */
    public isSortOpen = signal<boolean>(false);

    /** Ids of the ticked rows. */
    public selectedIds = signal<string[]>([]);

    /** Label of the selected view tab. */
    public activeTabLabel = computed<string>(
        () => this.tabs.find((tab) => tab.id === this.activeTab())?.label ?? '',
    );

    /** Rows that match the search, in the chosen order. */
    public rows = computed<UIProspect[]>(() => {
        const term = this.searchTerm().trim().toLowerCase();
        const matches = DUMMY_PROSPECTS.filter(
            (row) =>
                !term ||
                [row.name, row.tag ?? '', row.address, row.category].some((value) =>
                    value.toLowerCase().includes(term),
                ),
        );
        return [...matches].sort((a, b) => this.compare(a, b));
    });

    /** Whether every visible row is ticked. */
    public isAllSelected = computed<boolean>(
        () =>
            this.rows().length > 0 &&
            this.rows().every((row) => this.selectedIds().includes(row.id)),
    );

    /** Whether some, but not all, visible rows are ticked. */
    public isSomeSelected = computed<boolean>(
        () => !this.isAllSelected() && this.rows().some((row) => this.selectedIds().includes(row.id)),
    );

    /**
     * Orders two rows by the chosen sort.
     *
     * @param a - First row.
     * @param b - Second row.
     * @returns Negative when `a` comes first.
     */
    private compare(a: UIProspect, b: UIProspect): number {
        switch (this.sortId()) {
            case 'name':
                return a.name.localeCompare(b.name);
            case 'total':
                return a.total - b.total;
            case 'analyzed':
                return b.analyzedAt.localeCompare(a.analyzedAt);
            default:
                return b.searchedAt.localeCompare(a.searchedAt);
        }
    }

    /**
     * Switches the view tab.
     *
     * @param id - Tab to show.
     */
    public selectTab(id: UIViewTab['id']): void {
        this.activeTab.set(id);
    }

    /**
     * Updates the search text.
     *
     * @param event - Input event of the search box.
     */
    public onSearch(event: Event): void {
        this.searchTerm.set((event.target as HTMLInputElement).value);
    }

    /** Opens or closes the Sort by menu. */
    public toggleSort(): void {
        this.isSortOpen.update((value) => !value);
    }

    /**
     * Applies a sort order and closes the menu.
     *
     * @param id - Sort to apply.
     */
    public selectSort(id: UISortOption['id']): void {
        this.sortId.set(id);
        this.isSortOpen.set(false);
    }

    /**
     * Tells whether a row is ticked.
     *
     * @param id - Row id.
     * @returns True when the row is selected.
     */
    public isSelected(id: string): boolean {
        return this.selectedIds().includes(id);
    }

    /**
     * Ticks or unticks one row.
     *
     * @param id - Row id.
     */
    public toggleRow(id: string): void {
        this.selectedIds.update((ids) =>
            ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id],
        );
    }

    /** Ticks every visible row, or clears them all when all are ticked. */
    public toggleAll(): void {
        const visible = this.rows().map((row) => row.id);
        this.selectedIds.set(this.isAllSelected() ? [] : visible);
    }

    /**
     * Formats a score change as a signed percentage.
     *
     * @param delta - Change in percent.
     * @returns Text such as `+4.6%` or `-2.91%`.
     */
    public formatDelta(delta: number): string {
        return `${delta > 0 ? '+' : ''}${delta}%`;
    }

    /**
     * Closes the Sort by menu when a click lands outside it.
     *
     * @param event - Document click.
     */
    @HostListener('document:click', ['$event'])
    public onDocumentClick(event: MouseEvent): void {
        const menu = this.el.nativeElement.querySelector('[data-sort-menu]');
        if (this.isSortOpen() && menu && !menu.contains(event.target as Node)) {
            this.isSortOpen.set(false);
        }
    }
}
