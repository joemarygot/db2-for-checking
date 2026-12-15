/** Angular imports */
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    input,
    model,
    output,
    signal,
    TemplateRef,
    untracked,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import {
    catchError,
    debounceTime,
    distinctUntilChanged,
    EMPTY,
    filter,
    identity,
    map,
    merge,
    Observable,
    of,
    startWith,
    switchMap,
    tap,
} from 'rxjs';

/** Component imports */
import { SelectAssetsComponent } from '@features/playlists/components/ui';
import {
    Button,
    ButtonVariant,
    Modal,
    Skeleton,
    StepClickEvent,
    StepData,
    Stepper,
    StepperConfig,
} from '@ntv360/component-pantry';
import { AuthLoaderComponent } from '@shared/components/auth-loader/auth-loader.component';
import { ChannelLibraryGalleryComponent } from '@shared/components/channel-library-gallery/channel-library-gallery.component';
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
import { SearchbarComponent } from '@shared/components/searchbar/searchbar.component';
// Direct path, not the `@shared/components` barrel — this file is deliberately kept out of it
// (see the barrel's own note) and importing through it would close the cycle.
import { TabsComponent } from '@shared/components/tabs/tabs.component';
import { PreviewComponent, SettingsComponent } from './steps';

/** Local imports */
import {
    AddContentStepsService,
    BlocksService,
    ChannelLibraryService,
    ChannelService,
    NewScreenSelectedContent,
    PlaylistsService,
} from '@core';
import { UiThumbnailContent } from '@features/media-library/interfaces';
import { AddContentData, PlaylistSettingsChannelInfo } from '@features/playlists/interfaces';
import { SUB_STEPPER_CONFIG } from '@shared/constants';
import { Tab, UIChannelLibraryItem } from '@shared/interfaces';
import { withLoading, withMinimumDuration } from '@shared/utils';
import { AddContentTabDirective } from './add-content-tab.directive';
import {
    ADD_CONTENT_LEAVE_MS,
    CHANNEL_LIBRARY_GRID_COLUMNS,
    CHANNEL_LIBRARY_GRID_SKELETON_COUNT,
    CHANNEL_LIBRARY_LOAD_MORE_TILES,
    CHANNEL_LIBRARY_PAGE_LIMIT,
    CHANNEL_LIBRARY_SKELETON_TILES,
    INFINITE_SCROLL_LOADER_SIZE,
    INFINITE_SCROLL_MIN_LOADING_MS,
    INFINITE_SCROLL_THRESHOLD_PX,
} from './add-content.constants';
import {
    buildAssignContentsPayload,
    buildDraftSignature,
    getApiErrorMessage,
    getScheduleError,
    mapBlockToDraft,
    mapChannelLibraryApiItemToUi,
    mapChannelPickToSettingsInfo,
    mapChannelToSettingsInfo,
    mapDraftItemsToScreenContents,
} from './add-content.utils';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/**
 * Where step 0's items come from — one of the two built-in pickers, or `custom` for a body the
 * host projects into the picker shell itself.
 */
export type AddContentSource = 'media-library' | 'channel-library' | 'custom';

/** Steps components */
const stepsComponent = [
    SelectAssetsComponent,
    PreviewComponent,
    SettingsComponent,
    AuthLoaderComponent,
    ChannelLibraryGalleryComponent,
    SearchbarComponent,
    TabsComponent,
];

/**
 * Add Content modal — picks items from either the dealer-scoped media library (playlists/hosts
 * flow, self-submitting to a playlist) or the Channel Library (a channel's own asset picker,
 * emitting the selection for the host to attach itself), through one configurable component.
 *
 * @description
 * Which behaviour is active is entirely driven by inputs — {@link AddContentComponent.source}
 * picks the step-0 data source, {@link AddContentComponent.showPreviewStep} and
 * {@link AddContentComponent.showSettingsStep} turn the later steps on or off, and
 * {@link AddContentComponent.selfSubmit} decides whether the component itself calls
 * `PlaylistsService.assignContentsToPlaylist` (media-library's original behaviour) or just hands
 * the selection to the host via {@link AddContentComponent.contentsSelected}.
 *
 * Step 0 of the `channel-library` and `custom` sources shares one picker shell — heading, search
 * bar, an optional tab bar from {@link AddContentComponent.pickerTabs}, and the body. `custom`
 * leaves that body to the host: one `<ng-template appAddContentTab="…">` per tab, or the default
 * content slot when there are no tabs.
 *
 * @remarks
 * Angular instantiates projected content as soon as the modal exists, even while step 0 is off
 * screen. Keep `<app-add-content>` behind the host's own `@if (showAddContentModal())` — every
 * caller already does — or pass the body as tab templates, which only build once their tab is
 * active.
 *
 * @example Playlist wizard (original behaviour — media library, 3 steps, self-submitting)
 * <app-add-content
 *     [showAddContentModal]="showAddContentModal()"
 *     [selectedContentType]="'single'"
 *     [playlistId]="playlistId()"
 *     (contentAdded)="onContentAdded()"
 *     (modalClose)="showAddContentModal.set(false)" />
 *
 * @example Channel Library picker (channel-library, 1 step, host-owned submit)
 * <app-add-content
 *     source="channel-library"
 *     [showAddContentModal]="showAddContentModal()"
 *     [showPreviewStep]="false"
 *     [showSettingsStep]="false"
 *     [selfSubmit]="false"
 *     confirmLabel="Add"
 *     (contentsSelected)="onContentsSelected($event)"
 *     (modalClose)="showAddContentModal.set(false)" />
 *
 * @example Host-owned picker with tabs — the shell draws the heading, search and tab bar, and
 * each tab's body comes from its own `<ng-template appAddContentTab>`
 * <app-add-content
 *     source="custom"
 *     pickerTitle="Assets"
 *     [showAddContentModal]="showAddContentModal()"
 *     [pickerTabs]="pickerTabs"
 *     [(activePickerTab)]="activePickerTab"
 *     [isPickerValid]="hasSelection()"
 *     [selfSubmit]="false"
 *     pickerNote="Note: You can only choose 1 channel per block"
 *     (pickerSearch)="searchTerm.set($event)"
 *     (confirm)="onConfirm()"
 *     (modalClose)="showAddContentModal.set(false)">
 *     <ng-template appAddContentTab="channels"><app-channel-grid /></ng-template>
 *     <ng-template appAddContentTab="floating"><app-floating-grid /></ng-template>
 *     <a add-content-footer-start href="...">Explore Channels</a>
 * </app-add-content>
 *
 * @example Host-owned picker without tabs — everything under the heading and search bar is
 * projected through the default slot
 * <app-add-content source="custom" [showAddContentModal]="showAddContentModal()">
 *     <app-my-grid />
 * </app-add-content>
 */
