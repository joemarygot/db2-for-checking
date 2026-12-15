/** Angular Imports */
import { formatDate } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    input,
    signal,
    untracked,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import {
    catchError,
    EMPTY,
    forkJoin,
    from,
    map,
    mergeMap,
    Observable,
    of,
    Subscription,
    switchMap,
    toArray,
} from 'rxjs';

/** Third Party Imports */
import {
    Button,
    Checkbox,
    Popover,
    ThumbnailItem,
    ThumbnailItemComponent,
    ThumbnailItemSelectionEvent,
} from '@ntv360/component-pantry';

/** Core Imports */
import {
    AddContentStepsService,
    ApiBlock,
    ApiBlockContent,
    ApiPagination,
    ApiPlaylistContent,
    ApiPlaylistContentEntry,
    ApiPlaylistContentSchedule,
    ApiPlaylistContentSettings,
    ApiPlaylistContentSettingsSchedule,
    BlocksService,
    NewScreenSelectedContent,
    PlaylistScreensService,
    PlaylistsService,
} from '@core';
import {
    AssignPlaylistContentItemDto,
    AssignPlaylistContentScheduleDto,
    BulkUpdatePlaylistContentSettingsDto,
    EditPlaylistContentDto,
    UpdatePlaylistContentScheduleDto,
} from '@core/dto';
import { ContentScheduleRepeat } from '@core/services/content-schedules/content-schedules.interfaces';

/** Shared Imports */
import {
    BaseQueryParams,
    FilterDropdownComponent,
    FilterOption,
    SearchbarComponent,
} from '@shared';
import {
    BlockCardComponent,
    ButtonComponent,
    EmptyComponent,
    ThumbnailSkeletonComponent,
} from '@shared/components';
import { AuthLoaderComponent } from '@shared/components/auth-loader/auth-loader.component';
// Direct path, not the `@shared/components` barrel — see the note at the top of
// `shared/components/index.ts`.
import { AddContentComponent } from '@shared/components/modals/add-content/add-content.component';
import {
    buildEditBlockPayload,
    getApiErrorMessage,
    getScheduleError,
    mapDraftItemsToScreenContents,
    mapScheduleToDraft,
} from '@shared/components/modals/add-content/add-content.utils';
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
import { ToastService } from '@shared/components/toast/toast.service';
import {
    fetchAllBatch,
    formatLongDuration,
    getContentType,
    getFileTypes,
    getFilterChipBackground,
    getFilterChipColor,
    resolveNextCopyName,
    withLoading,
} from '@shared/utils';

/** Local Imports */
import { UiThumbnailContent } from '@features/media-library/interfaces';
import {
    ContentSettingsModalComponent,
    PlaylistSettingsContentComponent,
    QuickMoveModalComponent,
} from '@features/playlists/components/ui';
import {
    BLOCK_CARD_MENU_OPTIONS,
    BULK_MODIFY_MODAL_TITLE,
    BULK_MODIFY_SAVE_ERROR,
    BULK_MODIFY_SETTINGS_CONCURRENCY,
    MODIFY_BLOCK_NOTE,
    PLAYLIST_CARD_DRAG_TYPE,
    PLAYLIST_CONTENT_LIST_COLUMNS,
    PLAYLIST_CONTENT_LIST_FULLSCREEN_ICONS,
    PLAYLIST_CONTENT_TYPE_FILTER_ID,
    PLAYLIST_FILTERS_GROUP,
    PLAYLIST_SCHEDULE_LEGEND,
    PLAYLIST_SCHEDULE_STATUS_FILTER_ID,
    PLAYLIST_SLOT_DURATION_SECONDS,
    PLAYLIST_SLOT_NAME,
    PROGRAMMATIC_VENDOR_ID_KEY,
    SINGLE_CARD_MENU_OPTIONS,
    SLOT_CARD_MENU_OPTIONS,
} from '@features/playlists/constants';
import type {
    AddContentData,
    ContentResultModal,
    PlaylistBulkSettingsSave,
    PlaylistBulkSettingsSeed,
    PlaylistContentSettingsById,
    PlaylistContentSettingsRequest,
    PlaylistSettingsData,
    PlaylistSettingsField,
    PlaylistWhitelistByContent,
    UiCardMenuOption,
    UiPlaylistBlockCard,
    UiPlaylistBlockColor,
    UiPlaylistBlockDetails,
    UiPlaylistCard,
    UiPlaylistGridCell,
    UiPlaylistLibraryItem,
    UiPlaylistProgrammaticFill,
    UiPlaylistSingleCard,
    UiPlaylistToolbarAction,
    UiScheduleLegendItem,
} from '@features/playlists/interfaces';
import {
    getScheduleTone,
    PLAYLIST_TONE_COLORS,
} from '@features/playlists/utils/schedule-status.util';
import { PlaylistContentLibraryComponent } from '../../content-library/playlist-content-library.component';

/**
 * Content Management tab of the single playlist page: the Media Contents toolbar (filter, search,
 * Mark All, bulk actions, view toggle), the content grid, and its pagination.
 */
/** Result modal shown when a Block cannot be duplicated */
const DUPLICATE_BLOCK_ERROR = {
    type: 'error' as const,
    title: 'Duplicate Failed',
    message: 'An error occurred while duplicating the block. Please try again.',
};

/**
 * Page size Reorder fetches the whole playlist at, the same way single-channel's own Reorder
 * does — high enough that no real playlist exceeds it, so the grid has nothing left to page in
 * while dragging.
 */
const REORDER_FETCH_LIMIT: number = 2000;

@Component({
    selector: 'app-playlist-content-management',
    imports: [
        AddContentComponent,
        AuthLoaderComponent,
        BlockCardComponent,
        Button,
        Checkbox,
        ConfirmationModalComponent,
        ContentSettingsModalComponent,
        EmptyComponent,
        FilterDropdownComponent,
        PlaylistContentLibraryComponent,
        Popover,
        QuickMoveModalComponent,
        SearchbarComponent,
        ThumbnailItemComponent,
        ThumbnailSkeletonComponent,
    ],
    templateUrl: './playlist-content-management.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './playlist-content-management.component.scss',
})
export class PlaylistContentManagementComponent {
    /** Service in managing playlist and API calls */
    private playlistsService = inject(PlaylistsService);

    /** Loads the licenses assigned to the playlist, which Bulk Modify narrows Play Where to */
    private playlistScreensService = inject(PlaylistScreensService);

    /** Resolves the name and totals of the Blocks a playlist points to */
    private blocksService = inject(BlocksService);

    /** Holds the Swap Content picker's selection, cleared once a swap succeeds */
    private addContentStepsService = inject(AddContentStepsService);

    /** Dealer the playlist belongs to, handed to the content library sidebar */
    public dealerId = input<string | null>(null);

    /** Provides the playlist id of the page this tab sits on */
    private route = inject(ActivatedRoute);

    /** Id of the playlist this tab sits on, handed to the Modify Block wizard's Settings step */
    protected playlistId = this.route.snapshot.paramMap.get('id');

    /** Scopes Fullscreen, Settings and Quick Move save requests to the component lifecycle */
    private destroyRef = inject(DestroyRef);

    /** Column headings of the list view, between the checkbox and Actions columns */
    protected readonly listColumns = PLAYLIST_CONTENT_LIST_COLUMNS;

    /** Sprite ids of the list view's fullscreen on/off icons */
    protected readonly listFullscreenIcons = PLAYLIST_CONTENT_LIST_FULLSCREEN_ICONS;

    /** Schedule colour legend shown in the Media Contents header */
    protected readonly scheduleLegend: UiScheduleLegendItem[] = PLAYLIST_SCHEDULE_LEGEND;

    /** "Filter by" options (Content Type and Content Schedule Status) */
    protected readonly contentFiltersGroup: FilterOption[] =
        structuredClone(PLAYLIST_FILTERS_GROUP);

    /** Title of the Settings modal when Bulk Modify opens it */
    protected readonly bulkModifyTitle: string = BULK_MODIFY_MODAL_TITLE;

    /** Layout of the Media Contents section: `grid` cards or a `list` of rows */
    protected viewMode = signal<'grid' | 'list'>('grid');

    /** Selected Content Type filter value (`all` applies no filter) */
    protected contentTypeFilter = signal<string>('all');

    /** Selected Content Schedule Status filter value (`all` applies no filter) */
    protected scheduleStatusFilter = signal<string>('all');

    /** Ids of the content cards currently checked for a bulk action */
    protected selectedContentIds = signal<Set<string>>(new Set());

    /** Whether Mark All is active, i.e. its label reads "Unmark All" */
    protected isMarkAllActive = signal<boolean>(false);

    /** Cards shown in the Media Contents grid, in the playlist's display order */
    protected cards = signal<UiPlaylistCard[]>([]);

    /** Columns of the Media Contents grid */
    protected readonly gridColumns: number = 8;

    /**
     * Index of the Block being hovered. Held here, not left to `:hover`, so that a Block that wraps
     * onto the next row is dimmed as a whole when either of its pieces is hovered.
     */
    protected hoveredBlockIndex = signal<number | null>(null);

    /**
     * Key of the Block piece ({@link UiPlaylistGridCell.key}) the pointer is actually on. Used to pick
     * which piece of a Block that is cut shows the overlay's name and menu — see {@link overlayTargetKey}.
     */
    protected hoveredSegmentKey = signal<string | null>(null);

    /** Whether the Reorder button is on, which lets the cards be dragged to new positions */
    protected isReorderMode = signal<boolean>(false);

    /** Whether Reorder's full-content fetch is in flight — see {@link onStartReorder} */
    protected isPreparingReorder = signal<boolean>(false);

    /** The saved order, captured when Reorder turns on so Cancel can restore it. */
    private reorderSnapshot: UiPlaylistCard[] | null = null;

    /** Cards staged from Save, awaiting confirmation in the Reorder confirm modal — null when idle */
    protected pendingReorderCards = signal<UiPlaylistCard[] | null>(null);

    /** Whether the previewed order is being saved via the reorder endpoint */
    protected isSavingReorder = signal<boolean>(false);

    /** Whether dragging has actually moved a card since Reorder turned on — gates Save */
    protected hasReorderChanges = computed<boolean>(() => {
        if (!this.reorderSnapshot) return false;

        const current = this.cards();
        const snapshot = this.reorderSnapshot;
        return (
            current.length !== snapshot.length ||
            current.some((card, index) => card.id !== snapshot[index].id)
        );
    });

    /** Shown once Save persists the new order */
    protected showReorderSuccessModal = signal<boolean>(false);

    /**
     * Whether cards can be dragged: Reorder is on and nothing narrows the list. A search or filter
     * shows only some of the cards, so a position among them would not mean one in the playlist.
     */
    protected canReorder = computed<boolean>(() => this.isReorderMode() && !this.isNarrowed());

    /** Id of the card being dragged to a new position, or null when none is */
    protected draggedCardId = signal<string | null>(null);

    /**
     * The library row being dragged in from the sidebar, or null when none is. Set the moment the
     * drag starts (see {@link onLibraryDragStart}) rather than read from the drag data on hover,
     * since a browser only allows reading that on drop.
     */
    protected draggedLibraryItem = signal<UiPlaylistLibraryItem | null>(null);

    /** Sentinel id of the placeholder card that previews a library row being dragged in. */
    protected readonly LIBRARY_PREVIEW_ID = '__library-drag-preview__';

    /**
     * Whether a cell is the one standing in for whatever is being dragged: the card itself while
     * moving it, or the placeholder while a library row previews at that position. Drawn the same
     * faded, dashed way either way (see `.is-dragging`).
     *
     * @param cardId - Id of the cell's card.
     */
    protected isPreviewedCard(cardId: string): boolean {
        return cardId === this.draggedCardId() || cardId === this.LIBRARY_PREVIEW_ID;
    }

    /**
     * Where the card being moved or added would land among the others if dropped now — shared by
     * an existing card being reordered and a library row being dragged in, since only one of those
     * can be happening at a time.
     */
    protected reorderIndex = signal<number | null>(null);

    /**
     * The cards in the order the grid draws them. While a card is dragged, or a library row is
     * dragged in, that is the order it would have if dropped where it is hovering — the same live
     * preview for both: the moved or new card sits at that position and the Blocks around it
     * re-wrap to fit.
     */
    protected displayCards = computed<UiPlaylistCard[]>(() => {
        const cards = this.cards();
        const to = this.reorderIndex();
        if (to === null) return cards;

        const draggedId = this.draggedCardId();
        if (draggedId !== null) {
            const from = cards.findIndex((card) => card.id === draggedId);
            if (from < 0) return cards;

            const others = cards.filter((_, index) => index !== from);
            return [...others.slice(0, to), cards[from], ...others.slice(to)];
        }

        const libraryItem = this.draggedLibraryItem();
        if (libraryItem) {
            const preview = this.toPreviewCard(libraryItem);
            return [...cards.slice(0, to), preview, ...cards.slice(to)];
        }

        return cards;
    });

    /**
     * The boxes the grid draws, in reading order. A Block that does not fit in what is left of its
     * row is cut at the last item that does, and carries on at the start of the next row.
     */
    protected gridCells = computed<UiPlaylistGridCell[]>(() => {
        const columns = this.gridColumns;
        const cells: UiPlaylistGridCell[] = [];
        let used = 0;

        // A cell is keyed by its card, not by where it sits, so moving a card moves its element
        // instead of recreating it — a card being dragged has to stay in the page for the drag to
        // end properly. Cards that share an id (the entries of one playlist item) are told apart by
        // their order among them.
        const seen = new Map<string, number>();
        const keyOf = (id: string): string => {
            const count = (seen.get(id) ?? 0) + 1;
            seen.set(id, count);
            return count === 1 ? id : `${id}#${count}`;
        };

        this.displayCards().forEach((card, index) => {
            const key = keyOf(card.id);

            if (card.kind === 'single') {
                cells.push({ kind: 'single', key, index, card });
                used = (used + 1) % columns;
                return;
            }

            const split = this.splitBlock(card, columns, used);
            const segments = split.segments;
            used = split.used;
            segments.forEach((segment, part) => {
                cells.push({
                    kind: 'block',
                    key: `${key}-${part}`,
                    index,
                    card,
                    items: segment.items,
                    span: segment.span,
                    part:
                        segments.length === 1
                            ? 'whole'
                            : part === 0
                              ? 'start'
                              : part === segments.length - 1
                                ? 'end'
                                : 'middle',
                });
            });
        });

        return cells;
    });

    /** Controls the loading state of the contents */
    protected isLoadingContents = signal<boolean>(false);

    /** Id of the video card playing in its own thumbnail in the list view, or null when none is */
    protected playingCardId = signal<string | null>(null);

    /** The card whose 3-dot menu is open, which decides the options the menu lists */
    protected menuCard = signal<UiPlaylistCard | null>(null);

    /** Whether the 3-dot menu is open */
    protected isCardMenuOpen = signal<boolean>(false);

    /** The piece of a Block whose 3-dot button opened the menu, which keeps the overlay on it */
    protected menuSegmentKey = signal<string | null>(null);

