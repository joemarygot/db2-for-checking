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
import { Observable, catchError, forkJoin, of, tap } from 'rxjs';

/** Third Party Imports */
import { Button } from '@ntv360/component-pantry';

/** Core Imports */
import {
    ApiTag,
    ApiTagAssignment,
    ApiTagStat,
    SaveTagDto,
    TagAssigneeKind,
} from '@core/services/tags/tags.interfaces';
import { TagsService } from '@core/services/tags/tags.service';

/** Layout Imports */
import { SubNavbarService } from '@layouts/main-layout/components';

/** Shared Imports */
import {
    ConfirmationModalComponent,
    PaginationInfoComponent,
    StatsCardComponent,
    TableComponent,
    TableToolbarComponent,
    ToastService,
} from '@shared/components';
import { NtvTableCellDirective } from '@shared/components/table/directives';
import { SVG_ICONS, SVG_SPRITE_PATH } from '@shared/constants';
import { StatsData, TableToolbarButton } from '@shared/interfaces';
import { Logger, createStatItem, createTrendStat, withLoading } from '@shared/utils';

/** Local Imports */
import { AssignTagsModalComponent } from './components/assign-tags-modal/assign-tags-modal.component';
import { TagFormModalComponent } from './components/tag-form-modal/tag-form-modal.component';
import {
    TAGS_PAGE_SIZE,
    TAGS_SEARCH_PLACEHOLDER,
    TAG_ASSIGNMENT_COLUMNS,
    TAG_MANAGEMENT_COLUMNS,
    TAG_STAT_CARDS,
} from './constants/tags.constants';
import { UiTagAssignmentRow, UiTagRow } from './interfaces/tags.interfaces';
import { getTagTextColor } from './utils/tag-color.util';

/** Tags page: tagged records on the left, the tag list on the right. */
@Component({
    selector: 'app-tags',
    standalone: true,
    imports: [
        AssignTagsModalComponent,
        Button,
        ConfirmationModalComponent,
        NtvTableCellDirective,
        PaginationInfoComponent,
        StatsCardComponent,
        TableComponent,
        TableToolbarComponent,
        TagFormModalComponent,
    ],
    templateUrl: './tags.component.html',
    styleUrl: './tags.component.scss',
})
export class TagsComponent implements OnInit, AfterViewInit, OnDestroy {
    private tagsService = inject(TagsService);
    private subNavbarService = inject(SubNavbarService);
    private toastService = inject(ToastService);
    private destroyRef = inject(DestroyRef);

    /** Create Tag button projected into the sub-navbar. */
    private readonly subNavBarContent = viewChild<TemplateRef<unknown>>('subNavBarContent');

    /** Every tag. */
    public tags = signal<ApiTag[]>([]);

    /** Every record that can be tagged. */
    public assignments = signal<ApiTagAssignment[]>([]);

    /** Counts shown on the stat cards. */
    public stats = signal<ApiTagStat[]>([]);

    /** Whether the page data is loading. */
    public isLoading = signal<boolean>(false);

    /** Whether a create, update or delete request is running. */
    public isSaving = signal<boolean>(false);

    /** Text of the search field. */
    public searchTerm = signal<string>('');

    /** Kind picked from a stat card, or null for every kind. */
    public kindFilter = signal<TagAssigneeKind | null>(null);

    /** Rows ticked in Tags Data. */
    public selectedRows = signal<UiTagAssignmentRow[]>([]);

    /** Rows visible in Tags Data. */
    public assignmentLimit = signal<number>(TAGS_PAGE_SIZE);

    /** Rows visible in Tags Management. */
    public tagLimit = signal<number>(TAGS_PAGE_SIZE);

    /** Tag open in the form: null for a new tag, undefined when closed. */
    public editingTag = signal<ApiTag | null | undefined>(undefined);

    /** Whether the Assign Tags modal is open. */
    public showAssignModal = signal<boolean>(false);

    /** Tag waiting for delete confirmation. */
    public tagToDelete = signal<ApiTag | null>(null);

    /** Records waiting for confirmation to have their tags removed. */
    public rowsToClear = signal<UiTagAssignmentRow[]>([]);

    /** Columns of Tags Data. */
    public readonly assignmentColumns = TAG_ASSIGNMENT_COLUMNS;

    /** Columns of Tags Management. */
    public readonly tagColumns = TAG_MANAGEMENT_COLUMNS;

    /** Search field placeholder. */
    public readonly searchPlaceholder = TAGS_SEARCH_PLACEHOLDER;

