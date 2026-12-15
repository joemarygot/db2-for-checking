/** Angular Imports */
import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    OnDestroy,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

/** Third Party Imports */
import {
    BreadcrumbItem,
    Breadcrumbs,
    ErrorStates,
    TabHeader,
    Tabs,
} from '@ntv360/component-pantry';
import { catchError, EMPTY, of } from 'rxjs';

/** Local Imports */
import {
    ApiPlaylistPushStatus,
    ApiSinglePlaylist,
    AuthService,
    PlayerEventsSocketService,
    PlaylistPushUpdatesPayload,
    PlaylistScreensPushResult,
    PlaylistScreensService,
    PlaylistsService,
    UiPlaylistScreen,
} from '@core';
import { EditPlaylistInfoDto } from '@core/dto';
// Direct path, not the `@shared` barrel — see the note at the top of `shared/components/index.ts`.
import {
    AddSlotModalComponent,
    PlaylistEditInfoModalComponent,
    PlaylistEditInfoValue,
    PushStatusModalComponent,
} from '@features/playlists/components/ui';
import {
    ADD_CONTENT_BLOCK_NOTE,
    EXPLORE_CHANNELS_URL,
    PLAYLIST_NO_LICENSES_TOOLTIP,
    PUSH_STATUS_AUTO_CLOSE_MS,
    PUSH_STATUS_POLL_MS,
    PUSH_UPDATES_CONFIRM_TEXT,
    PUSH_UPDATES_MODAL_MESSAGE,
    PUSH_UPDATES_MODAL_TITLE,
    SINGLE_PLAYLIST_BACK_PATH,
    SINGLE_PLAYLIST_HOME_PATH,
    SINGLE_PLAYLIST_NOT_FOUND_STATE,
} from '@features/playlists/constants';
import {
    PushStatusCounts,
    PushTargetSummary,
    PushUpdatesResultModal,
} from '@features/playlists/interfaces';
import {
    countPushStatuses,
    flattenPushLicenses,
    formatPushedAt,
    isPushInProgress,
    summarizePushTarget,
    toOfflineNotice,
    toPushTarget,
} from '@features/playlists/utils/push-status.util';
import { toPushResultModal } from '@features/playlists/utils/push-updates.util';
import { MainLayoutStore, SubNavbarService } from '@layouts/main-layout';
import {
    ButtonComponent,
    ConfirmationModalComponent,
    CONTENT_TYPE_OPTIONS,
    CONTENT_TYPE_SLOT_OPTION,
    ContentTypeComponent,
    ContentTypeOption,
    ContentTypeValue,
} from '@shared';
import { AddContentComponent } from '@shared/components/modals/add-content/add-content.component';
import { ToastService } from '@shared/components/toast/toast.service';
import { SVG_ICONS } from '@shared/constants';
import { withLoading } from '@shared/utils';
import {
    PlaylistCalendarComponent,
    PlaylistContentManagementComponent,
    PlaylistScreensComponent,
} from './components/tabs';

/** Tab headers rendered beneath the page header. */
const SINGLE_PLAYLIST_TABS: TabHeader[] = [
    { label: 'Content Management', value: 'content-management' },
    { label: 'Calendar', value: 'calendar' },
    { label: 'Screens', value: 'screens' },
];

@Component({
    selector: 'app-single-playlist',
    imports: [
        PlaylistCalendarComponent,
        AddContentComponent,
        AddSlotModalComponent,
        Breadcrumbs,
        ButtonComponent,
        ConfirmationModalComponent,
        ContentTypeComponent,
        ErrorStates,
        PlaylistContentManagementComponent,
        PlaylistEditInfoModalComponent,
        PlaylistScreensComponent,
        PushStatusModalComponent,
        Tabs,
    ],
    templateUrl: './single-playlist.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './single-playlist.component.scss',
})
export class SinglePlaylistComponent implements OnDestroy {
    /** Service in managing playlist and API calls */
    private playlistsService = inject(PlaylistsService);

    /** Cleans up in-flight requests when the component is destroyed */
    private destroyRef = inject(DestroyRef);

    /** Toggles the shared sub-navbar, which this page replaces with its own breadcrumb header */
    private subNavbarService = inject(SubNavbarService);