    /**
     * Whether a card is the one whose 3-dot menu is open. Such a card stays in its hovered look,
     * because opening the menu moves the pointer off the card and onto the menu.
     *
     * @param card - The card to check.
     */
    protected isMenuOwner(card: UiPlaylistCard): boolean {
        return this.isCardMenuOpen() && this.menuCard()?.id === card.id;
    }

    /**
     * Records the pointer entering or leaving one piece of a Block, so {@link hoveredBlockIndex}
     * dims the whole Block while {@link hoveredSegmentKey} tracks which piece to show the overlay's
     * name and menu on (see {@link overlayTargetKey}).
     *
     * @param hovered - Whether the pointer is on this piece.
     * @param cell - The grid cell for this piece.
     */
    protected onBlockHover(hovered: boolean, cell: UiPlaylistGridCell): void {
        this.hoveredBlockIndex.set(hovered ? cell.index : null);

        if (this.isMenuOwner(cell.card)) return;

        if (hovered) {
            this.hoveredSegmentKey.set(cell.key);
        } else if (this.hoveredSegmentKey() === cell.key) {
            this.hoveredSegmentKey.set(null);
        }
    }

    /**
     * Key of the piece of a Block that should show the overlay's name and menu: the piece the
     * pointer is on, unless it holds only one item and another piece holds more — then the fuller
     * piece shows it instead. With nothing hovered, no piece shows it, unless the menu stayed open
     * from a previous hover, in which case the fullest piece keeps it.
     *
     * @param cell - The hovered piece's sibling cell whose Block is being checked.
     */
    protected overlayTargetKey(cell: UiPlaylistGridCell & { kind: 'block' }): string | null {
        return this.overlayTargetKeys().get(cell.index) ?? null;
    }

    /**
     * The overlay's piece for every Block, keyed by the Block's index. Worked out once per hover
     * or menu change rather than once per piece on every check, which scanned the whole grid for
     * each piece and made hovering lag on long playlists.
     */
    private overlayTargetKeys = computed<Map<number, string | null>>(() => {
        const segmentsByBlock = new Map<number, (UiPlaylistGridCell & { kind: 'block' })[]>();
        for (const cell of this.gridCells()) {
            if (cell.kind !== 'block') continue;
            const segments = segmentsByBlock.get(cell.index);
            if (segments) segments.push(cell);
            else segmentsByBlock.set(cell.index, [cell]);
        }

        const hoveredKey = this.hoveredSegmentKey();
        const menuKey = this.menuSegmentKey();
        const keys = new Map<number, string | null>();
        segmentsByBlock.forEach((segments, index) =>
            keys.set(index, this.pickOverlayKey(segments, hoveredKey, menuKey)),
        );
        return keys;
    });

    /**
     * Picks the piece of one Block that shows the overlay, as {@link overlayTargetKey} describes.
     *
     * @param segments - The Block's pieces, in order.
     * @param hoveredKey - Key of the piece the pointer is on, if any.
     * @param menuKey - Key of the piece the open menu was opened from, if any.
     * @returns The piece's key, or null when none shows it.
     */
    private pickOverlayKey(
        segments: (UiPlaylistGridCell & { kind: 'block' })[],
        hoveredKey: string | null,
        menuKey: string | null,
    ): string | null {
        const isMenuOwner = this.isMenuOwner(segments[0].card);
        if (isMenuOwner && menuKey) return menuKey;

        if (segments.length <= 1) return segments[0]?.key ?? null;

        const fullest = segments.reduce((a, b) => (b.items.length > a.items.length ? b : a));
        const hovered = segments.find((segment) => segment.key === hoveredKey);

        if (hovered) {
            return hovered.items.length <= 1 && fullest.key !== hovered.key
                ? fullest.key
                : hovered.key;
        }

        return isMenuOwner ? fullest.key : null;
    }

    /**
     * Options of the open 3-dot menu: a Block's and an empty slot's differ from an Image or Video's.
     * Fullscreen is not one of them — it has its own icon (see {@link onFullscreenIconClick}).
     */
    protected menuOptions = computed<UiCardMenuOption[]>(() => {
        const card = this.menuCard();
        if (card?.kind === 'block') return BLOCK_CARD_MENU_OPTIONS;
        if (card && this.isSlotCard(card)) return SLOT_CARD_MENU_OPTIONS;
        return SINGLE_CARD_MENU_OPTIONS;
    });

    /**
     * The draft Configure Slot's picker opens on: for a slot already filled, its pick on the tab it
     * came from, so the picker reopens there with it selected; nothing for an empty slot.
     */
    protected slotPickerDraft = computed<Partial<AddContentData> | null>(() => {
        const pick = this.slotToFill()?.slotPick;
        if (!pick) return null;
        return { selectedContents: { selectedItems: [pick.item], tabId: pick.tabId } };
    });

    /** Posts the "slot filled" confirmation after Configure Slot. */
    private toastService = inject(ToastService);

    /**
     * The slot Configure Slot's asset picker is open for — empty, or filled with a programmatic
     * vendor — or null while it is closed.
     */
    protected slotToFill = signal<UiPlaylistSingleCard | null>(null);

    /** Counts the slots added, so each one gets its own id */
    private slotCount: number = 0;

    /**
     * Whether a card is an empty slot added through Add Slot.
     *
     * @param card - Any card of the grid.
     */
    protected isSlot(card: UiPlaylistCard): card is UiPlaylistSingleCard & { isSlot: true } {
        return card.kind === 'single' && card.isSlot === true;
    }

    /**
     * Whether a card is a slot filled with a programmatic ad vendor from Configure Slot.
     *
     * @param card - Any card of the grid.
     */
    protected isProgrammatic(
        card: UiPlaylistCard,
    ): card is UiPlaylistSingleCard & { programmatic: UiPlaylistProgrammaticFill } {
        return card.kind === 'single' && !!card.programmatic;
    }

    /**
     * Whether a card has no media of its own — an empty slot, or one filled with a programmatic
     * vendor. Those stay out of selection and Settings, and keep the slot's menu so Modify can
     * fill them again.
     *
     * @param card - Any card of the grid.
     */
    protected isPlaceholder(card: UiPlaylistCard): boolean {
        return this.isSlot(card) || this.isProgrammatic(card);
    }

    /**
     * Whether a card is a slot, empty or filled through Configure Slot — the cards that keep the
     * slot's menu, so Modify can fill them again.
     *
     * @param card - Any card of the grid.
     */
    protected isSlotCard(card: UiPlaylistCard): card is UiPlaylistSingleCard {
        return card.kind === 'single' && (card.isSlot === true || !!card.slotPick);
    }

    /** The card Quick Move is open for, with the 1-based position it held when the modal opened, or null while the modal is closed. */
    protected quickMove = signal<{ card: UiPlaylistSingleCard; position: number } | null>(null);

    /** True while the Quick Move reorder request is in flight */
    protected isQuickMoving = signal<boolean>(false);

    /** Message shown in the Quick Move modal when the reorder request failed */
    protected quickMoveError = signal<string | null>(null);

    /** The card the Settings modal is open for, or null while the modal is closed. */
    protected contentSettingsCard = signal<UiPlaylistSingleCard | null>(null);

    /**
     * The open card's playlist-content id, whose Play Where whitelist
     * {@link settingsLicensesResource} loads; undefined while the modal is closed.
     */
    private settingsLicenseRequest = computed<string | undefined>(
        () => this.contentSettingsCard()?.id,
    );

    /**
     * The open card's saved Play Where whitelist, so Settings opens with the right toggles already
     * on instead of always starting blank.
     */
    protected settingsLicensesResource = rxResource<PlaylistWhitelistByContent, string | undefined>(
        {
            params: () => this.settingsLicenseRequest(),
            stream: ({ params }) => (params ? this.getWhitelistedLicenseIds([params]) : of({})),
        },
    );

    /** Values the Settings form is seeded with — the card's own settings plus its fetched whitelist. */
    protected contentSettingsInitialData = computed<PlaylistSettingsData | null>(() => {
        const card = this.contentSettingsCard();
        if (!card) return null;

        const licenses = this.settingsLicensesResource.hasValue()
            ? (this.settingsLicensesResource.value()[card.id] ?? [])
            : [];
        return this.toSettingsData(card, licenses);
    });

    /** True while the Settings save request is in flight */
    protected isSavingSettings = signal<boolean>(false);

    /** Message shown in the Settings modal when the save request failed */
    protected settingsSaveError = signal<string | null>(null);

    /** Single contents Bulk Modify is open for, minus any removed from its grid; null while closed */
    protected bulkModifyCards = signal<UiPlaylistSingleCard[] | null>(null);

    /** True while Bulk Modify's save request is in flight */
    protected isSavingBulkModify = signal<boolean>(false);

    /** Message shown in the Bulk Modify modal when the save request failed */
    protected bulkModifySaveError = signal<string | null>(null);

    /** The items Bulk Modify opened on, whose saved settings are loaded; undefined while closed */
    private bulkModifySettingsRequest = signal<PlaylistContentSettingsRequest | undefined>(
        undefined,
    );

    /** Each Bulk Modify item's saved settings from the settings endpoint, keyed by playlist-content id */
    protected bulkModifySettingsResource = rxResource<
        PlaylistContentSettingsById,
        PlaylistContentSettingsRequest | undefined
    >({
        params: () => this.bulkModifySettingsRequest(),
        stream: ({ params }) => this.getContentSettingsById(params),
    });

    /** The remaining bulk items' shared values and the settings that differ across them */
    private bulkModifySettings = computed<PlaylistBulkSettingsSeed | null>(() => {
        const cards = this.bulkModifyCards();
        const settingsById = this.bulkModifySettingsResource.hasValue()
            ? this.bulkModifySettingsResource.value()
            : null;
        return cards ? this.toBulkSettings(cards, settingsById) : null;
    });

    /** Values Bulk Modify's form is seeded with */
    protected bulkModifyInitialData = computed<PlaylistSettingsData | null>(
        () => this.bulkModifySettings()?.initialData ?? null,
    );

    /** Settings shown as Mixed in Bulk Modify */
    protected bulkModifyMixedFields = computed<PlaylistSettingsField[]>(
        () => this.bulkModifySettings()?.mixedFields ?? [],
    );

    /** Whether the Swap Content modal is open */
    protected showSwapContentModal = signal<boolean>(false);

    /** The single content card the Swap Content modal replaces, once a pick is confirmed */
    protected swapTargetCard = signal<UiPlaylistSingleCard | null>(null);

    /** Whether the "Content Swapped" success modal is open */
    protected showSwapSuccessModal = signal<boolean>(false);

    /**
     * The asset picked in the Swap Content modal, awaiting confirmation. While set, the "Swap
     * Content?" confirmation shows on top of the still-open picker.
     */
    protected pendingSwapAsset = signal<NewScreenSelectedContent | null>(null);

    /** True while a confirmed swap's request is in flight; drives the confirm button's spinner. */
    protected isSwapping = signal<boolean>(false);

    /** Why the last swap failed, shown in the "Swap Failed" modal; null while there is none. */
    protected swapError = signal<string | null>(null);

    /** Confirmation body naming the content being replaced and its replacement. */
    protected swapConfirmMessage = computed<string>(() => {
        const current = this.swapTargetCard()?.name ?? 'this content';
        const replacement = this.pendingSwapAsset()?.title ?? 'the selected asset';
        return `Replace <strong>${current}</strong> with <strong>${replacement}</strong>? It keeps its position in the playlist.`;
    });

    /** Whether the "Settings Saved" success modal is open */
    protected showSettingsSuccessModal = signal<boolean>(false);

    /** Whether the "Fullscreen Updated" success modal is open */
    protected showFullscreenSuccessModal = signal<boolean>(false);

    /** Message of the "Fullscreen Updated" success modal, naming the way Fullscreen was flipped */
    protected fullscreenSuccessMessage = signal<string>('');

    /**
     * The single content card queued for a Fullscreen flip, once its fullscreen icon is clicked —
     * ON when it is off, OFF when it is on. Stays set, with {@link isTogglingFullscreen} true, for
     * the length of the confirmed request — see {@link onConfirmFullscreen}.
     */
    protected fullscreenTargetCard = signal<UiPlaylistSingleCard | null>(null);

    /** Whether the Fullscreen toggle's API call is in flight, once confirmed. */
    protected isTogglingFullscreen = signal<boolean>(false);

    /** Why the last Fullscreen change failed, shown in the "Fullscreen Failed" modal; null while there is none. */
    protected fullscreenError = signal<string | null>(null);

    /** Copy of the Fullscreen confirmation, worded for turning it on or off the queued card. */
    protected fullscreenConfirm = computed(() => {
        const card = this.fullscreenTargetCard();
        const name = card?.name ?? 'this content';

        return card?.isFullscreen
            ? {
                  title: 'Unset Fullscreen?',
                  message: `Are you sure you want to unset <strong>${name}</strong> from fullscreen?`,
                  confirmText: 'Unset Fullscreen',
              }
            : {
                  title: 'Set to Fullscreen?',
                  message: `Are you sure you want to set <strong>${name}</strong> to fullscreen?`,
                  confirmText: 'Set Fullscreen',
              };
    });

    /** The single content card queued for removal, once "Remove" is picked from its menu. */
    protected deleteTargetCard = signal<UiPlaylistSingleCard | null>(null);

    /** Whether the delete confirmation modal is open. */
    protected showDeleteConfirmModal = signal<boolean>(false);

    /** True while the delete request is in flight, driving the confirm button's spinner. */
    protected isDeletingContent = signal<boolean>(false);

    /** Whether the "Content Moved" success modal is open */
    protected showQuickMoveSuccessModal = signal<boolean>(false);

    /**
     * Every single card the Settings modal's media carousel can step through, flattened out of
     * both the top-level grid and any Block's items, in the same order they're addressable from
     * their own 3-dot menu.
     */
    protected settingsCarousel = computed<UiPlaylistSingleCard[]>(() => {
        const result: UiPlaylistSingleCard[] = [];
        for (const card of this.cards()) {
            // A slot, empty or programmatic, has no media and no Settings of its own to page through.
            if (this.isPlaceholder(card)) continue;
            if (card.kind === 'single') result.push(card);
            else result.push(...card.items);
        }
        return result;
    });

    /** Where the Settings modal's current card sits in {@link settingsCarousel}, or -1 while closed. */
    protected settingsCarouselIndex = computed<number>(() => {
        const card = this.contentSettingsCard();
        if (!card) return -1;
        return this.settingsCarousel().indexOf(card);
    });

    /** Whether the Settings modal's media carousel has something before the current card. */
    protected canNavigatePrevSettings = computed<boolean>(() => this.settingsCarouselIndex() > 0);

    /** Whether the Settings modal's media carousel has something after the current card. */
    protected canNavigateNextSettings = computed<boolean>(() => {
        const index = this.settingsCarouselIndex();
        return index >= 0 && index < this.settingsCarousel().length - 1;
    });

    /**
     * Playlist content ids that came from the API. Placeholder Blocks and cards added from the
     * library but not saved yet are left out, so they never reach the reorder request.
     */
    private apiContentIds = new Set<string>();

    /** Counts the cards added from the library or duplicated, so each one gets its own id */
    private addedCount: number = 0;