    /** Path of the SVG sprite. */
    public readonly spritePath = SVG_SPRITE_PATH;

    /** Sprite icon ids. */
    public readonly icons = SVG_ICONS;

    /** Stat cards built from the counts. */
    public statCards = computed<Array<{ kind: TagAssigneeKind; data: StatsData }>>(() =>
        TAG_STAT_CARDS.map((card) => {
            const stat = this.stats().find((item) => item.kind === card.kind);
            return {
                kind: card.kind,
                data: createStatItem({
                    title: card.title,
                    description: '',
                    iconKey: card.iconKey,
                    iconColor: card.iconColor,
                    bgColor: card.bgColor,
                    total: stat?.total ?? 0,
                    stats: stat
                        ? [
                              this.buildTrend('Last Week', stat.lastWeekChange),
                              this.buildTrend('This Week', stat.thisWeekChange),
                          ]
                        : [],
                }),
            };
        }),
    );

    /** Tagged records matching the search and kind filter. */
    public filteredAssignments = computed<UiTagAssignmentRow[]>(() => {
        const term = this.searchTerm().trim().toLowerCase();
        const kind = this.kindFilter();
        const tagMap = new Map(this.tags().map((tag) => [tag.tagId, tag]));

        return this.assignments()
            .filter((item) => item.tagIds.length > 0 && (!kind || item.kind === kind))
            .map((item) => ({
                id: item.assignmentId,
                name: item.name,
                kind: item.kind,
                tags: item.tagIds
                    .map((id) => tagMap.get(id))
                    .filter((tag): tag is ApiTag => !!tag)
                    .map((tag) => ({ ...tag, textColor: getTagTextColor(tag.color) })),
            }))
            .filter((row) =>
                [row.name, row.kind, ...row.tags.map((tag) => tag.name)]
                    .join(' ')
                    .toLowerCase()
                    .includes(term),
            );
    });

    /** Rows shown in Tags Data. */
    public assignmentRows = computed<UiTagAssignmentRow[]>(() =>
        this.filteredAssignments().slice(0, this.assignmentLimit()),
    );

    /** Rows shown in Tags Management. */
    public tagRows = computed<UiTagRow[]>(() =>
        this.tags()
            .slice(0, this.tagLimit())
            .map((tag) => ({
                ...tag,
                id: tag.tagId,
                textColor: getTagTextColor(tag.color),
            })),
    );

    /** Names the form must not reuse. */
    public takenNames = computed<string[]>(() =>
        this.tags()
            .filter((tag) => tag.tagId !== this.editingTag()?.tagId)
            .map((tag) => tag.name),
    );

    /** Buttons beside the search field. */
    public toolbarButtons = computed<TableToolbarButton[]>(() => [
        {
            buttonName: 'Bulk Delete',
            icon: 'trash',
            disabled: this.selectedRows().length === 0,
        },
        {
            buttonName: 'Export',
            icon: 'export',
            disabled: this.filteredAssignments().length === 0,
        },
    ]);

    /** Confirmation text for removing tags from records. */
    public clearMessage = computed<string>(() => {
        const rows = this.rowsToClear();
        const target = rows.length === 1 ? rows[0].name : `the ${rows.length} selected items`;
        return `Remove all tags from ${target}? The items themselves are not deleted. System tags stay.`;
    });

    public ngOnInit(): void {
        this.loadData();
    }

    public ngAfterViewInit(): void {
        this.subNavbarService.setContent(this.subNavBarContent()!);
    }

    public ngOnDestroy(): void {
        this.subNavbarService.clearContent();
    }