    /** Comment later */
    private route = inject(ActivatedRoute);

    /** Handles navigation and routing logic. */
    private router = inject(Router);

    /** Provides role/identity checks for dealer ownership enforcement. */
    private authService = inject(AuthService);

    /** Assigned screens and pushes, shared with the Screens tab */
    private playlistScreensService = inject(PlaylistScreensService);

    /** Live per-device push progress, kept connected for the lifetime of this page */
    private playerEventsSocketService = inject(PlayerEventsSocketService);

    /** Title of the Push Updates confirmation */
    protected readonly pushUpdatesTitle: string = PUSH_UPDATES_MODAL_TITLE;

    /** Label of the Push Updates confirmation's confirm button */
    protected readonly pushUpdatesConfirmText: string = PUSH_UPDATES_CONFIRM_TEXT;

    /** Glyph in front of the confirmation's offline notice */
    protected readonly offlineIcon: string = SVG_ICONS.wifiSlash;

    /** Holds the playlist details */
    protected playlist = signal<ApiSinglePlaylist | null>(null);

    /** Whether the playlist's name/description are still loading, for the header skeleton */
    protected isLoadingPlaylist = signal<boolean>(true);

    /**
     * Set when the playlist fails to load or comes back soft-deleted (`deletedAt` set), e.g. a tab
     * left open on a playlist deleted elsewhere. Swaps the page for the fullscreen 404 state.
     */
    protected playlistNotFound = signal<boolean>(false);

    /** Copy for the not-found `<ntv-error-states>` */
    protected readonly notFoundState = SINGLE_PLAYLIST_NOT_FOUND_STATE;

    /** Page the not-found state's Go Home button opens */
    protected readonly homePath = SINGLE_PLAYLIST_HOME_PATH;

    /** Page breadcrumb: the Playlist list link followed by the current playlist's name */
    protected breadcrumbItems = computed<BreadcrumbItem[]>(() => {
        const items: BreadcrumbItem[] = [{ label: 'Playlist', url: '/playlists' }];
        const name = this.playlist()?.playlistName;
        if (name) items.push({ label: name });
        return items;
    });

    /** Tab headers rendered by `ntv-tabs` beneath the header */
    protected readonly tabs = SINGLE_PLAYLIST_TABS;

    /** Zero-based index of the active tab. Content Management (0) is active by default */
    protected activeTabIndex = signal<number>(0);

    /** Controls visibility of the Playlist Edit Info modal. */
    protected showEditPlaylistModal = signal<boolean>(false);

    /** True while the playlist name/description save request is in flight. */
    protected isSavingPlaylistInfo = signal<boolean>(false);

    /** Message shown inside the Edit Info modal when the save request failed. */
    protected editPlaylistError = signal<string | null>(null);

    /** Controls visibility of the post-save success confirmation modal. */
    protected showEditSuccessModal = signal<boolean>(false);

    /** Visibility of the Content Type modal opened by the header's Add Content button. */
    protected showContentTypeModal = signal<boolean>(false);

    /** Content Management tab, refetched after the wizard adds contents. Absent on the Screens tab. */
    private contentManagement = viewChild(PlaylistContentManagementComponent);

    /** Visibility of the Add Content wizard opened by the Content Type modal. */
    protected showAddContentModal = signal<boolean>(false);

    /**
     * Content type carried from the Content Type modal into the Add Content wizard, or `null`
     * before anything is picked so each opening of the modal starts with no card selected.
     */
    protected selectedContentType = signal<Exclude<ContentTypeValue, 'slot'> | null>(null);

    /** Add Content wizard heading, following the design's "Add Content - Block" naming. */
    protected addContentTitle = computed<string>(() =>
        this.selectedContentType() === 'block' ? 'Add Content - Block' : 'Add Content - Single',
    );

    /** Selection-limit note under the wizard's picker — only a block is capped at one channel. */
    protected addContentNote = computed<string>(() =>
        this.selectedContentType() === 'block' ? ADD_CONTENT_BLOCK_NOTE : '',
    );

    /** Channel360 showcase behind the wizard's "Explore Channels" link. */
    protected exploreChannelsUrl = EXPLORE_CHANNELS_URL;