    /** Holds whether it's currently loading more contents */
    protected isLoadingMoreContents = signal<boolean>(false);

    /** Search term used to filter playlist contents by asset name. */
    protected searchTerm = signal<string>('');

    /** Query params for playlist contents */
    protected queryParams = signal<BaseQueryParams>({
        limit: 40,
        page: 1,
    });

    /**
     * Number of contents in the whole playlist, shown in the "All contents (n)" header. Only an
     * unsearched load sets it, so a search narrows the list but not this total.
     */
    protected playlistTotal = signal<number>(0);

    /** Pagination state for the current data set. */
    protected paginationMeta = signal<ApiPagination>({
        totalCount: 0,
        page: 1,
        limit: 40,
        totalPages: 0,
        hasNextPage: false,
        hasPreviousPage: false,
    });

    /** Gallery tile of each single card, built once so the tile is not handed a new object per check */
    private thumbnailItems = new WeakMap<UiPlaylistSingleCard, ThumbnailItem>();

    /** Subscription instance to cancel previous in-flight requests when searching or paginating */
    private loadContentsSubscription?: Subscription;

    /** The checked single cards; Blocks and slots (empty or programmatic) never go through Bulk Modify or Bulk Delete */
    protected selectedSingleCards = computed<UiPlaylistSingleCard[]>(() =>
        this.cards().filter(
            (card): card is UiPlaylistSingleCard =>
                card.kind === 'single' &&
                !this.isPlaceholder(card) &&
                this.selectedContentIds().has(card.id),
        ),
    );

    /** Ids of the cards that can be checked — single contents only; Blocks and slots never are */
    private selectableCardIds = computed<string[]>(() =>
        this.cards()
            .filter((card) => card.kind === 'single' && !this.isPlaceholder(card))
            .map((card) => card.id),
    );

    /** Whether a checked card can go through Bulk Modify or Bulk Delete */
    protected hasModifiableSelection = computed<boolean>(
        () => this.selectedSingleCards().length > 0,
    );

    /** Mark All, Bulk Modify and Bulk Delete — the toolbar's action buttons, drawn in a loop */
    protected toolbarActions = computed<UiPlaylistToolbarAction[]>(() => {
        const isReordering = this.isReorderMode();
        const isMarkAllActive = this.isMarkAllActive();
        const canModify = this.hasModifiableSelection();

        return [
            {
                id: 'mark-all',
                label: isMarkAllActive ? 'Unmark All' : 'Mark All',
                icon: isMarkAllActive ? 'close' : 'check',
                variant: 'primary',
                solid: isMarkAllActive ? 'navy' : null,
                disabled: isReordering,
                onClick: () => this.onToggleMarkAll(),
            },
            {
                id: 'bulk-modify',
                label: 'Bulk Modify',
                icon: 'gear',
                // `secondary` pins a white fill over the navy one, leaving the white icon unseen,
                // so the armed button paints navy on `primary`, as Mark All does.
                variant: canModify ? 'primary' : 'secondary',
                solid: canModify ? 'navy' : null,
                disabled: !canModify || isReordering,
                onClick: () => this.onOpenBulkModify(),
            },
            {
                id: 'bulk-delete',
                label: 'Bulk Delete',
                icon: 'outline-trash',
                variant: canModify ? 'danger' : 'secondary',
                solid: canModify ? 'danger' : null,
                disabled: !canModify || isReordering,
                onClick: () => this.showBulkDeleteModal.set(true),
            },
        ];
    });

    /** The Grid/List toggle's two buttons, drawn in a loop */
    protected readonly viewModeOptions: { mode: 'grid' | 'list'; icon: string; title: string }[] = [
        { mode: 'grid', icon: 'grid-view-glyph', title: 'Grid view' },
        { mode: 'list', icon: 'list-view-glyph', title: 'List view' },
    ];

    /** Whether a search term or filter narrows the list, so an empty result is not a new playlist */
    protected isNarrowed = computed<boolean>(
        () =>
            !!this.searchTerm() ||
            this.contentTypeFilter() !== 'all' ||
            this.scheduleStatusFilter() !== 'all',
    );

    constructor() {
        effect(() => {
            const search = this.searchTerm();
            const queryParams = this.queryParams();
            untracked(() => {
                const page = queryParams.page ?? 1;
                this.loadContents(search, page > 1);
            });
        });
    }

    /**
     * Records the Content Type and Content Schedule Status radios; a category with nothing
     * checked, or "All" checked, applies no filter. A Content Type change refetches from the first
     * page with that filter; so does a Content Schedule Status change, sent as the proposed
     * `scheduleStatus` filter.
     *
     * @param checked - Checked options emitted by the filter dropdown.
     */
    protected onFilterChange(checked: FilterOption[]): void {
        // The dropdown emits its checked groups with their checked options nested under them.
        const flatten = (options: FilterOption[]): FilterOption[] =>
            options.flatMap((option) => [option, ...flatten(option.children ?? [])]);
        const options = flatten(checked);
        const valueOf = (id: string): string =>
            options.find((option) => option.id === id && option.checked)?.value ?? 'all';

        const contentType = valueOf(PLAYLIST_CONTENT_TYPE_FILTER_ID);
        const scheduleStatus = valueOf(PLAYLIST_SCHEDULE_STATUS_FILTER_ID);
        const changed =
            contentType !== this.contentTypeFilter() ||
            scheduleStatus !== this.scheduleStatusFilter();

        this.contentTypeFilter.set(contentType);
        this.scheduleStatusFilter.set(scheduleStatus);

        if (changed) this.reloadContents();
    }

    /**
     * The `filters` the contents request sends for the Content Type filter. A Block is a playlist
     * row of its own type; an Image or Video is a `media` row whose media has that file type.
     *
     * @remarks
     * The API only accepts the keys it names for this endpoint: `contentType` for the playlist
     * row, and the media's full path `playlistContents.contents.fileType` — a field with no alias
     * is keyed by its full path (`fileType` and `contents.fileType` are rejected as invalid keys).
     * A Widget is a playlist row of the proposed `widget` content type.
     *
     * @returns The filters, or undefined when every type is shown.
     */
    private buildContentFilters(): Record<string, unknown> | undefined {
        const type = this.contentTypeFilter();
        const status = this.scheduleStatusFilter();
        let filters: Record<string, unknown> = {};

        if (type === 'block') filters = { contentType: { _eq: 'block' } };
        else if (type === 'widget') filters = { contentType: { _eq: 'widget' } };
        else if (type === 'image' || type === 'video') {
            filters = {
                contentType: { _eq: 'media' },
                'playlistContents.contents.fileType': {
                    _in: getFileTypes(type === 'video' ? 'videos' : 'images'),
                },
            };
        }

        if (status !== 'all') filters['scheduleStatus'] = { _eq: status };

        return Object.keys(filters).length ? filters : undefined;
    }

    /**
     * Base colour for a chip's group — its label and border, bound to `--chip-color`.
     *
     * @param groupLabel - The chip's group label, if it carries one.
     */
    protected chipColor(groupLabel?: string): string {
        return getFilterChipColor(groupLabel);
    }

    /**
     * Background tint for a chip's group, bound to `--chip-bg`.
     *
     * @param groupLabel - The chip's group label, if it carries one.
     */
    protected chipBackground(groupLabel?: string): string {
        return getFilterChipBackground(groupLabel);
    }

    /**
     * Switches the Media Contents layout.
     *
     * @param mode - The layout to show.
     */
    protected onViewModeChange(mode: 'grid' | 'list'): void {
        this.viewMode.set(mode);
        this.playingCardId.set(null);
        if (mode === 'list') this.endReorder();
    }

    /**
     * Fetches every content item for the playlist in one request, ignoring the active search/
     * filter — reorder works on the playlist's whole content set, the same way single-channel's
     * own Reorder does — then enters reorder mode, so the grid has nothing left to page in while
     * dragging. Always refetches on click, even if the full list already appears loaded, so
     * reorder always starts from the latest order/count.
     */
    protected onStartReorder(): void {
        const playlistId = this.route.snapshot.paramMap.get('id');
        if (!playlistId) return;

        this.isPreparingReorder.set(true);
        this.playlistsService
            .getPlaylistContents(playlistId, {
                limit: REORDER_FETCH_LIMIT,
                page: 1,
                sortBy: 'sequence',
                sortOrder: 'ASC',
            })
            .pipe(
                switchMap((res) =>
                    this.loadBlocks(res.data?.playlistContents ?? []).pipe(
                        map((blocks) => ({ res, blocks })),
                    ),
                ),
                catchError(() => {
                    this.isPreparingReorder.set(false);
                    return EMPTY;
                }),
            )
            .subscribe(({ res, blocks }) => {
                this.mapDataToUi(res.data?.playlistContents ?? [], blocks, false);
                this.reorderSnapshot = this.cards();
                this.isPreparingReorder.set(false);
                this.isReorderMode.set(true);
            });
    }

    /** Cancels Reorder: discards whatever was dragged this session and reloads the normal page. */
    protected onCancelReorder(): void {
        this.reorderSnapshot = null;
        this.endReorder();
        this.reloadContents();
    }

    /** Stages the previewed order and opens the Reorder confirm modal, Save's own click handler. */
    protected onSaveReorder(): void {
        if (!this.hasReorderChanges()) return;
        this.pendingReorderCards.set(this.cards());
    }

    /** Closes the Reorder confirm modal without saving. */
    protected closeReorderConfirmModal(): void {
        if (this.isSavingReorder()) return;
        this.pendingReorderCards.set(null);
    }

    /**
     * Saves the staged order via `PATCH /api/playlists/{id}/contents/reorder`, then drops
     * reorder mode's full unpaginated list and refetches page 1, and shows the success modal.
     */
    protected confirmReorder(): void {
        const playlistId = this.route.snapshot.paramMap.get('id');
        const items = this.pendingReorderCards();
        if (!playlistId || !items) return;

        const orderedPlaylistContentIds = items.map((card) => card.id);

        this.playlistsService
            .reorderPlaylistContents(playlistId, { orderedPlaylistContentIds })
            .pipe(
                withLoading(this.isSavingReorder),
                catchError(() => EMPTY),
            )
            .subscribe(() => {
                this.pendingReorderCards.set(null);
                this.reorderSnapshot = null;
                this.endReorder();
                this.reloadContents();
                this.showReorderSuccessModal.set(true);
            });
    }

    /** Turns Reorder off and forgets any drag in progress. */
    private endReorder(): void {
        this.isReorderMode.set(false);
        this.draggedCardId.set(null);
        this.reorderIndex.set(null);
    }

    /**
     * Starts moving a card. The drag image is the whole card, and from here the grid previews the
     * card at whichever position it is hovering (see {@link displayCards}).
     *
     * @param event - The drag event.
     * @param card - The card being dragged.
     */
    protected onCardDragStart(event: DragEvent, card: UiPlaylistCard): void {
        if (!this.canReorder() || !event.dataTransfer) {
            event.preventDefault();
            return;
        }

        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData(PLAYLIST_CARD_DRAG_TYPE, card.id);
        event.dataTransfer.setDragImage(event.currentTarget as HTMLElement, 20, 20);

        this.draggedCardId.set(card.id);
        this.reorderIndex.set(this.cards().findIndex((item) => item.id === card.id));
    }

    /** Ends a card drag, dropped or not; a drag that was not dropped leaves the order as it was. */
    protected onCardDragEnd(): void {
        this.draggedCardId.set(null);
        this.reorderIndex.set(null);
    }

    /**
     * Moves the preview of the dragged card to the position under the pointer: before the card it
     * is over on that card's left half, after it on the right. Over the dragged card's own preview
     * it stays put, so the grid does not jump back and forth as it re-wraps under the pointer.
     *
     * @param event - The drag event over the grid.
     */
    private reorderTo(event: DragEvent): void {
        const id = this.draggedCardId();
        const cell = (event.target as HTMLElement | null)?.closest<HTMLElement>(
            '[data-card-index]',
        );
        if (id === null || !cell) return;

        const current = this.reorderIndex() ?? this.cards().findIndex((card) => card.id === id);
        const hovered = Number(cell.dataset['cardIndex']);
        if (hovered === current) return;

        const box = cell.getBoundingClientRect();
        const trailing = event.clientX > box.left + box.width / 2;
        const next = (hovered > current ? hovered - 1 : hovered) + (trailing ? 1 : 0);

        if (next !== this.reorderIndex()) this.reorderIndex.set(next);
    }

    /** Makes the previewed order the playlist's order and renumbers the positions. */
    private commitReorder(): void {
        const next = this.displayCards();
        this.cards.set(
            next.map((card, index) =>
                card.position === index + 1 ? card : { ...card, position: index + 1 },
            ),
        );
        this.onCardDragEnd();
    }

    /**
     * Toggles Mark All: checks every content card currently displayed, or unchecks them all
     * when it is already active.
     */
    protected onToggleMarkAll(): void {
        if (this.isMarkAllActive()) {
            this.selectedContentIds.set(new Set());
            this.isMarkAllActive.set(false);
            return;
        }

        const ids = this.selectableCardIds();
        this.selectedContentIds.set(new Set(ids));
        this.isMarkAllActive.set(ids.length > 0);
    }

    /**
     * Checks or unchecks a single card. Mark All reads "Unmark All" while anything is checked,
     * and reverts once the last card is unchecked.
     *
     * @param cardId - Selection key of the card.
     */
    protected onToggleCard(cardId: string): void {
        const next = new Set(this.selectedContentIds());
        if (!next.delete(cardId)) next.add(cardId);

        this.selectedContentIds.set(next);
        this.isMarkAllActive.set(next.size > 0);
    }

    /**
     * Colour a card or Block is painted in for its schedule: gray when it plays by default, green
     * when its custom schedule plays today, orange when it is queued, red when it is inactive.
     *
     * @param card - The card.
     * @returns The colour, as the Block's colour presets name it.
     */
    protected scheduleColorOf(card: UiPlaylistCard): UiPlaylistBlockColor {
        return (
            this.scheduleColors().get(card) ?? PLAYLIST_TONE_COLORS[getScheduleTone(card.schedule)]
        );
    }

    /**
     * Each loaded card's schedule colour, worked out once when the cards change rather than on
     * every check — a hover re-checks the whole grid. A card dragged in from the library is not
     * in it yet and is worked out on the spot.
     */
    private scheduleColors = computed<Map<UiPlaylistCard, UiPlaylistBlockColor>>(() => {
        const now = new Date();
        return new Map(
            this.cards().map((card) => [
                card,
                PLAYLIST_TONE_COLORS[getScheduleTone(card.schedule, now)],
            ]),
        );
    });

    /**
     * Formats a duration in seconds the way the list shows it, e.g. `5 min and 30 sec`.
     *
     * @param seconds - Duration in seconds, when the item has one.
     */
    protected formatLongDuration(seconds: number | null | undefined): string {
        return formatLongDuration(seconds);
    }

    /**
     * Formats when an item was added, e.g. `August 28, 2025`. A missing or unreadable date shows
     * as an em dash rather than failing the whole list.
     *
     * @param value - The date the API sent.
     */
    protected formatDateAdded(value: string | null | undefined): string {
        if (!value) return '—';

        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? '—' : formatDate(date, 'MMMM d, yyyy', 'en-US');
    }