    /** Reloads tags, records and counts. */
    public loadData(): void {
        forkJoin({
            tags: this.tagsService.getTags(),
            assignments: this.tagsService.getAssignments(),
            stats: this.tagsService.getStats(),
        })
            .pipe(
                withLoading(this.isLoading),
                catchError((err: unknown) => {
                    Logger.error('TagsComponent', 'Error loading tags:', err);
                    this.toastService.error('Tags could not be loaded. Please try again.');
                    return of({ tags: [], assignments: [], stats: [] });
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(({ tags, assignments, stats }) => {
                this.tags.set(tags);
                this.assignments.set(assignments);
                this.stats.set(stats);
                this.selectedRows.set([]);
            });
    }

    /**
     * Filters Tags Data by a stat card, or clears the filter when it is clicked again.
     *
     * @param kind - Kind of the clicked card.
     */
    public onStatClick(kind: TagAssigneeKind): void {
        this.kindFilter.update((current) => (current === kind ? null : kind));
        this.assignmentLimit.set(TAGS_PAGE_SIZE);
        this.selectedRows.set([]);
    }

    /**
     * Applies the search text.
     *
     * @param term - Typed text.
     */
    public onSearch(term: string): void {
        this.searchTerm.set(term);
        this.assignmentLimit.set(TAGS_PAGE_SIZE);
        this.selectedRows.set([]);
    }

    /**
     * Runs a toolbar button.
     *
     * @param action - Button name.
     */
    public onToolbarAction(action: string): void {
        if (action === 'Bulk Delete') this.rowsToClear.set(this.selectedRows());
        if (action === 'Export') this.exportCsv();
    }

    /** Shows more tagged records. */
    public showMoreAssignments(): void {
        this.assignmentLimit.update((limit) => limit + TAGS_PAGE_SIZE);
    }

    /** Shows more tags. */
    public showMoreTags(): void {
        this.tagLimit.update((limit) => limit + TAGS_PAGE_SIZE);
    }

    /**
     * Removes one tag from one record.
     *
     * @param row - Record row.
     * @param tagId - Tag to remove.
     */
    public removeTag(row: UiTagAssignmentRow, tagId: string): void {
        const remaining = row.tags.map((tag) => tag.tagId).filter((id) => id !== tagId);
        this.runChange(
            this.tagsService.setAssignmentTags(row.id, remaining),
            `Tag removed from ${row.name}`,
        );
    }

    /**
     * Creates or updates the tag open in the form.
     *
     * @param data - Form value.
     */
    public saveTag(data: SaveTagDto): void {
        const tag = this.editingTag();
        const request: Observable<unknown> = tag
            ? this.tagsService.update(tag.tagId, data)
            : this.tagsService.create(data);

        this.runChange(request, tag ? 'Tag updated' : 'Tag created', () =>
            this.editingTag.set(undefined),
        );
    }

    /**
     * Saves the tags chosen in the Assign Tags modal.
     *
     * @param change - Record and its tags.
     */
    public assignTags(change: { assignmentId: string; tagIds: string[] }): void {
        this.runChange(
            this.tagsService.setAssignmentTags(change.assignmentId, change.tagIds),
            'Tags assigned',
            () => this.showAssignModal.set(false),
        );
    }

    /** Deletes the confirmed tag. */
    public confirmDeleteTag(): void {
        const tag = this.tagToDelete();
        if (!tag) return;
        this.runChange(this.tagsService.delete(tag.tagId), 'Tag deleted', () =>
            this.tagToDelete.set(null),
        );
    }

    /** Removes the tags of the confirmed records. */
    public confirmClear(): void {
        const ids = this.rowsToClear().map((row) => row.id);
        this.runChange(this.tagsService.clearAssignments(ids), 'Tags removed', () =>
            this.rowsToClear.set([]),
        );
    }

    /**
     * Sends a change, then reloads the page data.
     *
     * @param request - Change to send.
     * @param message - Success message.
     * @param done - Closes the dialog that started the change.
     */
    private runChange(request: Observable<unknown>, message: string, done?: () => void): void {
        request
            .pipe(
                withLoading(this.isSaving),
                tap(() => {
                    done?.();
                    this.toastService.success(message);
                    this.loadData();
                }),
                catchError((err: unknown) => {
                    Logger.error('TagsComponent', 'Error saving tags:', err);
                    this.toastService.error('The change could not be saved. Please try again.');
                    return of(null);
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe();
    }

    /**
     * Builds a trend row of a stat card.
     *
     * @param label - Row label.
     * @param change - Percentage change.
     * @returns The trend row.
     */
    private buildTrend(label: string, change: number): ReturnType<typeof createTrendStat> {
        return createTrendStat(label, String(change), change >= 0 ? 'up' : 'down');
    }

    /** Downloads the filtered Tags Data rows as a CSV file. */
    private exportCsv(): void {
        const quote = (value: string): string =>
            `"${value.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
        const lines = [
            ['Assignee', 'Type', 'Tags'],
            ...this.filteredAssignments().map((row) => [
                row.name,
                row.kind,
                row.tags.map((tag) => tag.name).join('; '),
            ]),
        ].map((cells) => cells.map(quote).join(','));

        const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'Tags.csv';
        link.click();
        URL.revokeObjectURL(url);
    }
}
