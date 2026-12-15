/** Angular Imports */
import {
    AfterViewInit,
    Component,
    DestroyRef,
    OnDestroy,
    OnInit,
    TemplateRef,
    computed,
    inject,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, of } from 'rxjs';

/** Third Party Imports */
import { Button } from '@ntv360/component-pantry';

/** Core Imports */
import { AuthService } from '@core';
import { ApiWidget, WidgetCategory, WidgetKind } from '@core/services/widgets/widgets.interfaces';
import { WidgetsService } from '@core/services/widgets/widgets.service';

/** Layout Imports */
import { SubNavbarService } from '@layouts/main-layout/components';

/** Shared Imports */
import {
    StatsCardComponent,
    TableComponent,
    TableToolbarComponent,
    ToastService,
} from '@shared/components';
import {
    FilterDropdownComponent,
    FilterOption,
} from '@shared/components/filter-dropdown/filter-dropdown.component';
import { NtvTableCellDirective } from '@shared/components/table/directives';
import { STAT_ICON_COLORS, SVG_SPRITE_PATH } from '@shared/constants';
import { TableColumn } from '@shared/interfaces';
import { createStatItem, createTrendStat, withLoading } from '@shared/utils';

/** Local Imports */
import {
    WIDGET_CATEGORIES,
    WIDGET_CATEGORY_TONES,
    WIDGET_LIST_COLUMNS,
    WIDGET_STAT_TRENDS,
} from './constants/widgets.constants';
import { UiWidget, UiWidgetStatCard, WidgetTone } from './interfaces/widgets.interfaces';
import { getWidgetKind } from './utils/widgets.util';

/** Widgets page: the widget catalog. */
@Component({
    selector: 'app-widgets',
    standalone: true,
    imports: [
        Button,
        FilterDropdownComponent,
        NtvTableCellDirective,
        StatsCardComponent,
        TableComponent,
        TableToolbarComponent,
    ],
    templateUrl: './widgets.component.html',
    styleUrl: './widgets.component.scss',
})
export class WidgetsComponent implements OnInit, AfterViewInit, OnDestroy {
    private widgetsService = inject(WidgetsService);
    private authService = inject(AuthService);
    private subNavbarService = inject(SubNavbarService);
    private toastService = inject(ToastService);
    private router = inject(Router);
    private destroyRef = inject(DestroyRef);

    /** Template projected into the page title bar. */
    private readonly subNavBarContent = viewChild<TemplateRef<unknown>>('subNavBarContent');

    /** Every widget. */
    public widgets = signal<ApiWidget[]>([]);

    /** Whether the catalog is loading. */
    public isLoading = signal<boolean>(false);

    /** Card grid or table. */
    public view = signal<'grid' | 'list'>('grid');

    /** Categories picked in the Filter by dropdown; empty for all. */
    public categories = signal<WidgetCategory[]>([]);

    /** The Filter by dropdown, handed to the toolbar for its chips. */
    public filterDropdown = viewChild(FilterDropdownComponent);

    /** Search text. */
    public searchTerm = signal<string>('');

    /** Groups of the Filter by dropdown. */
    public readonly filterOptions: FilterOption[] = [
        {
            label: 'Category',
            expanded: true,
            children: WIDGET_CATEGORIES.map((item) => ({
                id: 'category',
                label: item,
                value: item,
            })),
        },
    ];

    /** Colour family per category. */
    public readonly categoryTones = WIDGET_CATEGORY_TONES;

    /** Path of the SVG sprite. */
    public readonly spritePath = SVG_SPRITE_PATH;

    /** Whether the signed-in user is a dealer, who sees their own feed counts. */
    public isDealer = computed<boolean>(() => this.authService.isDealerScoped());

    /** Label of the per-widget count. */
    public countLabel = computed<string>(() => (this.isDealer() ? 'Widgets' : 'Dealers assigned'));

    /** Columns of the list view. */
    public columns = computed<TableColumn[]>(() =>
        WIDGET_LIST_COLUMNS.map((column) =>
            column.field === 'count'
                ? { ...column, header: this.isDealer() ? 'Widgets' : 'Dealers Assigned' }
                : column,
        ),
    );