@Component({
    selector: 'app-add-content',
    imports: [ModalCloseComponent, 
        Modal,
        Button,
        Stepper,
        NgTemplateOutlet,
        Skeleton,
        ConfirmationModalComponent,
        ...stepsComponent,
    ],
    templateUrl: './add-content.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './add-content.component.scss',
    host: {
        '[class.add-content--closing]': 'isClosing()',
        '(document:keydown.escape)': 'onEscape()',
    },
})
export class AddContentComponent {
    /** Injected add content steps for steps validation (media-library source) */
    private addContentStepsService = inject(AddContentStepsService);

    /** Injected playlists service to assign content (self-submit mode) */
    private playlistsService = inject(PlaylistsService);

    /** Channel Library client — backs step 0 when {@link source} is `channel-library` */
    private channelLibraryService = inject(ChannelLibraryService);

    /** Fetches the block being edited when {@link blockId} is set */
    private blocksService = inject(BlocksService);

    /** Fetches the block's picked channel for the Settings step's Channel card */
    private channelService = inject(ChannelService);

    /** Cleans up the channel-library search stream and in-flight requests on destroy */
    private destroyRef = inject(DestroyRef);

    /** Reads the reduced-motion preference before the closing animation */
    private document = inject(DOCUMENT);

    /** Host element — used to attach a capture-phase scroll listener onto the picker grid's own scrollable div (nested inside `app-channel-library-gallery`, which exposes no scroll hook of its own). */
    private hostRef = inject(ElementRef<HTMLElement>);

    /** Where step 0's items come from. Defaults to the original media-library behaviour. */
    public source = input<AddContentSource>('media-library');

    /** Whether a Preview step follows step 0. */
    public showPreviewStep = input<boolean>(true);

    /** Whether a Settings step follows Preview. Only meaningful alongside `showPreviewStep`. */
    public showSettingsStep = input<boolean>(true);

    /**
     * Whether the component itself submits the selection (calling
     * `PlaylistsService.assignContentsToPlaylist` with {@link playlistId}) — the original
     * behaviour. When `false`, the final step instead emits {@link contentsSelected} and closes,
     * leaving the host to attach the selection itself.
     */
    public selfSubmit = input<boolean>(true);

    /** Label for the confirm button on the final step. */
    public confirmLabel = input<string>('Add to Playlist');

    /** Visual style of the confirm button on the final step. */
    public confirmButtonVariant = input<ButtonVariant>('primary');

    /** Modal title. */
    public title = input<string>('Add Content');

    /** Overrides step 0's stepper label. Empty falls back to the {@link source}-derived label. */
    public selectStepLabel = input<string>('');

    /**
     * Heading above the picker body. Empty falls back to the {@link source}-derived default.
     *
     * @remarks
     * Only applies to the picker shell (`channel-library` and `custom`) — the `media-library`
     * source renders `app-select-assets-modal`, which draws its own heading.
     */
    public pickerTitle = input<string>('');

    /** Supporting line under {@link pickerTitle}. Empty falls back to the source-derived default. */
    public pickerSubtitle = input<string>('');

    /** Whether the picker shell draws its search bar. */
    public showPickerSearch = input<boolean>(true);

    /** Placeholder of the picker's search bar. Empty falls back to the source-derived default. */
    public searchPlaceholder = input<string>('');

    /**
     * Tabs drawn between the search bar and the picker body. Empty (the default) hides the tab
     * bar and the body comes from the modal's default content slot instead.
     */
    public pickerTabs = input<Tab[]>([]);

    /** Index of the active {@link pickerTabs} entry, two-way so the host can drive or follow it. */
    public activePickerTab = model<number>(0);

    /** Emphasised note under the picker body, eg. a per-block selection limit. Empty hides it. */
    public pickerNote = input<string>('');

    /**
     * Whether step 0 is satisfied when the body is host-owned (`custom` source) — the modal has
     * no view of the projected selection, so the host reports it here to gate Next/confirm.
     */
    public isPickerValid = input<boolean>(false);

    /** Per-tab bodies the host supplies as `<ng-template appAddContentTab="…">` */
    private tabTemplates = contentChildren(AddContentTabDirective);

    /** Component reference to the select assets component (media-library source) */
    public selectAssetsComponent = viewChild(SelectAssetsComponent);

    /**
     * Whether step 0 shows {@link pickerNote}. The media-library picker's note is about channels,
     * so there it only shows while the Channels tab is open.
     */
    public showPickerNote = computed<boolean>(
        () =>
            this.currentStepIndex() === 0 &&
            !!this.pickerNote() &&
            (this.source() !== 'media-library' ||
                (this.selectAssetsComponent()?.isChannelsTab() ?? false)),
    );