    /** True while the Screens tab is active, which hides Add Content */
    protected readonly isScreensTab = computed<boolean>(
        () => this.tabs[this.activeTabIndex()]?.value === 'screens',
    );

    /** Posts the "slots added" confirmation after Add Slot. */
    private toastService = inject(ToastService);

    /** Whether the header shows Add Slot: Super Admin only, and only beside the contents it adds to. */
    protected readonly canAddSlot = computed<boolean>(
        () => this.authService.isSuperAdmin() && !this.isScreensTab(),
    );

    /** Cards in the Content Type modal — Add Slot joins Single Content and Block for a Super Admin. */
    protected readonly contentTypeOptions = computed<ContentTypeOption[]>(() =>
        this.canAddSlot()
            ? [...CONTENT_TYPE_OPTIONS, CONTENT_TYPE_SLOT_OPTION]
            : CONTENT_TYPE_OPTIONS,
    );

    /** Visibility of the Add Slot modal. */
    protected readonly showAddSlotModal = signal<boolean>(false);

    /** Whether the Push Updates confirmation is open */
    protected readonly isPushUpdatesOpen = signal<boolean>(false);

    /** Result modal shown after a push; null keeps it closed */
    protected readonly pushResultModal = signal<PushUpdatesResultModal | null>(null);

    /** Screens ticked on the Screens tab; Push Updates targets only their licenses when any are ticked */
    protected readonly checkedScreens = signal<UiPlaylistScreen[]>([]);

    /** Push request sent to the push resource; undefined keeps it idle */
    private readonly pushPayload = signal<PlaylistPushUpdatesPayload | undefined>(undefined);

    /** Distinct licenses across all of the playlist's screens, the default Push Updates target */
    private readonly totalLicenseCountResource = rxResource<number, string | undefined>({
        params: () => this.playlist()?.playlistId,
        stream: ({ params }) => this.playlistScreensService.getTotalLicenseCount(params),
    });

    /** Dispatch of the latest content to the targeted licenses, which Push Status then tracks */
    private readonly pushResource = rxResource<
        PlaylistScreensPushResult,
        PlaylistPushUpdatesPayload | undefined
    >({
        params: () => this.pushPayload(),
        stream: ({ params }) => this.playlistScreensService.startPushUpdates(params),
    });

    /** Where every license of the playlist stands in its latest push; null when it cannot be read */
    private readonly pushStatusResource = rxResource<
        ApiPlaylistPushStatus | null,
        string | undefined
    >({
        params: () => this.playlist()?.playlistId,
        stream: ({ params }) =>
            this.playlistScreensService.getPushStatus(params).pipe(catchError(() => of(null))),
    });

    /** The playlist's latest push, or null while it loads or when it cannot be read */
    protected readonly pushStatus = computed<ApiPlaylistPushStatus | null>(() =>
        this.pushStatusResource.hasValue() ? this.pushStatusResource.value() : null,
    );

    /** How many licenses stand in each status of the latest push */
    private readonly pushCounts = computed<PushStatusCounts>(() =>
        countPushStatuses(flattenPushLicenses(this.pushStatus()?.hosts ?? [])),
    );

    /** Time of the latest push for the header, or null when the playlist was never pushed */
    protected readonly lastPushedLabel = computed<string | null>(() => {
        const lastPushedAt = this.pushStatus()?.lastPushedAt;
        return lastPushedAt ? formatPushedAt(lastPushedAt) : null;
    });

    /** Visibility of the Push Status modal */
    protected readonly showPushStatusModal = signal<boolean>(false);

    /** True while Push Status, opened by a push, is allowed to close itself once the push settles */
    private readonly isPushStatusAutoClose = signal<boolean>(false);

    /** True while a retry from Push Status is in flight */
    protected readonly isRetryingPush = signal<boolean>(false);

    /** Ticked screens Push Updates targets; empty off the Screens tab, so other tabs push to all */
    private readonly pushTargetScreens = computed<UiPlaylistScreen[]>(() =>
        this.isScreensTab() ? this.checkedScreens() : [],
    );

