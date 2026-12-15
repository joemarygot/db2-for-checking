/** Angular Imports */
import {
    afterNextRender,
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    Injector,
    input,
    model,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';

/** Third Party Imports */
import {
    AutocompleteChangeEvent,
    AutocompleteConfig,
    DatePicker,
    Playlist,
    ScreenTemplate,
    ScreenTemplateDefinition,
    Skeleton,
    Toast,
    ToggleButton,
    ZoneData,
} from '@ntv360/component-pantry';
import {
    catchError,
    combineLatest,
    filter,
    finalize,
    forkJoin,
    map,
    Observable,
    of,
    switchMap,
    tap,
    timer,
} from 'rxjs';

/** Core Imports */
import { ApiLicense, HostsService, LicensesService } from '@core';

/** Shared Imports */
import { BaseQueryParams, ConfirmationModalComponent } from '@shared';
import {
    AsyncAutocompleteComponent,
    AsyncAutocompleteFetcher,
    ButtonComponent,
    ToastService,
} from '@shared/components';
import { SVG_ICONS } from '@shared/constants';
import { formatDateOnly } from '@shared/utils';

/** Local Imports */
import {
    CREATE_SCREEN_GENERATE_MIN_LOADING_MS,
    CREATE_SCREEN_HOST_CONFIG,
    CREATE_SCREEN_HOST_PAGE_SIZE,
    CREATE_SCREEN_LICENSE_LIMIT,
    CREATE_SCREEN_PUBLISH_DEFAULT_SUBTITLE,
    CREATE_SCREEN_PUBLISH_PREVIEW_LIMIT,
    createEmptyPublishDraft,
} from '@features/screens/constants/create-screen.constants';
import {
    CreateScreenLicenseRow,
    CreateScreenPreviewContent,
    CreateScreenPublishDraft,
    CreateScreenZoneAssignment,
} from '@features/screens/interfaces';
import { ContentPreviewComponent } from '../../components/content-preview/content-preview.component';
import { GenerateLicenseModalComponent } from '../../components/generate-license-modal/generate-license-modal.component';
import { CreateScreenContentsStore } from '../../create-screen-contents.store';

/** Wait, in milliseconds, for the calendar to render before it is opened. */
const CALENDAR_OPEN_DELAY_MS: number = 100;

/** Space between the clicked button and its calendar, in pixels. */
const CALENDAR_GAP_PX: number = 6;

/**
 * Escapes text for HTML, for the confirmation body which is rendered through `innerHTML`.
 *
 * @param value - Text typed by a user, such as a screen or host name.
 * @returns The text with `& < > "` escaped.
 */
function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/**
 * Create Screen step 3 — Publish to Licenses.
 *
 * @remarks
 * Pick the host the screen is installed at, then the licenses that will play it, with an
 * installation date each. The screen and its playlists are shown on the right, read-only. A
 * license that already plays a screen is listed but can't be picked, and a license with no host is
 * assigned to the chosen host when the screen is published. Publishing itself belongs to the
 * Create Screen page.
 */
@Component({
    selector: 'app-create-screen-publish',
    standalone: true,
    imports: [
        AsyncAutocompleteComponent,
        ButtonComponent,
        ConfirmationModalComponent,
        ContentPreviewComponent,
        DatePicker,
        FormsModule,
        GenerateLicenseModalComponent,
        ScreenTemplate,
        Skeleton,
        Toast,
        ToggleButton,
    ],
    templateUrl: './publish.component.html',
    styleUrl: './publish.component.scss',
})
export class PublishStepComponent {
    /** SVG icon lookup for the sprite. */
    protected readonly icons: typeof SVG_ICONS = SVG_ICONS;

    /** Path to the shared SVG sprite. */
    protected readonly spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Most items the content preview shows. */
    protected readonly previewLimit: number = CREATE_SCREEN_PUBLISH_PREVIEW_LIMIT;

    /** Sub header under the screen name when the screen has no description. */
    public readonly defaultSubtitle: string = CREATE_SCREEN_PUBLISH_DEFAULT_SUBTITLE;

    /** Hosts API, the source of the host search and of a host's licenses. */
    private hostsService = inject(HostsService);

    /** Licenses API, the source of the licenses not assigned to any host. */
    private licensesService = inject(LicensesService);

    /** Playlist content, loaded by the Assign Playlist step. */
    private contentsStore = inject(CreateScreenContentsStore);

    /** Toasts, for actions that aren't available yet. */
    private toastService = inject(ToastService);

    /** Injector the after-render calendar opening runs in. */
    private injector = inject(Injector);

    /** Destroy ref for subscription teardown. */
    private destroyRef = inject(DestroyRef);

    /** Name entered in Setup, the screen's heading. */
    public screenName = input<string>('');

    /** Description entered in Setup, under the heading. */
    public description = input<string>('');

    /** Dealer the screen belongs to; empty for a demo screen. */
    public dealerId = input<string>('');

    /** Whether the screen is a demo, which isn't tied to a host or licenses. */
    public isDemo = input<boolean>(false);

    /** Template picked in step 1. */
    public template = input<ScreenTemplateDefinition | null>(null);

    /** Playlist assigned to each zone, keyed by zone id. */
    public assignments = input<Record<string, CreateScreenZoneAssignment>>({});

    /** Host, licenses and dates picked here. Owned by the Create Screen page. */
    public selection = model<CreateScreenPublishDraft>(createEmptyPublishDraft());

    /** Licenses assigned to the chosen host. */
    public hostLicenses = signal<CreateScreenLicenseRow[]>([]);

    /** Licenses that belong to no host yet. */
    public unassignedLicenses = signal<CreateScreenLicenseRow[]>([]);

    /** Whether the host's licenses are loading. */
    public isLoadingLicenses = signal<boolean>(false);

    /** Zone shown in the preview, or `null` for every zone. */
    public selectedZone = signal<string | null>(null);

    /** Unassigned license waiting on the Assign License to Host confirmation. */
    public pendingHostAssign = signal<CreateScreenLicenseRow | null>(null);

    /** Body of that confirmation, naming the screen and the host (escaped, as it is rendered as HTML). */
    public hostAssignMessage = computed<string>(() => {
        const screen = escapeHtml(this.screenName() || 'Untitled Screen');
        const host = escapeHtml(this.selection().hostName);
        return (
            `Assigning this license to the screen <strong>“${screen}”</strong> will also assign it ` +
            `to the host selected <strong>“${host}”</strong>. Are you sure you want to continue?`
        );
    });

    /** Whether the Generate License modal is open. */
    public showGenerateModal = signal<boolean>(false);

    /** Whether the licenses-generated toast is showing. */
    public showGenerateToast = signal<boolean>(false);

    /** Whether licenses are being generated. */
    public isGenerating = signal<boolean>(false);

    /** What the calendar sets: one license, or every picked one; `null` while it is closed. */
    public dateTarget = signal<CreateScreenLicenseRow | 'bulk' | null>(null);

    /** The calendar mounted for the current opening, once it has rendered. */
    private installDatePicker = viewChild(DatePicker);

    /** The calendar button that was clicked, which the calendar opens under. */
    private dateTrigger: HTMLElement | null = null;

    /** Whether the calendar has been seen open, so a close can be told from "not open yet". */
    private dateWasOpen: boolean = false;

    /** Changes at each opening, so a fresh calendar is mounted that always starts open. */
    public dateKey = signal<number>(0);

    /** Today, the calendar's starting point when a license has no date yet. */
    public readonly today: Date = this.startOfToday();

    /** Date the calendar opens on: the license's own date, else today. */
    public datePickerCurrent = computed<Date>(() => {
        const target = this.dateTarget();
        return (target && target !== 'bulk' ? this.dateOf(target) : null) ?? this.today;
    });

    /** Bumped by Reload Hosts so the licenses and the host list load again. */
    public reloadTick = signal<number>(0);

    /** Host search config. */
    protected readonly hostConfig: Partial<AutocompleteConfig> = CREATE_SCREEN_HOST_CONFIG;

    /** Host search page size. */
    protected readonly hostPageSize: number = CREATE_SCREEN_HOST_PAGE_SIZE;

    /** Id of the chosen host. */
    public hostId = computed<string>(() => this.selection().hostId);

    /**
     * Licenses listed under "assigned to this host": the host's own, then any license from the
     * unassigned list that was switched on, since publishing assigns it to the host.
     */
    public assignedRows = computed<CreateScreenLicenseRow[]>(() => {
        const moved = new Set(this.selection().licenseIdsToAssignToHost);
        return [
            ...this.hostLicenses(),
            ...this.unassignedLicenses().filter((row) => moved.has(row.licenseId)),
        ];
    });

    /** Licenses still listed as unassigned: the ones not switched on. */
    public unassignedRows = computed<CreateScreenLicenseRow[]>(() => {
        const moved = new Set(this.selection().licenseIdsToAssignToHost);
        return this.unassignedLicenses().filter((row) => !moved.has(row.licenseId));
    });

    /** Number of licenses that will play the screen. */
    public selectedCount = computed<number>(() => this.selection().selectedLicenseIds.length);

    /** Zones for the preview, each carrying its assigned playlist. */
    public canvasZones = computed<ZoneData[]>(() =>
        (this.template()?.zones ?? []).map((zone) => ({
            ...zone,
            playlistId: this.assignments()[this.zoneKey(zone)]?.playlistId ?? '',
        })),
    );

    /**
     * Assigned playlists with their loaded content, for the preview to play in each zone. Blocks
     * are split into their entries, since a Block row has no picture of its own.
     */
    public availablePlaylists = computed<Playlist[]>(() =>
        Object.values(this.assignments()).map(({ playlistId, playlistName }) => ({
            id: playlistId,
            name: playlistName,
            contents: this.contentsStore.templateContents(playlistId),
        })),
    );

    /** Zone the content preview is narrowed to, or `null` while it shows every zone. */
    public previewZone = computed<ZoneData | null>(
        () =>
            (this.template()?.zones ?? []).find(
                (zone) => this.zoneKey(zone) === this.selectedZone(),
            ) ?? null,
    );

    /** What the preview header says it is showing. */
    public previewLabel = computed<string>(() => this.previewZone()?.name ?? 'All Contents');

    /** Playlist of the selected zone, named in the preview header. */
    public previewPlaylist = computed<{ id: string; name: string } | null>(() => {
        const zone = this.previewZone();
        const assignment = zone ? this.assignments()[this.zoneKey(zone)] : null;
        return assignment ? { id: assignment.playlistId, name: assignment.playlistName } : null;
    });

    /** Content the preview shows: the selected zone's playlist, else every zone's. */
    public previewContents = computed<CreateScreenPreviewContent[]>(() => {
        const zone = this.previewZone();
        const zones = zone ? [zone] : (this.template()?.zones ?? []);
        const playlistIds = new Set(
            zones.map((z) => this.assignments()[this.zoneKey(z)]?.playlistId).filter(Boolean),
        );
        return [...playlistIds].flatMap((id) => this.contentsStore.contents()[id as string] ?? []);
    });

    /** Whether any zone has a playlist. */
    public hasAssignments = computed<boolean>(() => Object.keys(this.assignments()).length > 0);

    public constructor() {
        // The picker has no close event, but it exposes whether it is open: when the calendar goes
        // from open to closed (a date picked, a click away, Escape), the active state ends.
        effect(() => {
            const picker = this.installDatePicker();
            if (!picker) return;
            const open = !!picker.isOpen();
            untracked(() => {
                const wasOpen = this.dateWasOpen;
                this.dateWasOpen = open;
                if (wasOpen && !open) this.dateTarget.set(null);
            });
        });

        // The chosen host's licenses and the unassigned ones: loaded when the host or dealer
        // changes or Reload Hosts is pressed. A newer request cancels an older one.
        combineLatest([
            toObservable(this.hostId),
            toObservable(this.dealerId),
            toObservable(this.reloadTick),
        ])
            .pipe(
                tap(([hostId]) => {
                    if (!hostId) {
                        this.hostLicenses.set([]);
                        this.unassignedLicenses.set([]);
                    }
                }),
                filter(([hostId]) => !!hostId),
                tap(() => this.isLoadingLicenses.set(true)),
                switchMap(([hostId, dealerId]) => this.requestLicenses(hostId, dealerId)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(({ assigned, unassigned }) => {
                this.hostLicenses.set(assigned);
                this.unassignedLicenses.set(unassigned);
                this.isLoadingLicenses.set(false);
            });
    }

    /**
     * Fetches a page of hosts for the search. A dealer's screen only sees that dealer's hosts.
     *
     * @param request - Page, page size and search term from the autocomplete.
     * @returns The page's options, valued by host id and labelled with the host name.
     */
    public readonly fetchHosts: AsyncAutocompleteFetcher = ({ page, limit, search }) => {
        const params: BaseQueryParams = { page, limit };
        if (search) params.search = search;
        const dealerId = this.dealerId();
        const request = dealerId
            ? this.hostsService.getHostsByDealerId(dealerId, params)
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
     * Gives the host search the label of a host restored after a refresh.
     *
     * @param value - The host id.
     * @returns The host's option, or `null` when no name is known.
     */
    public readonly resolveHost = (
        value: string,
    ): Observable<{ label: string; value: string } | null> =>
        of(this.selection().hostName ? { label: this.selection().hostName, value } : null);

    /**
     * Stable key of a zone: its id, falling back to its name, matching the preview's own key.
     *
     * @param zone - The zone.
     * @returns The zone key.
     */
    public zoneKey(zone: ZoneData): string {
        return zone.id ?? zone.name;
    }

    /**
     * Takes a host from the search. A different host starts the license choice over, since the
     * licenses belong to the host.
     *
     * @param event - The autocomplete's change event.
     */
    public onHostSelected(event: AutocompleteChangeEvent): void {
        const option = Array.isArray(event.option) ? event.option[0] : event.option;
        const hostId = typeof event.value === 'string' ? event.value : '';
        if (hostId === this.selection().hostId) return;

        this.dateTarget.set(null);
        this.selection.set({
            ...createEmptyPublishDraft(),
            hostId,
            hostName: hostId ? (option?.label ?? '') : '',
        });
    }

    /**
     * Whether a license is picked for the screen.
     *
     * @param row - The license row.
     * @returns `true` when it will play the screen.
     */
    public isSelected(row: CreateScreenLicenseRow): boolean {
        return row.hasScreen || this.selection().selectedLicenseIds.includes(row.licenseId);
    }

    /**
     * Midnight today, the earliest installation date allowed.
     *
     * @returns Today's date at 00:00.
     */
    private startOfToday(): Date {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }

    /**
     * Picks or drops a license. Picking one that belongs to no host waits on a confirmation, since
     * publishing will also assign it to the chosen host; the toggle only moves once that's accepted.
     *
     * @param row - The license row.
     * @param checked - The toggle's requested state.
     */
    public onToggle(row: CreateScreenLicenseRow, checked: boolean): void {
        if (checked && !row.atHost) {
            this.pendingHostAssign.set(row);
            return;
        }
        this.applyToggle(row, checked);
    }

    /** Accepts the Assign License to Host confirmation: the license is picked. */
    public onConfirmHostAssign(): void {
        const row = this.pendingHostAssign();
        this.pendingHostAssign.set(null);
        if (row) this.applyToggle(row, true);
    }

    /** Dismisses the Assign License to Host confirmation, leaving the license off. */
    public onCancelHostAssign(): void {
        this.pendingHostAssign.set(null);
    }

    /**
     * Records a license as picked or dropped.
     *
     * @param row - The license row.
     * @param checked - Whether it plays the screen.
     */
    private applyToggle(row: CreateScreenLicenseRow, checked: boolean): void {
        const without = (ids: string[]): string[] => ids.filter((id) => id !== row.licenseId);
        this.selection.update((current) => ({
            ...current,
            selectedLicenseIds: checked
                ? [...without(current.selectedLicenseIds), row.licenseId]
                : without(current.selectedLicenseIds),
            licenseIdsToAssignToHost:
                checked && !row.atHost
                    ? [...without(current.licenseIdsToAssignToHost), row.licenseId]
                    : without(current.licenseIdsToAssignToHost),
        }));
    }

    /**
     * Installation date of a license, as the date picker wants it.
     *
     * @param row - The license row.
     * @returns The date, or `null` when none is set.
     */
    private dateOf(row: CreateScreenLicenseRow): Date | null {
        const value = this.selection().installDates[row.licenseId];
        if (!value) return null;
        const [year, month, day] = value.split('-').map(Number);
        return new Date(year, month - 1, day);
    }

    /** Text next to a license's calendar button while it has no date. */
    public readonly emptyDateLabel: string = 'set installation date';

    /**
     * Readable installation date of each license that has one, keyed by license id. Formatted once
     * per change instead of once per row on every render.
     */
    public dateLabels = computed<Record<string, string>>(() =>
        Object.fromEntries(
            Object.entries(this.selection().installDates).map(([licenseId, value]) => {
                const [year, month, day] = value.split('-').map(Number);
                const label = new Date(year, month - 1, day).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                });
                return [licenseId, label];
            }),
        ),
    );

    /**
     * Generates licenses for the screen's dealer, then lists them as unassigned licenses. As in the
     * host installation flow, the Generate button spins for at least two seconds before the modal
     * closes and the success toast shows.
     *
     * @param count - How many licenses to generate.
     */
    public onGenerateLicenses(count: number): void {
        const dealerId = this.dealerId();
        if (!dealerId) return;

        this.isGenerating.set(true);
        forkJoin([
            this.licensesService.generateLicenses({ licenseCount: count, ownerId: dealerId }),
            timer(CREATE_SCREEN_GENERATE_MIN_LOADING_MS),
        ])
            .pipe(
                finalize(() => this.isGenerating.set(false)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.showGenerateModal.set(false);
                    this.showGenerateToast.set(true);
                    this.reloadTick.update((tick) => tick + 1);
                },
                error: () =>
                    this.toastService.error(
                        'The licenses could not be generated. Try again.',
                        'Generate failed',
                    ),
            });
    }

    /**
     * Selects the template's background zone, the lowest zone covering the whole canvas under other
     * zones, so the preview shows what plays there. Says so when the template has none.
     */
    public onSelectBackground(): void {
        const zones = this.template()?.zones ?? [];
        const background = zones
            .filter(
                (zone) =>
                    zone.xPos <= 0 &&
                    zone.yPos <= 0 &&
                    zone.width >= zone.containerWidth &&
                    zone.height >= zone.containerHeight,
            )
            .sort((a, b) => a.zIndex - b.zIndex)[0];

        if (!background || zones.length < 2) {
            this.toastService.info('This template has no background zone.', 'No background');
            return;
        }
        this.selectedZone.set(this.zoneKey(background));
    }

    /**
     * Whether the calendar is open for a license, which gives its calendar button the active look.
     *
     * @param row - The license row.
     * @returns `true` while the calendar sets this license's date.
     */
    public isDateOpen(row: CreateScreenLicenseRow): boolean {
        const target = this.dateTarget();
        return target !== null && target !== 'bulk' && target.licenseId === row.licenseId;
    }

    /**
     * Opens the calendar under the clicked button. The pantry picker has no public open method, but
     * the popover inside it shows itself next to any element it is given, and attaches to the page
     * body, so no scrolling list clips it. The picker is mounted fresh for each opening and opened
     * once it has rendered.
     *
     * @param target - The license to date, or `'bulk'` to date every picked license.
     * @param event - The click on the calendar button.
     */
    public openDatePicker(target: CreateScreenLicenseRow | 'bulk', event: Event): void {
        const trigger = event.currentTarget as HTMLElement;

        // The button that opened the calendar is not "outside" it to the popover, so clicking it
        // again would not close it: do that here, by dropping the calendar.
        if (this.dateTarget() !== null && this.dateTrigger === trigger) {
            this.dateTarget.set(null);
            this.dateTrigger = null;
            return;
        }

        this.dateTrigger = trigger;
        this.dateWasOpen = false;
        this.dateTarget.set(target);
        this.dateKey.update((key) => key + 1);

        afterNextRender(
            () =>
                timer(CALENDAR_OPEN_DELAY_MS)
                    .pipe(takeUntilDestroyed(this.destroyRef))
                    .subscribe(() => this.showCalendar()),
            { injector: this.injector },
        );
    }

    /**
     * Opens the mounted calendar and puts it right under the clicked button, its right edge in line
     * with the button's.
     *
     * @remarks
     * The popover fixes its own position from the trigger, but not where this design wants it, so
     * its positioning step is replaced for this instance. Anchoring by the right edge needs no
     * measure of the calendar's width, and the popover runs the step again on scroll and resize,
     * so the calendar stays glued to the button.
     */
    private showCalendar(): void {
        const trigger = this.dateTrigger;
        const popover = this.installDatePicker()?.['_popoverRef']();
        if (!trigger || !popover) return;

        popover.calculatePosition = (): void => {
            const rect = trigger.getBoundingClientRect();
            popover.positionStyles.set({
                position: 'fixed',
                top: `${rect.bottom + CALENDAR_GAP_PX}px`,
                right: `${document.documentElement.clientWidth - rect.right}px`,
                zIndex: popover.mergedZIndex().toString(),
            });
        };
        popover.show(trigger);
    }

    /**
     * Saves the date picked in the calendar on the license, or on every picked license.
     *
     * @param date - The date saved.
     */
    public onDateSaved(date: Date): void {
        const target = this.dateTarget();
        this.dateTarget.set(null);
        if (!target) return;

        if (target === 'bulk') this.onBulkDateSelected(date);
        else this.onDateSelected(target, date);
    }

    /**
     * Sets a license's installation date.
     *
     * @param row - The license row.
     * @param date - The date picked.
     */
    public onDateSelected(row: CreateScreenLicenseRow, date: Date): void {
        this.selection.update((current) => ({
            ...current,
            installDates: { ...current.installDates, [row.licenseId]: formatDateOnly(date) },
        }));
    }

    /**
     * Sets one installation date on every picked license.
     *
     * @param date - The date picked.
     */
    public onBulkDateSelected(date: Date): void {
        const value = formatDateOnly(date);
        this.selection.update((current) => ({
            ...current,
            installDates: {
                ...current.installDates,
                ...Object.fromEntries(current.selectedLicenseIds.map((id) => [id, value])),
            },
        }));
    }

    /** Refetches the host's licenses and the host search list. */
    public reloadHosts(): void {
        this.licensesService.clearCache();
        this.reloadTick.update((tick) => tick + 1);
    }

    /**
     * Loads the licenses at a host and the licenses that belong to no host yet.
     *
     * @param hostId - The chosen host.
     * @param dealerId - The dealer, which limits the unassigned licenses; empty for any.
     * @returns The two lists, as rows.
     */
    private requestLicenses(
        hostId: string,
        dealerId: string,
    ): Observable<{ assigned: CreateScreenLicenseRow[]; unassigned: CreateScreenLicenseRow[] }> {
        const assigned$ = this.hostsService
            .getHostLicenses(hostId, { page: 1, limit: CREATE_SCREEN_LICENSE_LIMIT })
            .pipe(map((res) => (res.data ?? []).map((license) => this.toRow(license, true))));
        const unassigned$ = this.licensesService
            .getAll({
                page: 1,
                limit: CREATE_SCREEN_LICENSE_LIMIT,
                omitDefaultLimit: true,
                licenseStatus: ['unassigned'],
                ...(dealerId ? { filters: { ownerId: { _eq: dealerId } } } : {}),
            })
            .pipe(map((res) => (res.data ?? []).map((license) => this.toRow(license, false))));

        return forkJoin([assigned$, unassigned$]).pipe(
            map(([assigned, unassigned]) => ({ assigned, unassigned })),
            catchError(() => of({ assigned: [], unassigned: [] })),
        );
    }

    /**
     * Maps an API license to a row.
     *
     * @param license - The license.
     * @param atHost - Whether it was listed as one of the chosen host's licenses.
     * @returns The row, with the license key (or alias) as its label.
     */
    private toRow(license: ApiLicense, atHost: boolean): CreateScreenLicenseRow {
        return {
            licenseId: license.licenseId ?? '',
            licenseKey: license.licenseKey ?? license.alias ?? '',
            hasScreen: !!license.screen,
            atHost,
        };
    }
}
