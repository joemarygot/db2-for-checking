/** Angular Imports */
import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import {
    afterNextRender,
    Component,
    computed,
    DestroyRef,
    ElementRef,
    inject,
    Injector,
    OnDestroy,
    OnInit,
    signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

/** Third Party Imports */
import {
    AutocompleteChangeEvent,
    AutocompleteConfig,
    BreadcrumbItem,
    Breadcrumbs,
    Button,
    Dropdown,
    DropdownConfig,
    DropdownOption,
    ErrorStates,
    Playlist,
    ScreenTemplate,
    ScreenTemplateDefinition,
    Skeleton,
    ToggleButton,
    ZoneData,
} from '@ntv360/component-pantry';
import {
    catchError,
    combineLatest,
    debounce,
    EMPTY,
    filter,
    finalize,
    forkJoin,
    from,
    map,
    mergeMap,
    Observable,
    of,
    switchMap,
    tap,
    timeout,
    timer,
} from 'rxjs';

/** Core Imports */
import {
    ApiLicense,
    ApiPlaylist,
    ApiScreen,
    ApiScreenType,
    ApiTemplate,
    AuthService,
    DealerService,
    HostsService,
    LicensesService,
    PlaylistsService,
    ScreensService,
    TemplatesService,
} from '@core';

/** Layout Imports */
import { SubNavbarService } from '@layouts/main-layout';

/** Shared Imports */
import {
    BaseQueryParams,
    ConfirmationModalComponent,
    InputFieldComponent,
    LicensePickerModalComponent,
    PaginationInfoComponent,
    SavingModalComponent,
    TableComponent,
    TableFilter,
    UIAssignableLicense,
} from '@shared';
import {
    AsyncAutocompleteComponent,
    AsyncAutocompleteFetcher,
    AsyncAutocompleteResolver,
} from '@shared/components';
import { NtvTableCellDirective } from '@shared/components/table/directives/ntv-cell.directive';
import { ToastService } from '@shared/components/toast/toast.service';
import { SVG_ICONS } from '@shared/constants';
import { TableColumn } from '@shared/interfaces';
import { capitalizeFirst, fetchAllBatch, withLoading, withMinimumDuration } from '@shared/utils';

/** Local Imports */
import { EditLicenseAliasModalComponent } from '@features/dealers/components/edit-license-alias-modal/edit-license-alias-modal.component';
import {
    CREATE_SCREEN_DEALER_CONFIG,
    CREATE_SCREEN_DEALER_PAGE_SIZE,
    CREATE_SCREEN_DEALER_PAGE_TIMEOUT_MS,
    CREATE_SCREEN_DEALER_SEARCH_FIELDS,
    CREATE_SCREEN_HOST_CONFIG,
    CREATE_SCREEN_HOST_PAGE_SIZE,
    CREATE_SCREEN_LICENSE_LIMIT,
    CREATE_SCREEN_PLAYLIST_PAGE_SIZE,
    CREATE_SCREEN_TEMPLATE_LIMIT,
    createEmptyScreenInfo,
    SINGLE_SCREEN_ASSIGN_LOADING,
    SINGLE_SCREEN_ASSIGN_MIN_LOADING_MS,
    SINGLE_SCREEN_ASSIGN_PICKER,
    SINGLE_SCREEN_ASSIGN_RESULT,
    SINGLE_SCREEN_CANVAS_HEIGHT,
    SINGLE_SCREEN_CANVAS_WIDTH,
    SINGLE_SCREEN_CLONE_ROLES,
    SINGLE_SCREEN_HEADER_BUTTONS,
    SINGLE_SCREEN_HOST_LICENSE_PAGE_SIZE,
    SINGLE_SCREEN_LICENSE_BUTTONS,
    SINGLE_SCREEN_LICENSE_COLUMNS,
    SINGLE_SCREEN_LICENSE_PAGE_SIZE,
    SINGLE_SCREEN_LICENSE_SORT_FIELDS,
    SINGLE_SCREEN_LICENSE_TABLE_HEIGHT,
    SINGLE_SCREEN_NOT_FOUND_CONFIG,
    SINGLE_SCREEN_NOT_FOUND_STATUSES,
    SINGLE_SCREEN_TELEMETRY_CONCURRENCY,
    SINGLE_SCREEN_TEXT_FIELDS,
    SINGLE_SCREEN_TYPE_CONFIG,
    SINGLE_SCREEN_UNASSIGN_CONFIRM,
    SINGLE_SCREEN_UNASSIGN_LOADING,
    SINGLE_SCREEN_UNASSIGN_PICKER,
    SINGLE_SCREEN_UNASSIGN_RESULT,
} from '@features/screens/constants';
import {
    ChangeTemplateResult,
    CreateScreenZoneAssignment,
    ScreenActionButton,
    SingleScreenAssignResult,
    SingleScreenInfo,
    SingleScreenLicenseRow,
    SingleScreenTextField,
    SingleScreenZoneRow,
    SingleScreenZoneSkeleton,
} from '@features/screens/interfaces';
import { toScreenTemplateDefinition } from '@features/screens/utils/screen-template.util';
import { isSelectableScreenType } from '@features/screens/utils/screen-type.util';
import {
    applyTelemetryToRow,
    readScreenNotes,
    toSingleScreenLicenseRow,
} from '@features/screens/utils/single-screen.util';
import { ZoneItemComponent } from '../create-screen/components/zone-item/zone-item.component';
import { CreateScreenContentsStore } from '../create-screen/create-screen-contents.store';
import { ChangeTemplateConfirmModalComponent } from './components/change-template-confirm-modal/change-template-confirm-modal.component';
import { ChangeTemplateModalComponent } from './components/change-template-modal/change-template-modal.component';
import { CloneScreenModalComponent } from './components/clone-screen-modal';
import { ZonePlaylistEditorComponent } from './components/zone-playlist-editor/zone-playlist-editor.component';

/** Single Screen page (NTV-686): the screen's information, a preview of its template playing each zone's playlist, its zones and the licenses that play it. */
@Component({
    selector: 'app-single-screen',
    standalone: true,
    imports: [
        AsyncAutocompleteComponent,
        Breadcrumbs,
        Button,
        ChangeTemplateConfirmModalComponent,
        ChangeTemplateModalComponent,
        CloneScreenModalComponent,
        ConfirmationModalComponent,
        Dropdown,
        EditLicenseAliasModalComponent,
        ErrorStates,
        FormsModule,
        InputFieldComponent,
        LicensePickerModalComponent,
        NgTemplateOutlet,
        NtvTableCellDirective,
        PaginationInfoComponent,
        RouterLink,
        SavingModalComponent,
        ScreenTemplate,
        Skeleton,
        TableComponent,
        ToggleButton,
        ZoneItemComponent,
        ZonePlaylistEditorComponent,
    ],
    providers: [CreateScreenContentsStore],
    templateUrl: './single-screen.component.html',
    styleUrl: './single-screen.component.scss',
})
export class SingleScreenComponent implements OnInit, OnDestroy {
    /** Active route, the source of the screen id. */
    private route = inject(ActivatedRoute);

    /** Router, used to return to the Screens list after a delete */
    private router = inject(Router);

    /** Screens API. */
    private screensService = inject(ScreensService);

    /** Templates API, the source of the screen's zones. */
    private templatesService = inject(TemplatesService);

    /** Playlists API, used to name each zone's playlist. */
    private playlistsService = inject(PlaylistsService);

    /** Licenses API, the source of the License List rows. */
    private licensesService = inject(LicensesService);

    /** Dealers API, behind the Business Name search. */
    private dealerService = inject(DealerService);

    /** Hosts API, behind the Host search. */
    private hostsService = inject(HostsService);

    /** Toasts for the save result. */
    private toastService = inject(ToastService);

    /** Session role, which decides whether Clone Screen is offered. */
    private authService = inject(AuthService);

    /** Playlist content the preview plays, shared with the Create Screen flow's loader. */
    private contentsStore = inject(CreateScreenContentsStore);

    /** Destroy ref for subscription teardown. */
    private destroyRef = inject(DestroyRef);

    /** Injector for render callbacks. */
    private injector = inject(Injector);

    /** This component's element, searched for the open zone to scroll to. */
    private host = inject<ElementRef<HTMLElement>>(ElementRef);

    /** Shared sub-navbar, hidden while this page shows its own breadcrumb. */
    private subNavbarService = inject(SubNavbarService);

    /** SVG sprite icon lookup. */
    protected readonly icons = SVG_ICONS;

    /** Path to the SVG sprite file. */
    protected readonly spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Id of the screen on show. */
    public screenId = signal<string>('');

    /** The screen as last loaded or saved. */
    public screen = signal<ApiScreen | null>(null);

    /** Whether the screen is loading. */
    public isLoading = signal<boolean>(true);

    /** Whether the screen in the URL does not exist or was deleted. */
    public screenNotFound = signal<boolean>(false);

    /** Copy of the Screen Not Found page. */
    public readonly notFoundConfig = SINGLE_SCREEN_NOT_FOUND_CONFIG;

    /** Page breadcrumb: the Screens list, then this screen's name. */
    public breadcrumbItems = computed<BreadcrumbItem[]>(() => [
        { label: 'Screens', url: '/screens' },
        {
            label:
                this.screen()?.screenName || (this.isLoading() ? 'Fetching...' : this.screenId()),
        },
    ]);

    /** The Screen Information fields as edited. */
    public info = signal<SingleScreenInfo>(createEmptyScreenInfo());

    /** The Screen Information fields as last loaded or saved, which edits are compared against. */
    private savedInfo = signal<SingleScreenInfo>(createEmptyScreenInfo());

    /** Whether a field differs from what was last loaded or saved. */
    public isDirty = computed<boolean>(
        () => JSON.stringify(this.info()) !== JSON.stringify(this.savedInfo()),
    );

    /** Whether the screen is being saved. */
    public isSaving = signal<boolean>(false);

    /** Whether the Screen Updated modal is open */
    public showSaveSuccessModal = signal<boolean>(false);

    /** License row open in the Edit Alias modal, or null when it is closed. */
    public editingAliasRow = signal<SingleScreenLicenseRow | null>(null);

    /** Alias the Edit Alias modal opens with; empty when the license has none. */
    public editingAliasValue = computed<string>(() => {
        const alias = this.editingAliasRow()?.alias ?? '';
        return alias === '—' ? '' : alias;
    });

    /** Whether an alias save is running. */
    public isSavingAlias = signal<boolean>(false);

    /** Error shown in the Edit Alias modal when a save fails. */
    public aliasSaveError = signal<string | null>(null);

    /** Whether the License Alias Updated modal is open. */
    public showAliasSuccessModal = signal<boolean>(false);

    /** Whether the Delete Screen confirmation is open */
    public showDeleteModal = signal<boolean>(false);

    /** Whether the screen is being deleted */
    public isDeleting = signal<boolean>(false);

    /** Whether the Screen Deleted modal is open */
    public showDeleteSuccessModal = signal<boolean>(false);

    /** Whether the Change Template modal is open */
    public showChangeTemplateModal = signal<boolean>(false);

    /** Template change waiting on the confirmation, or `null` while none is */
    public pendingTemplateChange = signal<ChangeTemplateResult | null>(null);

    /** Whether the Template Changed modal is open */
    protected showTemplateChangedModal = signal<boolean>(false);

    /** Whether the Clone Screen modal is open */
    protected showCloneModal = signal<boolean>(false);

    /** Whether the Screen Created modal is open, after a clone */
    protected showCloneSuccessModal = signal<boolean>(false);

    /** Whether the session is an admin, the only role offered Clone Screen */
    private canClone = computed<boolean>(() =>
        SINGLE_SCREEN_CLONE_ROLES.includes(
            (this.authService.effectiveRoleName() ?? '').toLowerCase().replace(/[\s_]+/g, ''),
        ),
    );

    /** Whether the Assign Licenses picker is open */
    protected showAssignModal = signal<boolean>(false);

    /** Licenses the Assign Licenses picker lists */
    protected assignableLicenses = signal<UIAssignableLicense[]>([]);

    /** Whether the picker's licenses are loading */
    protected isAssignableLoading = signal<boolean>(false);

    /** Whether the Assign Licenses request is in flight; shows the Blacklisting modal */
    protected isAssigning = signal<boolean>(false);

    /** Outcome modal shown after an Assign Licenses request, or `null` while none is */
    protected assignResult = signal<SingleScreenAssignResult | null>(null);

    /** Reason shown in the assignment error modal */
    protected assignErrorMessage = signal<string>('');

    /** Assign Licenses picker copy */
    protected readonly assignPicker = SINGLE_SCREEN_ASSIGN_PICKER;

    /** Blacklisting modal copy */
    protected readonly assignLoading = SINGLE_SCREEN_ASSIGN_LOADING;

    /** Assignment result modal copy */
    protected readonly assignResultCopy = SINGLE_SCREEN_ASSIGN_RESULT;

    /** Whether the Unassign Licenses picker is open */
    protected showUnassignModal = signal<boolean>(false);

    /** Screen licenses the Unassign Licenses picker lists */
    protected unassignableLicenses = signal<UIAssignableLicense[]>([]);

    /** Whether the Unassign picker's licenses are loading */
    protected isUnassignableLoading = signal<boolean>(false);

    /** Licenses checked in the Unassign picker; non-empty shows the confirmation modal */
    protected pendingUnassignIds = signal<string[]>([]);

    /** Whether the Unassign Licenses request is in flight */
    protected isUnassigning = signal<boolean>(false);

    /** Outcome modal shown after an Unassign Licenses request, or `null` while none is */
    protected unassignResult = signal<SingleScreenAssignResult | null>(null);

    /** Reason shown in the unassignment error modal */
    protected unassignErrorMessage = signal<string>('');

    /** Unassign Licenses picker copy */
    protected readonly unassignPicker = SINGLE_SCREEN_UNASSIGN_PICKER;

    /** Unassign License confirmation copy */
    protected readonly unassignConfirm = SINGLE_SCREEN_UNASSIGN_CONFIRM;

    /** Unassigning loading modal copy */
    protected readonly unassignLoading = SINGLE_SCREEN_UNASSIGN_LOADING;

    /** Unassignment result modal copy */
    protected readonly unassignResultCopy = SINGLE_SCREEN_UNASSIGN_RESULT;

    /** Whether the Screen Information changed and its required fields are filled. */
    private canSaveInfo = computed<boolean>(() => {
        const info = this.info();
        return (
            this.isDirty() &&
            !!info.screenName.trim() &&
            !!info.screenTypeId &&
            !!info.hostLocationId
        );
    });

    /** Whether Save can be pressed: the Screen Information changed and is complete. */
    public canSave = computed<boolean>(() => !this.isSaving() && this.canSaveInfo());

    /** Business name of the screen's dealer, which labels the Business Name search. */
    public ownerName = signal<string>('');

    /** Name of the screen's host, which labels the Host search. */
    public hostName = signal<string>('');

    /** Every screen type the API lists, valued by screen-type id. */
    private allScreenTypeOptions = signal<DropdownOption[]>([]);

    /**
     * Screen Type dropdown options: Ad, Menu and Closed, plus the screen's own type when it is
     * one of the hidden ones, so its current value still shows.
     */
    public screenTypeOptions = computed<DropdownOption[]>(() => {
        const currentTypeId = this.info().screenTypeId;
        return this.allScreenTypeOptions().filter(
            (option) => isSelectableScreenType(option.label) || option.value === currentTypeId,
        );
    });

    /** Screen Type dropdown config. */
    public readonly screenTypeConfig = SINGLE_SCREEN_TYPE_CONFIG;

    /** Business Name search config. */
    protected readonly dealerConfig = CREATE_SCREEN_DEALER_CONFIG;

    /** Business Name search page size. */
    protected readonly dealerPageSize = CREATE_SCREEN_DEALER_PAGE_SIZE;

    /** Host search config. */
    protected readonly hostConfig = CREATE_SCREEN_HOST_CONFIG;

    /** Host search page size. */
    protected readonly hostPageSize = CREATE_SCREEN_HOST_PAGE_SIZE;

    /** Screen Title and Description, drawn from one list of text fields. */
    protected readonly textFields = SINGLE_SCREEN_TEXT_FIELDS;

    /** Header buttons: Clone Screen (admins only) and Delete Screen, then Save. */
    protected headerButtons = computed<ScreenActionButton[]>(() => [
        ...SINGLE_SCREEN_HEADER_BUTTONS.filter(
            (button) => button.action !== 'clone' || this.canClone(),
        ),
        {
            action: 'save',
            label: 'Save',
            icon: 'download',
            modifier: 'save',
            disabled: !this.canSave(),
            loading: this.isSaving(),
            testId: 'single-screen-save',
        },
    ]);

    /** License List buttons: Unassign Licenses and Assign Licenses. */
    protected readonly licenseButtons: ScreenActionButton[] = SINGLE_SCREEN_LICENSE_BUTTONS;

    /** The screen's template. */
    public template = signal<ScreenTemplateDefinition | null>(null);

    /** Whether the screen or its template is loading. */
    public isTemplateLoading = signal<boolean>(true);

    /** Playlist id assigned to each zone, keyed by template zone id. */
    private zonePlaylistIds = signal<Record<string, string>>({});

    /** Name of each assigned playlist, keyed by playlist id. */
    private playlistNames = signal<Record<string, string>>({});

    /** Zone highlighted in the preview: the one whose editor is open, or `null` while none is. */
    public selectedZone = signal<string | null>(null);

    /** The template's zones, each with its assigned playlist. */
    public zoneRows = computed<SingleScreenZoneRow[]>(() =>
        (this.template()?.zones ?? []).map((zone) => {
            const zoneId = zone.id ?? zone.name;
            const playlistId = this.zonePlaylistIds()[zoneId] ?? '';
            return {
                zoneId,
                name: zone.name,
                playlistId,
                playlistName: this.playlistNames()[playlistId] ?? '',
            };
        }),
    );

    /**
     * Playlist picked or removed in a zone's editor, keyed by zone id. A zone without an entry
     * still shows its assigned playlist; `null` means it was removed.
     */
    private zoneDrafts = signal<Record<string, CreateScreenZoneAssignment | null>>({});

    /** Playlist each zone's editor field shows: the draft pick, else the assigned playlist. */
    public zoneDraftPlaylists = computed<Record<string, CreateScreenZoneAssignment | null>>(() => {
        const drafts = this.zoneDrafts();
        return Object.fromEntries(
            this.zoneRows().map((zone) => {
                if (zone.zoneId in drafts) return [zone.zoneId, drafts[zone.zoneId] ?? null];
                const assigned = zone.playlistId
                    ? { playlistId: zone.playlistId, playlistName: zone.playlistName }
                    : null;
                return [zone.zoneId, assigned];
            }),
        );
    });

    /**
     * The background zone: the lowest zone, when it covers the whole canvas and other zones sit on
     * it. Mirrors how the preview itself tells a background from a regular zone.
     */
    public backgroundZoneId = computed<string | null>(() => {
        const template = this.template();
        const zones = [...(template?.zones ?? [])].sort(
            (a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0),
        );
        const lowest = zones[0];
        if (zones.length < 2 || !lowest) return null;
        const covers =
            lowest.xPos <= 0 &&
            lowest.yPos <= 0 &&
            lowest.width >= (template?.canvasWidth ?? SINGLE_SCREEN_CANVAS_WIDTH) &&
            lowest.height >= (template?.canvasHeight ?? SINGLE_SCREEN_CANVAS_HEIGHT);
        return covers ? (lowest.id ?? lowest.name) : null;
    });

    /** Whether the zones' playlist assignments are loading */
    private isZonePlaylistsLoading = signal<boolean>(true);

    /** Subtitle of each zone in the list, keyed by zone id: the picked or assigned playlist's name. */
    public zoneSubtitles = computed<Record<string, string>>(() => {
        const drafts = this.zoneDraftPlaylists();
        return Object.fromEntries(
            this.zoneRows().map((zone) => [
                zone.zoneId,
                drafts[zone.zoneId]?.playlistName ||
                    (zone.playlistId && !(zone.zoneId in this.zoneDrafts())
                        ? '—'
                        : 'Assign Playlist'),
            ]),
        );
    });

    /**
     * Playlist each zone shows in the preview: the assigned one, or the one picked in the zone's
     * open editor. A removed pick keeps the assigned playlist playing, since nothing is saved yet.
     */
    private previewPlaylistIds = computed<Record<string, string>>(() => {
        const picked = Object.fromEntries(
            Object.entries(this.zoneDrafts())
                .filter(([, draft]) => !!draft)
                .map(([zoneId, draft]) => [zoneId, draft?.playlistId ?? '']),
        );
        return { ...this.zonePlaylistIds(), ...picked };
    });

    /** Whether the preview is waiting on its zone assignments or any shown playlist's content */
    public isPreviewLoading = computed<boolean>(() => {
        const contents = this.contentsStore.contents();
        return (
            this.isZonePlaylistsLoading() ||
            Object.values(this.previewPlaylistIds()).some((id) => !contents[id])
        );
    });

    /** The template's zones laid out as skeleton boxes, shown while the preview loads */
    public previewSkeletonZones = computed<SingleScreenZoneSkeleton[]>(() => {
        const template = this.template();
        const width = template?.canvasWidth ?? SINGLE_SCREEN_CANVAS_WIDTH;
        const height = template?.canvasHeight ?? SINGLE_SCREEN_CANVAS_HEIGHT;
        return (template?.zones ?? []).map((zone) => ({
            key: zone.id ?? zone.name,
            left: (zone.xPos / width) * 100,
            top: (zone.yPos / height) * 100,
            width: (zone.width / width) * 100,
            height: (zone.height / height) * 100,
        }));
    });

    /** Zones for the preview, each carrying its assigned playlist. */
    public canvasZones = computed<ZoneData[]>(() =>
        (this.template()?.zones ?? []).map((zone) => ({
            ...zone,
            playlistId: this.previewPlaylistIds()[zone.id ?? zone.name] ?? '',
        })),
    );

    /** Assigned playlists with their loaded content, Blocks expanded, for each zone to play. */
    public availablePlaylists = computed<Playlist[]>(() =>
        [...new Set(Object.values(this.previewPlaylistIds()))].map((id) => ({
            id,
            name: this.playlistNames()[id] ?? '',
            contents: this.contentsStore.templateContents(id),
        })),
    );

    /** License List columns. */
    public readonly licenseColumns = SINGLE_SCREEN_LICENSE_COLUMNS;

    /** Height of the License List's scroll area, sized to fit its fixed card. */
    public readonly licenseTableHeight = SINGLE_SCREEN_LICENSE_TABLE_HEIGHT;

    /** Ids of the licenses that play the screen. */
    private licenseIds = signal<string[]>([]);

    /** License List rows loaded so far. */
    public licenseRows = signal<SingleScreenLicenseRow[]>([]);

    /** Number of licenses that play the screen. */
    public licenseTotal = signal<number>(0);

    /** Last License List page loaded. */
    private licensePage = signal<number>(1);

    /** Sort the License List is in, as the table reports it. */
    private licenseSort = signal<TableFilter | null>(null);

    /** Whether the License List's first page is loading. */
    public isLicensesLoading = signal<boolean>(true);

    /** Whether Show More is loading the next page. */
    public isLicensesLoadingMore = signal<boolean>(false);

    /**
     * Fetches a page of dealers for the Business Name search, matching alias and business name.
     *
     * @param request - Page, page size and search term from the autocomplete.
     * @returns The page's options, valued by owner id and labelled with the business name.
     */
    public readonly fetchDealers: AsyncAutocompleteFetcher = ({ page, limit, search }) =>
        this.dealerService
            .getAllReplacement({
                page,
                limit,
                ...(search ? { search, searchFields: CREATE_SCREEN_DEALER_SEARCH_FIELDS } : {}),
            })
            .pipe(
                map((res) => ({
                    options: res.data.map(({ clientInformation }) => ({
                        value: clientInformation.ownerId,
                        label: clientInformation.businessName,
                    })),
                    hasNextPage: res.meta.pagination.hasNextPage,
                })),
                timeout(CREATE_SCREEN_DEALER_PAGE_TIMEOUT_MS),
                catchError(() => of({ options: [], hasNextPage: false })),
            );

    /**
     * Labels the screen's dealer in the Business Name search before its page is loaded. The
     * screen's `ownerName` is the owner user's own name, so the business name is looked up.
     *
     * @param value - The dealer's owner id.
     * @returns The dealer's option, or `null` when no name is known.
     */
    public readonly resolveDealer: AsyncAutocompleteResolver = (value) => {
        const fallback = this.ownerName() ? { label: this.ownerName(), value } : null;
        if (!value) return of(fallback);

        return this.dealerService.getDealerByUserId(value).pipe(
            map((res) => {
                const businessName = res?.data?.clientInformation?.businessName;
                return businessName ? { label: businessName, value } : fallback;
            }),
            catchError(() => of(fallback)),
        );
    };

    /**
     * Fetches a page of the chosen dealer's hosts for the Host search.
     *
     * @param request - Page, page size and search term from the autocomplete.
     * @returns The page's options, valued by host id and labelled with the host name.
     */
    public readonly fetchHosts: AsyncAutocompleteFetcher = ({ page, limit, search }) => {
        const params: BaseQueryParams = { page, limit };
        if (search) params.search = search;
        const ownerId = this.info().ownerId;
        const request = ownerId
            ? this.hostsService.getHostsByDealerId(ownerId, params)
            : this.hostsService.getAll(params);
        return request.pipe(
            map((res) => ({
                options: (res.data ?? []).map((host) => ({
                    label: host.hostLocationName,
                    value: host.hostLocationId,
                })),
                hasNextPage: res.meta?.pagination?.hasNextPage ?? false,
            })),
            catchError(() => of({ options: [], hasNextPage: false })),
        );
    };

    /**
     * Labels the screen's host in the Host search before its page is loaded.
     *
     * @param value - The host id.
     * @returns The host's option, or `null` when no name is known.
     */
    public readonly resolveHost: AsyncAutocompleteResolver = (value) =>
        of(this.hostName() ? { label: this.hostName(), value } : null);

    /** Zone whose playlist picker is open, or `null` while every zone is collapsed. */
    public expandedZone = signal<string | null>(null);

    /** Text typed in the open picker's search. */
    private playlistSearch = signal<string>('');

    /** Playlists the open picker offers. */
    public playlistOptions = signal<CreateScreenZoneAssignment[]>([]);

    /** Whether the open picker's playlists are loading. */
    public isPlaylistsLoading = signal<boolean>(false);

    public constructor() {
        // The open picker's playlists: refetched when a zone opens or the search settles; an
        // empty search doesn't wait. A newer request cancels an older one.
        combineLatest([
            toObservable(this.playlistSearch).pipe(debounce((term) => (term ? timer(300) : of(0)))),
            toObservable(this.expandedZone),
        ])
            .pipe(
                filter(([, zone]) => !!zone),
                tap(() => this.isPlaylistsLoading.set(true)),
                switchMap(([term]) => this.requestPlaylists(term)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((options) => {
                this.playlistOptions.set(options);
                this.isPlaylistsLoading.set(false);
            });
    }

    /**
     * Opens a zone's playlist editor, or closes it when it is already open. Picks in other zones
     * are kept, so one Save covers every zone changed.
     *
     * @param zoneId - The zone's id.
     */
    public toggleZone(zoneId: string): void {
        this.selectZone(this.expandedZone() === zoneId ? null : zoneId);
    }

    /**
     * Opens the editor of the zone clicked in the preview (or closes it when the click unselects
     * the zone) and scrolls it into view in the zone list.
     *
     * @param zoneId - The clicked zone's id, or `null` when it was unselected.
     */
    public onPreviewZoneSelected(zoneId: string | null): void {
        this.selectZone(zoneId);
        if (zoneId) this.scrollOpenZoneIntoView();
    }

    /** Opens the background zone's editor, the same as clicking it in the preview. */
    public onSelectBackground(): void {
        const zoneId = this.backgroundZoneId();
        if (!zoneId) return;
        this.selectZone(zoneId);
        this.scrollOpenZoneIntoView();
    }

    /**
     * Opens a zone's editor and highlights it in the preview, or closes both when `null`.
     *
     * @param zoneId - The zone's id, or `null`.
     */
    private selectZone(zoneId: string | null): void {
        this.playlistSearch.set('');
        this.expandedZone.set(zoneId);
        this.selectedZone.set(zoneId);
    }

    /** Scrolls the open zone into view in the zone list once it has rendered. */
    private scrollOpenZoneIntoView(): void {
        const scroll = (): void =>
            this.host.nativeElement
                .querySelector('.zone-item--active')
                ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        afterNextRender(scroll, { injector: this.injector });
        setTimeout(scroll, 320);
    }

    /**
     * Empties a zone's playlist field so another can be searched for.
     *
     * @param zoneId - The zone's id.
     */
    public onZonePlaylistRemove(zoneId: string): void {
        this.playlistSearch.set('');
        this.zoneDrafts.update((drafts) => ({ ...drafts, [zoneId]: null }));
    }

    /**
     * Puts the playlist picked in the dropdown into the zone's field and plays it in the
     * preview; the zone's saved assignment is untouched.
     *
     * @param zoneId - The zone's id.
     * @param playlist - The picked playlist.
     */
    public onZonePlaylistSelect(zoneId: string, playlist: CreateScreenZoneAssignment): void {
        this.playlistSearch.set('');
        this.playlistNames.update((names) => ({
            ...names,
            [playlist.playlistId]: playlist.playlistName,
        }));
        this.contentsStore.load(playlist.playlistId);
        this.zoneDrafts.update((drafts) => ({ ...drafts, [zoneId]: playlist }));
        this.selectZone(null);
    }

    /**
     * Takes the text typed in the picker's search.
     *
     * @param event - The searchbar's input event.
     */
    public onPlaylistSearchInput(event: Event): void {
        const value = (event.target as HTMLInputElement).value;
        if (value === this.playlistSearch()) return;
        this.isPlaylistsLoading.set(true);
        this.playlistSearch.set(value);
    }

    /**
     * Fetches the first page of the screen dealer's playlists, filtered by name when searching.
     *
     * @param search - The search text.
     * @returns The playlists as picker options.
     */
    private requestPlaylists(search: string): Observable<CreateScreenZoneAssignment[]> {
        const params: BaseQueryParams = { page: 1, limit: CREATE_SCREEN_PLAYLIST_PAGE_SIZE };
        if (search) params.filters = { playlistName: { _ilike: search } };
        const ownerId = this.screen()?.ownerId;
        const request = ownerId
            ? this.dealerService.getDealerPlaylists(ownerId, params)
            : this.playlistsService.getPlaylists(params);
        return request.pipe(
            map((res) =>
                (res.data ?? []).map((playlist: ApiPlaylist) => ({
                    playlistId: playlist.playlistId,
                    playlistName: playlist.playlistName,
                })),
            ),
            catchError(() => of([] as CreateScreenZoneAssignment[])),
        );
    }

    /**
     * Hides the shared sub-navbar, which is sticky, as this page draws its own breadcrumb that
     * scrolls with it; then loads the screen named in the route and the Screen Type options.
     */
    public ngOnInit(): void {
        this.subNavbarService.setHidden(true);
        this.fetchScreenTypes();
        this.route.paramMap
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((params) => this.loadScreen(params.get('id') ?? ''));
    }

    /** Brings the shared sub-navbar back when the page is left. */
    public ngOnDestroy(): void {
        this.subNavbarService.setHidden(false);
    }

    /**
     * Writes one Screen Information field.
     *
     * @param field - The field to change.
     * @param value - Its new value.
     */
    public updateInfo(field: keyof SingleScreenInfo, value: string): void {
        this.info.update((info) => ({ ...info, [field]: value }));
    }

    /**
     * Takes the screen type picked in the dropdown.
     *
     * @param value - The screen-type id, or `null` when cleared.
     */
    public onScreenTypeChange(value: string | number | null): void {
        this.updateInfo('screenTypeId', value != null ? String(value) : '');
    }

    /**
     * Takes the dealer picked in the Business Name search. Hosts and playlists belong to a
     * dealer, so a different dealer clears the host and the zones' playlists, which Save removes;
     * going back to the saved dealer shows the saved playlists again.
     *
     * @param event - The autocomplete's change event.
     */
    public onDealerSelected(event: AutocompleteChangeEvent): void {
        const option = Array.isArray(event.option) ? event.option[0] : event.option;
        const ownerId = typeof event.value === 'string' ? event.value : '';
        if (ownerId === this.info().ownerId) return;

        this.ownerName.set(ownerId ? (option?.label ?? '') : '');
        this.hostName.set('');
        this.info.update((info) => ({ ...info, ownerId, hostLocationId: '' }));

        this.selectZone(null);
        this.zoneDrafts.set(
            ownerId === (this.screen()?.ownerId ?? '')
                ? {}
                : Object.fromEntries(this.zoneRows().map((zone) => [zone.zoneId, null])),
        );
    }

    /**
     * Takes the host picked in the Host search.
     *
     * @param event - The autocomplete's change event.
     */
    public onHostSelected(event: AutocompleteChangeEvent): void {
        const option = Array.isArray(event.option) ? event.option[0] : event.option;
        const hostId = typeof event.value === 'string' ? event.value : '';
        this.hostName.set(hostId ? (option?.label ?? '') : '');
        this.updateInfo('hostLocationId', hostId);
    }

    /**
     * Runs a header button's action.
     *
     * @param action - The clicked button's action.
     */
    protected onHeaderAction(action: string): void {
        if (action === 'save') this.onSave();
        if (action === 'delete') this.showDeleteModal.set(true);
        if (action === 'clone') this.showCloneModal.set(true);
    }

    /** Closes the Clone Screen modal and shows Screen Created; nothing is sent until the API lands. */
    protected onCloneProceed(): void {
        this.showCloneModal.set(false);
        this.showCloneSuccessModal.set(true);
    }

    /** Closes the Delete Screen confirmation, unless the delete is underway */
    public onDeleteModalClose(): void {
        if (this.isDeleting()) return;
        this.showDeleteModal.set(false);
    }

    /** Deletes the screen, then swaps the confirmation for the Screen Deleted modal */
    public onConfirmDelete(): void {
        const screenId = this.screen()?.screenId || this.screenId();
        if (!screenId || this.isDeleting()) return;

        this.isDeleting.set(true);
        this.screensService
            .deleteScreen(screenId)
            .pipe(
                finalize(() => this.isDeleting.set(false)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.showDeleteModal.set(false);
                    this.showDeleteSuccessModal.set(true);
                },
                error: () =>
                    this.toastService.error(
                        'The screen could not be deleted. Try again.',
                        'Delete failed',
                    ),
            });
    }

    /** Closes the Screen Deleted modal and returns to the Screens list */
    public onDeleteSuccessModalClose(): void {
        this.showDeleteSuccessModal.set(false);
        this.router.navigate(['/screens']);
    }

    /**
     * Saves the Screen Information changes, then shows the success modal. A different dealer
     * also removes the zones' playlists, which belonged to the previous dealer.
     */
    public onSave(): void {
        const screen = this.screen();
        if (!screen || !this.canSave()) return;

        const info = this.info();
        const dealerChanged = info.ownerId !== (screen.ownerId ?? '');
        const assignedZones = dealerChanged
            ? this.zoneRows().filter((zone) => !!zone.playlistId)
            : [];
        const clearZones$: Observable<unknown[]> = assignedZones.length
            ? forkJoin(
                  assignedZones.map((zone) =>
                      this.screensService.deleteScreenZonePlaylist(
                          screen.screenId,
                          screen.templateId,
                          zone.zoneId,
                      ),
                  ),
              )
            : of([]);

        this.isSaving.set(true);
        this.screensService
            .updateScreen(screen.screenId, {
                screenName: info.screenName.trim(),
                description: info.description.trim() || null,
                screenTypeId: info.screenTypeId,
                ownerId: info.ownerId || undefined,
                hostLocationId: info.hostLocationId,
                metadata: JSON.stringify({ ...(screen.metadata ?? {}), notes: info.notes }),
            })
            .pipe(
                switchMap((updated) => clearZones$.pipe(map(() => updated))),
                finalize(() => this.isSaving.set(false)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (updated) => {
                    this.screen.set({ ...screen, ...updated });
                    this.savedInfo.set(info);
                    if (dealerChanged) {
                        this.zonePlaylistIds.set({});
                        this.zoneDrafts.set({});
                    }
                    this.showSaveSuccessModal.set(true);
                },
                error: () =>
                    this.toastService.error(
                        'The screen could not be saved. Try again.',
                        'Save failed',
                    ),
            });
    }

    /** Closes the Screen Updated modal */
    public onSaveSuccessModalClose(): void {
        this.showSaveSuccessModal.set(false);
    }

    /**
     * Opens the Edit Alias modal for a License List row.
     *
     * @param row - The license row whose alias to edit.
     */
    public onEditAliasClick(row: SingleScreenLicenseRow): void {
        this.aliasSaveError.set(null);
        this.editingAliasRow.set(row);
    }

    /** Closes the Edit Alias modal, unless a save is running. */
    public closeAliasModal(): void {
        if (this.isSavingAlias()) return;
        this.editingAliasRow.set(null);
        this.aliasSaveError.set(null);
    }

    /**
     * Saves the edited alias, then shows it in the License List row.
     *
     * @param alias - The trimmed alias entered in the modal.
     */
    public onAliasSave(alias: string): void {
        const editing = this.editingAliasRow();
        if (!editing?.id || this.isSavingAlias()) return;

        this.isSavingAlias.set(true);
        this.aliasSaveError.set(null);
        this.licensesService
            .update(editing.id, { alias })
            .pipe(
                catchError(() => {
                    this.aliasSaveError.set('We could not save this alias. Please try again.');
                    this.isSavingAlias.set(false);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.licensesService.clearCache(editing.id);
                this.licenseRows.update((rows) =>
                    rows.map((row) => (row.id === editing.id ? { ...row, alias } : row)),
                );
                this.isSavingAlias.set(false);
                this.editingAliasRow.set(null);
                this.showAliasSuccessModal.set(true);
            });
    }

    /** Closes the License Alias Updated modal. */
    public closeAliasSuccessModal(): void {
        this.showAliasSuccessModal.set(false);
    }

    /**
     * Opens the License List button's picker: Assign or Unassign Licenses.
     * @param action - The clicked button's action.
     */
    protected onLicenseAction(action: string): void {
        if (action === 'assign') {
            this.showAssignModal.set(true);
            this.loadAssignableLicenses();
        } else if (action === 'unassign') {
            this.showUnassignModal.set(true);
            this.loadUnassignableLicenses();
        }
    }

    /** Closes the Unassign Licenses picker without unassigning anything */
    protected onUnassignModalClose(): void {
        this.showUnassignModal.set(false);
    }

    /**
     * Swaps the Unassign picker for the confirmation modal.
     * @param licenseIds - The checked license ids.
     */
    protected onUnassignSubmitted(licenseIds: string[]): void {
        this.showUnassignModal.set(false);
        this.pendingUnassignIds.set(licenseIds);
    }

    /** Closes the Unassign License confirmation without unassigning anything */
    protected onUnassignConfirmClose(): void {
        this.pendingUnassignIds.set([]);
    }

    /** Closes the unassignment result modal; a success reloads the License List */
    protected onUnassignResultClose(): void {
        const screen = this.screen();
        if (this.unassignResult() === 'success' && screen) {
            this.loadLicenses(screen.screenId);
        }
        this.unassignResult.set(null);
    }

    /** Closes the Assign Licenses picker without assigning anything */
    protected onAssignModalClose(): void {
        this.showAssignModal.set(false);
    }

    /** Closes the assignment result modal; a success reloads the License List */
    protected onAssignResultClose(): void {
        const screen = this.screen();
        if (this.assignResult() === 'success' && screen) {
            this.loadLicenses(screen.screenId);
        }
        this.assignResult.set(null);
    }

    /**
     * Reads why an Assign or Unassign Licenses request failed.
     * @param err - What the request failed with.
     * @param fallback - Message when the API gives no reason.
     * @param conflictMessage - Message for a 409, e.g. a license already plays another screen.
     * @returns The message for the error modal.
     */
    private toLicenseErrorMessage(
        err: unknown,
        fallback: string,
        conflictMessage: string = fallback,
    ): string {
        if (!(err instanceof HttpErrorResponse)) return fallback;
        if (err.status === HttpStatusCode.Conflict) return conflictMessage;
        const errors: unknown = err.error?.errors;
        const first = Array.isArray(errors) ? errors.find((e) => typeof e === 'string') : null;
        return first || fallback;
    }

    /** Opens the Change Template modal */
    public onChangeTemplate(): void {
        this.showChangeTemplateModal.set(true);
    }

    /**
     * Holds the new template and zone playlists, opening the confirmation over the still-open modal.
     * @param change - The picked template and its zone playlists.
     */
    public onTemplateChangeSaved(change: ChangeTemplateResult): void {
        this.pendingTemplateChange.set(change);
    }

    /** Shows the confirmed template change on the page and Template Changed; not saved yet. */
    public onConfirmTemplateChange(): void {
        const change = this.pendingTemplateChange();
        if (!change) return;
        this.showChangeTemplateModal.set(false);
        this.screen.update((screen) =>
            screen
                ? { ...screen, templateId: change.template.id, templateName: change.template.name }
                : screen,
        );
        this.applyTemplateChange(change);
        this.pendingTemplateChange.set(null);
        this.showTemplateChangedModal.set(true);
    }

    /**
     * Shows a saved template change: the new template, its zones and their playlists.
     *
     * @param change - The saved template and its zone playlists.
     */
    private applyTemplateChange(change: ChangeTemplateResult): void {
        const assignments = Object.entries(change.assignments);
        this.template.set(change.template);
        this.expandedZone.set(null);
        this.selectedZone.set(null);
        this.zoneDrafts.set({});
        this.zonePlaylistIds.set(
            Object.fromEntries(assignments.map(([zoneId, a]) => [zoneId, a.playlistId])),
        );
        this.playlistNames.update((names) => ({
            ...names,
            ...Object.fromEntries(assignments.map(([, a]) => [a.playlistId, a.playlistName])),
        }));
        assignments.forEach(([, a]) => this.contentsStore.load(a.playlistId));
    }

    /**
     * Re-sorts the License List from the first page when a header sort changes.
     *
     * @param event - The table state.
     */
    public onLicenseTableStateChange(event: TableFilter): void {
        const current = this.licenseSort();
        const isSame =
            current?.sortField === event?.sortField && current?.sortOrder === event?.sortOrder;
        if (isSame) return;
        this.licenseSort.set(event);
        this.fetchLicensePage(1, true);
    }

    /** Loads the next page of the License List. */
    public onLicensesShowMore(): void {
        if (this.licenseRows().length >= this.licenseTotal()) return;
        this.fetchLicensePage(this.licensePage() + 1);
    }

    /**
     * Loads a screen with its template, zone playlists and licenses.
     *
     * @param id - The screen id.
     */
    private loadScreen(id: string): void {
        this.screenId.set(id);
        this.screenNotFound.set(false);
        if (!id) {
            this.showScreenNotFound();
            return;
        }
        // The screen, its zones and its license links are cached app-wide; drop this screen's
        // entries so a visit after a publish or an edit elsewhere never shows a stale list.
        this.screensService.clearCache(id);

        this.screensService
            .getScreenById(id)
            .pipe(withLoading(this.isLoading), takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (screen) => {
                    this.screen.set(screen);
                    this.applyScreen(screen);
                    this.loadTemplate(screen.templateId);
                    this.loadZonePlaylists(id);
                    this.loadLicenses(id);
                },
                error: (err: unknown) => {
                    if (
                        err instanceof HttpErrorResponse &&
                        SINGLE_SCREEN_NOT_FOUND_STATUSES.includes(err.status)
                    ) {
                        this.showScreenNotFound();
                        return;
                    }
                    this.isLicensesLoading.set(false);
                    this.isTemplateLoading.set(false);
                    this.toastService.error('The screen could not be loaded.', 'Load failed');
                },
            });
    }

    /** Swaps the page for the Screen Not Found state and stops every section's loader. */
    private showScreenNotFound(): void {
        this.screenNotFound.set(true);
        this.isLoading.set(false);
        this.isLicensesLoading.set(false);
        this.isTemplateLoading.set(false);
    }

    /** Leaves the Screen Not Found state for the Screens list. */
    public onNotFoundGoBack(): void {
        this.router.navigate(['/screens']);
    }

    /**
     * Fills the Screen Information fields from a loaded screen.
     *
     * @param screen - The loaded screen.
     */
    private applyScreen(screen: ApiScreen): void {
        const info: SingleScreenInfo = {
            screenName: screen.screenName ?? '',
            description: screen.description ?? '',
            screenTypeId: screen.screenTypeId ?? '',
            ownerId: screen.ownerId ?? '',
            hostLocationId: screen.hostLocationId ?? '',
            notes: readScreenNotes(screen.metadata),
        };
        this.ownerName.set(screen.ownerName ?? '');
        this.hostName.set(screen.hostLocationName ?? '');
        this.info.set(info);
        this.savedInfo.set(info);
    }

    /** Loads the Screen Type options from the screen-types API. */
    private fetchScreenTypes(): void {
        this.screensService
            .getScreenTypes()
            .pipe(
                catchError(() => of([] as ApiScreenType[])),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (types) =>
                    this.allScreenTypeOptions.set(
                        types.map((type) => ({
                            label: capitalizeFirst(type.name),
                            value: type.screenTypeId,
                        })),
                    ),
            });
    }

    /**
     * Loads the screen's template, whose zones the preview and the zone list draw.
     *
     * @param templateId - The screen's template id.
     */
    private loadTemplate(templateId: string): void {
        this.templatesService
            .getAll({ page: 1, limit: CREATE_SCREEN_TEMPLATE_LIMIT })
            .pipe(
                withLoading(this.isTemplateLoading),
                catchError(() => of([] as ApiTemplate[])),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((templates) => {
                const template = templates.find((t) => t.templateId === templateId);
                this.template.set(template ? toScreenTemplateDefinition(template) : null);
            });
    }

    /**
     * Loads the playlist assigned to each zone, then each playlist's name and content.
     *
     * @param screenId - The screen id.
     */
    private loadZonePlaylists(screenId: string): void {
        this.isZonePlaylistsLoading.set(true);
        this.screensService
            .getScreenZonePlaylists(screenId)
            .pipe(
                catchError(() => of([])),
                finalize(() => this.isZonePlaylistsLoading.set(false)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((assignments) => {
                this.zonePlaylistIds.set(
                    Object.fromEntries(assignments.map((a) => [a.templateZoneId, a.playlistId])),
                );
                const playlistIds = [...new Set(assignments.map((a) => a.playlistId))];
                playlistIds.forEach((id) => this.contentsStore.load(id));
                this.loadPlaylistNames(playlistIds);
            });
    }

    /**
     * Loads the names of the zones' playlists in one list request, rather than fetching each
     * playlist with all of its content.
     *
     * @param playlistIds - The playlists to name.
     */
    private loadPlaylistNames(playlistIds: string[]): void {
        if (!playlistIds.length) return;

        this.playlistsService
            .getPlaylists({
                page: 1,
                limit: playlistIds.length,
                filters: { playlistId: { _in: playlistIds } },
            })
            .pipe(
                map((res) =>
                    Object.fromEntries(
                        (res.data ?? []).map((p: ApiPlaylist) => [p.playlistId, p.playlistName]),
                    ),
                ),
                catchError(() => of({} as Record<string, string>)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((names) => this.playlistNames.set(names));
    }

    /**
     * Loads the licenses the License List shows, then its first page: only the licenses linked to
     * the screen. Other licenses at the screen's host do not play it, so they are left out.
     *
     * @param screenId - The screen id.
     */
    private loadLicenses(screenId: string): void {
        this.isLicensesLoading.set(true);
        this.screensService
            .getScreenLicenseIds(screenId)
            .pipe(
                catchError(() => of([] as string[])),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((linked) => {
                this.licenseIds.set(linked);
                this.fetchLicensePage(1);
            });
    }

    /**
     * Loads one License List page; the first page replaces the rows, later pages append.
     *
     * @param page - The 1-indexed page.
     * @param keepTable - Shows the overlay loader instead of the skeleton, so the table and its header sort state survive the refetch.
     */
    private fetchLicensePage(page: number, keepTable = false): void {
        const ids = this.licenseIds();
        if (!ids.length) {
            this.licenseRows.set([]);
            this.licenseTotal.set(0);
            this.isLicensesLoading.set(false);
            return;
        }

        const sort = this.licenseSort();
        const sortBy = sort?.sortField
            ? SINGLE_SCREEN_LICENSE_SORT_FIELDS[sort.sortField]
            : undefined;
        const isFirstPage = page === 1;
        const size = SINGLE_SCREEN_LICENSE_PAGE_SIZE;

        // Unsorted, the list keeps its own order (host licenses first): each page asks for exactly
        // its slice of ids and the rows are put back in that order. A header sort hands the
        // ordering to the API across every id instead.
        const pageIds = sortBy ? ids : ids.slice((page - 1) * size, page * size);
        if (!pageIds.length) return;

        this.licensesService
            .getAll({
                page: sortBy ? page : 1,
                limit: sortBy ? size : pageIds.length,
                filters: { licenseId: { _in: pageIds } },
                ...(sortBy
                    ? { sortBy, sortOrder: sort?.sortOrder === 'desc' ? 'desc' : 'asc' }
                    : {}),
            })
            .pipe(
                withLoading(
                    isFirstPage && !keepTable ? this.isLicensesLoading : this.isLicensesLoadingMore,
                ),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (res) => {
                    const order = new Map(pageIds.map((id, index) => [id, index]));
                    const licenses = sortBy
                        ? (res.data ?? [])
                        : [...(res.data ?? [])].sort(
                              (a, b) =>
                                  (order.get(a.licenseId ?? '') ?? 0) -
                                  (order.get(b.licenseId ?? '') ?? 0),
                          );
                    const rows = licenses.map((license) =>
                        toSingleScreenLicenseRow(
                            license,
                            this.licensesService.mapToUI(license).licenseKeyStatus,
                        ),
                    );
                    this.licenseRows.update((current) =>
                        isFirstPage ? rows : [...current, ...rows],
                    );
                    this.licenseTotal.set(
                        sortBy ? (res.meta?.pagination?.totalCount ?? ids.length) : ids.length,
                    );
                    this.licensePage.set(page);
                    this.loadLicenseTelemetry(rows.map((row) => row.id));
                },
                error: () => {
                    if (isFirstPage) this.licenseRows.set([]);
                },
            });
    }

    /**
     * Reads each license's live telemetry and overlays its Internet Type and Internet Speed onto
     * the License List row. A license with no paired device has no reading and keeps its stored
     * values.
     *
     * @param licenseIds - The licenses of the page just loaded.
     */
    private loadLicenseTelemetry(licenseIds: string[]): void {
        from(licenseIds.filter((id) => !!id))
            .pipe(
                mergeMap(
                    (id) =>
                        this.licensesService.getTelemetry(id).pipe(
                            map((telemetry) => ({ id, telemetry })),
                            catchError(() => EMPTY),
                        ),
                    SINGLE_SCREEN_TELEMETRY_CONCURRENCY,
                ),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: ({ id, telemetry }) =>
                    this.licenseRows.update((rows) =>
                        rows.map((row) =>
                            row.id === id ? applyTelemetryToRow(row, telemetry) : row,
                        ),
                    ),
            });
    }

    /**
     * Lists the screen host's licenses and the dealer's unassigned ones, minus those already in
     * the License List and those already playing another screen.
     */
    private loadAssignableLicenses(): void {
        const screen = this.screen();
        if (!screen) return;

        const hostId = screen.hostLocationId;
        const ownerId = screen.ownerId;
        const atHost$: Observable<ApiLicense[]> = hostId
            ? this.hostsService
                  .getHostLicenses(hostId, { page: 1, limit: CREATE_SCREEN_LICENSE_LIMIT })
                  .pipe(map((res) => res.data ?? []))
            : of([]);
        const unassigned$: Observable<ApiLicense[]> = this.licensesService
            .getAll({
                page: 1,
                limit: CREATE_SCREEN_LICENSE_LIMIT,
                omitDefaultLimit: true,
                licenseStatus: ['unassigned'],
                ...(ownerId ? { filters: { ownerId: { _eq: ownerId } } } : {}),
            })
            .pipe(map((res) => res.data ?? []));

        this.assignableLicenses.set([]);
        forkJoin([atHost$, unassigned$])
            .pipe(
                withLoading(this.isAssignableLoading),
                catchError(() => of([[], []] as ApiLicense[][])),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(([atHost, unassigned]) => {
                const listed = new Set(this.licenseIds());
                const byId = new Map(
                    [...atHost, ...unassigned]
                        .filter(
                            ({ licenseId, screen }) =>
                                !!licenseId && !listed.has(licenseId) && !screen,
                        )
                        .map((license) => [license.licenseId, license]),
                );
                this.assignableLicenses.set(
                    [...byId.values()].map((license) => ({
                        id: license.licenseId ?? '',
                        label: license.alias || license.licenseKey || '—',
                    })),
                );
            });
    }

    /**
     * Moves the checked licenses to the screen's host, assigns them to the screen behind the
     * Blacklisting modal, then shows the outcome.
     *
     * @remarks The screen assign endpoint only links licenses to the screen; without the host
     * PATCH, a dealer's unassigned license stays hostless on the Licenses page.
     *
     * @param licenseIds - The checked license ids.
     */
    protected onAssignLicenses(licenseIds: string[]): void {
        const screen = this.screen();
        if (!screen || !licenseIds.length || this.isAssigning()) return;

        const { screenId, hostLocationId } = screen;
        this.showAssignModal.set(false);
        forkJoin(licenseIds.map((id) => this.licensesService.update(id, { hostLocationId })))
            .pipe(
                switchMap(() => this.screensService.assignLicenses(screenId, { licenseIds })),
                withMinimumDuration(SINGLE_SCREEN_ASSIGN_MIN_LOADING_MS),
                withLoading(this.isAssigning),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.licensesService.clearCache();
                    this.hostsService.clearCache();
                    this.assignResult.set('success');
                },
                error: (err: unknown) => {
                    const { errorMessage, conflictMessage } = this.assignResultCopy;
                    this.assignErrorMessage.set(
                        this.toLicenseErrorMessage(err, errorMessage, conflictMessage),
                    );
                    this.assignResult.set('error');
                },
            });
    }

    /** Lists every license in the License List, not only its loaded pages, in the Unassign picker */
    private loadUnassignableLicenses(): void {
        const ids = this.licenseIds();
        this.unassignableLicenses.set([]);
        if (!ids.length) return;

        fetchAllBatch(
            (params: BaseQueryParams) => this.licensesService.getAll(params),
            { filters: { licenseId: { _in: ids } } },
            { pageSize: SINGLE_SCREEN_HOST_LICENSE_PAGE_SIZE },
        )
            .pipe(
                withLoading(this.isUnassignableLoading),
                catchError(() => of([] as ApiLicense[])),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((licenses) => {
                const order = new Map(ids.map((id, index) => [id, index]));
                this.unassignableLicenses.set(
                    licenses
                        .filter(({ licenseId }) => !!licenseId)
                        .sort(
                            (a, b) =>
                                (order.get(a.licenseId ?? '') ?? 0) -
                                (order.get(b.licenseId ?? '') ?? 0),
                        )
                        .map((license) => ({
                            id: license.licenseId ?? '',
                            label: license.alias || license.licenseKey || '—',
                        })),
                );
            });
    }

    /**
     * Unassigns the confirmed licenses from the screen, clears their host, then shows the outcome.
     *
     * @remarks The screen unassign endpoint only unlinks licenses from the screen; without the
     * host PATCH, a license stays at the host and reappears in the License List on reload.
     */
    protected onConfirmUnassign(): void {
        const screen = this.screen();
        const licenseIds = this.pendingUnassignIds();
        if (!screen || !licenseIds.length || this.isUnassigning()) return;

        this.pendingUnassignIds.set([]);
        this.screensService
            .unassignLicenses(screen.screenId, { licenseIds })
            .pipe(
                switchMap(() =>
                    forkJoin(
                        licenseIds.map((id) =>
                            this.licensesService.update(id, { hostLocationId: null }),
                        ),
                    ),
                ),
                withMinimumDuration(SINGLE_SCREEN_ASSIGN_MIN_LOADING_MS),
                withLoading(this.isUnassigning),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.licensesService.clearCache();
                    this.hostsService.clearCache();
                    this.unassignResult.set('success');
                },
                error: (err: unknown) => {
                    this.unassignErrorMessage.set(
                        this.toLicenseErrorMessage(err, this.unassignResultCopy.errorMessage),
                    );
                    this.unassignResult.set('error');
                },
            });
    }
}
