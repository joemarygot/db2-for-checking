/** Angular Imports */
import { Component, computed, DestroyRef, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, map, of, switchMap, tap } from 'rxjs';

/** Core Imports */
import { HostsService } from '@core';

/** Shared Imports */
import { FilterDropdownComponent, FilterOption, TablePanelComponent } from '@shared';
import { withLoading } from '@shared/utils';

/** Feature Imports */
import {
    HOST_ADVERTISERS_ACCENT_COLORS,
    HOST_ADVERTISERS_CATEGORY_GROUP_ID,
    HOST_ADVERTISERS_COLUMNS,
    HOST_ADVERTISERS_PAGE_SIZE,
    HOST_ADVERTISERS_SEARCH_PLACEHOLDER,
    HOST_ADVERTISERS_STATUS_GROUP_ID,
    HOST_ADVERTISERS_STATUS_OPTIONS,
    HOST_ADVERTISERS_TABLE_TITLE,
    HOST_ADVERTISERS_TAGS,
} from '@features/hosts/constants/host-advertisers.constants';
import { UiHostAdvertiser } from '@features/hosts/interface/host-advertisers.interface';
import { mapHostAdvertiserToUi } from '@features/hosts/utils/host-advertisers.util';

@Component({
    selector: 'app-host-advertisers',
    standalone: true,
    imports: [FilterDropdownComponent, TablePanelComponent],
    templateUrl: './advertisers.component.html',
    styleUrl: './advertisers.component.scss',
})
export class HostAdvertisersComponent {
    /** Hosts API service */
    private hostsService = inject(HostsService);

    /** Teardown reference for subscriptions */
    private destroyRef = inject(DestroyRef);

    /** Host location id whose advertisers are listed */
    public hostId = input.required<string>();

    /** Columns of the table */
    public columns = HOST_ADVERTISERS_COLUMNS;

    /** Legend shown beside the table title */
    public tags = HOST_ADVERTISERS_TAGS;

    /** Leading rail colour per status */
    public accentColors = HOST_ADVERTISERS_ACCENT_COLORS;

    /** Title above the table */
    public tableTitle: string = HOST_ADVERTISERS_TABLE_TITLE;

    /** Placeholder of the search box */
    public searchPlaceholder: string = HOST_ADVERTISERS_SEARCH_PLACEHOLDER;

    /** Advertisers loaded for the host */
    public advertisers = signal<UiHostAdvertiser[]>([]);

    /** Whether the advertisers are loading */
    public isLoading = signal<boolean>(true);

    /** Search text typed in the toolbar */
    private searchTerm = signal<string>('');

    /** Checked state of the Filter by options, keyed by option id */
    private filterChecked = signal<Record<string, boolean>>({});

    /** Expanded state of the Filter by groups, keyed by group id */
    private filterExpanded = signal<Record<string, boolean>>({});

    /** The Filter by dropdown, forwarded to the toolbar for its chips row */
    public filterDropdown = viewChild(FilterDropdownComponent);

    /** Category and Status groups of the Filter by dropdown */
    public filterTree = computed<FilterOption[]>(() => {
        const checked = this.filterChecked();
        const expanded = this.filterExpanded();
        const categories = [...new Set(this.advertisers().map((row) => row.category))]
            .filter((category) => category !== '—')
            .sort()
            .map((category) => ({ id: `category:${category}`, label: category }));

        return [
            {
                id: HOST_ADVERTISERS_CATEGORY_GROUP_ID,
                label: 'Category',
                children: categories,
            },
            {
                id: HOST_ADVERTISERS_STATUS_GROUP_ID,
                label: 'Status',
                children: HOST_ADVERTISERS_STATUS_OPTIONS,
            },
        ].map((group) => ({
            ...group,
            expanded: expanded[group.id] ?? true,
            children: group.children.map((child) => ({ ...child, checked: !!checked[child.id] })),
        }));
    });

    /** Advertisers left after the search text and the checked filters are applied */
    public filteredAdvertisers = computed<UiHostAdvertiser[]>(() => {
        const checked = this.filterChecked();
        const term = this.searchTerm().trim().toLowerCase();
        const categories = this.advertisers()
            .map((row) => row.category)
            .filter((category) => checked[`category:${category}`]);
        const statuses = HOST_ADVERTISERS_STATUS_OPTIONS.filter((option) => checked[option.id]).map(
            (option) => option.label.toLowerCase(),
        );

        return this.advertisers().filter((row) => {
            if (categories.length && !categories.includes(row.category)) return false;
            if (statuses.length && !statuses.includes(row.status)) return false;
            if (!term) return true;
            return [row.advertiserName, row.category, row.city].some((value) =>
                value.toLowerCase().includes(term),
            );
        });
    });

    constructor() {
        toObservable(this.hostId)
            .pipe(
                switchMap((hostId) =>
                    this.hostsService
                        .getHostAdvertisers(hostId, { limit: HOST_ADVERTISERS_PAGE_SIZE })
                        .pipe(
                            map((res) => res.data.map(mapHostAdvertiserToUi)),
                            catchError(() => of([] as UiHostAdvertiser[])),
                            withLoading(this.isLoading),
                        ),
                ),
                tap((rows) => this.advertisers.set(rows)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe();
    }

    /**
     * Stores the search text typed in the toolbar.
     *
     * @param term - The search text.
     */
    public onSearch(term: string): void {
        this.searchTerm.set(term);
    }

    /**
     * Stores the checked options after the Filter by dropdown changes.
     *
     * @param options - The Filter by groups with their checked children.
     */
    public onFilterChange(options: FilterOption[]): void {
        const checked: Record<string, boolean> = {};
        for (const group of options) {
            for (const child of group.children ?? []) {
                if (child.id && child.checked) checked[child.id] = true;
            }
        }
        this.filterChecked.set(checked);
    }

    /**
     * Stores a Filter by group's expanded state after the dropdown toggles it.
     *
     * @param node - The group that was toggled.
     */
    public onFilterExpandToggle(node: FilterOption): void {
        if (!node.id) return;
        this.filterExpanded.update((map) => ({ ...map, [node.id!]: !!node.expanded }));
    }
}