    /**
     * The File Type label of a card: Block, Video, Image, Channel or Slot.
     *
     * @param card - Any card of the grid.
     */
    protected typeLabel(card: UiPlaylistCard): string {
        if (card.kind === 'block') return 'block';
        // An ad network fills a slot without making it media, so it still reads as a slot.
        return card.isSlot || card.programmatic ? 'slot' : card.type;
    }

    /**
     * The thumbnail a card shows in the list: a Block borrows its first item's.
     *
     * @param card - Any card of the grid.
     */
    protected listThumbnail(card: UiPlaylistCard): string {
        return card.kind === 'block' ? (card.items[0]?.thumbnail ?? '') : card.thumbnail;
    }

    /**
     * The duration of a card in seconds: a Block's is the sum of its items.
     *
     * @param card - Any card of the grid.
     */
    protected listDuration(card: UiPlaylistCard): number | null {
        return card.kind === 'block' ? card.totalDuration : card.duration;
    }

    /** Whether every checkable card is checked, which the list header's checkbox reflects. */
    protected allSelected = computed<boolean>(() => {
        const ids = this.selectableCardIds();
        const selected = this.selectedContentIds();
        return ids.length > 0 && ids.every((id) => selected.has(id));
    });

    /** Checks every single content, or unchecks them all when they already are — the list header's checkbox. */
    protected onToggleAllRows(): void {
        if (this.allSelected()) {
            this.clearSelection();
            return;
        }

        const ids = this.selectableCardIds();
        this.selectedContentIds.set(new Set(ids));
        this.isMarkAllActive.set(ids.length > 0);
    }

    /**
     * @protected
     * @description Drops a card from the Bulk Modify batch; the playlist and the card's settings stay as they are.
     * @param id - Playlist-content id of the removed card
     */
    protected onRemoveBulkModifyCard(id: string): void {
        this.bulkModifyCards.update((cards) => cards?.filter((card) => card.id !== id) ?? null);
    }

    /**
     * @protected
     * @description Closes Bulk Modify without applying anything, unless its save request is still in flight.
     */
    protected closeBulkModify(): void {
        if (this.isSavingBulkModify()) return;
        this.bulkModifyCards.set(null);
        this.bulkModifySaveError.set(null);
        this.bulkModifySettingsRequest.set(undefined);
    }

    /**
     * @protected
     * @description Opens Bulk Modify on the checked single contents and loads their saved settings.
     */
    protected onOpenBulkModify(): void {
        const selected = this.selectedContentIds();
        const cards = this.cards().filter(
            (card): card is UiPlaylistSingleCard => card.kind === 'single' && selected.has(card.id),
        );
        if (!cards.length) return;

        this.bulkModifySaveError.set(null);
        if (this.playlistId) {
            this.bulkModifySettingsRequest.set({
                playlistId: this.playlistId,
                playlistContentIds: cards.map((card) => card.id),
            });
        }
        this.bulkModifyCards.set(cards);
    }

    /**
     * @private
     * @description Reflects a successful Bulk Modify save in the grid, closes the modal, clears the
     * checkboxes and confirms the save.
     * @param payload - The body Bulk Modify sent
     */
    private onBulkModifySaved(payload: BulkUpdatePlaylistContentSettingsDto): void {
        const updatedIds = new Set(payload.playlistContentIds);
        this.cards.update((items) =>
            items.map((item) => {
                if (item.kind !== 'single' || !updatedIds.has(item.id)) return item;

                const takesDuration = payload.duration !== undefined && item.type !== 'video';
                return {
                    ...item,
                    ...(takesDuration ? { itemDuration: payload.duration } : {}),
                    ...(payload.isFullscreen !== undefined
                        ? { isFullscreen: payload.isFullscreen }
                        : {}),
                };
            }),
        );

        this.bulkModifySettingsRequest.set(undefined);
        this.bulkModifyCards.set(null);
        this.clearSelection();
        this.loadContents();

        const count = payload.playlistContentIds.length;
        this.blockResult.set({
            type: 'success',
            title: 'Contents Updated',
            message: `${count} selected content${count === 1 ? ' has' : 's have'} been successfully updated.`,
            confirmText: 'Ok',
        });
    }

    /**
     * @private
     * @description Unchecks every card and resets Mark All.
     */
    private clearSelection(): void {
        this.selectedContentIds.set(new Set());
        this.isMarkAllActive.set(false);
    }

    /**
     * @private
     * @description Works out the values Bulk Modify opens on and which settings differ across the items.
     * @param cards - The remaining bulk items
     * @param settingsById - Each item's saved settings, or null until they load
     * @returns The shared values to seed the form with, and the settings to show as Mixed
     */
    private toBulkSettings(
        cards: UiPlaylistSingleCard[],
        settingsById: PlaylistContentSettingsById | null,
    ): PlaylistBulkSettingsSeed {
        const settingsOf = (card: UiPlaylistSingleCard): ApiPlaylistContentSettings | undefined =>
            settingsById?.[card.id];
        const durations = cards
            .filter((card) => card.type !== 'video')
            .map((card) => settingsOf(card)?.item.duration ?? card.itemDuration ?? 20);
        const fullscreens = cards.map(
            (card) => settingsOf(card)?.item.isFullscreen ?? !!card.isFullscreen,
        );
        const schedules = cards.map((card) =>
            this.toScheduleKey(settingsOf(card)?.schedule ?? card.schedule),
        );
        const licenseSets = cards.map((card) =>
            [...(settingsOf(card)?.selectedLicenseIds ?? [])].sort(),
        );
        const isMixed = (values: Array<number | boolean | string>): boolean =>
            new Set(values).size > 1;

        const mixedFields: PlaylistSettingsField[] = [];
        if (isMixed(durations)) mixedFields.push('duration');
        if (isMixed(fullscreens)) mixedFields.push('fullscreen');
        if (isMixed(licenseSets.map((ids) => ids.join(',')))) mixedFields.push('play-where');
        if (isMixed(schedules)) mixedFields.push('schedule');

        const firstSchedule = cards[0] && (settingsOf(cards[0])?.schedule ?? cards[0].schedule);
        const hasSharedSchedule = !mixedFields.includes('schedule') && !!firstSchedule;
        const hasSharedLicenses = !mixedFields.includes('play-where');

        return {
            initialData: {
                duration: durations[0] ?? 20,
                setFullscreen: !mixedFields.includes('fullscreen') && (fullscreens[0] ?? false),
                licenses: hasSharedLicenses ? (licenseSets[0] ?? []) : [],
                ...(hasSharedSchedule ? { schedule: mapScheduleToDraft(firstSchedule) } : {}),
            },
            mixedFields,
        };
    }

    /**
     * @private
     * @description Reduces a schedule to a comparable key — Default Play and Do Not Play ignore their unused window.
     * @param schedule - An item's schedule, when it has one
     * @returns A key equal for two items that play on the same schedule
     */
    private toScheduleKey(
        schedule: ApiPlaylistContentSchedule | ApiPlaylistContentSettingsSchedule | undefined,
    ): string {
        if (!schedule) return 'default';

        const draft = mapScheduleToDraft(schedule);
        return draft.type === 'custom' ? JSON.stringify(draft) : (draft.type ?? 'default');
    }

    /**
     * Plays a video card in its own thumbnail in the list view, or stops it when it is already
     * playing. Only one plays at a time. Other cards do nothing: in the grid the gallery tile
     * plays a video itself when hovered.
     *
     * @param card - The card whose thumbnail was clicked.
     */
    protected onToggleRowPlayback(card: UiPlaylistCard): void {
        if (card.kind !== 'single' || card.type !== 'video' || !card.mediaUrl) return;

        this.playingCardId.update((id) => (id === card.id ? null : card.id));
    }

    /**
     * Opens the shared 3-dot menu under the button that was clicked, listing the options of the
     * card it belongs to. See {@link onCardMenuSelect} for what picking an option does.
     *
     * @param card - The card the button belongs to.
     * @param event - The click on the 3-dot button.
     * @param menu - The shared menu popover.
     */
    protected onOpenCardMenu(
        card: UiPlaylistCard,
        event: Event,
        menu: Popover,
        segmentKey: string | null = null,
    ): void {
        event.stopPropagation();
        this.menuCard.set(card);
        this.menuSegmentKey.set(segmentKey);
        menu.toggle(event);
    }

    /** Releases the menu's pinned piece and hover state once the 3-dot menu closes. */
    protected onCardMenuHidden(): void {
        this.isCardMenuOpen.set(false);
        this.menuSegmentKey.set(null);
        this.hoveredSegmentKey.set(null);
    }

    /** The Block the Modify Block wizard is open for, or null when it is closed */
    protected blockToEdit = signal<UiPlaylistBlockCard | null>(null);

    /** Modify Block's channel note under the picker */
    protected readonly modifyBlockNote = MODIFY_BLOCK_NOTE;

    /**
     * The open Block's own playlist-content id, whose Play Where whitelist
     * {@link blockSettingsLicensesResource} loads; undefined while the wizard is closed.
     */
    private blockSettingsLicenseRequest = computed<string | undefined>(
        () => this.blockToEdit()?.id,
    );

    /**
     * The open Block's saved Play Where whitelist, fetched the same way the single-content
     * Settings modal's {@link settingsLicensesResource} does, so Modify Block opens with the
     * right toggles already on instead of always starting blank — `toDraftSettings` used to
     * hardcode `licenses: []` regardless of what was actually saved.
     */
    protected blockSettingsLicensesResource = rxResource<
        PlaylistWhitelistByContent,
        string | undefined
    >({
        params: () => this.blockSettingsLicenseRequest(),
        stream: ({ params }) => (params ? this.getWhitelistedLicenseIds([params]) : of({})),
    });

    /** The Block being edited as the wizard's draft: its items as picks, its settings filled in */
    protected modifyBlockDraft = computed<Partial<AddContentData> | null>(() => {
        const block = this.blockToEdit();
        if (!block) return null;

        const licenses = this.blockSettingsLicensesResource.hasValue()
            ? (this.blockSettingsLicensesResource.value()[block.id] ?? [])
            : [];

        return {
            selectedContents: { selectedItems: block.items.map((item) => this.toDraftItem(item)) },
            settings: this.toDraftSettings(block, licenses),
        };
    });

    /** True while Modify Block's save request (`onModifyBlockSubmit`) is in flight */
    protected isSavingBlockEdit = signal<boolean>(false);

    /** Whether the blockResult is from the Modify Block flow. If so, both  confimration modal and modify modal closes on success */
    private blockResultIsForEdit = signal<boolean>(false);