    /**
     * Whether the footer shows the host's `[add-content-footer-start]` content, eg. "Explore
     * Channels" — part of the picker, so step 0 only, and on the media-library source only while
     * the Channels tab is open.
     */
    protected showFooterStart = computed<boolean>(
        () =>
            this.currentStepIndex() === 0 &&
            (this.source() !== 'media-library' ||
                (this.selectAssetsComponent()?.isChannelsTab() ?? false)),
    );

    /** Component reference to the settings component */
    public settingsComponent = viewChild(SettingsComponent);

    /**
     * The block's picked channel — live from the picker while Select Assets is open, from the draft
     * once the wizard moves past it (media-library source, `block` only).
     */
    private pickedChannel = computed<UiThumbnailContent | null>(() => {
        if (this.source() !== 'media-library' || this.selectedContentType() !== 'block') {
            return null;
        }

        const picker: SelectAssetsComponent | undefined = this.selectAssetsComponent();
        if (picker) return picker.selectedChannel();

        const draftItems: UiThumbnailContent[] =
            this.addContentStepsService.getDraft().selectedContents?.selectedItems ?? [];
        return draftItems.find((item) => item.type === 'feed') ?? null;
    });

    /** Channel card details for {@link pickedChannel}, loaded as soon as it is picked */
    protected channelInfo = signal<PlaylistSettingsChannelInfo | null>(null);

    /** Channel card details already fetched this session, keyed by channel id */
    private channelInfoCache = new Map<string, PlaylistSettingsChannelInfo>();

    /** Controls the visibility of add content modal */
    public showAddContentModal = input.required<boolean>();

    /** Selected content type (media-library source) */
    public selectedContentType = input<'single' | 'block'>('single');

    /**
     * Whether `app-select-assets-modal` draws its own tab bar (media-library source).
     *
     * @remarks
     * Off by default — the playlist and create-host wizards open on a single pre-scoped list. The
     * playlists page turns it on for both content types; which tabs appear then follows
     * {@link selectedContentType}, with `block` getting the full Assigned to Dealer / Floating
     * Contents / Channels set and `single` dropping Channels.
     */
    public showSelectAssetsTabs = input<boolean>(false);

    /**
     * Whether the picker also offers the Programmatic Content tab (the active ad vendors) —
     * forwarded to `app-select-assets-modal`. Off by default; only Modify Slot turns it on.
     */
    public showProgrammaticTab = input<boolean>(false);

    /**
     * The playlist Id to assign contents to (self-submit mode), also used by the settings step
     * to fetch the Play Where whitelist.
     */
    public playlistId = input<string | null>(null);

    /** Dealer ID of the playlist owner; forwarded to select-assets so admins fetch dealer-scoped contents alongside floating. */
    public dealerId = input<string | null>(null);

    /** Channel whose contents are left out of the channel-library picker */
    public excludeChannelId = input<string | null>(null);

    /**
     * Whether a pick replaces whatever was picked before instead of adding to it, drawn as a
     * highlighted border instead of a checkbox — forwarded to `app-select-assets-modal` (media-
     * library source) for a one-asset flow like Swap Content.
     */
    public singleSelect = input<boolean>(false);

    /** Whether the picker offers the Widgets tab: single content only, never Swap or Modify Slot. */
    protected showWidgetsTab = computed<boolean>(
        () =>
            this.selectedContentType() === 'single' &&
            !this.singleSelect() &&
            !this.showProgrammaticTab(),
    );

    /**
     * Draft the wizard opens with (media-library source) — picks and settings already filled in,
     * eg. an existing block's content in Modify Block. Null starts empty.
     */
    public initialDraft = input<Partial<AddContentData> | null>(null);

    /**
     * Block being edited (media-library source) — when set, `GET /api/blocks/{id}` fills the
     * draft with the block's entries and settings, replacing whatever {@link initialDraft} seeded,
     * whenever the response carries the entries (see `mapBlockToDraft`).
     */
    public blockId = input<string | null>(null);

    /** Whether the wizard edits an existing block, whose channel can be swapped but not removed. */
    public isEditingBlock = computed<boolean>(
        () => this.selectedContentType() === 'block' && !!this.blockId(),
    );

    /** Whether the block named by {@link blockId} is being fetched */
    protected isBlockLoading = signal<boolean>(false);

    /**
     * Whether the final step's confirm stays disabled until the draft differs from the one the
     * wizard opened on (media-library source) — Modify Block's Edit, which has nothing to save
     * otherwise. Reverting every change disables it again.
     */
    public requireChanges = input<boolean>(false);

    /**
     * Whether closing with X or Escape asks before throwing away the wizard's picks and settings —
     * any pick when adding, any edit to what the wizard opened on (eg. Modify Block).
     */
    public confirmDiscard = input<boolean>(false);

    /**
     * True while a host-owned save (non-self-submit, eg. Modify Block's {@link draftSubmitted}
     * handler) is in flight. Folded into {@link isBusy}, which disables the confirm button and
     * blocks navigation/closing the same way {@link isSaving} does for the self-submit path, so
     * the wizard stays open with a spinner instead of closing before the host's request settles.
     */
    public externalSaving = input<boolean>(false);

    /**
     * Whether the final step closes the modal itself right after emitting {@link draftSubmitted}
     * — the original behaviour. Modify Block sets this `false` so the wizard stays open (with
     * {@link externalSaving} driving its spinner) until the host's own save request settles and
     * closes it, instead of closing immediately and leaving a failure to a result popup with
     * nothing behind it.
     */
    public closeOnSubmit = input<boolean>(true);

    /** Controls the visibility of the discard confirmation, see {@link confirmDiscard} */
    protected showDiscardModal = signal<boolean>(false);

    /** What the discard confirmation says, worded for what closing would lose when it opens */
    protected discardCopy = signal<{ title: string; message: string }>({ title: '', message: '' });

