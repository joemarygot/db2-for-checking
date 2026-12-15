/** Angular Imports */
import {
    Component,
    DestroyRef,
    OnDestroy,
    computed,
    effect,
    inject,
    input,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';

/** Third Party Imports */
import { Button } from '@ntv360/component-pantry';

/** Core Imports */
import { AuthService } from '@core';
import {
    ApiWidget,
    ApiWidgetFeed,
    ApiWidgetTemplate,
    WidgetKind,
} from '@core/services/widgets/widgets.interfaces';
import { WidgetsService } from '@core/services/widgets/widgets.service';

/** Layout Imports */
import { MainLayoutStore } from '@layouts/main-layout';

/** Shared Imports */
import {
    PaginationInfoComponent,
    TableComponent,
    TableToolbarComponent,
    ToastService,
} from '@shared/components';
import {
    FilterDropdownComponent,
    FilterOption,
} from '@shared/components/filter-dropdown/filter-dropdown.component';
import { NtvTableCellDirective } from '@shared/components/table/directives';
import { SVG_SPRITE_PATH } from '@shared/constants';
import { TableColumn } from '@shared/interfaces';
import { withLoading } from '@shared/utils';

/** Local Imports */
import {
    WIDGET_CATEGORY_TONES,
    WIDGET_FEED_COLUMNS,
    WIDGET_FEED_PAGE_SIZE,
    WIDGET_FEED_TYPES,
} from '../../constants/widgets.constants';
import { UiWidgetFeed, UiWidgetKind, WidgetTone } from '../../interfaces/widgets.interfaces';
import {
    formatWidgetDate,
    formatWidgetLongDate,
    getNewsProviderLabel,
    getWidgetKind,
    isWidgetKind,
    openWidgetCode,
} from '../../utils/widgets.util';

/** Feed page of one widget: its details and the feeds built from it. */
@Component({
    selector: 'app-widget-feeds',
    standalone: true,
    imports: [
        Button,
        FilterDropdownComponent,
        NtvTableCellDirective,
        PaginationInfoComponent,
        TableComponent,
        TableToolbarComponent,
    ],
    templateUrl: './widget-feeds.component.html',
    styleUrl: './widget-feeds.component.scss',
})
export class WidgetFeedsComponent implements OnDestroy {
    private widgetsService = inject(WidgetsService);
    private authService = inject(AuthService);
    private toastService = inject(ToastService);
    private router = inject(Router);
    private destroyRef = inject(DestroyRef);

    /** Widget kind from the address. */
    public kind = input<string>('');

    /** The widget, once loaded. */
    public widget = signal<ApiWidget | null>(null);

    /** Feeds of this widget. */
    public feeds = signal<ApiWidgetFeed[]>([]);

    /** Templates of this widget. */
    public templates = signal<ApiWidgetTemplate[]>([]);

    /** Whether data is loading. */
    public isLoading = signal<boolean>(false);

    /** Table or card grid. */
    public view = signal<'list' | 'grid'>('list');

    /** Selected type filter, or empty for all. */
    public typeFilter = signal<string[]>([]);

    /** The Filter by dropdown, handed to the toolbar for its chips. */
    public filterDropdown = viewChild(FilterDropdownComponent);

    /** Search text. */
    public searchTerm = signal<string>('');

    /** Rows or cards visible. */
    public limit = signal<number>(WIDGET_FEED_PAGE_SIZE);

    /** Path of the SVG sprite. */
    public readonly spritePath = SVG_SPRITE_PATH;

    /** Whether the signed-in user is a dealer, who sees only their own feeds. */
    public isDealer = computed<boolean>(() => this.authService.isDealerScoped());

    /** The address kind, or Weather when it is not one. */
    public widgetKind = computed<WidgetKind>(() => {
        const kind = this.kind();
        return isWidgetKind(kind) ? kind : 'weather';
    });

    /** Display details of the kind. */
    public kindMeta = computed<UiWidgetKind>(() => getWidgetKind(this.widgetKind()));

    /** Whether the widget uses templates. */
    public hasTemplates = computed<boolean>(() => this.widgetKind() !== 'feed');

    /** Colour family of the widget's category. */
    public categoryTone = computed<WidgetTone>(() => {
        const widget = this.widget();
        return widget ? WIDGET_CATEGORY_TONES[widget.category] : 'neutral';
    });

    /** Formatted last update of the widget. */
    public updatedAt = computed<string>(() => {
        const widget = this.widget();
        return widget ? formatWidgetLongDate(widget.updatedAt) : '—';
    });

    /** Groups of the Filter by dropdown. */
    public filterOptions = computed<FilterOption[]>(() => [
        {
            label: this.hasTemplates() ? 'Type' : 'Feed Type',
            expanded: true,
            children: this.hasTemplates()
                ? [
                      { id: 'type', label: 'Generated Widget', value: 'generated' },
                      { id: 'type', label: 'Existing Feed URL', value: 'existing' },
                  ]
                : WIDGET_FEED_TYPES.map((item) => ({
                      id: 'type',
                      label: item.label,
                      value: item.value,
                  })),
        },
    ]);

    /** Columns of the table, without Dealer for a dealer. */
    public columns = computed<TableColumn[]>(() =>
        WIDGET_FEED_COLUMNS[this.widgetKind()].filter(
            (column) => !this.isDealer() || column.field !== 'dealerName',
        ),
    );

    /** Feeds as rows, with the type filter and search applied. */
    public filteredFeeds = computed<UiWidgetFeed[]>(() => {
        const term = this.searchTerm().trim().toLowerCase();
        const type = this.typeFilter();
        const templates = new Map(this.templates().map((item) => [item.templateId, item]));
        const isDealer = this.isDealer();
        return this.feeds()
            .filter((feed) => !type.length || type.includes(feed.source ?? feed.feedType ?? ''))
            .map((feed) => this.toRow(feed, templates))
            .filter((row) =>
                [row.title, isDealer ? '' : row.dealerName, row.templateName, row.source, row.type]
                    .join(' ')
                    .toLowerCase()
                    .includes(term),
            );
    });

    /** Rows or cards shown. */
    public feedRows = computed<UiWidgetFeed[]>(() => this.filteredFeeds().slice(0, this.limit()));

    constructor() {
        effect(() => {
            const kind = this.kind();
            if (!isWidgetKind(kind)) {
                void this.router.navigate(['/widgets']);
                return;
            }
            queueMicrotask(() => MainLayoutStore.setBreadcrumb(getWidgetKind(kind).label));
            this.loadData(kind);
        });
    }

    public ngOnDestroy(): void {
        MainLayoutStore.clearBreadcrumb();
    }

    /**
     * Loads the widget, its feeds and its templates.
     *
     * @param kind - Widget kind.
     */
    public loadData(kind: WidgetKind): void {
        this.typeFilter.set([]);
        this.limit.set(WIDGET_FEED_PAGE_SIZE);
        forkJoin({
            widgets: this.widgetsService.getAll(),
            feeds: this.widgetsService.getFeeds({ kind }),
            templates: kind === 'feed' ? of([]) : this.widgetsService.getTemplates(kind),
        })
            .pipe(
                withLoading(this.isLoading),
                catchError(() => {
                    this.toastService.error('Widgets could not be loaded. Please try again.');
                    return of({ widgets: [], feeds: [], templates: [] });
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(({ widgets, feeds, templates }) => {
                this.widget.set(widgets.find((item) => item.kind === kind) ?? null);
                this.feeds.set(feeds);
                this.templates.set(templates);
            });
    }

    /**
     * Applies the types picked in the Filter by dropdown.
     *
     * @param checked - Picked options.
     */
    public onFilterChange(checked: FilterOption[]): void {
        this.typeFilter.set(
            checked
                .flatMap((group) => group.children ?? [group])
                .filter((option) => option.id === 'type')
                .map((option) => option.value ?? ''),
        );
        this.limit.set(WIDGET_FEED_PAGE_SIZE);
    }

    /**
     * Applies the search text.
     *
     * @param term - Typed text.
     */
    public onSearch(term: string): void {
        this.searchTerm.set(term);
        this.limit.set(WIDGET_FEED_PAGE_SIZE);
    }

    /** Shows more rows or cards. */
    public showMore(): void {
        this.limit.update((limit) => limit + WIDGET_FEED_PAGE_SIZE);
    }

    /** Opens the wizard for a new feed of this widget. */
    public createFeed(): void {
        void this.router.navigate(['/widgets', 'create'], {
            queryParams: { type: this.widgetKind() },
        });
    }

    /**
     * Opens a feed in the wizard.
     *
     * @param feedId - Feed to edit.
     */
    public editFeed(feedId: string): void {
        void this.router.navigate(['/widgets', 'feeds', feedId, 'edit']);
    }

    /**
     * Opens what a feed shows in a new tab.
     *
     * @param row - Feed row.
     */
    public openFeed(row: UiWidgetFeed): void {
        if (row.code !== null) {
            openWidgetCode(row.code);
            return;
        }
        if (row.openUrl) window.open(row.openUrl, '_blank', 'noopener');
    }

    /**
     * Maps a feed onto a row.
     *
     * @param feed - Feed from the API.
     * @param templates - Templates by id.
     * @returns The row.
     */
    private toRow(feed: ApiWidgetFeed, templates: Map<string, ApiWidgetTemplate>): UiWidgetFeed {
        const template = feed.templateId ? templates.get(feed.templateId) : undefined;
        const feedType = WIDGET_FEED_TYPES.find((item) => item.value === feed.feedType);
        const kind = getWidgetKind(feed.kind);
        const generated = feed.source === 'generated';
        const isCode = feed.feedType === 'widget';

        let source = feed.url ?? '—';
        if (feed.weather) {
            const place =
                feed.weather.region === 'CA' && feed.weather.location
                    ? feed.weather.location
                    : `ZIP ${feed.weather.zipCode}`;
            source = `${place} · °${feed.weather.unit}`;
        } else if (feed.news) {
            source = getNewsProviderLabel(feed.news.provider);
        } else if (isCode) {
            source = `Widget code (${(feed.code ?? '').split('\n').length} lines)`;
        }

        return {
            id: feed.feedId,
            title: feed.title,
            description: feed.description,
            type: feedType?.label ?? (generated ? 'Generated Widget' : 'Existing Feed URL'),
            typeIcon: feedType?.icon ?? (generated ? kind.icon : 'link'),
            typeTone: feedType?.tone ?? (generated ? kind.tone : 'neutral'),
            templateName: template?.name ?? '—',
            imageUrl: template?.imageUrl ?? feed.thumbnailUrl ?? '',
            dealerName: feed.dealerName,
            source,
            created: formatWidgetDate(feed.createdAt),
            openUrl: template?.previewUrl ?? feed.url,
            code: isCode ? (feed.code ?? '') : null,
        };
    }
}