    /**
     * Saves the Modify Block wizard's changes via
     * `PATCH /api/playlists/{id}/contents/{playlistContentId}` — the block's name, description and
     * entries alongside its fullscreen, schedule and Play Where licenses — updating the Block's
     * card in the grid at once, and putting it back should the save fail.
     *
     * @param draft - The wizard's picks and settings on confirm.
     */
    protected onModifyBlockSubmit(draft: Partial<AddContentData>): void {
        const block = this.blockToEdit();
        const playlistId = this.playlistId;
        const items = draft.selectedContents?.selectedItems ?? [];
        if (!block || !playlistId || !draft.settings?.block || !items.length) return;

        const payload = buildEditBlockPayload(items, draft.settings);

        const scheduleError = getScheduleError(payload.schedule);
        if (scheduleError) {
            this.blockResult.set({
                type: 'error',
                title: 'Invalid Schedule',
                message: scheduleError,
            });
            return;
        }

        // The card shows the edit straight away rather than after a refetch, which would swap the
        // whole grid for skeletons and drop back to page 1; a failed save puts it back.
        this.replaceBlockCard(this.toEditedBlockCard(block, items, payload));

        this.playlistsService
            .editPlaylistContent(playlistId, block.id, payload)
            .pipe(
                withLoading(this.isSavingBlockEdit),
                catchError((err: unknown) => {
                    this.replaceBlockCard(block);
                    this.blockResultIsForEdit.set(true);
                    this.blockResult.set({
                        type: 'error',
                        title: 'Edit Failed',
                        message:
                            getApiErrorMessage(err) ??
                            'An error occurred while saving the block. Please try again.',
                    });
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.blockResultIsForEdit.set(true);
                this.blockResult.set({
                    type: 'success',
                    title: 'Block Updated',
                    message: 'The block has been successfully updated.',
                });
            });
    }

    /**
     * Closes the Block Delete/Edit/Bulk result modal. When the result was Modify Block's own and
     * it succeeded, also closes the wizard underneath it — an edit failure instead leaves the
     * wizard open (its picks and settings intact) so the user can fix and retry.
     */
    protected onBlockResultClose(): void {
        const wasSuccessfulEdit =
            this.blockResultIsForEdit() && this.blockResult()?.type === 'success';
        this.blockResult.set(null);
        this.blockResultIsForEdit.set(false);
        if (wasSuccessfulEdit) this.blockToEdit.set(null);
    }

    /**
     * Swaps a Block's card in the grid for another version of it, matched by playlist-content id.
     *
     * @param card - The Block's card to show.
     */
    private replaceBlockCard(card: UiPlaylistBlockCard): void {
        this.cards.update((cards) =>
            cards.map((item) => (item.kind === 'block' && item.id === card.id ? card : item)),
        );
    }

    /**
     * The Block's card as Modify Block saves it — its name, description, fullscreen and schedule,
     * and its items rebuilt from the picks in play order, each playing for what the request sends.
     *
     * @param block - The Block's card before the edit.
     * @param items - The wizard's picks, in play order; a channel is the one typed `feed`.
     * @param payload - The request body built from the picks and settings.
     * @returns The edited card.
     */
    private toEditedBlockCard(
        block: UiPlaylistBlockCard,
        items: UiThumbnailContent[],
        payload: EditPlaylistContentDto,
    ): UiPlaylistBlockCard {
        const previousItems = new Map(block.items.map((item) => [item.contentId, item]));
        const isFullscreen = payload.isFullscreen ?? block.isFullscreen;
        const schedule = this.toCardSchedule(payload.schedule, block.schedule);

        const cardItems = items.map((pick, index): UiPlaylistSingleCard => {
            const contentId = pick.contentId || pick.id;
            const previous = previousItems.get(contentId);
            const isChannel = pick.type === 'feed';
            const duration = payload.contents?.[index]?.duration ?? null;

            return {
                kind: 'single',
                id: block.id,
                contentId,
                position: 0,
                name: pick.title || pick.name || pick.fileName || previous?.name || 'Untitled',
                type: isChannel ? 'channel' : pick.type === 'video' ? 'video' : 'image',
                thumbnail: previous?.thumbnail || pick.thumbnail || pick.src || pick.url || '',
                mediaUrl: previous?.mediaUrl || (isChannel ? '' : pick.url || pick.src || ''),
                duration,
                dateAdded: previous?.dateAdded ?? block.dateAdded ?? null,
                uploader: previous?.uploader ?? block.uploader,
                isFullscreen,
                schedule,
                itemDuration: duration,
            };
        });
        const totalDuration = cardItems.reduce((sum, item) => sum + (item.duration ?? 0), 0);

        return {
            ...block,
            name: payload.blockName || block.name,
            description: payload.description || undefined,
            metadata: { ...(block.metadata ?? {}), description: payload.description ?? '' },
            isFullscreen,
            schedule,
            items: cardItems,
            totalDuration: totalDuration || block.totalDuration,
            totalContent: cardItems.length,
        };
    }

    /**
     * Folds a saved schedule into the stored shape a card keeps, so reopening Modify Block or the
     * schedule filter reads what was just saved.
     *
     * @param schedule - The schedule the request sends.
     * @param previous - The card's schedule before the edit, kept for the fields not resent.
     * @returns The card's schedule after the edit.
     */
    private toCardSchedule(
        schedule: AssignPlaylistContentScheduleDto | undefined,
        previous: ApiPlaylistContentSchedule | undefined,
    ): ApiPlaylistContentSchedule | undefined {
        if (!schedule) return previous;

        return {
            ...previous,
            isCustomSchedule: schedule.isCustomSchedule,
            doNotPlay: schedule.doNotPlay,
            startDatetime: schedule.startDatetime ?? previous?.startDatetime ?? '',
            endDatetime: schedule.endDatetime ?? previous?.endDatetime ?? '',
            startTime: schedule.startTime ?? previous?.startTime ?? '',
            endTime: schedule.endTime ?? previous?.endTime ?? '',
            daysOfWeek: schedule.daysOfWeek ?? previous?.daysOfWeek ?? [],
            metadata: {
                ...previous?.metadata,
                alternateWeeks: schedule.alternateWeeks ?? false,
                repeat: schedule.repeat ?? null,
                contentScheduleId: schedule.contentScheduleId ?? null,
            },
        } as ApiPlaylistContentSchedule;
    }

    /**
     * Maps one item of a Block onto the picker's thumbnail shape, so it opens already picked.
     *
     * @param item - The Block's item.
     * @returns The item as a draft pick; a channel is the one typed `feed`.
     */
    private toDraftItem(item: UiPlaylistSingleCard): UiThumbnailContent {
        const contentId = item.contentId ?? item.id;
        return {
            id: contentId,
            contentId,
            name: item.name,
            title: item.name,
            fileName: item.name,
            type: item.type === 'channel' ? 'feed' : item.type,
            src: item.mediaUrl || item.thumbnail,
            url: item.mediaUrl || item.thumbnail,
            thumbnail: item.thumbnail,
            duration: item.duration ? String(item.duration) : '',
            isConverted: true,
            metadata: {},
        } as UiThumbnailContent;
    }

    /**
     * Fills the Settings step from a Block: its name, description, fullscreen and schedule, the
     * channel's play duration as the block duration and the first image's as the content duration.
     *
     * @param block - The Block being edited.
     * @param licenses - The Block's saved Play Where whitelist, once
     * {@link blockSettingsLicensesResource} loads it; empty until then or when it has none.
     * @returns The Settings step's starting values.
     */
    private toDraftSettings(
        block: UiPlaylistBlockCard,
        licenses: string[] = [],
    ): PlaylistSettingsData {
        const channel = block.items.find((item) => item.type === 'channel');
        const image = block.items.find((item) => item.type === 'image');

        return {
            duration: image?.duration ?? 20,
            setFullscreen: block.isFullscreen ?? false,
            licenses,
            block: {
                name: block.name,
                description: block.description ?? '',
                duration: channel?.duration ?? block.totalDuration,
            },
            ...(block.schedule ? { schedule: mapScheduleToDraft(block.schedule) } : {}),
        };
    }

    /** The Block the Delete confirmation is open for, or null when it is closed */
    protected blockToDelete = signal<UiPlaylistBlockCard | null>(null);

    /** Whether the Block picked for deletion is being deleted via the blocks endpoint */
    protected isDeletingBlock = signal<boolean>(false);

    /** Outcome shown once a Block delete or edit, or a bulk removal settles, or null when closed */
    protected blockResult = signal<ContentResultModal | null>(null);

    /** Whether the Remove Content confirmation for the checked cards is open */
    protected showBulkDeleteModal = signal<boolean>(false);

    /** Whether the bulk-delete request is running */
    protected isBulkDeleting = signal<boolean>(false);

    /** Remove Content message, the count in bold */
    protected bulkDeleteMessage = computed<string>(
        () =>
            `Are you sure you want to remove <b>${this.selectedSingleCards().length} selected content(s)</b> from this playlist?`,
    );

    /**
     * @protected
     * @description Ignored while a removal is running, so the modal can't close mid-request.
     */
    protected onCancelBulkDelete(): void {
        if (this.isBulkDeleting()) return;
        this.showBulkDeleteModal.set(false);
    }

    /** Closes the Delete Block confirmation without deleting anything. */
    protected onCancelDeleteBlock(): void {
        if (this.isDeletingBlock()) return;
        this.blockToDelete.set(null);
    }

    /**
     * Deletes {@link blockToDelete} via `DELETE /api/blocks/{id}`, then drops every card pointing
     * to that Block from the grid. A Block with no `blockId` was never saved, so it is only
     * dropped from the grid.
     */
    protected onConfirmDeleteBlock(): void {
        const block = this.blockToDelete();
        if (!block || this.isDeletingBlock()) return;

        if (!block.blockId) {
            this.removeBlockCards(block);
            this.blockToDelete.set(null);
            return;
        }

        this.blocksService
            .deleteBlockById(block.blockId)
            .pipe(
                withLoading(this.isDeletingBlock),
                catchError(() => {
                    this.blockToDelete.set(null);
                    this.blockResult.set({
                        type: 'error',
                        title: 'Delete Failed',
                        message: 'An error occurred while deleting the block. Please try again.',
                    });
                    return EMPTY;
                }),
            )
            .subscribe(() => {
                this.removeBlockCards(block);
                this.blockToDelete.set(null);
                this.blockResult.set({
                    type: 'success',
                    title: 'Block Deleted',
                    message: 'The block has been successfully deleted.',
                });
            });
    }

    /**
     * Drops a Block's card from the grid — and every other card pointing to the same Block, such
     * as its duplicates — renumbering the positions and unchecking whatever was removed.
     *
     * @param block - The Block that was deleted.
     */
    private removeBlockCards(block: UiPlaylistBlockCard): void {
        this.removeCards(
            (card) =>
                card.id === block.id ||
                (!!block.blockId && card.kind === 'block' && card.blockId === block.blockId),
        );
    }

    /**
     * @private
     * @description Renumbers and unchecks what's left, and refetches once the loaded cards run out.
     * @param isRemoved - Whether a card was removed
     */
    private removeCards(isRemoved: (card: UiPlaylistCard) => boolean): void {
        const cards = this.cards();
        const removedIds = cards.filter(isRemoved).map((card) => card.id);
        if (!removedIds.length) return;

        this.cards.set(
            cards
                .filter((card) => !isRemoved(card))
                .map((card, i) => (card.position === i + 1 ? card : { ...card, position: i + 1 })),
        );
        this.selectedContentIds.update((ids) => {
            const next = new Set(ids);
            removedIds.forEach((id) => next.delete(id));
            return next;
        });
        this.paginationMeta.update((meta) => ({
            ...meta,
            totalCount: Math.max(0, meta.totalCount - removedIds.length),
        }));
        this.playlistTotal.update((total) => Math.max(0, total - removedIds.length));

        if (!this.cards().length && this.paginationMeta().totalCount > 0) this.reloadContents();
    }

    /**
     * Creates an exact copy of a Block — content and settings included — as a new Block in this
     * playlist via `POST /api/playlists/{id}/contents`, then refetches the contents so the copy
     * shows. The copy is named after the original with the next free numeric suffix among the
     * Blocks, starting at 2 (see {@link resolveNextCopyName}).
     *
     * @param block - The Block to duplicate.
     */
    private duplicateBlock(block: UiPlaylistBlockCard): void {
        const playlistId = this.playlistId;
        if (!playlistId) return;

        const contents = block.items.map((item): AssignPlaylistContentItemDto => ({
            id: item.contentId ?? '',
            contentType: item.type === 'channel' ? 'channel' : 'media',
            ...(item.duration ? { duration: item.duration } : {}),
        }));
        if (!contents.length || contents.some((entry) => !entry.id)) {
            this.blockResult.set(DUPLICATE_BLOCK_ERROR);
            return;
        }

        const blockNames = this.cards()
            .filter((card): card is UiPlaylistBlockCard => card.kind === 'block')
            .map((card) => card.name);
        const metadata =
            block.metadata ?? (block.description ? { description: block.description } : null);

        this.playlistsService
            .assignContentsToPlaylist(playlistId, {
                contentIds: [
                    {
                        contentType: 'block',
                        blockName: resolveNextCopyName(block.name, blockNames),
                        ...(metadata ? { metadata } : {}),
                        contents,
                    },
                ],
                isFullscreen: block.isFullscreen ?? false,
                schedule: [this.toScheduleDto(block.schedule)],
                licenses: [],
            })
            .pipe(
                catchError(() => {
                    this.blockResult.set(DUPLICATE_BLOCK_ERROR);
                    return EMPTY;
                }),
            )
            .subscribe(() => {
                this.reloadContents();
                this.blockResult.set({
                    type: 'success',
                    title: 'Block Duplicated',
                    message: 'The block has been successfully duplicated.',
                });
            });
    }

    /**
     * Maps a Block's stored schedule onto the schedule `POST /api/playlists/{id}/contents` takes,
     * so a copy plays on the same window. No schedule plays on the default one.
     *
     * @param schedule - The schedule the Block plays on, if any.
     * @returns The request's `schedule`.
     */
    private toScheduleDto(schedule?: ApiPlaylistContentSchedule): AssignPlaylistContentScheduleDto {
        if (!schedule) return { isCustomSchedule: false, doNotPlay: false };

        return {
            isCustomSchedule: true,
            doNotPlay: false,
            startDatetime: schedule.startDatetime,
            endDatetime: schedule.endDatetime,
            startTime: schedule.startTime?.slice(0, 5),
            endTime: schedule.endTime?.slice(0, 5),
            daysOfWeek: schedule.daysOfWeek,
            alternateWeeks: schedule.metadata?.['alternateWeeks'] === true,
            ...(schedule.metadata?.['repeat']
                ? { repeat: schedule.metadata['repeat'] as ContentScheduleRepeat }
                : {}),
            ...(schedule.metadata?.['contentScheduleId']
                ? { contentScheduleId: String(schedule.metadata['contentScheduleId']) }
                : {}),
        };
    }

    /**
     * Closes the 3-dot menu and runs the picked option on the card it was opened for. A single
     * card's Fullscreen, Quick Move, Settings, Swap Content and Remove do something, as does a
     * Block's Edit (opens the Modify Block wizard), Duplicate and Delete. Every other option just
     * closes the menu.
     *
     * @param option - The picked option.
     * @param menu - The shared menu popover.
     */
    protected onCardMenuSelect(option: UiCardMenuOption, menu: Popover): void {
        menu.hide();
        const card = this.menuCard();
        if (!card || option.disabled) return;

        if (option.key === 'quick-move' && card.kind === 'single') {
            const index = this.cards().indexOf(card);
            if (index >= 0) {
                this.quickMoveError.set(null);
                this.quickMove.set({ card, position: index + 1 });
            }
            return;
        }

        if (option.key === 'settings' && card.kind === 'single') {
            this.settingsSaveError.set(null);
            this.contentSettingsCard.set(card);
            return;
        }

        if (option.key === 'swap-content' && card.kind === 'single') {
            this.swapTargetCard.set(card);
            this.showSwapContentModal.set(true);
            return;
        }

        if (option.key === 'modify-slot' && this.isSlotCard(card)) {
            // Start from a clean picker; a filled slot's own pick is seeded back through
            // `slotPickerDraft`.
            this.addContentStepsService.clearDraft();
            this.slotToFill.set(card);
            return;
        }

        if (option.key === 'duplicate' && card.kind === 'block') {
            this.duplicateBlock(card);
            return;
        }

        if (option.key === 'edit' && card.kind === 'block') {
            this.blockToEdit.set(card);
            return;
        }

        if (option.key === 'delete' && card.kind === 'block') {
            this.blockToDelete.set(card);
            return;
        }

        if (option.key === 'remove' && card.kind === 'single') {
            this.deleteTargetCard.set(card);
            this.showDeleteConfirmModal.set(true);
        }
    }

    /** Dismisses the delete confirmation modal without removing anything. */
    protected onCancelDeleteContent(): void {
        if (this.isDeletingContent()) return;
        this.showDeleteConfirmModal.set(false);
        this.deleteTargetCard.set(null);
    }

    /**
     * Removes the queued card from the playlist (soft delete) — "Remove" from the card's menu,
     * confirmed. Unsaved library cards and empty slots aren't API-backed, so those are just
     * dropped from the grid, taking back the count {@link insertLocalCards} added; everything else
     * goes through {@link PlaylistsService.deletePlaylistContent} and the list is refetched after,
     * same as Settings save, so the grid and pagination reflect what the backend actually has.
     */
    protected onConfirmDeleteContent(): void {
        const target = this.deleteTargetCard();
        if (!target) return;

        if (!this.apiContentIds.has(target.id)) {
            this.removeCards((card) => card.id === target.id);
            this.showDeleteConfirmModal.set(false);
            this.deleteTargetCard.set(null);
            return;
        }

        this.playlistsService
            .deletePlaylistContent(target.id)
            .pipe(
                withLoading(this.isDeletingContent),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.showDeleteConfirmModal.set(false);
                this.deleteTargetCard.set(null);
                this.loadContents();
            });
    }

    /** Closes the Swap Content modal without replacing anything. */
    protected onSwapContentModalClose(): void {
        if (this.isSwapping()) return;
        this.showSwapContentModal.set(false);
        this.swapTargetCard.set(null);
        this.pendingSwapAsset.set(null);
    }

    /** Dismisses the "Swap Content?" confirmation, back to the picker with its pick intact. */
    protected onCancelSwap(): void {
        if (this.isSwapping()) return;
        this.pendingSwapAsset.set(null);
    }

    /** Closes the "Swap Failed" modal; the picker stays open for another try. */
    protected onSwapErrorModalClose(): void {
        this.swapError.set(null);
    }

    /** Closes the Swap Content success modal. */
    protected onSwapSuccessModalClose(): void {
        this.showSwapSuccessModal.set(false);
    }

    /** Closes the Settings Saved success modal, and the Settings modal underneath it. */
    protected onSettingsSuccessModalClose(): void {
        this.showSettingsSuccessModal.set(false);
        this.closeContentSettings();
    }

    /** Closes the Fullscreen Updated success modal. */
    protected onFullscreenSuccessModalClose(): void {
        this.showFullscreenSuccessModal.set(false);
    }

    /**
     * Handles a click on a thumbnail-item's fullscreen icon, in grid or list view — asks to set or unset
     * fullscreen first (see {@link fullscreenConfirm}).
     *
     * @param item - The thumbnail-item whose icon was clicked.
     */
    protected onFullscreenIconClick(item: UiPlaylistSingleCard): void {
        if (this.isTogglingFullscreen()) return;
        this.fullscreenTargetCard.set(item);
    }