    /** {@link buildDraftSignature} of the draft as last seeded — the saved state edits are measured against */
    private seededDraftSignature = signal<string | null>(null);

    /** Whether the draft saves differently from how it was seeded; true when nothing was seeded */
    protected hasDraftChanges = computed<boolean>(() => {
        const seeded = this.seededDraftSignature();
        return (
            seeded === null ||
            buildDraftSignature(this.addContentStepsService.getDraft()) !== seeded
        );
    });

    /** Whether the final step's confirm is held back for want of a change, see {@link requireChanges} */
    protected isConfirmBlocked = computed<boolean>(
        () =>
            this.requireChanges() &&
            this.currentStepIndex() === this.addContentSteps().length - 1 &&
            !this.hasDraftChanges(),
    );

    /** Line under the media-library picker's "Assets" heading. */
    public selectAssetsSubtitle = input<string>(
        'Select assets or channel you wish to add to your playlist',
    );

    /** Placeholder of the media-library picker's search field. */
    public selectAssetsSearchPlaceholder = input<string>('Search Asset or Channel');

    /** Whether the step breadcrumb draws — off for a single-step flow like Swap Content. */
    public showStepper = input<boolean>(true);

    /** CSS class on the modal's own root, scoping a caller's styles to just this instance. */
    public customClass = input<string>('add-content-modal');

    /** Modal height. Swap Content's shorter picker (no Preview/Settings steps) wants less than
     * the full wizard's default. */
    public modalHeight = input<string>('770px');

    /** Holds the current step index */
    public currentStepIndex = signal<number>(0);

    /** Furthest step reached with Next — the stepper lets the user jump to any step up to it */
    private furthestStepIndex = signal<number>(0);

    /** True while the assign contents API request is in flight (self-submit mode) */
    protected isSaving = signal<boolean>(false);

    /**
     * Either {@link isSaving} (self-submit) or {@link externalSaving} (host-owned, eg. Modify
     * Block) — whichever mode this instance is in, this is "a save is in flight".
     */
    protected isBusy = computed<boolean>(() => this.isSaving() || this.externalSaving());

    /** Whether the modal is playing its closing animation — `modalClose` is held back until it ends */
    protected isClosing = signal<boolean>(false);

    /** Pending end of the closing animation, cancelled should the modal be destroyed first */
    private closeTimer?: ReturnType<typeof setTimeout>;

    /** Controls the visibility of the success/error confirmation modal (self-submit mode) */
    protected showResultModal = signal<boolean>(false);

    /** Configuration for the result modal */
    protected resultModalConfig = signal<{
        type: 'success' | 'error';
        title: string;
        message: string;
    }>({
        type: 'success',
        title: '',
        message: '',
    });

    /** Number of grid columns rendered for the channel-library picker's thumbnail grid */
    public channelGalleryColumns = CHANNEL_LIBRARY_GRID_COLUMNS;

    /** Number of skeleton tiles rendered while the channel-library picker is loading */
    public channelSkeletonCount = CHANNEL_LIBRARY_GRID_SKELETON_COUNT;

    /** Skeleton tiles while the picker's first page loads */
    protected channelSkeletonTiles: number[] = CHANNEL_LIBRARY_SKELETON_TILES;

    /** Skeleton tiles while the picker's next page loads */
    protected channelLoadMoreTiles: number[] = CHANNEL_LIBRARY_LOAD_MORE_TILES;

    /** Width of the wordmark loader shown while the next channel-library page fetches */
    public loaderSize = INFINITE_SCROLL_LOADER_SIZE;

    /** Current search term applied to the channel-library picker grid */
    public channelSearchTerm = signal<string>('');

    /** Items loaded for the current page (channel-library source) */
    public channelItems = signal<UIChannelLibraryItem[]>([]);

    /** Selected channel-library items keyed by id, kept across search and steps */
    private channelSelection = signal<Map<string, UIChannelLibraryItem>>(new Map());

    /** Ids of the currently selected channel-library items */
    protected channelSelectedIds = computed<ReadonlySet<string>>(
        () => new Set(this.channelSelection().keys()),
    );

    /** Selected channel-library items, in pick order */
    protected channelSelectedItems = computed<UIChannelLibraryItem[]>(() => [
        ...this.channelSelection().values(),
    ]);

    /** Whether the initial page of channel-library items is loading */
    public isChannelLoading = signal<boolean>(false);

    /** Whether another page of channel-library items is being appended */
    public isChannelLoadingMore = signal<boolean>(false);

    /** Last channel-library page fetched, so "Show More" knows what to ask for next */
    private channelCurrentPage = signal<number>(1);

    /**
     * Highest page already asked for. Sitting at the bottom keeps firing scroll events while a
     * page is still in flight or before the appended rows push the bottom away, so without this
     * the picker walks every remaining page in one burst.
     */
    private channelRequestedPage = signal<number>(1);

    /** Whether the API reports another page of channel-library items after the ones loaded */
    public hasMoreChannelItems = signal<boolean>(false);

    /** Whether at least one channel-library item is selected */
    protected hasChannelSelection = computed<boolean>(() => this.channelSelection().size > 0);

    /** Heading actually drawn by the picker shell — {@link pickerTitle} or the source's default. */
    protected resolvedPickerTitle = computed<string>(
        () =>
            this.pickerTitle() ||
            (this.source() === 'channel-library' ? 'Channel Library' : 'Assets'),
    );

    /** Subtitle actually drawn by the picker shell — {@link pickerSubtitle} or the source's default. */
    protected resolvedPickerSubtitle = computed<string>(
        () =>
            this.pickerSubtitle() ||
            (this.source() === 'channel-library'
                ? 'Select assets you wish to add to your channel'
                : 'Select assets or channel you wish to add to your playlist'),
    );