    /** Distinct licenses of the checked screens */
    private readonly checkedLicenseIds = computed<string[]>(() => [
        ...new Set(this.pushTargetScreens().flatMap((screen) => screen.licenseIds)),
    ]);

    /** Licenses Push Updates reaches: the ticked screens' licenses, or all when none are ticked */
    protected readonly pushLicenseCount = computed<number>(() =>
        this.pushTargetScreens().length
            ? this.checkedLicenseIds().length
            : this.totalLicenseCountResource.hasValue()
              ? this.totalLicenseCountResource.value()
              : 0,
    );

    /** Whether the playlist is known to have no licenses, so Push Updates has nothing to reach */
    protected readonly isPushUpdatesDisabled = computed<boolean>(
        () => this.totalLicenseCountResource.hasValue() && this.pushLicenseCount() === 0,
    );

    /** Tooltip on Push Updates explaining why it is disabled; null while it is enabled */
    protected readonly pushUpdatesTooltip = computed<string | null>(() =>
        this.isPushUpdatesDisabled() ? PLAYLIST_NO_LICENSES_TOOLTIP : null,
    );

    /** What the Push Updates confirmation reaches, read from the latest push status */
    private readonly pushTargetSummary = computed<PushTargetSummary | null>(() => {
        const status = this.pushStatus();
        if (!status) return null;
        return summarizePushTarget(
            status.hosts,
            this.pushTargetScreens().length ? this.checkedLicenseIds() : null,
        );
    });

    /** Push Updates confirmation body with the licenses and hosts it reaches filled in */
    protected readonly pushUpdatesMessage = computed<string>(() => {
        const hostCount = this.pushTargetSummary()?.hostCount ?? 0;
        return PUSH_UPDATES_MODAL_MESSAGE.replace(
            '{target}',
            toPushTarget(this.pushLicenseCount(), hostCount > 0 ? hostCount : null),
        );
    });

    /** Offline warning of the Push Updates confirmation; empty while no reached license is offline */
    protected readonly pushOfflineNotice = computed<string>(() => {
        const summary = this.pushTargetSummary();
        return summary ? toOfflineNotice(summary.offlineCount, summary.licenseCount) : '';
    });

    /** True while Push Updates is in flight */
    protected readonly isPushingUpdates = computed<boolean>(() => this.pushResource.isLoading());

    constructor() {
        // This page carries its own breadcrumb header, so the shared sub-navbar would only stack
        // a second one above it. Restored in ngOnDestroy — the bar belongs to every other page.
        this.subNavbarService.setHidden(true);

        afterNextRender(() => {
            MainLayoutStore.setBreadcrumb('Single Playlist');
            this.loadPlaylistDetails();
            this.playerEventsSocketService.connect();
        });

        effect(() => {
            const result = this.pushResource.value();
            if (result) untracked(() => this.onPushCompleted(result));
        });

        effect(() => {
            const error = this.pushResource.error();
            if (error) untracked(() => this.onPushFailed());
        });

        effect((onCleanup) => {
            if (!this.pushStatus() || !isPushInProgress(this.pushCounts())) return;
            const timer = setTimeout(() => this.pushStatusResource.reload(), PUSH_STATUS_POLL_MS);
            onCleanup(() => clearTimeout(timer));
        });

        effect((onCleanup) => {
            if (!this.isPushStatusAutoClose()) return;
            const timer = setTimeout(() => this.autoClosePushStatus(), PUSH_STATUS_AUTO_CLOSE_MS);
            onCleanup(() => clearTimeout(timer));
        });

        effect(() => {
            if (!this.isPushStatusAutoClose() || this.pushStatusResource.isLoading()) return;
            if (isPushInProgress(this.pushCounts())) return;
            untracked(() => this.autoClosePushStatus());
        });
    }

    /** Restores the shared sub-navbar hidden by this page. */
    public ngOnDestroy(): void {
        this.subNavbarService.setHidden(false);
        MainLayoutStore.clearBreadcrumb();
    }

    /** Opens the Playlist Edit Info modal, clearing any error left by a previous attempt. */
    protected onOpenEditPlaylist(): void {
        this.editPlaylistError.set(null);
        this.showEditPlaylistModal.set(true);
    }

