/** Angular Imports */
import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';

/** Third Party Imports */
import { Checkbox, ThumbnailTag } from '@ntv360/component-pantry';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import { SingleChannelContentItem } from '../../../single-channel.interfaces';

/** Plain-text row columns rendered from the item, in display order */
type ContentListValueColumn = 'durationLabel' | 'createdAt' | 'uploadedBy';

/** A single row action rendered in the actions cell */
interface ContentListAction {
    /** Action identifier — drives the modifier class, test id and emitted output */
    key: 'edit' | 'delete';
    /** Accessible label for the action button */
    label: string;
    /** Key into the shared SVG sprite lookup */
    icon: keyof typeof SVG_ICONS;
}

@Component({
    selector: 'app-content-list',
    standalone: true,
    imports: [Checkbox, ThumbnailTag],
    templateUrl: './content-list.component.html',
    styleUrl: './content-list.component.scss',
    providers: [DatePipe],
})
export class ContentListComponent {
    /** Formats the `createdAt` column, which the row loop renders as plain text */
    private datePipe = inject(DatePipe);

    /** Content rows to render */
    public items = input<SingleChannelContentItem[]>([]);

    /** Ids of the currently selected rows */
    public selectedIds = input<Set<string>>(new Set<string>());

    /** Id of the row loaded in the preview panel — highlighted as the active row */
    public activeId = input<string | null>(null);

    /** Whether the API reports another page of contents after the ones loaded */
    public hasMore = input<boolean>(false);

    /** Whether the next page is currently being fetched */
    public isLoadingMore = input<boolean>(false);

    /** Total number of contents in the channel, for the footer count */
    public totalCount = input<number>(0);

    /** Hides the row checkboxes and the edit and delete actions */
    public readOnly = input<boolean>(false);

    /** Emits the clicked row */
    public rowClick = output<SingleChannelContentItem>();

    /** Emits a row whose checkbox was toggled, with its new checked state */
    public rowCheckedChange = output<{ item: SingleChannelContentItem; checked: boolean }>();

    /** Emits the header checkbox's new state */
    public allCheckedChange = output<boolean>();

    /** Emits the row whose edit action was triggered */
    public editClick = output<SingleChannelContentItem>();

    /** Emits the row whose delete action was triggered */
    public deleteClick = output<SingleChannelContentItem>();

    /** Emits when "Show More" is clicked, so the page owning the API call fetches the next page */
    public showMore = output<void>();

    /** Header labels rendered before the fixed "Actions" column */
    public columns: string[] = [
        'Thumbnail',
        'File Name',
        'File Type',
        'Duration',
        'Date Added',
        'Uploader',
    ];

    /** Plain-text row cells, in the same order as the last three header labels */
    public valueColumns: ContentListValueColumn[] = ['durationLabel', 'createdAt', 'uploadedBy'];

    /** Row actions rendered in the actions cell */
    public actions: ContentListAction[] = [
        { key: 'edit', label: 'Edit duration', icon: 'pencilSquare' },
        { key: 'delete', label: 'Delete content', icon: 'trash' },
    ];

    /** Icon sprite lookup */
    public icons = SVG_ICONS;

    /** Path to the shared SVG icon sprite */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Whether every row is selected — drives the header checkbox */
    public isAllChecked = computed(
        () => this.items().length > 0 && this.selectedIds().size === this.items().length,
    );

    /** Whether some but not all rows are selected */
    public isPartiallyChecked = computed(() => this.selectedIds().size > 0 && !this.isAllChecked());

    /**
     * @public
     * @description Whether a row is selected.
     * @param item - The row to test.
     * @returns True when the row's id is in the selection.
     */
    public isChecked(item: SingleChannelContentItem): boolean {
        return this.selectedIds().has(item.id);
    }

    /**
     * @public
     * @description Whether the given content item is a video (drives its type tag).
     * @param item - The row to test.
     * @returns True when the item is a video.
     */
    public isVideo(item: SingleChannelContentItem): boolean {
        return item.mediaType === 'video';
    }

    /**
     * @public
     * @description Resolves the display text for a plain-text row cell.
     * @param item - The row being rendered.
     * @param column - The column to read.
     * @returns The formatted value, or the empty placeholder.
     */
    public getValue(item: SingleChannelContentItem, column: ContentListValueColumn): string {
        const value =
            column === 'createdAt'
                ? this.datePipe.transform(item.createdAt, 'MMMM dd, yyyy')
                : item[column];

        return value || '—';
    }

    /**
     * @public
     * @description Routes a row action click to its matching output.
     * @param key - The action that was clicked.
     * @param item - The row the action belongs to.
     */
    public onActionClick(key: ContentListAction['key'], item: SingleChannelContentItem): void {
        if (key === 'edit') {
            this.editClick.emit(item);
            return;
        }

        this.deleteClick.emit(item);
    }
}