    /** Placeholder actually handed to the picker's search bar */
    protected resolvedSearchPlaceholder = computed<string>(
        () =>
            this.searchPlaceholder() ||
            (this.source() === 'channel-library'
                ? 'Search Channel Content'
                : 'Search Asset or Channel'),
    );

    /**
     * Body of the active tab, or `undefined` when the host projects a single body through the
     * default slot instead of one template per tab.
     */
    protected activeTabTemplate = computed<TemplateRef<unknown> | undefined>(() => {
        const activeTab = this.pickerTabs()[this.activePickerTab()];
        if (!activeTab) return undefined;

        return this.tabTemplates().find((tab) => tab.tabId() === activeTab.id)?.template;
    });

    /**
     * Steps shown in the stepper — step 0's label follows {@link source}; Preview/Settings are
     * optional. Steps past {@link furthestStepIndex} are disabled, so only reached ones are clickable.
     */
    public addContentSteps = computed<StepData[]>(() => {
        const defaultLabel =
            this.source() === 'channel-library' ? 'Select Content' : 'Select Assets';
        const steps: StepData[] = [{ id: '1', label: this.selectStepLabel() || defaultLabel }];
        if (this.showPreviewStep()) steps.push({ id: String(steps.length + 1), label: 'Preview' });
        if (this.showSettingsStep())
            steps.push({ id: String(steps.length + 1), label: 'Settings' });

        const furthest: number = this.furthestStepIndex();
        return steps.map((step, index) => ({ ...step, disabled: index > furthest }));
    });