    /** Closes the "Fullscreen Failed" modal; the card already shows its saved value again. */
    protected onFullscreenErrorModalClose(): void {
        this.fullscreenError.set(null);
    }

    /** Dismisses the Fullscreen confirmation without flipping it. */
    protected onCancelFullscreen(): void {
        if (this.isTogglingFullscreen()) return;
        this.fullscreenTargetCard.set(null);
    }

    /**
     * Confirms the Fullscreen confirmation — flips Fullscreen for the queued card. The confirmation
     * modal stays open with its Fullscreen button showing a loading state ({@link
     * isTogglingFullscreen}) for the length of the request, rather than closing right away; {@link
     * onToggleFullscreen} swaps it for the success modal once the API actually confirms it (or
     * just closes it on failure, same as any other revert here).
     */
    protected onConfirmFullscreen(): void {
        const target = this.fullscreenTargetCard();
        if (!target) return;
        this.onToggleFullscreen(target);
    }

    /**
     * Holds the asset picked in the Swap Content modal and asks for confirmation before swapping —
     * the modal only ever hands back one item, since it opens `app-add-content` with
     * `singleSelect`. The picker stays open underneath, so cancelling returns to it.
     *
     * @param items - The Swap Content modal's selection; 0 or 1 items.
     */
    protected onSwapContentSelected(items: NewScreenSelectedContent[]): void {
        const asset = items[0];
        if (!asset || !this.swapTargetCard()) return;
        this.pendingSwapAsset.set(asset);
    }