    /** Stat cards above the catalog. */
    public statCards = computed<UiWidgetStatCard[]>(() => {
        const widgets = this.widgets();
        const enabled = widgets.filter((item) => item.isEnabled).length;
        const playlists = widgets.reduce((sum, item) => sum + item.playlistCount, 0);
        const screens = widgets.reduce((sum, item) => sum + item.screenCount, 0);
        const trends = WIDGET_STAT_TRENDS;
        return [
            {
                tone: 'accent',
                data: createStatItem({
                    ...STAT_ICON_COLORS.accent,
                    title: 'Total Widgets',
                    description: 'Widgets available in the catalog',
                    iconKey: 'grid-view-glyph',
                    total: widgets.length,
                    stats: [
                        { label: 'Enabled', value: `${enabled}`, colorClass: 'text-success-main' },
                        {
                            label: 'Disabled',
                            value: `${widgets.length - enabled}`,
                            colorClass: 'text-danger-main',
                        },
                    ],
                }),
            },
            {
                tone: 'teal',
                data: createStatItem({
                    ...STAT_ICON_COLORS.infoAlert,
                    title: 'Used in Playlists',
                    description: 'Playlists with at least one widget',
                    iconKey: 'list-lines',
                    total: playlists,
                    stats: [
                        createTrendStat('Last Week', trends.playlists.lastWeek, 'up'),
                        createTrendStat('This Week', trends.playlists.thisWeek, 'up'),
                    ],
                }),
            },
            {
                tone: 'info',
                data: createStatItem({
                    ...STAT_ICON_COLORS.information,
                    title: 'Playing on Screens',
                    description: 'Screens playing a playlist with a widget',
                    iconKey: 'tv',
                    total: screens.toLocaleString('en-US'),
                    stats: [
                        createTrendStat('Last Week', trends.screens.lastWeek, 'up'),
                        createTrendStat('This Week', trends.screens.thisWeek, 'up'),
                    ],
                }),
            },
        ];
    });

    /** Widgets matching the filters. */
    public filteredWidgets = computed<UiWidget[]>(() => {
        const term = this.searchTerm().trim().toLowerCase();
        const categories = this.categories();
        const isDealer = this.isDealer();
        return this.widgets()
            .filter(
                (item) =>
                    (!categories.length || categories.includes(item.category)) &&
                    `${item.name} ${item.category}`.toLowerCase().includes(term),
            )
            .map((item) => {
                const kind = getWidgetKind(item.kind);
                return {
                    id: item.widgetId,
                    kind: item.kind,
                    name: item.name,
                    category: item.category,
                    description: item.description,
                    icon: kind.icon,
                    tone: kind.tone,
                    count: isDealer ? item.feedCount : item.dealerCount,
                    isEnabled: item.isEnabled,
                };
            });
    });

    public ngOnInit(): void {
        this.loadWidgets();
    }

    public ngAfterViewInit(): void {
        this.subNavbarService.setContent(this.subNavBarContent()!);
    }

    public ngOnDestroy(): void {
        this.subNavbarService.clearContent();
    }

    /** Loads the catalog. */
    public loadWidgets(): void {
        this.widgetsService
            .getAll()
            .pipe(
                withLoading(this.isLoading),
                catchError(() => {
                    this.toastService.error('Widgets could not be loaded. Please try again.');
                    return of([]);
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((widgets) => this.widgets.set(widgets));
    }

    /**
     * Applies the categories picked in the Filter by dropdown.
     *
     * @param checked - Picked options.
     */
    public onFilterChange(checked: FilterOption[]): void {
        this.categories.set(
            checked
                .flatMap((group) => group.children ?? [group])
                .filter((option) => option.id === 'category')
                .map((option) => option.value as WidgetCategory),
        );
    }

    /**
     * Applies the search text.
     *
     * @param term - Typed text.
     */
    public onSearch(term: string): void {
        this.searchTerm.set(term);
    }

    /**
     * Gets the colour family of a category.
     *
     * @param category - Category.
     * @returns The colour family.
     */
    public toneOf(category: WidgetCategory): WidgetTone {
        return this.categoryTones[category];
    }

    /**
     * Opens a widget's feed page.
     *
     * @param kind - Widget kind.
     */
    public openWidget(kind: WidgetKind): void {
        void this.router.navigate(['/widgets', kind]);
    }

    /** Opens the Create Widget wizard. */
    public createWidget(): void {
        void this.router.navigate(['/widgets', 'create']);
    }
}