    constructor() {
        // Sync local current step index to the service
        effect(() => {
            this.addContentStepsService.setCurrentStepIdx(this.currentStepIndex());
        });

        // Seeds the draft the steps read their picks and settings from.
        effect(() => {
            const draft = this.initialDraft();
            if (!draft) return;
            untracked(() => this.seedDraft(draft));
        });

        // Refills the draft from the block itself, so Modify Block opens on what is saved.
        toObservable(this.blockId)
            .pipe(
                filter((blockId): blockId is string => !!blockId),
                switchMap((blockId) =>
                    this.blocksService.getBlockById(blockId).pipe(
                        map((res) => res.data),
                        withLoading(this.isBlockLoading),
                        catchError(() => EMPTY),
                    ),
                ),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((block) => {
                const licenses = this.addContentStepsService.getDraft().settings?.licenses ?? [];
                this.seedDraft(mapBlockToDraft(block, this.playlistId(), licenses));
            });

        // Loads the picked channel's details while Select Assets is still open, so the Settings
        // step's Channel card is filled by the time it opens. Keyed by id, so the picker swapping
        // to the draft's copy of the same channel between steps doesn't refetch.
        toObservable(this.pickedChannel)
            .pipe(
                distinctUntilChanged(
                    (prev, next) => (prev?.contentId || prev?.id) === (next?.contentId || next?.id),
                ),
                switchMap((pick) => (pick ? this.loadChannelInfo(pick) : of(null))),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((info) => this.channelInfo.set(info));

        // Resets the channel-library picker the moment the modal closes, so it reopens fresh
        // rather than showing the previous session's search/selection.
        toObservable(this.showAddContentModal)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((visible) => {
                if (!visible) this.resetChannelPicker();
            });

        // Refetches page 1 on open and on every settled search change, funnelled through one
        // switchMap so a still-in-flight request from a prior open/search is cancelled rather
        // than racing a newer one back to the UI. Only active for the channel-library source.
        merge(
            toObservable(this.channelSearchTerm).pipe(debounceTime(400), distinctUntilChanged()),
            toObservable(this.showAddContentModal).pipe(filter((visible) => visible)),
        )
            .pipe(
                filter(() => this.showAddContentModal() && this.source() === 'channel-library'),
                switchMap(() => this.fetchChannelContents(1, false)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((result) => this.applyChannelContentsResult(result, false));

        // `scroll` doesn't bubble, so a capture-phase listener on the host is what lets this
        // reach into `app-channel-library-gallery`'s own internal scrollable div without that
        // shared component needing to expose a scroll hook of its own.
        this.hostRef.nativeElement.addEventListener('scroll', this.handleGridScroll, true);
        this.destroyRef.onDestroy(() => {
            this.hostRef.nativeElement.removeEventListener('scroll', this.handleGridScroll, true);
            clearTimeout(this.closeTimer);
        });
    }

    /** Emits when the modal is closed */
    public modalClose = output<void>();

    /** Emits when contents have been successfully added to refresh the playlist (self-submit mode) */
    public contentAdded = output<void>();

    /** Emits the chosen channel-library items once the final step is confirmed (non-self-submit mode) */
    public contentsSelected = output<UIChannelLibraryItem[]>();

    /**
     * Emits the chosen media-library items once the final step is confirmed (non-self-submit mode)
     * — the create-host wizard's counterpart to {@link contentsSelected}, since a zone's playlist
     * doesn't exist yet at that point and the selection has to be held by the host.
     */
    public mediaContentsSelected = output<NewScreenSelectedContent[]>();

    /**
     * Emits the whole draft — picks and settings — once the final step is confirmed (media-library
     * source, non-self-submit mode), for a host that saves both itself, like Modify Block.
     */
    public draftSubmitted = output<Partial<AddContentData>>();

    /**
     * Emits the final step's confirmation for a host-owned picker (`custom` source) — the
     * selection lives with the host, so there is nothing for the modal to hand back.
     */
    public confirm = output<void>();

    /** Emits the picker's search term, after the searchbar's own debounce */
    public pickerSearch = output<string>();

    /** Emits the tab the user switched to */
    public pickerTabChange = output<Tab>();

    /** Whether the current step is valid or not */
    protected isCurrentStepValid = computed(() => {
        if (this.isBlockLoading()) return false;
        if (this.source() === 'channel-library') return this.hasChannelSelection();
        if (this.currentStepIndex() !== 0) return this.addContentStepsService.isStepValid();

        return this.source() === 'custom'
            ? this.isPickerValid()
            : this.addContentStepsService.isStepValid();
    });

    /**
     * Computes the stepper configuration while disabling clicks during draft save/load operations.
     * Also hides descriptions to maintain a cleaner stepper UI.
     *
     * @remarks
     * `allowSkipping` is on so a reached step two ahead can be clicked — what is reachable is
     * decided by the disabled steps in {@link addContentSteps} and by {@link onStepClick} instead.
     */
    public stepperConfig = computed((): StepperConfig => ({
        ...SUB_STEPPER_CONFIG,
        clickable: true,
        allowSkipping: true,
        showDescriptions: false,
        size: 'md',
    }));

    /**
     * Jumps to a step clicked in the stepper, keeping the picks and settings — back to any step, or
     * forward to one already reached once the steps before it are valid, the same gate as Next.
     *
     * @param event - The clicked step.
     */
    protected onStepClick(event: StepClickEvent): void {
        const target: number = event.index;
        const current: number = this.currentStepIndex();
        if (this.isClosing() || this.isBusy() || target === current) return;
        if (target > this.furthestStepIndex()) return;

        if (target > current) {
            if (!this.isCurrentStepValid()) return;
            for (let step: number = current + 1; step < target; step++) {
                if (!this.addContentStepsService.isStepValidAt(step)) return;
            }
        }

        if (current === 0 && this.source() === 'media-library') {
            this.selectAssetsComponent()?.saveDataToDraft();
        }
        this.currentStepIndex.set(target);
    }

    /**
     * Handles the next step click event
     */
    protected onNextStep(): void {
        if (this.isClosing()) return;

        const nextStep = this.currentStepIndex() + 1;
        if (this.currentStepIndex() === 0 && this.source() === 'media-library') {
            this.selectAssetsComponent()?.saveDataToDraft();
        }

        if (nextStep < this.addContentSteps().length) {
            this.currentStepIndex.set(nextStep);
            this.furthestStepIndex.update((furthest) => Math.max(furthest, nextStep));
            return;
        }

        // Last step, save the settings first (when shown) and then confirm/submit
        if (this.showSettingsStep()) {
            this.settingsComponent()?.saveDataToDraft();
        }

        if (this.selfSubmit()) {
            this.submitContents();
            return;
        }

        if (this.source() === 'media-library') {
            const draft = this.addContentStepsService.getDraft();
            const draftItems = draft.selectedContents?.selectedItems ?? [];
            this.mediaContentsSelected.emit(mapDraftItemsToScreenContents(draftItems));
            this.draftSubmitted.emit(draft);
            if (this.closeOnSubmit()) this.onClose();
            return;
        }

        if (this.source() === 'custom') {
            this.confirm.emit();
            this.onClose();
            return;
        }

        this.contentsSelected.emit(this.channelSelectedItems());
        this.onClose();
    }

    /**
     * @public
     * @description Applies a search term to the picker — drives the channel-library grid directly
     * and is announced for a host-owned body to react to.
     * @param value - The search term emitted after the searchbar's own debounce.
     * @returns void
     */
    public onPickerSearchTriggered(value: string): void {
        this.channelSearchTerm.set(value);
        this.pickerSearch.emit(value);
    }

    /**
     * Adds or removes one channel-library tile from the selection.
     *
     * @param event - The toggled tile and its new state
     */
    public onChannelSelectionToggle(event: {
        item: UIChannelLibraryItem;
        selected: boolean;
    }): void {
        this.channelSelection.update((current) => {
            const next = new Map(current);
            if (event.selected) next.set(event.item.id, event.item);
            else next.delete(event.item.id);
            return next;
        });
    }

    /**
     * @public
     * @description Appends the next page of channel-library items, driven by the API's `hasNextPage`.
     * @returns void
     */
    public loadMoreChannelContents(): void {
        if (!this.hasMoreChannelItems() || this.isChannelLoadingMore()) return;

        const nextPage = this.channelCurrentPage() + 1;
        if (nextPage <= this.channelRequestedPage()) return;
        this.channelRequestedPage.set(nextPage);

        this.fetchChannelContents(nextPage, true)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((result) => this.applyChannelContentsResult(result, true));
    }

    /**
     * @private
     * @description Auto-fetches the next channel-library page once the picker grid's own
     * scrollable wrapper (`.add-content-picker__content` — the gallery's own internal scroll is
     * neutralized so this is the single scroll container) nears its bottom — replaces a
     * "Show More" button with infinite scroll. Ignores scroll events from anything else inside
     * the modal (the stepper, other steps, the confirmation modal, …).
     * @param event - The captured scroll event.
     * @returns void
     */
    private handleGridScroll = (event: Event): void => {
        if (this.source() !== 'channel-library') return;

        const target = event.target;
        if (
            !(target instanceof HTMLElement) ||
            !target.classList.contains('add-content-picker__content')
        ) {
            return;
        }

        const { scrollTop, scrollHeight, clientHeight } = target;
        if (scrollHeight - scrollTop - clientHeight <= INFINITE_SCROLL_THRESHOLD_PX) {
            this.loadMoreChannelContents();
        }
    };

    /**
     * Submits the selection, with the Settings step's fullscreen, schedule and Play Where
     * licenses, to `POST /api/playlists/{id}/contents` — as one new block when
     * {@link selectedContentType} is `block`, otherwise one entry per item.
     */
    private submitContents(): void {
        const playlistId = this.playlistId();
        const draft = this.addContentStepsService.getDraft();
        const selectedItems = draft.selectedContents?.selectedItems || [];

        if (!playlistId || selectedItems.length === 0) {
            this.modalClose.emit();
            return;
        }

        const payload = buildAssignContentsPayload(
            selectedItems,
            draft.settings,
            this.selectedContentType(),
        );

        const scheduleError = getScheduleError(payload.schedule?.[0]);
        if (scheduleError) {
            this.resultModalConfig.set({
                type: 'error',
                title: 'Invalid Schedule',
                message: scheduleError,
            });
            this.showResultModal.set(true);
            return;
        }

        this.playlistsService
            .assignContentsToPlaylist(playlistId, payload)
            .pipe(
                withLoading(this.isSaving),
                catchError((err: unknown) => {
                    this.resultModalConfig.set({
                        type: 'error',
                        title: 'Failed to Add Content',
                        message:
                            getApiErrorMessage(err) ??
                            'An error occurred while adding contents to the playlist. Please try again.',
                    });
                    this.showResultModal.set(true);
                    return EMPTY;
                }),
            )
            .subscribe({
                next: () => {
                    this.resultModalConfig.set({
                        type: 'success',
                        title: 'Content Added',
                        message:
                            'The selected contents have been successfully added to this playlist.',
                    });
                    this.showResultModal.set(true);
                },
            });
    }

    /**
     * Closes the success/error result modal and propagates success event
     */
    protected onResultModalClose(): void {
        const isSuccess = this.resultModalConfig().type === 'success';
        this.showResultModal.set(false);
        if (isSuccess) {
            this.contentAdded.emit();
            this.onClose();
        }
    }

    /**
     * Closes the modal and clears the draft so any selected contents do not persist
     * the next time the modal is reopened.
     *
     * @remarks
     * Plays the closing animation first and only then emits `modalClose` — every host removes the
     * modal the moment it hears it, which would otherwise cut the animation off. Skipped when the
     * user asks for reduced motion.
     */
    protected onClose(): void {
        if (this.isClosing()) return;

        this.isClosing.set(true);
        const prefersReducedMotion =
            this.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ??
            false;

        this.closeTimer = setTimeout(
            () => {
                this.isClosing.set(false);
                this.addContentStepsService.clearDraft();
                this.channelInfoCache.clear();
                this.seededDraftSignature.set(null);
                this.currentStepIndex.set(0);
                this.furthestStepIndex.set(0);
                this.modalClose.emit();
            },
            prefersReducedMotion ? 0 : ADD_CONTENT_LEAVE_MS,
        );
    }

    /**
     * Closes the modal on Escape through {@link onRequestClose}, so it animates out — the pantry
     * modal's own Escape handling hides it at once. Left to the result or discard modal while one
     * is open, which closes itself on the same key.
     */
    protected onEscape(): void {
        if (!this.showAddContentModal() || this.showResultModal() || this.showDiscardModal()) {
            return;
        }
        this.onRequestClose();
    }

    /**
     * Closes the modal from its X or Escape — asking first when {@link confirmDiscard} is on and
     * closing would throw away picks or settings.
     */
    protected onRequestClose(): void {
        if (this.isClosing() || this.isBusy()) return;

        if (this.confirmDiscard() && this.hasUnsavedChanges()) {
            this.discardCopy.set(this.buildDiscardCopy());
            this.showDiscardModal.set(true);
            return;
        }

        this.onClose();
    }

    /** Throws away the picks and settings and closes the modal, once the user confirms */
    protected onConfirmDiscard(): void {
        this.showDiscardModal.set(false);
        this.onClose();
    }

    /** Dismisses the discard confirmation, leaving the wizard as it was */
    protected onCancelDiscard(): void {
        this.showDiscardModal.set(false);
    }

    /**
     * Whether closing now would lose anything — any pick when the wizard opened empty, or any
     * difference from the draft it was seeded with.
     *
     * @remarks
     * Select Assets only writes its picks to the draft on Next, so on that step the picker's live
     * picks are read instead.
     *
     * @returns True when there is something to discard.
     */
    private hasUnsavedChanges(): boolean {
        if (this.source() === 'channel-library') return this.hasChannelSelection();
        if (this.source() === 'custom') return this.isPickerValid();

        const liveDraft: Partial<AddContentData> = this.liveDraft();
        const seeded: string | null = this.seededDraftSignature();
        if (seeded !== null) return buildDraftSignature(liveDraft) !== seeded;

        return (liveDraft.selectedContents?.selectedItems.length ?? 0) > 0;
    }

    /**
     * The draft as closing would lose it — on Select Assets, with the picker's live picks, which
     * only reach the draft on Next.
     *
     * @returns The draft with the current picks.
     */
    private liveDraft(): Partial<AddContentData> {
        const draft: Partial<AddContentData> = this.addContentStepsService.getDraft();
        const picker: SelectAssetsComponent | undefined =
            this.currentStepIndex() === 0 ? this.selectAssetsComponent() : undefined;

        return picker
            ? { ...draft, selectedContents: { selectedItems: picker.getSelectedContents() } }
            : draft;
    }

    /**
     * Words the discard confirmation for what closing would lose — the edits to a seeded draft
     * (eg. Modify Block), or the picks counted out for a new block or new content.
     *
     * @returns The confirmation's title and message.
     */
    private buildDiscardCopy(): { title: string; message: string } {
        const noun: string = this.selectedContentType() === 'block' ? 'block' : 'content';

        if (this.source() !== 'media-library') {
            return {
                title: 'Discard changes?',
                message: 'If you close now, everything you picked will be cleared.',
            };
        }

        if (this.seededDraftSignature() !== null) {
            return {
                title: 'Discard your changes?',
                message: `You've changed this ${noun} but haven't saved it yet. If you close now, your changes will be lost and the ${noun} will stay exactly as it was.`,
            };
        }

        const items: UiThumbnailContent[] = this.liveDraft().selectedContents?.selectedItems ?? [];
        const channelCount: number = items.filter((item) => item.type === 'feed').length;
        const assetCount: number = items.length - channelCount;
        const picks: string = [
            channelCount
                ? `<b>${channelCount} ${channelCount === 1 ? 'channel' : 'channels'}</b>`
                : '',
            assetCount ? `<b>${assetCount} ${assetCount === 1 ? 'asset' : 'assets'}</b>` : '',
        ]
            .filter(Boolean)
            .join(' and ');

        return noun === 'block'
            ? {
                  title: 'Discard this block?',
                  message: `You've picked ${picks} for this block. If you close now, your picks and the settings you entered will be cleared, and the block won't be added to the playlist.`,
              }
            : {
                  title: 'Discard your selection?',
                  message: `You've picked ${picks} to add. If you close now, your picks and the settings you entered will be cleared, and nothing will be added to the playlist.`,
              };
    }

    /**
     * Writes a draft's picks and settings into the steps' shared draft.
     *
     * @param draft - The picks and settings to open the steps with.
     */
    private seedDraft(draft: Partial<AddContentData>): void {
        if (draft.selectedContents)
            this.addContentStepsService.updateDraft('selectedContents', draft.selectedContents);
        if (draft.settings) this.addContentStepsService.updateDraft('settings', draft.settings);
        this.seededDraftSignature.set(buildDraftSignature(this.addContentStepsService.getDraft()));
    }

    /**
     * Loads the Channel card details for a picked channel — its name and link at once, then its
     * playtime figures from `GET /api/channels/{id}`, or straight from the cache when already fetched.
     *
     * @param pick - The picked channel.
     * @returns Observable of the card details, the pick-only ones first while the fetch is in flight.
     */
    private loadChannelInfo(pick: UiThumbnailContent): Observable<PlaylistSettingsChannelInfo> {
        const channelId: string = pick.contentId || pick.id;
        const cached: PlaylistSettingsChannelInfo | undefined =
            this.channelInfoCache.get(channelId);
        if (cached) return of(cached);

        return this.channelService.getChannelById(channelId).pipe(
            map((res) => mapChannelToSettingsInfo(res.data)),
            tap((info) => this.channelInfoCache.set(channelId, info)),
            catchError(() => EMPTY),
            startWith(mapChannelPickToSettingsInfo(pick)),
        );
    }

    /**
     * Handles the previous step click event
     */
    protected onPreviousStep(): void {
        const prevStep = this.currentStepIndex() - 1;
        if (prevStep >= 0) {
            this.currentStepIndex.set(prevStep);
        }
    }

    /**
     * @private
     * @description Fetches one page of Channel Library contents for the picker grid.
     * @param page - The page to fetch.
     * @param append - Whether the result will be appended to the existing list rather than
     * replace it — only used here to pick which loading signal to toggle.
     * @returns Observable of the mapped items plus the pagination fields the caller applies.
     */
    private fetchChannelContents(
        page: number,
        append: boolean,
    ): Observable<{ items: UIChannelLibraryItem[]; page: number; hasNextPage: boolean }> {
        const loadingSignal = append ? this.isChannelLoadingMore : this.isChannelLoading;
        loadingSignal.set(true);

        const trimmedSearch = this.channelSearchTerm().trim();
        const filters =
            trimmedSearch.length >= 3 ? { title: { _ilike: trimmedSearch } } : undefined;

        return this.channelLibraryService
            .getContents({
                page,
                limit: CHANNEL_LIBRARY_PAGE_LIMIT,
                filters,
                excludeChannelId: this.excludeChannelId() ?? undefined,
            })
            .pipe(
                // Infinite scroll's page floors at INFINITE_SCROLL_MIN_LOADING_MS so the bottom
                // loader is actually visible rather than flashing on a fast response; the initial
                // page load isn't floored — nothing to flash against yet.
                append ? withMinimumDuration(INFINITE_SCROLL_MIN_LOADING_MS) : identity,
                catchError(() => {
                    loadingSignal.set(false);
                    return EMPTY;
                }),
                map((response) => ({
                    items: response.data.map(mapChannelLibraryApiItemToUi),
                    page: response.meta?.pagination?.page ?? page,
                    hasNextPage: response.meta?.pagination?.hasNextPage ?? false,
                })),
            );
    }

    /**
     * @private
     * @description Applies a fetched channel-library page to the picker's signals.
     * @param result - The mapped items and pagination fields from {@link fetchChannelContents}.
     * @param append - Whether to append to the existing list rather than replace it.
     * @returns void
     */
    private applyChannelContentsResult(
        result: { items: UIChannelLibraryItem[]; page: number; hasNextPage: boolean },
        append: boolean,
    ): void {
        this.channelItems.set(append ? [...this.channelItems(), ...result.items] : result.items);

        // Trust the page actually asked for when the response echoes a stale one — otherwise the
        // cursor never advances and every later scroll asks for the same page again.
        const page = append ? Math.max(result.page, this.channelRequestedPage()) : result.page;
        this.channelCurrentPage.set(page);
        this.channelRequestedPage.set(page);

        this.hasMoreChannelItems.set(result.hasNextPage && result.items.length > 0);
        (append ? this.isChannelLoadingMore : this.isChannelLoading).set(false);
    }

    /**
     * @private
     * @description Clears the channel-library picker's transient state when the modal closes.
     * @returns void
     */
    private resetChannelPicker(): void {
        this.channelSearchTerm.set('');
        this.channelItems.set([]);
        this.channelSelection.set(new Map());
        this.channelCurrentPage.set(1);
        this.channelRequestedPage.set(1);
        this.hasMoreChannelItems.set(false);
    }
}