    /**
     * Confirms "Swap Content?" — replaces {@link swapTargetCard} in place with the pending asset
     * via `PATCH /api/playlists/{id}/contents/{playlistContentId}/swap`, keeping its position. Success
     * clears the picker's selection, closes it and shows "Content Swapped", so the next Swap Content
     * opens with nothing picked. A failure keeps the picker and its pick open and shows why in
     * "Swap Failed" (see {@link toSwapErrorMessage}).
     */
    protected onConfirmSwap(): void {
        const asset = this.pendingSwapAsset();
        const target = this.swapTargetCard();
        const playlistId = this.playlistId;
        if (!asset || !target || !playlistId || this.isSwapping()) return;

        this.playlistsService
            .swapPlaylistContent(playlistId, target.id, { contentId: asset.id })
            .pipe(withLoading(this.isSwapping), takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: () => {
                    this.cards.update((cards) =>
                        cards.map((card) =>
                            card.kind === 'single' && card.id === target.id
                                ? this.toSwappedSingleCard(asset, card)
                                : card,
                        ),
                    );
                    this.pendingSwapAsset.set(null);
                    this.addContentStepsService.clearDraft();
                    this.showSwapContentModal.set(false);
                    this.swapTargetCard.set(null);
                    this.showSwapSuccessModal.set(true);
                },
                error: (err: unknown) => {
                    this.pendingSwapAsset.set(null);
                    this.swapError.set(this.toSwapErrorMessage(err));
                },
            });
    }

    /**
     * Explains a failed swap. A 409 is the API refusing to swap a row for the media it already
     * plays. Anything else shows the API's own message.
     *
     * @param err - The error the swap request failed with.
     * @returns The message for the "Swap Failed" modal.
     */
    private toSwapErrorMessage(err: unknown): string {
        if (err instanceof HttpErrorResponse && err.status === 409) {
            return 'The selected asset is already the current content of this row.';
        }

        const apiMessage =
            err instanceof HttpErrorResponse && typeof err.error?.message === 'string'
                ? err.error.message
                : null;
        return apiMessage || 'An error occurred while swapping the content. Please try again.';
    }

    /**
     * Maps a Swap Content pick onto the single card shape the grid renders, keeping the row id and
     * position the swapped-out card held — the swap replaces the media, not the row.
     *
     * @param asset - The picked replacement.
     * @param card - The card being replaced.
     */
    private toSwappedSingleCard(
        asset: NewScreenSelectedContent,
        card: UiPlaylistSingleCard,
    ): UiPlaylistSingleCard {
        return {
            kind: 'single',
            id: card.id,
            contentId: asset.id,
            position: card.position,
            name: asset.title,
            type: asset.type.toLowerCase() === 'video' ? 'video' : 'image',
            thumbnail: asset.thumbnail,
            mediaUrl: asset.src || undefined,
            duration: asset.duration ? Number(asset.duration) : null,
            dateAdded: asset.createdAt ?? new Date().toISOString(),
            uploader: asset.ownerName ?? '',
        };
    }

    /**
     * Moves the Quick Move card to the picked position, the cards between shifting over by one,
     * and saves the new order. The grid only takes the new order once the API accepts it; a failed
     * request keeps the modal open with the error.
     *
     * @param position - The 1-based position picked in the modal.
     */
    protected onQuickMove(position: number): void {
        const card = this.quickMove()?.card;
        const cards = this.cards();
        const from = card ? cards.indexOf(card) : -1;
        const to = Math.min(Math.max(position, 1), cards.length) - 1;
        const playlistId = this.route.snapshot.paramMap.get('id');

        if (!card || from < 0 || from === to || !playlistId) {
            this.closeQuickMove();
            return;
        }

        const others = cards.filter((_, index) => index !== from);
        const next = [...others.slice(0, to), card, ...others.slice(to)].map((item, index) =>
            item.position === index + 1 ? item : { ...item, position: index + 1 },
        );

        const orderedPlaylistContentIds = this.toApiOrder(next);

        // Moving only across placeholder Blocks leaves the saved order as it was.
        if (orderedPlaylistContentIds.join() === this.toApiOrder(cards).join()) {
            this.cards.set(next);
            this.closeQuickMove();
            return;
        }

        this.quickMoveError.set(null);
        this.playlistsService
            .reorderPlaylistContents(playlistId, { orderedPlaylistContentIds })
            .pipe(
                withLoading(this.isQuickMoving),
                catchError(() => {
                    this.quickMoveError.set('Could not move the content. Please try again.');
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.cards.set(next);
                // Not `closeQuickMove()`: its `isQuickMoving()` guard is still true here —
                // `withLoading` resets it via `finalize`, which fires after this `next` callback,
                // not before — so it would silently no-op and leave the modal open.
                this.quickMove.set(null);
                this.quickMoveError.set(null);
                this.showQuickMoveSuccessModal.set(true);
            });
    }

    /**
     * Flips Fullscreen for a card's playlist content once its confirmation is confirmed (see
     * {@link onConfirmFullscreen}). Single content cards only — Blocks have no fullscreen icon.
     * The card flips right away; a failure flips it back and explains why in "Fullscreen Failed"
     * (see {@link toFullscreenErrorMessage}).
     *
     * The grid updates right away and goes back if the API rejects it. Every card of the same
     * playlist content follows, since the setting belongs to the item, not to one of its entries.
     * The confirmation modal itself stays open and shows {@link isTogglingFullscreen} for the
     * length of the request — it's only dismissed once the request settles, swapped for the
     * shared success modal on success, or just closed on failure.
     *
     * @param card - The card to flip.
     */
    private onToggleFullscreen(card: UiPlaylistSingleCard): void {
        const isFullscreen = !card.isFullscreen;
        this.setFullscreen(card.id, isFullscreen);

        // Placeholder Blocks and unsaved library cards have nothing to save to — nothing to wait
        // on, so close the confirmation right away with no API round trip and no success modal.
        const playlistId = this.route.snapshot.paramMap.get('id');
        if (!this.apiContentIds.has(card.id) || !playlistId) {
            this.fullscreenTargetCard.set(null);
            return;
        }

        this.playlistsService
            .updatePlaylistContentSettings(playlistId, card.id, {
                isFullscreen,
            })
            .pipe(
                withLoading(this.isTogglingFullscreen),
                catchError((err: unknown) => {
                    this.setFullscreen(card.id, !isFullscreen);
                    this.fullscreenTargetCard.set(null);
                    this.fullscreenError.set(this.toFullscreenErrorMessage(err, isFullscreen));
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.fullscreenTargetCard.set(null);
                this.fullscreenSuccessMessage.set(
                    isFullscreen
                        ? 'Content is now set to fullscreen.'
                        : 'Content is no longer set to fullscreen.',
                );
                this.showFullscreenSuccessModal.set(true);
            });
    }

    /**
     * Explains a failed Fullscreen change: the API's own message when it sends one, otherwise a
     * generic one naming the way it was being flipped.
     *
     * @param err - The error the request failed with.
     * @param isFullscreen - The value that failed to save.
     * @returns The message for the "Fullscreen Failed" modal.
     */
    private toFullscreenErrorMessage(err: unknown, isFullscreen: boolean): string {
        const apiMessage =
            err instanceof HttpErrorResponse && typeof err.error?.message === 'string'
                ? err.error.message
                : null;
        const action = isFullscreen ? 'setting the content to' : 'unsetting the content from';
        return apiMessage || `An error occurred while ${action} fullscreen. Please try again.`;
    }

    /**
     * Sets the fullscreen flag on every single card of a playlist content.
     *
     * @param id - Playlist content id of the cards.
     * @param isFullscreen - The new value.
     */
    private setFullscreen(id: string, isFullscreen: boolean): void {
        this.cards.update((cards) =>
            cards.map((card) =>
                card.kind === 'single' && card.id === id && card.isFullscreen !== isFullscreen
                    ? { ...card, isFullscreen }
                    : card,
            ),
        );
    }

    /** Closes the Quick Move modal, unless its reorder request is still in flight. */
    protected closeQuickMove(): void {
        if (this.isQuickMoving()) return;
        this.quickMove.set(null);
        this.quickMoveError.set(null);
    }

    /** Closes the Quick Move success modal. */
    protected onQuickMoveSuccessModalClose(): void {
        this.showQuickMoveSuccessModal.set(false);
    }

    /**
     * Maps a single card to the values the Settings modal's form is seeded with.
     *
     * @param card - The card Settings was opened for.
     * @param licenses - The card's saved Play Where whitelist, once {@link settingsLicensesResource}
     * loads it; empty until then or when the card has none.
     */
    private toSettingsData(
        card: UiPlaylistSingleCard,
        licenses: string[] = [],
    ): PlaylistSettingsData {
        return {
            duration: card.duration ?? 20,
            setFullscreen: !!card.isFullscreen,
            licenses,
            ...(card.schedule ? { schedule: mapScheduleToDraft(card.schedule) } : {}),
        };
    }

    /**
     * Maps the Settings form's Schedule tab onto the API's schedule shape — a straight port of
     * `add-content.utils.ts`'s `buildAssignContentsSchedule` (the Add Content flow's own
     * mapper, confirmed working on `feature/add-content-playlist`) onto
     * {@link UpdatePlaylistContentScheduleDto}. Only Custom Schedule sends a play window;
     * Default Play and Do Not Play send just their flags.
     *
     * @param schedule - The Schedule tab's last emitted value.
     */
    private buildScheduleDto(
        schedule: PlaylistSettingsData['schedule'],
    ): UpdatePlaylistContentScheduleDto {
        const type = schedule?.type ?? 'default';
        if (!schedule || type !== 'custom') {
            return { isCustomSchedule: false, doNotPlay: type === 'do-not-play' };
        }

        const defaults = PlaylistSettingsContentComponent.DEFAULT_VALUES;
        const { dateRange, playTime, daysToPlay } = schedule;
        const toHourMinute = (time: string | null, fallback: string): string =>
            PlaylistSettingsContentComponent.formatTime(time, fallback).slice(0, 5);

        return {
            isCustomSchedule: true,
            doNotPlay: false,
            startDatetime: dateRange.start
                ? new Date(dateRange.start).toISOString()
                : PlaylistSettingsContentComponent.defaultStartDatetime,
            endDatetime: dateRange.end
                ? new Date(dateRange.end).toISOString()
                : PlaylistSettingsContentComponent.defaultEndDatetime,
            startTime: playTime.is24hours
                ? defaults.START_TIME.slice(0, 5)
                : toHourMinute(playTime.start, defaults.START_TIME),
            endTime: playTime.is24hours
                ? defaults.END_TIME.slice(0, 5)
                : toHourMinute(playTime.end, defaults.END_TIME),
            daysOfWeek: daysToPlay.playAllDays
                ? defaults.DAYS_OF_WEEK
                : daysToPlay.selectedDays.map((day) => defaults.DAY_MAP[day]),
            alternateWeeks: schedule.alternateWeeks ?? false,
            ...(schedule.repeat ? { repeat: schedule.repeat } : {}),
            ...(schedule.contentScheduleId
                ? { contentScheduleId: schedule.contentScheduleId }
                : {}),
        };
    }

    /**
     * Saves the Settings modal's form to the card it was opened for.
     *
     * @remarks
     * Every field updates the card in the grid right away, and every field is now sent to the
     * API too — `isFullscreen`/`duration` as before, plus `schedule` (via
     * {@link buildScheduleDto}) and `licenses`, modeled on the Add Content flow's own
     * `AssignContentsToPlaylistDto` payload. That flow only ever sends these at creation time,
     * so this is the first place anything re-sends them for an already-added item — if the
     * backend doesn't accept them here, that surfaces as a save error rather than silently
     * doing nothing.
     *
     * @param data - The settings form's latest values.
     */
    protected onSaveContentSettings(data: PlaylistSettingsData): void {
        const card = this.contentSettingsCard();
        const playlistId = this.route.snapshot.paramMap.get('id');
        if (!card || !playlistId) return;

        // Videos play for their own length — duration is read-only in the form and isn't
        // part of what's saved, locally or to the API; the backend rejects it on video rows.
        const isVideo = card.type === 'video';

        // `ntv-input` hands its ControlValueAccessor the native `<input type="number">`'s raw
        // string value, so `data.duration` can still be a string like `"25"` here even though
        // `PlaylistSettingsData` types it as `number` — straight off `contentDurationFC.value`,
        // same quirk `add-content.utils.ts` already casts around on every one of its own
        // `duration` sends. Left uncast, the API rejects it: "duration must be a number".
        const duration = Number(data.duration) || 20;

        this.cards.update((cards) =>
            cards.map((item) =>
                item.kind === 'single' && item.id === card.id
                    ? {
                          ...item,
                          ...(isVideo ? {} : { duration }),
                          isFullscreen: data.setFullscreen,
                      }
                    : item,
            ),
        );

        // Placeholder Blocks and unsaved library cards have nothing to save to.
        if (!this.apiContentIds.has(card.id)) {
            this.closeContentSettings();
            return;
        }

        this.settingsSaveError.set(null);
        this.playlistsService
            .updatePlaylistContentSettings(playlistId, card.id, {
                isFullscreen: data.setFullscreen,
                ...(isVideo ? {} : { duration }),
                schedule: this.buildScheduleDto(data.schedule),
                licenseIds: data.licenses,
            })
            .pipe(
                withLoading(this.isSavingSettings),
                catchError(() => {
                    this.settingsSaveError.set('Could not save settings. Please try again.');
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.showSettingsSuccessModal.set(true);
                this.loadContents();
            });
    }

    /** Closes the Settings modal, unless its save request is still in flight. */
    protected closeContentSettings(): void {
        if (this.isSavingSettings()) return;
        this.contentSettingsCard.set(null);
        this.settingsSaveError.set(null);
    }

    /**
     * Steps the Settings modal's media carousel to the previous (`-1`) or next (`1`) card in
     * {@link settingsCarousel}, re-seeding the form from that card instead of closing the modal.
     * A no-op while a save is in flight, or at either end of the list.
     *
     * @param delta - `-1` for Prev, `1` for Next.
     */
    protected onNavigateSettings(delta: -1 | 1): void {
        if (this.isSavingSettings()) return;

        const next = this.settingsCarousel()[this.settingsCarouselIndex() + delta];
        if (!next) return;

        this.settingsSaveError.set(null);
        this.contentSettingsCard.set(next);
    }

    /**
     * The playlist content ids of the cards in their order, as the reorder request takes them:
     * only ids from the API, and each once, since the entries of one item share its id.
     *
     * @param cards - The cards, in order.
     */
    private toApiOrder(cards: UiPlaylistCard[]): string[] {
        const ids = cards.map((card) => card.id).filter((id) => this.apiContentIds.has(id));
        return [...new Set(ids)];
    }

    /**
     * Puts library items at the very start of the playlist, first row and column, keeping their
     * order. Every "+" and "Add all +" goes through here.
     *
     * @param items - The items to add.
     */
    protected onLibraryAdd(items: UiPlaylistLibraryItem[]): void {
        this.insertCards(items, 0);
    }

    /**
     * Starts previewing a row dragged in from the sidebar, the moment the drag begins — before the
     * pointer has even reached the container. Reported by the sidebar's {@link
     * PlaylistContentLibraryComponent.itemDragStart}, since a browser only allows reading a drag's
     * data on drop, not while it is still in flight over a target.
     *
     * @param item - The row being dragged.
     */
    protected onLibraryDragStart(item: UiPlaylistLibraryItem): void {
        this.draggedLibraryItem.set(item);
    }

    /** Ends a library-row drag, dropped or not, the same way {@link onCardDragEnd} ends one. */
    protected onLibraryDragEnd(): void {
        this.draggedLibraryItem.set(null);
        this.reorderIndex.set(null);
    }

    /**
     * Lets a card be dropped on the container: an existing one being reordered previews at the
     * hovered position (see {@link reorderTo}), and so does a library row being dragged in, using
     * the same edge detection {@link indexAt} uses for it.
     *
     * @param event - The drag event over the container.
     */
    protected onDragOver(event: DragEvent): void {
        // Dragging cards into a new position, or a library row in, is a grid-only interaction —
        // the list view has no positions to drop between.
        if (this.viewMode() !== 'grid') return;

        if (this.draggedCardId() !== null) {
            event.preventDefault();
            if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
            this.reorderTo(event);
            return;
        }

        if (this.draggedLibraryItem() === null) return;

        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';

        // An empty playlist has no cards to hover — the empty state's own copy invites dragging
        // a row in here, so there must be a position to drop at regardless.
        if (this.cards().length === 0) {
            this.reorderIndex.set(0);
            return;
        }

        // Only move the preview while genuinely over a card — the pointer crosses plain grid gaps
        // and padding constantly while dragging, and snapping the preview to "end of list" on
        // every such gap (as opposed to just leaving it where it last was) is what made this drag
        // feel glitchy.
        const index = this.indexAt(event);
        if (index !== null) this.reorderIndex.set(index);
    }

    /**
     * Clears the preview once the drag leaves the container, not when it only crosses into a child
     * of it. The card or row stays remembered, so the preview picks back up if the drag returns.
     *
     * @param event - The drag event leaving an element of the container.
     */
    protected onDragLeave(event: DragEvent): void {
        const container = event.currentTarget as HTMLElement;
        if (event.relatedTarget instanceof Node && container.contains(event.relatedTarget)) return;

        this.reorderIndex.set(null);
    }

    /**
     * Commits whichever drag was in progress: an existing card takes its previewed position, or a
     * library row is inserted at it.
     *
     * @param event - The drop event.
     */
    protected onDrop(event: DragEvent): void {
        if (this.viewMode() !== 'grid') return;

        if (this.draggedCardId() !== null) {
            event.preventDefault();
            this.commitReorder();
            return;
        }

        if (this.draggedLibraryItem() === null) return;

        event.preventDefault();
        this.commitLibraryDrop();
    }

    /**
     * Where a drop at the pointer lands: before the card it is over when on that card's leading
     * half, after it on the trailing half. Null when the pointer is not over a card at all — the
     * plain gaps and padding between cards, which the pointer crosses constantly while dragging —
     * so the caller can leave the preview where it last was instead of snapping it around.
     *
     * @param event - The drag event.
     */
    private indexAt(event: DragEvent): number | null {
        const card = (event.target as HTMLElement | null)?.closest<HTMLElement>(
            '[data-card-index]',
        );
        if (!card) return null;

        const index = Number(card.dataset['cardIndex']);
        const box = card.getBoundingClientRect();
        const trailing =
            this.viewMode() === 'grid'
                ? event.clientX > box.left + box.width / 2
                : event.clientY > box.top + box.height / 2;

        return trailing ? index + 1 : index;
    }

    /**
     * Inserts the previewed library row at its previewed position, the same position
     * {@link commitReorder} reads for an existing card, then ends the drag.
     */
    private commitLibraryDrop(): void {
        const item = this.draggedLibraryItem();
        const index = this.reorderIndex();
        if (item && index !== null) this.insertCards([item], index);

        this.onLibraryDragEnd();
    }

    /**
     * Maps a library row to a single card.
     *
     * @param item - The row from the sidebar.
     * @param id - The card's id — unique per real insert, or the shared preview sentinel.
     */
    private toLibrarySingleCard(item: UiPlaylistLibraryItem, id: string): UiPlaylistSingleCard {
        return {
            kind: 'single',
            id,
            contentId: item.id,
            position: 0,
            name: item.name,
            type: item.type,
            thumbnail: item.thumbnail,
            mediaUrl: item.mediaUrl,
            duration: item.duration,
            dateAdded: new Date().toISOString(),
            uploader: item.uploader,
        };
    }

    /**
     * The placeholder card that previews a library row being dragged in, at {@link
     * LIBRARY_PREVIEW_ID} so the drop-preview styling can find it regardless of position.
     *
     * @param item - The row being dragged.
     */
    private toPreviewCard(item: UiPlaylistLibraryItem): UiPlaylistSingleCard {
        return this.toLibrarySingleCard(item, this.LIBRARY_PREVIEW_ID);
    }

    /**
     * Inserts library items as cards and keeps the count and positions in step.
     *
     * @param items - The items to insert, in order.
     * @param index - Index in {@link cards} the first one takes.
     */
    private insertCards(items: UiPlaylistLibraryItem[], index: number): void {
        this.insertLocalCards(
            items.map((item) =>
                this.toLibrarySingleCard(item, `library-${item.id}-${++this.addedCount}`),
            ),
            index,
        );
    }

    /**
     * Adds empty slots at the very start of the playlist, first row and column — Add Slot's
     * confirm (Super Admin only). Like a card added from the library, a slot is local until the
     * playlist is saved: it can be moved, filled through its menu's Modify, or removed.
     *
     * @param count - How many slots to add.
     * @returns How many slots were added.
     */
    public addSlots(count: number): number {
        const total = Math.max(0, Math.floor(count));
        const now = new Date().toISOString();
        const slots: UiPlaylistSingleCard[] = Array.from({ length: total }, () => ({
            kind: 'single',
            id: `slot-${++this.slotCount}`,
            contentId: '',
            position: 0,
            name: PLAYLIST_SLOT_NAME,
            type: 'image',
            isSlot: true,
            thumbnail: '',
            duration: PLAYLIST_SLOT_DURATION_SECONDS,
            dateAdded: now,
            uploader: '',
        }));

        this.insertLocalCards(slots, 0);
        return slots.length;
    }

    /**
     * Fills the slot Configure Slot is open for with the pick, in place — it keeps the slot's id and
     * position, so it stays where it was moved to. The picker hands back at most one item, since
     * it opens with `singleSelect`: a media asset becomes an ordinary card, an ad vendor from the
     * Programmatic Content tab becomes a programmatic card (see {@link toProgrammaticCard}).
     *
     * @param draft - The picker's draft, read for its one pick and that pick's `metadata`.
     */
    protected onSlotDraftSubmitted(draft: Partial<AddContentData>): void {
        const pick = draft.selectedContents?.selectedItems?.[0];
        const slot = this.slotToFill();
        if (!pick || !slot) return;

        const vendorId = pick.metadata?.[PROGRAMMATIC_VENDOR_ID_KEY];
        const card =
            typeof vendorId === 'string' && vendorId
                ? this.toProgrammaticCard(
                      { vendorId, vendorName: pick.title || pick.name || 'Programmatic' },
                      slot,
                  )
                : this.toSwappedSingleCard(mapDraftItemsToScreenContents([pick])[0], slot);
        // Remembered so Modify reopens on the same tab with this pick selected.
        const filled: UiPlaylistSingleCard = {
            ...card,
            slotPick: { item: pick, tabId: draft.selectedContents?.tabId },
        };

        this.cards.update((cards) => cards.map((card) => (card.id === slot.id ? filled : card)));
        this.addContentStepsService.clearDraft();
        this.slotToFill.set(null);
        this.toastService.success(`Slot set to “${filled.name}” · push updates to apply`);
    }

    /**
     * The card a slot becomes once filled with an ad vendor: it keeps the slot's id, position and
     * play time, and shows the vendor's name.
     *
     * @param vendor - The vendor picked on the Programmatic Content tab.
     * @param slot - The slot being filled.
     */
    private toProgrammaticCard(
        vendor: UiPlaylistProgrammaticFill,
        slot: UiPlaylistSingleCard,
    ): UiPlaylistSingleCard {
        return {
            kind: 'single',
            id: slot.id,
            contentId: vendor.vendorId,
            position: slot.position,
            name: vendor.vendorName,
            type: 'image',
            programmatic: vendor,
            thumbnail: '',
            duration: slot.duration ?? PLAYLIST_SLOT_DURATION_SECONDS,
            dateAdded: new Date().toISOString(),
            uploader: '',
        };
    }

    /** Closes Configure Slot's asset picker, leaving the slot empty. */
    protected onSlotPickerClose(): void {
        this.slotToFill.set(null);
    }

    /**
     * Inserts unsaved cards — library items or empty slots — and keeps the count and positions in
     * step.
     *
     * @param added - The cards to insert, in order.
     * @param index - Index in {@link cards} the first one takes.
     */
    private insertLocalCards(added: UiPlaylistSingleCard[], index: number): void {
        if (!added.length) return;

        this.cards.update((cards) =>
            [...cards.slice(0, index), ...added, ...cards.slice(index)].map((card, i) =>
                card.position === i + 1 ? card : { ...card, position: i + 1 },
            ),
        );
        this.paginationMeta.update((meta) => ({
            ...meta,
            totalCount: meta.totalCount + added.length,
        }));
        this.playlistTotal.update((total) => total + added.length);
    }

    /**
     * Checks or unchecks the card of a gallery tile when its checkbox is toggled.
     *
     * @param event - Selection event emitted by the tile.
     */
    protected onTileSelectionToggle(event: ThumbnailItemSelectionEvent): void {
        this.onToggleCard(event.item.id);
    }

    /**
     * The gallery tile (`ntv-thumbnail-item`) data for a single card.
     *
     * @param card - The single card to render as a tile.
     */
    protected thumbnailOf(card: UiPlaylistSingleCard): ThumbnailItem {
        let item = this.thumbnailItems.get(card);
        if (!item) {
            item = {
                id: card.id,
                name: card.name,
                type: card.type === 'video' ? 'video' : 'image',
                src: card.mediaUrl || card.thumbnail,
                // The video itself, which the tile loads and plays on hover, as the media library's
                // tiles do; the thumbnail is only the picture shown until then.
                url: card.mediaUrl || undefined,
                thumbnail: card.thumbnail,
            };
            this.thumbnailItems.set(card, item);
        }
        return item;
    }

    /**
     * Cuts a Block into the pieces that sit on one row each. An item is never split: a channel
     * takes two columns, anything else one. What fits in the columns left of the current row goes
     * there; the rest starts the next row. A channel that reaches a row with only its last column
     * free takes that one column, drawn narrow, so the row is not left with an empty cell.
     *
     * @param block - The Block to place.
     * @param columns - Columns of the grid.
     * @param used - Columns already taken in the row the Block starts on.
     * @returns The pieces in order, and how many columns are taken in the row the Block ends on.
     */
    private splitBlock(
        block: UiPlaylistBlockCard,
        columns: number,
        used: number,
    ): { segments: { items: UiPlaylistSingleCard[]; span: number }[]; used: number } {
        const segments: { items: UiPlaylistSingleCard[]; span: number }[] = [];
        const remaining = [...block.items];
        let taken = used;

        // A Block whose items the API did not send still takes one column, so it stays visible.
        if (!remaining.length) {
            return { segments: [{ items: [], span: 1 }], used: (taken + 1) % columns };
        }

        while (remaining.length) {
            const items: UiPlaylistSingleCard[] = [];
            let span = 0;

            while (remaining.length) {
                const free = columns - taken - span;
                const width = remaining[0].type === 'channel' && free !== 1 ? 2 : 1;
                if (width > free) break;

                items.push(remaining.shift() as UiPlaylistSingleCard);
                span += width;
            }

            if (!items.length) {
                taken = 0;
                continue;
            }

            segments.push({ items, span });
            taken = (taken + span) % columns;
        }

        return { segments, used: taken };
    }

    /**
     * Receives the debounced search value from the toolbar searchbar.
     *
     * @param value - Latest search term from the searchbar.
     */
    protected onSearchValueChange(value: string): void {
        this.queryParams.update((params) => ({ ...params, page: 1 }));
        this.searchTerm.set((value ?? '').trim());
    }

    /**
     * Handles going to the next page of playlist contents.
     */
    protected onNextPage(): void {
        this.queryParams.update((params) => ({
            ...params,
            page: (params.page ?? 1) + 1,
        }));
    }

    /**
     * Maps the API's playlist contents to grid cards.
     *
     * @remarks
     * A `block` item becomes one Block card carrying the entries under its `contents` in their
     * internal order; its name and totals come from the Block itself ({@link loadBlocks}), falling
     * back to the item's `metadata.name`. Any other item wraps an array of media entries under
     * `contents`; each entry renders as its own card.
     *
     * @param playlistContents - The playlistContents array from the API response.
     * @param blocks - The Blocks the contents point to and their saved entries, keyed by `blockId`.
     * @param append - When true, appends the mapped cards to the existing list.
     */
    private mapDataToUi(
        playlistContents: ApiPlaylistContent[],
        blocks: Map<string, UiPlaylistBlockDetails>,
        append = false,
    ): void {
        const mapped = playlistContents.flatMap<UiPlaylistCard>((item) => {
            const contents: ApiPlaylistContentEntry[] = Array.isArray(item.contents)
                ? item.contents
                : [];

            if (this.isBlockContent(item)) {
                return [this.toBlockCard(item, contents, blocks.get(item.blockId ?? ''))];
            }

            const entries = contents.length ? contents : [item];
            return entries.map((entry) => this.toSingleCard(entry, item));
        });

        if (!append) this.apiContentIds.clear();
        mapped.forEach((card) => this.apiContentIds.add(card.id));

        const offset = append ? this.cards().length : 0;
        const numbered = mapped.map((card, index) => ({ ...card, position: offset + index + 1 }));

        if (append) {
            this.cards.update((prev) => [...prev, ...numbered]);
        } else {
            this.cards.set(numbered);
        }
    }

    /**
     * Whether a playlist content is a Block rather than a single image, video or channel.
     *
     * @param item - The playlist content.
     */
    private isBlockContent(item: ApiPlaylistContent): boolean {
        return String(item.contentType).toLowerCase() === 'block';
    }

    /**
     * Maps a `block` playlist content to a Block card.
     *
     * @remarks
     * Each item plays for its saved entry's duration — `contents` only carries the media or channel
     * record itself, so a channel's `duration` there is the whole channel's runtime.
     *
     * @param item - The playlist content pointing to the Block.
     * @param contents - The Block's entries the API sent under `contents`, in their internal order.
     * @param details - The Block itself and its saved entries, when they could be fetched.
     */
    private toBlockCard(
        item: ApiPlaylistContent,
        contents: ApiPlaylistContentEntry[],
        details?: UiPlaylistBlockDetails,
    ): UiPlaylistBlockCard {
        const block: ApiBlock | undefined = details?.block ?? undefined;
        const savedDurations: Map<string, number[]> = this.toSavedDurations(details?.entries ?? []);
        const items: UiPlaylistSingleCard[] = contents.map((entry) => {
            const card: UiPlaylistSingleCard = this.toSingleCard(entry, item, true);
            const saved: number | undefined = savedDurations
                .get(entry.channelId || entry.contentId || '')
                ?.shift();
            return saved ? { ...card, duration: saved } : card;
        });
        const itemsDuration = items.reduce((sum, card) => sum + (card.duration ?? 0), 0);
        const metadataName = item.metadata?.['name'];
        const name =
            block?.blockName ||
            (typeof metadataName === 'string' && metadataName ? metadataName : 'Untitled Block');

        return {
            kind: 'block',
            id: item.playlistContentId,
            blockId: item.blockId || undefined,
            position: 0,
            name,
            metadata: block?.metadata ?? null,
            description: this.descriptionOf(block?.metadata ?? item.metadata),
            isFullscreen: item.isFullscreen,
            schedule: item.schedules?.[0],
            // The Block's own total sums every active entry; the cards only know the entries that
            // carry a saved duration, so on their own they leave an entry without one out.
            totalDuration:
                Number(block?.totalDuration) || itemsDuration || Number(item.duration ?? 0),
            totalContent: items.length || block?.totalContent || 0,
            items,
            dateAdded: item.createdAt ?? null,
            uploader: (item.block?.createdByName ?? block?.createdByName)?.trim() ?? '',
        };
    }

    /**
     * Groups a Block's saved entry durations by the media or channel they play, in play order, so
     * an item listed twice takes each of its durations in turn.
     *
     * @param entries - The Block's saved entries.
     * @returns The positive durations, keyed by media or channel id.
     */
    private toSavedDurations(entries: ApiBlockContent[]): Map<string, number[]> {
        const durations = new Map<string, number[]>();

        [...entries]
            .sort((a, b) => a.sequence - b.sequence)
            .forEach((entry) => {
                const id: string | null = entry.channelId || entry.contentId;
                const duration: number = Number(entry.duration);
                if (!id || !(duration > 0)) return;
                durations.set(id, [...(durations.get(id) ?? []), duration]);
            });

        return durations;
    }

    /**
     * The `description` a Block keeps in its metadata, when it has one.
     *
     * @param metadata - The Block's or its playlist content's metadata.
     */
    private descriptionOf(
        metadata: Record<string, unknown> | null | undefined,
    ): string | undefined {
        const description = metadata?.['description'];
        return typeof description === 'string' && description ? description : undefined;
    }

    /**
     * Fetches every distinct Block the given playlist contents point to, with its saved entries.
     * Whatever fails to load comes back null or empty, so its card falls back to what the playlist
     * content itself carries.
     *
     * @param playlistContents - The playlistContents array from the API response.
     * @returns The fetched Blocks and their entries keyed by `blockId`.
     */
    private loadBlocks(
        playlistContents: ApiPlaylistContent[],
    ): Observable<Map<string, UiPlaylistBlockDetails>> {
        const blockIds = [
            ...new Set(
                playlistContents
                    .filter((item) => this.isBlockContent(item) && item.blockId)
                    .map((item) => item.blockId as string),
            ),
        ];
        if (!blockIds.length) return of(new Map<string, UiPlaylistBlockDetails>());

        return forkJoin(
            blockIds.map((blockId) =>
                forkJoin({
                    block: this.blocksService.getBlockById(blockId).pipe(
                        map((res): ApiBlock | null => res.data),
                        catchError(() => of(null)),
                    ),
                    entries: this.blocksService
                        .getBlockContents(blockId)
                        .pipe(catchError(() => of<ApiBlockContent[]>([]))),
                }).pipe(map((details) => [blockId, details] as const)),
            ),
        ).pipe(map((blocks) => new Map<string, UiPlaylistBlockDetails>(blocks)));
    }

    /**
     * Maps one media entry of a playlist content to a single card.
     *
     * @param entry - The media entry (`contents[n]`), or the playlist content itself.
     * @param item - The playlist content owning the entry.
     * @param isBlockEntry - Whether the entry sits inside a Block, whose own duration is not the entry's.
     */
    private toSingleCard(
        entry: ApiPlaylistContentEntry,
        item: ApiPlaylistContent,
        isBlockEntry = false,
    ): UiPlaylistSingleCard {
        const fileType = entry.fileType ?? entry.fileName ?? item.contentType;
        // A media record reports 0 for a static image, which would hide the length the playlist
        // gives it, so only a positive length takes precedence over the playlist content's own.
        const entryDuration = Number(entry.duration);
        const duration =
            entryDuration > 0 ? entryDuration : isBlockEntry ? 0 : Number(item.duration ?? 0);
        const isChannel = !!(entry.channelId || item.channelId);

        // `item.contentId` is the documented field, but some API responses leave it blank and
        // only populate the nested `entry.contentId` (from `item.contents[n]`) or, for channel
        // rows, `item.channelId`. A Block's channel entry carries only its own `channelId` — no
        // `contentId` — and Modify Block and Duplicate Block send this id back as the channel's,
        // so it must not fall through to blank.
        const contentId =
            item.contentId || entry.contentId || entry.channelId || item.channelId || '';

        return {
            kind: 'single',
            id: item.playlistContentId,
            contentId,
            position: 0,
            name: entry.title ?? entry.fileName ?? entry.name ?? entry.channelName ?? 'Untitled',
            type: isChannel ? 'channel' : (getContentType(fileType) as 'image' | 'video'),
            thumbnail: entry.thumbnail ?? entry.thumbnailUrl ?? entry.url ?? '',
            mediaUrl: entry.url ?? '',
            duration: duration > 0 ? duration : null,
            dateAdded: item.createdAt ?? null,
            uploader: entry.createdByName?.trim() ?? '',
            isFullscreen: !!item.isFullscreen,
            schedule: item.schedules?.[0],
            itemDuration: item.duration ?? null,
            fileSize: entry.fileSize ?? null,
        };
    }

    /** Refetches the contents from the first page, eg. after the page header added new ones. */
    public reloadContents(): void {
        this.queryParams.update((params) => ({ ...params, page: 1 }));
    }

    /**
     * Loads playlist contents via the dedicated `/contents` endpoint.
     *
     * @param search - Optional search term used to filter assets by name on the API side.
     * @param append - When true, appends the fetched contents to the existing list.
     */
    protected loadContents(search = '', append = false): void {
        const playlistId = this.route.snapshot.paramMap.get('id');
        if (!playlistId) {
            return;
        }

        this.loadContentsSubscription?.unsubscribe();

        if (append) {
            this.isLoadingMoreContents.set(true);
        }

        const queryParams = this.queryParams();
        const filters = this.buildContentFilters();
        const params: BaseQueryParams = {
            ...queryParams,
            ...(search ? { search } : {}),
            ...(filters ? { filters } : {}),
        };

        const loadingSignal = append ? this.isLoadingMoreContents : this.isLoadingContents;

        this.loadContentsSubscription = this.playlistsService
            .getPlaylistContents(playlistId, params)
            .pipe(
                switchMap((res) =>
                    this.loadBlocks(res.data?.playlistContents ?? []).pipe(
                        map((blocks) => ({ res, blocks })),
                    ),
                ),
                withLoading(loadingSignal),
                catchError(() => EMPTY),
            )
            .subscribe(({ res, blocks }) => {
                if (res.meta?.pagination) {
                    this.paginationMeta.set(res.meta.pagination);
                    if (!search && !filters) {
                        this.playlistTotal.set(res.meta.pagination.totalCount);
                    }
                }

                this.mapDataToUi(res.data?.playlistContents ?? [], blocks, append);
                this.isLoadingMoreContents.set(false);
            });
    }

    /**
     * @protected
     * @description Removes every checked row in one batched call to
     * {@link PlaylistsService.bulkDeletePlaylistContents}, keyed by each row's own
     * `playlistContentId`.
     * @remarks Confirmed against the backend that `bulkDeletePlaylistContents`
     * (`POST .../contents/bulk-delete`) now takes `playlistContentId`s, not the shared
     * `contentId` — so checking one duplicate copy of a content removes only that row, the other
     * copies stay untouched. The call is all-or-nothing, so a failure leaves every row in place.
     */
    protected onConfirmBulkDelete(): void {
        const cards = this.selectedSingleCards();
        const playlistId = this.route.snapshot.paramMap.get('id');
        if (!cards.length || this.isBulkDeleting() || !playlistId) return;

        const removedIds = new Set(cards.map((card) => card.id));

        this.playlistsService
            .bulkDeletePlaylistContents(playlistId, { playlistContentIds: [...removedIds] })
            .pipe(
                withLoading(this.isBulkDeleting),
                catchError(() => {
                    this.showBulkDeleteModal.set(false);
                    this.blockResult.set({
                        type: 'error',
                        title: 'Remove Failed',
                        message: 'An error occurred while removing the content. Please try again.',
                    });
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.removeCards((card) => card.kind === 'single' && removedIds.has(card.id));
                this.isMarkAllActive.set(false);
                this.showBulkDeleteModal.set(false);
                this.blockResult.set({
                    type: 'success',
                    title: 'Content Removed',
                    message:
                        removedIds.size === 1
                            ? 'The content has been removed from the playlist.'
                            : `${removedIds.size} contents have been removed from the playlist.`,
                    confirmText: 'Ok',
                });
            });
    }

    /**
     * @protected
     * @description Sends only the settings changed in Bulk Modify, for every remaining item, in one request.
     * @param save - The form's values and the settings the user changed
     */
    protected onSaveBulkModify(save: PlaylistBulkSettingsSave): void {
        const playlistId = this.route.snapshot.paramMap.get('id');
        const cards = (this.bulkModifyCards() ?? []).filter((card) =>
            this.apiContentIds.has(card.id),
        );
        if (!playlistId || !cards.length) return;

        const { settings } = save;
        const changed = new Set(save.changedFields);
        const sendsDuration =
            changed.has('duration') && cards.some((card) => card.type !== 'video');
        const payload: BulkUpdatePlaylistContentSettingsDto = {
            playlistContentIds: cards.map((card) => card.id),
            ...(sendsDuration ? { duration: Number(settings.duration) } : {}),
            ...(changed.has('fullscreen') ? { isFullscreen: settings.setFullscreen } : {}),
            ...(changed.has('play-where') ? { licenseIds: settings.licenses } : {}),
            ...(changed.has('schedule')
                ? { schedule: this.buildScheduleDto(settings.schedule) }
                : {}),
        };
        if (Object.keys(payload).length === 1) return;

        this.bulkModifySaveError.set(null);
        this.playlistsService
            .bulkUpdatePlaylistContentSettings(playlistId, payload)
            .pipe(
                withLoading(this.isSavingBulkModify),
                catchError(() => {
                    this.bulkModifySaveError.set(BULK_MODIFY_SAVE_ERROR);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => this.onBulkModifySaved(payload));
    }

    /**
     * @private
     * @description Loads the licenses each item is whitelisted on, once each since the API can repeat a rule, for {@link settingsLicensesResource} and {@link blockSettingsLicensesResource}.
     * @param playlistContentIds - Playlist-content ids to load the whitelist for
     * @returns Observable of the whitelisted license ids, keyed by playlist-content id
     */
    private getWhitelistedLicenseIds(
        playlistContentIds: string[],
    ): Observable<PlaylistWhitelistByContent> {
        return fetchAllBatch(
            (params: BaseQueryParams) => this.playlistsService.getPlaylistContentLicenses(params),
            {
                filters: {
                    playlistContentId: { _in: playlistContentIds },
                    isWhitelisted: { _eq: true },
                },
            },
        ).pipe(
            map((rules) =>
                rules.reduce<PlaylistWhitelistByContent>((byContent, rule) => {
                    const licenseIds = (byContent[rule.playlistContentId] ??= []);
                    if (!licenseIds.includes(rule.licenseId)) licenseIds.push(rule.licenseId);
                    return byContent;
                }, {}),
            ),
        );
    }

    /**
     * The settings endpoint counts every license the owner has, and treats an item with no rules
     * as whitelisted on all of them, while Play Where lists only the playlist's own licenses — so
     * items that look the same on the tab would otherwise show as Mixed.
     *
     * @private
     * @description Loads each item's saved settings, with whitelisted licenses narrowed to the playlist's own, for {@link bulkModifySettingsResource}.
     * @param request - The playlist and the playlist-content rows to load
     * @returns Observable of the settings, keyed by playlist-content id
     */
    private getContentSettingsById(
        request: PlaylistContentSettingsRequest,
    ): Observable<PlaylistContentSettingsById> {
        return forkJoin({
            playlistLicenseIds: this.playlistScreensService
                .getAssignedScreens(request.playlistId)
                .pipe(map((screens) => new Set(screens.map((screen) => screen.licenseId)))),
            entries: from(request.playlistContentIds).pipe(
                mergeMap(
                    (playlistContentId) =>
                        this.playlistsService
                            .getPlaylistContentSettings(request.playlistId, playlistContentId)
                            .pipe(map((settings) => [playlistContentId, settings] as const)),
                    BULK_MODIFY_SETTINGS_CONCURRENCY,
                ),
                toArray(),
            ),
        }).pipe(
            map(({ playlistLicenseIds, entries }) =>
                Object.fromEntries(
                    entries.map(([playlistContentId, settings]) => [
                        playlistContentId,
                        {
                            ...settings,
                            selectedLicenseIds: settings.selectedLicenseIds.filter((licenseId) =>
                                playlistLicenseIds.has(licenseId),
                            ),
                        },
                    ]),
                ),
            ),
        );
    }
}
