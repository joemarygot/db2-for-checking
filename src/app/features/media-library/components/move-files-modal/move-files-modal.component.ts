/** Angular Imports */
import { UpperCasePipe } from '@angular/common';
import {
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    input,
    output,
    signal,
    viewChild,
    viewChildren,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';

/** Third Party Imports */
import { Button, ButtonConfig, Modal, Popover, Skeleton } from '@ntv360/component-pantry';
import { catchError, debounceTime, distinctUntilChanged, EMPTY, map, of, switchMap } from 'rxjs';

/** Core Imports */
import { FolderContentsService } from '@core';

/** Shared Imports */
import { Logger, withLoading } from '@shared/utils';

/** Local Imports */
import {
    MOVE_FILES_CANCEL_BUTTON,
    MOVE_FILES_MODAL_WIDTH,
    MOVE_FILES_MOVE_BUTTON,
    MOVE_FILES_MOVE_BUTTON_DISABLED,
} from '../../constants';
import { ContentPreviewItem, UiMediaFolder } from '../../interfaces';
import { toContentPreview } from '../../utils/to-content-preview.util';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Folder names spelled out in the footer's "from …" text before collapsing into "+N more". */
const FOOTER_LOCATION_NAMES: number = 2;

/** Gap between "Current Location" chips, matching `gap-2` on `.move-files__location-chips`. */
const LOCATION_CHIP_GAP_PX: number = 8;

/** Idle time before the drilled-in folder's search box queries the API. */
const PREVIEW_SEARCH_DEBOUNCE_MS: number = 400;

/**
 * "Move Files" destination picker for media library contents.
 *
 * @description
 * Lists every folder as a possible destination. Clicking a row picks it as the
 * destination (highlights it, enables Move); clicking its chevron additionally drills
 * into a read-only preview of that folder's current contents via `GET /api/folder-contents`,
 * with a breadcrumb back to the list. The parent owns the actual move — this only
 * collects and emits the chosen destination.
 *
 * @example
 * <app-move-files-modal
 *     [isVisible]="showMoveFilesModal()"
 *     [folders]="folders()"
 *     [movingCount]="moveFilesContentIds().length"
 *     [currentLocationNames]="moveFilesCurrentFolderNames()"
 *     (confirmMove)="onConfirmMoveFiles($event)"
 *     (modalClose)="showMoveFilesModal.set(false)" />
 */
@Component({
    selector: 'app-move-files-modal',
    standalone: true,
    imports: [ModalCloseComponent, Modal, Button, Popover, Skeleton, UpperCasePipe],
    templateUrl: './move-files-modal.component.html',
    styleUrl: './move-files-modal.component.scss',
})
export class MoveFilesModalComponent {
    /** Folder contents service used to preview a folder's existing contents */
    private folderContentsService = inject(FolderContentsService);

    /** Whether the modal is visible */
    public isVisible = input.required<boolean>();

    /**
     * `move` places contents into one picked folder; `add` places them into every checked
     * folder (main grid's "Add To"); `remove` takes them out of the checked ones. Remove
     * mode drops duplicate checks — the parent passes the content's own folders as
     * {@link folders} so the list is what it can be removed from.
     */
    public mode = input<'move' | 'add' | 'remove'>('move');

    /** Add mode only: when clicking the Add To button, the title now says Move Files instaed of Add Files */
    public addAsMove = input<boolean>(false);

    /** Every folder listed as a possible move destination */
    public folders = input<UiMediaFolder[]>([]);

    /** Number of contents being moved, shown in the footer warning */
    public movingCount = input<number>(0);

    /** Ids of the contents being moved — checked against the destination for duplicates */
    public movingContentIds = input<string[]>([]);

    /** Whether {@link currentLocationNames} is still loading; shows chip skeletons */
    public isLoadingLocation = input<boolean>(false);

    /** Whether {@link folders} is still loading; shows folder-row skeletons */
    public isLoadingFolders = input<boolean>(false);

    /**
     * Add mode only: how many of the contents being added each folder already holds, keyed
     * by folder id. Rows with a count show an "already added" indicator.
     */
    public existingCounts = input<Record<string, number>>({});

    /** Placeholder rows for the loading folder list — six fill the 372px list */
    protected readonly folderRowSkeletons: number[] = [1, 2, 3, 4, 5, 6];

    /** Placeholder cards for the loading preview grid — three rows of six fill the card */
    protected readonly previewCardSkeletons: number[] = Array.from({ length: 18 }, (_, i) => i);

    /**
     * Names of every folder the moved content(s) currently belong to, shown in the
     * "Current Location" tag and footer. Empty when they belong to no folder yet — the
     * tag and the footer's "from" clause are both omitted in that case.
     *
     * In remove mode this is the one folder whose panel opened the modal, or empty when it
     * was opened from the main grid — the tag shows only in the first case.
     */
    public currentLocationNames = input<string[]>([]);

    /** Whether the parent's move request is in flight; drives the Move button's spinner */
    public isMoving = input<boolean>(false);

    /** Emits the chosen destination folder id when Move is confirmed */
    public confirmMove = output<string>();

    /** Add mode only: emits every folder checked to add the content to */
    public confirmAdd = output<string[]>();

    /** Remove mode only: emits every folder picked to remove the content from */
    public confirmRemove = output<string[]>();

    /** Emits the drilled-into folder's id when "VIEW FOLDER" is clicked */
    public viewFolder = output<string>();

    /** Emits when the modal is dismissed without moving */
    public modalClose = output<void>();

    /** Width handed to the pantry modal */
    protected resolvedWidth: string = MOVE_FILES_MODAL_WIDTH;

    /** Look of the cancel button */
    protected cancelButtonConfig: Partial<ButtonConfig> = MOVE_FILES_CANCEL_BUTTON;

    /** Look of the Move button */
    protected moveButtonConfig: Partial<ButtonConfig> = MOVE_FILES_MOVE_BUTTON;

    /** Look of the Move button while no destination is picked yet */
    protected moveButtonDisabledConfig: Partial<ButtonConfig> = MOVE_FILES_MOVE_BUTTON_DISABLED;

    /** Search term typed into the folder list search box */
    protected searchTerm = signal<string>('');

    /** Destination folder chosen by clicking a row */
    protected selectedFolderId = signal<string | null>(null);

    /** Add / remove modes: every folder row toggled on — the content goes into / out of all */
    protected checkedFolderIds = signal<Set<string>>(new Set<string>());

    /** Whether the folder rows toggle in a multi-selection rather than pick one destination */
    protected isMultiSelect = computed<boolean>(() => this.mode() !== 'move');

    /** Add / remove modes: whether every listed (search-filtered) folder is checked */
    protected isAllChecked = computed<boolean>(() => {
        const listed = this.filteredFolders();
        const checked = this.checkedFolderIds();
        return listed.length > 0 && listed.every((folder) => checked.has(folder.folderId));
    });

    /** Folder currently drilled into for the read-only content preview, or `null` for the list */
    protected previewFolderId = signal<string | null>(null);

    /** Contents loaded for the drilled-into folder's preview */
    protected previewContents = signal<ContentPreviewItem[]>([]);

    /** Whether the preview contents are loading */
    protected isLoadingPreview = signal<boolean>(false);

    /** Search term typed into the drilled-into folder's own content search box */
    protected previewSearchTerm = signal<string>('');

    /** Folders filtered by {@link searchTerm} */
    protected filteredFolders = computed<UiMediaFolder[]>(() => {
        const term = this.searchTerm().trim().toLowerCase();
        if (!term) return this.folders();
        return this.folders().filter((folder) => folder.name.toLowerCase().includes(term));
    });

    /**
     * Ids of the contents being moved that the drilled-into destination already holds.
     * Empty while that folder's contents are still loading.
     */
    protected duplicateContentIds = computed<Set<string>>(() => {
        // Removing from a folder the content is already in isn't a duplicate — it's the point.
        if (this.mode() === 'remove') return new Set<string>();
        const moving = new Set(this.movingContentIds());
        return new Set(
            this.previewContents()
                .map((item) => item.contentId)
                .filter((id) => moving.has(id)),
        );
    });

    /** Whether every content being moved is already in the destination — nothing to add */
    protected isAllDuplicates = computed<boolean>(
        () =>
            this.movingContentIds().length > 0 &&
            this.duplicateContentIds().size === this.movingContentIds().length,
    );

    /**
     * Whether Move can be confirmed: a destination is picked, its contents have loaded (so
     * duplicates are known), and at least one moved content isn't already there.
     */
    protected canConfirmMove = computed<boolean>(() => {
        // Add skips duplicates per folder on the parent side, so only a checked folder is needed.
        if (this.isMultiSelect()) return this.checkedFolderIds().size > 0;
        return !!this.selectedFolderId() && !this.isLoadingPreview() && !this.isAllDuplicates();
    });

    /**
     * Server-side matches for {@link previewSearchTerm} within the drilled-in folder, or
     * `null` when no search is active. Kept apart from {@link previewContents}, which stays
     * the whole folder — the count and duplicate detection must not shrink with a search.
     */
    private previewSearchResults = signal<ContentPreviewItem[] | null>(null);

    /** Whether a preview search request is pending (debounce window included) */
    protected isSearchingPreview = signal<boolean>(false);

    /** What the preview grid shows: search matches while searching, else the whole folder */
    protected filteredPreviewContents = computed<ContentPreviewItem[]>(
        () => this.previewSearchResults() ?? this.previewContents(),
    );

    /**
     * Footer's "from …" text — up to two folder names, then a "+N more" tail.
     * Empty string when {@link currentLocationNames} is empty; callers gate visibility on
     * that instead of on this being non-empty, since an empty array is the meaningful state.
     */
    protected locationSummary = computed<string>(() => {
        const names = this.currentLocationNames();
        const visible = names.slice(0, FOOTER_LOCATION_NAMES);
        const hiddenCount = names.length - visible.length;
        return hiddenCount > 0 ? `${visible.join(', ')} +${hiddenCount} more` : visible.join(', ');
    });

    /** Row the "Current Location" chips are fitted into */
    private locationChipsRef = viewChild<ElementRef<HTMLElement>>('locationChips');

    /** Off-screen copies of every chip, read for their rendered widths */
    private measuredLocationChips = viewChildren<ElementRef<HTMLElement>>('measuredLocationChip');

    /** Off-screen copy of the "+N More" chip, so its width can be reserved */
    private measuredLocationMore = viewChild<ElementRef<HTMLElement>>('measuredLocationMore');

    /** How many chips fit the row before "+N More"; `null` until first measured */
    private fittedLocationCount = signal<number | null>(null);

    /** Folder chips shown inline in the "Current Location" row; the rest go behind "+N More" */
    protected visibleLocationNames = computed<string[]>(() => {
        const fitted = this.fittedLocationCount();
        const names = this.currentLocationNames();
        return fitted === null ? names : names.slice(0, fitted);
    });

    /** How many current-location folders sit behind the "+N More" chip */
    protected hiddenLocationCount = computed<number>(
        () => this.currentLocationNames().length - this.visibleLocationNames().length,
    );

    /** The folder currently drilled into, resolved from {@link previewFolderId} */
    protected previewFolder = computed<UiMediaFolder | null>(() => {
        const folderId = this.previewFolderId();
        if (!folderId) return null;
        return this.folders().find((folder) => folder.folderId === folderId) ?? null;
    });

    /**
     * Wires the modal's reactive behaviour: resets on every open, runs the drilled-in
     * folder's debounced search, and keeps the "Current Location" chips fitted to their row.
     */
    constructor() {
        effect(() => {
            if (this.isVisible()) this.resetState();
        });

        /**
         * Searches the drilled-in folder through `GET /api/folders/:id/contents?search=`.
         * An empty term drops back to the whole folder with no request.
         */
        toObservable(this.previewSearchTerm)
            .pipe(
                map((term) => term.trim()),
                debounceTime(PREVIEW_SEARCH_DEBOUNCE_MS),
                distinctUntilChanged(),
                switchMap((term) => {
                    const folderId = this.previewFolderId();
                    if (!term || !folderId) return of(null);

                    return this.folderContentsService.getByFolder(folderId, undefined, term).pipe(
                        map((contents) => contents.map(toContentPreview)),
                        catchError((error: unknown) => {
                            Logger.error(
                                'MoveFilesModalComponent',
                                'error searching folder preview',
                                error,
                            );
                            return of([] as ContentPreviewItem[]);
                        }),
                    );
                }),
                takeUntilDestroyed(),
            )
            .subscribe((results) => {
                this.previewSearchResults.set(results);
                this.isSearchingPreview.set(false);
            });

        /**
         * Re-fits the "Current Location" chips whenever the row appears, its folders change,
         * or the row is resized — so every chip that fits is shown before "+N More".
         */
        let observer: ResizeObserver | undefined;
        effect((onCleanup) => {
            const row = this.locationChipsRef()?.nativeElement;
            this.currentLocationNames();
            this.measuredLocationChips();

            this.fittedLocationCount.set(null);
            if (!row || typeof ResizeObserver === 'undefined') return;

            // Measure after this render so the off-screen copies carry the new names.
            const frame = requestAnimationFrame(() => this.fitLocationChips());
            observer = new ResizeObserver(() => this.fitLocationChips());
            observer.observe(row);

            onCleanup(() => {
                cancelAnimationFrame(frame);
                observer?.disconnect();
            });
        });

        inject(DestroyRef).onDestroy(() => observer?.disconnect());
    }

    /**
     * Counts how many chips fit the "Current Location" row. When they don't all fit, the
     * "+N More" chip's width is reserved first, so it never gets pushed out itself.
     */
    private fitLocationChips(): void {
        const row = this.locationChipsRef()?.nativeElement;
        if (!row) return;

        const available = row.clientWidth;
        const widths = this.measuredLocationChips().map((chip) => chip.nativeElement.offsetWidth);
        const allWidth = widths.reduce(
            (total, width, index) => total + width + (index > 0 ? LOCATION_CHIP_GAP_PX : 0),
            0,
        );

        if (allWidth <= available) {
            this.fittedLocationCount.set(widths.length);
            return;
        }

        let used = this.measuredLocationMore()?.nativeElement.offsetWidth ?? 0;
        let count = 0;
        for (const width of widths) {
            const next = used + LOCATION_CHIP_GAP_PX + width;
            if (next > available) break;
            used = next;
            count++;
        }

        this.fittedLocationCount.set(count);
    }

    /**
     * Picks a folder row as the move destination and drills into its read-only content
     * preview (breadcrumb + contents), same as clicking its chevron.
     *
     * @param folder - The clicked folder row.
     */
    protected onSelectFolder(folder: UiMediaFolder): void {
        this.selectedFolderId.set(folder.folderId);
        this.previewFolderId.set(folder.folderId);
        this.clearPreviewSearch();
        this.loadPreviewContents(folder.folderId);
    }

    /**
     * Returns from the content preview back to the folder list.
     */
    protected onBackToFolderList(): void {
        this.previewFolderId.set(null);
        this.previewContents.set([]);
        this.clearPreviewSearch();
    }

    /**
     * Updates the drilled-into folder's own content search term.
     *
     * @param value - Raw text typed into the preview's search box.
     */
    protected onPreviewSearch(value: string): void {
        const hasTerm = !!value.trim();
        this.previewSearchTerm.set(value);

        // Flag the search on the keystroke so the debounce window shows as loading too;
        // clearing the box drops straight back to the whole folder.
        this.isSearchingPreview.set(hasTerm);
        if (!hasTerm) this.previewSearchResults.set(null);
    }

    /**
     * Updates the folder-list search term.
     *
     * @param value - Raw text typed into the search box.
     */
    protected onSearch(value: string): void {
        this.searchTerm.set(value);
    }

    /**
     * Dismisses the modal without moving anything.
     */
    protected onCancel(): void {
        this.modalClose.emit();
    }

    /**
     * Emits the chosen destination, unless none has been picked yet.
     */
    protected onConfirmMove(): void {
        if (!this.canConfirmMove()) return;

        if (this.mode() === 'remove') {
            this.confirmRemove.emit([...this.checkedFolderIds()]);
            return;
        }

        if (this.mode() === 'add') {
            this.confirmAdd.emit([...this.checkedFolderIds()]);
            return;
        }

        const folderId = this.selectedFolderId();
        if (folderId) this.confirmMove.emit(folderId);
    }

    /**
     * A folder row was clicked: add / remove modes toggle it in the multi-selection, move
     * mode picks it as the destination and opens its preview.
     *
     * @param folder - The clicked folder row.
     */
    protected onRowClick(folder: UiMediaFolder): void {
        if (!this.isMultiSelect()) {
            this.onSelectFolder(folder);
            return;
        }

        this.checkedFolderIds.update((ids) => {
            const next = new Set(ids);
            if (next.has(folder.folderId)) next.delete(folder.folderId);
            else next.add(folder.folderId);
            return next;
        });
    }

    /**
     * Add / remove modes: checks every listed (search-filtered) folder, or unchecks them all
     * when they're already checked.
     */
    protected onToggleSelectAll(): void {
        const listedIds = this.filteredFolders().map((folder) => folder.folderId);
        const selectAll = !this.isAllChecked();

        this.checkedFolderIds.update((ids) => {
            const next = new Set(ids);
            for (const id of listedIds) {
                if (selectAll) next.add(id);
                else next.delete(id);
            }
            return next;
        });
    }

    /**
     * Whether a folder row renders as selected — any toggled row in add / remove modes,
     * the single destination in move mode.
     *
     * @param folderId - The row's folder id.
     */
    protected isRowSelected(folderId: string): boolean {
        return this.isMultiSelect()
            ? this.checkedFolderIds().has(folderId)
            : this.selectedFolderId() === folderId;
    }

    /**
     * Resets the picker back to its initial list view for a fresh open.
     */
    private resetState(): void {
        this.searchTerm.set('');
        this.selectedFolderId.set(null);
        this.checkedFolderIds.set(new Set<string>());
        this.previewFolderId.set(null);
        this.previewContents.set([]);
        this.clearPreviewSearch();
    }

    /** Empties the drilled-in folder's search box and drops any results it fetched. */
    private clearPreviewSearch(): void {
        this.previewSearchTerm.set('');
        this.previewSearchResults.set(null);
        this.isSearchingPreview.set(false);
    }

    /**
     * Loads a folder's existing contents for the read-only preview grid.
     *
     * @param folderId - The folder to preview.
     */
    private loadPreviewContents(folderId: string): void {
        this.folderContentsService
            .getByFolder(folderId)
            .pipe(
                withLoading(this.isLoadingPreview),
                catchError((error: unknown) => {
                    Logger.error('MoveFilesModalComponent', 'error loading folder preview', error);
                    return EMPTY;
                }),
            )
            .subscribe((contents) => this.previewContents.set(contents.map(toContentPreview)));
    }
}