    /** Closes the Playlist Edit Info modal without persisting any changes. */
    protected onCancelEditPlaylist(): void {
        this.showEditPlaylistModal.set(false);
        this.editPlaylistError.set(null);
    }

    /**
     * Persists the edited name/description via {@link PlaylistsService.updatePlaylistInfo} and
     * updates the page header (title and breadcrumb) in place on success. On failure the modal
     * stays open with an inline error so the admin can retry.
     *
     * @param payload - Trimmed name and description emitted by the Edit Info modal.
     */
    protected onSavePlaylistInfo(payload: PlaylistEditInfoValue): void {
        const playlistId = this.route.snapshot.paramMap.get('id');
        if (!playlistId) return;

        const dto: EditPlaylistInfoDto = {
            playlistName: payload.playlistName,
            description: payload.description,
        };

        this.playlistsService
            .updatePlaylistInfo(playlistId, dto)
            .pipe(
                withLoading(this.isSavingPlaylistInfo),
                catchError(() => {
                    this.editPlaylistError.set('Failed to update this playlist. Please try again.');
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.playlist.update((current) =>
                    current
                        ? {
                              ...current,
                              playlistName: dto.playlistName,
                              description: dto.description,
                          }
                        : current,
                );
                this.showEditPlaylistModal.set(false);
                this.showEditSuccessModal.set(true);
            });
    }

    /** Opens the Content Type modal, starting with no content type selected. */
    protected onAddContent(): void {
        this.selectedContentType.set(null);
        this.showContentTypeModal.set(true);
    }

    /**
     * Hands a confirmed content type to the Add Content wizard — `block` opens it on the design's
     * three-tab asset picker, `single` on the pre-scoped list — or opens Add Slot for `slot`.
     *
     * @param value - Whether the content plays on its own, as a block, or is an empty slot.
     */
    protected onContentTypeConfirm(value: ContentTypeValue): void {
        if (value === 'slot') {
            this.showContentTypeModal.set(false);
            this.showAddSlotModal.set(true);
            return;
        }

        this.selectedContentType.set(value);
        this.showContentTypeModal.set(false);
        this.showAddContentModal.set(true);
    }

    /** Hides the Content Type modal without picking anything. */
    protected onContentTypeModalClose(): void {
        this.showContentTypeModal.set(false);
    }

    /** Refetches the Content Management list once the wizard has added its selection. */
    protected onContentAdded(): void {
        this.contentManagement()?.reloadContents();
    }

    /**
     * Puts the confirmed number of empty slots at the start of the Content Management grid and
     * says so. Like cards added from the library, they stay local until the playlist is saved.
     *
     * @param count - How many slots the Add Slot modal confirmed.
     */
    protected onAddSlots(count: number): void {
        this.showAddSlotModal.set(false);
        const added = this.contentManagement()?.addSlots(count) ?? 0;
        if (!added) return;

        this.toastService.success(
            `${added} ${added === 1 ? 'slot' : 'slots'} added · push updates to apply`,
        );
    }

    /** Hides the Add Content wizard. */
    protected onAddContentModalClose(): void {
        this.showAddContentModal.set(false);
    }

    /**
     * Switches the active tab.
     *
     * @param index - Zero-based index of the newly selected tab, emitted by `ntv-tabs`.
     */
    protected onTabChange(index: number): void {
        this.activeTabIndex.set(index);
        this.checkedScreens.set([]);
    }

    /**
     * @protected
     * @description Opens the Push Updates confirmation, unless the playlist has no licenses.
     */
    protected onOpenPushUpdates(): void {
        if (this.isPushUpdatesDisabled()) return;
        this.isPushUpdatesOpen.set(true);
    }

    /**
     * @protected
     * @description Closes the Push Updates confirmation without pushing.
     */
    protected onClosePushUpdates(): void {
        this.isPushUpdatesOpen.set(false);
    }

    /** Opens Push Status, which shows where every license stands in the latest push. */
    protected onOpenPushStatus(): void {
        this.isPushStatusAutoClose.set(false);
        this.showPushStatusModal.set(true);
    }

    /** Closes Push Status. */
    protected onClosePushStatus(): void {
        this.isPushStatusAutoClose.set(false);
        this.showPushStatusModal.set(false);
    }

    /**
     * Closes Push Status that a push opened, once the push has settled or the time is up. It stays
     * open while a license has failed, so Retry is still within reach.
     */
    private autoClosePushStatus(): void {
        if (!this.isPushStatusAutoClose()) return;
        this.isPushStatusAutoClose.set(false);
        if (this.pushCounts().failed) return;
        this.showPushStatusModal.set(false);
    }

    /**
     * Sends the update again to licenses whose push failed, then shows their new status.
     *
     * @param licenseIds - Licenses to retry.
     */
    protected onRetryPush(licenseIds: string[]): void {
        const playlistId = this.playlist()?.playlistId;
        if (!playlistId || this.isRetryingPush()) return;

        this.isPushStatusAutoClose.set(false);
        this.playlistScreensService
            .retryPush(playlistId, { licenseIds })
            .pipe(
                withLoading(this.isRetryingPush),
                catchError(() => {
                    this.toastService.error('Could not retry the push. Please try again.');
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((status) => this.pushStatusResource.value.set(status));
    }

    /**
     * Closes the confirmation and disarms the push. A push that reached every license opens Push
     * Status to track it, and that closes itself once the push settles or after
     * {@link PUSH_STATUS_AUTO_CLOSE_MS}; one that sent nothing, or skipped licenses, says so in a
     * result modal.
     *
     * @param result - What was dispatched and skipped.
     */
    private onPushCompleted(result: PlaylistScreensPushResult): void {
        this.isPushUpdatesOpen.set(false);
        this.pushPayload.set(undefined);
        this.pushStatusResource.reload();
        if (!result.licenseCount || result.skipped.length) {
            this.pushResultModal.set(toPushResultModal(result));
            return;
        }
        this.isPushStatusAutoClose.set(true);
        this.showPushStatusModal.set(true);
    }

    /** Disarms the push and shows the error result. */
    private onPushFailed(): void {
        this.isPushUpdatesOpen.set(false);
        this.pushPayload.set(undefined);
        this.pushResultModal.set({
            type: 'error',
            title: 'Push Updates Failed',
            message: 'Failed to push updates to this playlist. Please try again.',
        });
    }

    /** ============================ API Calls ================================== */
    /** Loads the playlist's name, description and owner once on mount. */
    private loadPlaylistDetails(): void {
        const playlistId = this.route.snapshot.paramMap.get('id');
        if (!playlistId) {
            return;
        }

        const traits = this.authService.userTraits() as {
            data?: { roleName?: string; userId?: string };
        } | null;
        const role = traits?.data?.roleName;
        const isDealer = role === 'Dealer' || role === 'Dealer Admin';

        this.playlistsService
            .getPlaylistById(playlistId)
            .pipe(
                withLoading(this.isLoadingPlaylist),
                catchError(() => {
                    this.showNotFound();
                    return EMPTY;
                }),
            )
            .subscribe((res) => {
                if (!res.data || res.data.deletedAt) {
                    this.showNotFound();
                    return;
                }

                if (isDealer && res.data.ownerId !== traits?.data?.userId) {
                    this.router.navigate(['/dashboard']);
                    return;
                }
                this.playlist.set(res.data);
                MainLayoutStore.setBreadcrumb(res.data.playlistName);
            });
    }

    /** Swaps the page for the 404 state and drops the "Single Playlist" breadcrumb. */
    private showNotFound(): void {
        MainLayoutStore.clearBreadcrumb();
        this.playlistNotFound.set(true);
    }

    /** Sends the not-found state's Go Back button to the playlists list. */
    protected onNotFoundGoBack(): void {
        this.router.navigateByUrl(SINGLE_PLAYLIST_BACK_PATH);
    }

    /** Pushes the latest content to the ticked screens' licenses, or to all of them. */
    protected onConfirmPushUpdates(): void {
        const playlistId = this.playlist()?.playlistId;
        if (!playlistId) return;
        this.pushPayload.set({
            playlistId,
            licenseIds: this.pushTargetScreens().length ? this.checkedLicenseIds() : null,
            licenseCount: this.pushLicenseCount(),
        });
    }
}
