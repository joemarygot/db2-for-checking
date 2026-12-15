/** Angular imports */
import { HttpErrorResponse } from '@angular/common/http';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    OnDestroy,
    OnInit,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, EMPTY, forkJoin, map, Observable, of, switchMap } from 'rxjs';

/** Core imports */
import {
    ApiDeviceTelemetry,
    AuthService,
    BusinessHourDay,
    DealerService,
    LicensesService,
    LicenseTag,
    PlayerEventsSocketService,
    SocketService,
    TimezoneService,
} from '@core';
import { MainLayoutStore } from '@layouts/main-layout/main-layout.store';

/** Component imports */
import {
    Button,
    DropdownOption,
    ErrorStateConfig,
    ErrorStates,
    Popover,
    PopoverConfig,
    Skeleton,
    Tabs,
} from '@ntv360/component-pantry';
import { ConfirmationModalComponent } from '@shared/components';
import {
    DetailsConceptComponent,
    InstallationComponent,
    LicenseContentComponent,
    SettingsComponent,
    TerminalComponent,
} from './tabs';

/** Local imports */
import {
    DemoScreenSetupModalComponent,
    PairDeviceComponent,
    UnpairedLicenseEmptyStateComponent,
} from '@features/licenses/ui';
import { CopyIconDirective, TableToolbarButton } from '@shared';
import {
    formatBusinessHoursWeek,
    formatDateTimeWithSeconds,
    formatTimezoneLabel,
    formatTodayBusinessHours,
    Logger,
    parseBusinessHours,
    withLoading,
} from '@shared/utils';
import {
    SINGLE_LICENSE_TABLE_COLUMNS,
    SINGLE_LICENSE_TABLE_DATA,
} from '../../../dealers/constants/dummyData.constants';
import {
    CHECK_STATUS_RESULT_MESSAGES,
    DEVICE_CONTROL_EVENT_MAP,
    LICENSE_ACTION_ITEMS,
    LICENSE_ACTION_MODAL_MESSAGES,
    LICENSE_ACTION_MODAL_TITLES,
    LICENSE_ACTION_SUCCESS_MESSAGES,
    LICENSE_ACTION_SUCCESS_TITLES,
    SINGLE_LICENSE_DEALER_HIDDEN_TABS,
    SINGLE_LICENSE_UNPAIRED_TABS,
    SINGLE_LICENSE_INFO_SKELETON,
    SINGLE_LICENSE_TAB_QUERY_VALUES,
    SINGLE_LICENSE_VIEW_TABS,
    SPEEDTEST_RESULT_MESSAGES,
} from '../../constants';
import { LicenseAction } from '../../interfaces';

/**
 * Flattens the license's tags onto the labels the heading chips render.
 *
 * @remarks The endpoint sends either bare label strings or full tag objects, so a chip binding the
 * entry directly renders `[object Object]` for the latter. Tags with a blank label are dropped
 * rather than rendered as an empty chip.
 *
 * @param tags - The license's `tags` array, in either shape.
 * @returns The tag labels, in order.
 */
function toTagLabels(tags: (LicenseTag | string)[] | undefined): string[] {
    if (!Array.isArray(tags)) return [];

    return tags
        .map((tag) => (typeof tag === 'string' ? tag : (tag?.tagLabel ?? '')).trim())
        .filter((label) => label.length > 0);
}

@Component({
    selector: 'app-single-license',
    standalone: true,
    imports: [
        Tabs,
        Button,
        Popover,
        ErrorStates,
        ConfirmationModalComponent,
        CopyIconDirective,
        Skeleton,
        DetailsConceptComponent,
        LicenseContentComponent,
        TerminalComponent,
        SettingsComponent,
        InstallationComponent,
        UnpairedLicenseEmptyStateComponent,
        PairDeviceComponent,
        DemoScreenSetupModalComponent,
    ],
    templateUrl: './single-license.component.html',
    styleUrl: './single-license.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SingleLicenseComponent implements OnInit, OnDestroy {
    /** Manages licenses data and API calls */
    private readonly licensesService = inject(LicensesService);
    private readonly authService = inject(AuthService);

    /** Manages dealers data and API calls */
    private readonly dealerService = inject(DealerService);

    /** Manages socket integration */
    private readonly socketService = inject(SocketService);

    /** Live device-control events (reboot, Check Status' gatherTelemetry, etc) */
    private readonly playerEventsSocketService = inject(PlayerEventsSocketService);

    /** Manages timezones data and API calls */
    private readonly timezoneService = inject(TimezoneService);

    /** Access license id from the url params */
    private readonly route = inject(ActivatedRoute);

    /** Router, used to write the active tab into the `tab` query param */
    private readonly router = inject(Router);

    /** Holds the current tab the user is viewing, to preserve when doing refresh and to support back navigation */
    private tabQueryParam = toSignal(
        this.route.queryParamMap.pipe(map((params) => params.get('tab') ?? '')),
        { initialValue: '' },
    );

    /** Manages auto-unscription on component destory */
    private readonly destroyRef = inject(DestroyRef);

    /** The alias field's text input, present only while the alias is being edited. */
    private aliasInput = viewChild<ElementRef<HTMLInputElement>>('aliasInput');

    /** Path to the SVG sprite file.*/
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** Items displayed in the actions popover. */
    protected actionItems = LICENSE_ACTION_ITEMS;

    /** Indexes, into the full tab list, of the tabs the signed-in user can see. */
    private readonly visibleTabIndexes = computed<number[]>(() =>
        SINGLE_LICENSE_VIEW_TABS.map((_, index) => index).filter(
            (index) =>
                !this.authService.isDealerScoped() ||
                !SINGLE_LICENSE_DEALER_HIDDEN_TABS.includes(index),
        ),
    );

    /** Whether the license has no linked device yet, so only the Details tab can be opened. */
    protected readonly isUnpaired = computed<boolean>(
        () => !this.isLicenseLoading() && !this.hasSerialKey(),
    );

    /** Tabs configuration for the single license page; dealers do not get Activity Logs or Installation, and every tab but Details and Installation is disabled until a device is linked. */
    protected tabs = computed(() =>
        this.visibleTabIndexes().map((index) => ({
            ...SINGLE_LICENSE_VIEW_TABS[index],
            disabled: this.isUnpaired() && !SINGLE_LICENSE_UNPAIRED_TABS.includes(index),
        })),
    );

    /** Position of the active tab within the visible tabs. */
    protected visibleActiveTab = computed<number>(() =>
        Math.max(0, this.visibleTabIndexes().indexOf(this.activeTab())),
    );

    /** License UUID from the route */
    public licenseId = signal<string>('');

    /** Action awaiting confirmation, or `null` when the confirmation modal is closed. */
    public pendingAction = signal<LicenseAction | null>(null);

    /** Current active tab index */
    public activeTab = signal<number>(0);

    /** Determines whether this license is linked/connected to a device */
    protected hasSerialKey = signal<boolean>(false);

    /** Whether the license record is still being fetched. Prevent the pair-device UI from rendering while the license is loading */
    protected isLicenseLoading = signal<boolean>(true);

    /**
     * Dummy backing list for the header skeleton, sized to match {@link licenseData}'s
     * `secondary` grid (3 columns x 2 rows — see the `.license-info` grid in the stylesheet), so
     * the loading state fills the same shape the real Dealer/Business Hours/RPi Time/Hostname/
     * Timezone/License Key rows do instead of a placeholder count picked at random.
     */
    protected readonly licenseInfoSkeletonRows = [1, 2, 3, 4, 5, 6];

    /** Placeholder widths rendered in the license-info grid while the license loads. */
    protected readonly infoSkeletonRows = SINGLE_LICENSE_INFO_SKELETON;

    /**
     * Set when {@link getLicenseById} fails — covers a hard 404 and a soft-deleted license alike,
     * since the API answers both the same way. Gates the whole page over to `<ntv-error-states>`
     * so a stale direct-URL tab reads as "this license is gone" instead of rendering the normal
     * shell with empty data (which read as an unpaired license, not a deleted one).
     */
    protected licenseNotFound = signal<boolean>(false);

    /**
     * Config for the not-found `<ntv-error-states>`.
     *
     * @remarks Must go through `[config]`, not the component's `errorTitle`/`errorMessage`
     * inputs — those are documented but never read by the library's `mergedConfig`, so they
     * silently fall back to the generic "Page Not Found" copy.
     */
    protected readonly notFoundErrorConfig: ErrorStateConfig = {
        type: '404',
        title: 'License Not Found',
        message: 'This license is no longer available. It may have been deleted.',
    };

    /**
     * Raw license alias, kept separate from {@link licenseData}'s display copy because that one
     * falls back to the `'—'` placeholder, which reads badly in "Paired with …".
     */
    protected licenseAlias = signal<string>('');

    /** Controls the visibility of the pair-device modal. */
    protected showPairDeviceModal = signal<boolean>(false);

    /** Whether the Demo Screen Setup modal is open. */
    protected showDemoScreenSetup = signal<boolean>(false);

    /** Whether a device was linked in the pair-device modal that is open now. */
    private justPaired: boolean = false;

    /** Holds the dealer client information id */
    protected dealerClientInfoId = signal<string>('');

    /** Holds the license and license-related data.
     * Grouped into primary and secondary solely for UI design purposes.
     */
    public licenseData = signal<{
        primary: { alias: string; tags: string[] };
        secondary: {
            id?: string;
            label: string;
            value: string;
            clickable?: boolean;
            copy?: boolean;
            info?: boolean;
            restart?: boolean;
        }[];
    }>({ primary: { alias: '', tags: [] }, secondary: [] });

    /** Whether the alias heading is currently swapped for its edit field. */
    public isEditingAlias = signal(false);

    /** Working copy of the alias while editing, discarded on cancel. */
    public aliasDraft = signal<string>('');

    /** Whether an alias save is in flight. */
    public isSavingAlias = signal(false);

    /**
     * Alias heading action icons: pencil while viewing, check/close while editing.
     * Excludes the static "tag" icon next to it — that one isn't interactive.
     */
    public aliasActionIcons = computed<{ iconKey: string; action: () => void; testId: string }[]>(
        () =>
            this.isEditingAlias()
                ? [
                      {
                          iconKey: 'check',
                          action: () => this.saveAlias(),
                          testId: 'single-license-alias-save',
                      },
                      {
                          iconKey: 'close',
                          action: () => this.cancelAliasEdit(),
                          testId: 'single-license-alias-cancel',
                      },
                  ]
                : [
                      {
                          iconKey: 'pencil-box-bold',
                          action: () => this.startAliasEdit(),
                          testId: 'single-license-alias-edit',
                      },
                  ],
    );

    /**
     * @description The host's weekly business hours as they arrived on the license payload, or an
     * empty week when the license carries none.
     */
    public businessHours = signal<BusinessHourDay[]>([]);

    /** Controls the visibility of the success edit alias modal */
    protected showUpdateSuccessModal = signal<boolean>(false);

    /**
     * @description Every day of the week paired with its rendered hours, shown in the tooltip the
     * "Business Hours" info icon opens.
     */
    public businessHoursWeek = computed(() => formatBusinessHoursWeek(this.businessHours()));

    /** Stable popover config for the business-hours tooltip (teleports to body — no overflow). */
    protected readonly businessHoursPopoverConfig: PopoverConfig = {
        placement: 'bottom',
        arrow: false,
        offset: 12,
        trigger: 'manual',
        closeOnClickOutside: false,
        closeOnEscape: false,
        maxWidth: '320px',
    };

    /**
     * @private
     * @description Host location's resolved IANA timezone name, or `null` when the host carries
     * no timezone. Read by {@link tickTimezoneClock} on every tick, so it is the single source of
     * truth the running clock renders against.
     */
    private hostTimezone = signal<string | null>(null);

    /**
     * @private
     * @description Handle for the `setInterval` that keeps the "Timezone" field's displayed time
     * advancing once a second, or `null` while no clock is running.
     */
    private timezoneClockInterval: ReturnType<typeof setInterval> | null = null;

    /** Completed action for success feedback. */
    public completedAction = signal<LicenseAction | null>(null);

    /**
     * True while {@link onConfirmAction} is waiting on `POST /api/device-control` for an action
     * that maps to a real command (see {@link DEVICE_CONTROL_EVENT_MAP}). Drives the confirmation
     * modal's spinner so a second click can't fire the command twice.
     */
    public isSendingAction = signal<boolean>(false);

    /**
     * True when the just-completed action's `POST /api/device-control` call failed, so the
     * result modal renders as an error instead of a success. Reset on every new action click.
     */
    public actionFailed = signal<boolean>(false);

    /**
     * Result modal message that replaces the default one for the just-completed action, e.g. the
     * reason a Check Status failed. Null uses the default. Reset on every new action click.
     */
    public actionResultMessage = signal<string | null>(null);

    /**
     * Latest `getTelemetry` reading — fetched on page load and refreshed after a Check Status
     * (`gatherTelemetry`) dispatch reports `done`. Passed to the Details tab, which renders it as
     * the Pi and Player status, system info and network readings.
     */
    public telemetry = signal<ApiDeviceTelemetry | null>(null);

    /** True while a Run Speedtest request is in flight, so the Details tab's button spins. */
    public isRunningSpeedtest = signal<boolean>(false);

    /** Inline message under the Run Speedtest button (cooldown or failure); null when there is none. */
    public speedtestMessage = signal<string | null>(null);

    /** Title for the confirmation modal. */
    public actionModalTitle = computed(() => {
        const action = this.pendingAction();
        return action ? LICENSE_ACTION_MODAL_TITLES[action] : '';
    });

    /** Message for the confirmation modal. */
    public actionModalMessage = computed(() => {
        const action = this.pendingAction();
        return action ? LICENSE_ACTION_MODAL_MESSAGES[action] : '';
    });

    /** Title for the result modal — a generic failure title when the command couldn't be sent. */
    public actionSuccessTitle = computed(() => {
        const action = this.completedAction();
        if (!action) return '';
        return this.actionFailed() ? 'Command Failed' : LICENSE_ACTION_SUCCESS_TITLES[action];
    });

    /** Message for the result modal — a generic failure message when the command couldn't be sent. */
    public actionSuccessMessage = computed(() => {
        const action = this.completedAction();
        if (!action) return '';
        const override = this.actionResultMessage();
        if (override) return override;
        return this.actionFailed()
            ? 'Something went wrong sending that command. Please try again.'
            : LICENSE_ACTION_SUCCESS_MESSAGES[action];
    });

    constructor() {
        effect(() => {
            const index = SINGLE_LICENSE_TAB_QUERY_VALUES.indexOf(this.tabQueryParam());
            const allowed = this.visibleTabIndexes().includes(index);
            this.activeTab.set(
                index > 0 && allowed && (!this.isUnpaired() || SINGLE_LICENSE_UNPAIRED_TABS.includes(index))
                    ? index
                    : 0,
            );
        });

        effect(() => {
            const input = this.aliasInput();
            if (input) input.nativeElement.focus();
        });
    }

    /**
     * Extracts license id from param and load license details based on the extracted
     * license id. Updates the corresponding breadcrumb label
     */
    ngOnInit(): void {
        const id = this.route.snapshot.paramMap.get('id');
        if (!id) return;

        this.licenseId.set(id);
        this.getLicenseById(id);
        MainLayoutStore.setBreadcrumb('Fetching...');

        this.playerEventsSocketService.connect();
        this.playerEventsSocketService.subscribeToLicense(id);
        this.getTelemetry(id);
    }

    /**
     * @public
     * @description Clears the breadcrumb and stops the Timezone field's running clock, if one is
     * ticking, so it does not keep firing after the page is torn down.
     * @returns {void}
     */
    ngOnDestroy(): void {
        MainLayoutStore.clearBreadcrumb();
        this.stopTimezoneClock();
    }

    /**
     * Swaps the alias heading for its edit field, seeded with the stored alias.
     *
     * @returns {void}
     */
    public startAliasEdit(): void {
        const alias = this.licenseData().primary.alias;
        this.aliasDraft.set(alias === '—' ? '' : alias);
        this.isEditingAlias.set(true);
    }

    /**
     * Leaves edit mode without saving, discarding the draft.
     *
     * @returns {void}
     */
    public cancelAliasEdit(): void {
        if (this.isSavingAlias()) return;
        this.isEditingAlias.set(false);
        this.aliasDraft.set('');
    }

    /**
     * Handles action item click — sets pending action to open confirmation modal.
     *
     * @remarks
     * No-ops while the license has no paired device ({@link hasSerialKey} false): the "Take
     * Actions" button is disabled in that state, but this guards against the popover items
     * firing anyway (e.g. a stale click queued before the button disabled).
     *
     * @param action - The label of the clicked action.
     */
    public onActionClick(action: LicenseAction): void {
        if (!this.hasSerialKey()) return;
        this.actionFailed.set(false);
        this.actionResultMessage.set(null);
        this.pendingAction.set(action);
    }

    /**
     * Sends the confirmed action on to the device.
     *
     * @remarks
     * Check Status reads the device's live status (see {@link checkDeviceStatus}). Actions listed
     * in {@link DEVICE_CONTROL_EVENT_MAP} (currently Reboot Pi) go out through
     * `LicensesService.sendDeviceControlCommand` — `POST /api/device-control` (NTV-493). Per the
     * backend team, Reboot Pi reboots the Pi device itself (not just the player software). Any
     * other action (Sync Content, Reboot Player) has no backend command yet, so it just closes
     * the confirmation and reports success, same as before.
     */
    public onConfirmAction(): void {
        const action = this.pendingAction();
        const id = this.licenseId();
        if (!action || !id) return;

        if (action === 'check-status') {
            this.checkDeviceStatus(id);
            return;
        }

        const eventKey = DEVICE_CONTROL_EVENT_MAP[action];
        if (!eventKey) {
            this.pendingAction.set(null);
            this.completedAction.set(action);
            return;
        }

        this.licensesService
            .sendDeviceControlCommand(eventKey, [id])
            .pipe(
                withLoading(this.isSendingAction),
                catchError(() => {
                    this.actionFailed.set(true);
                    this.pendingAction.set(null);
                    this.completedAction.set(action);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                if (action === 'unlink-license') {
                    this.licensesService.clearCache(id);
                    this.hasSerialKey.set(false);
                }
                this.pendingAction.set(null);
                this.completedAction.set(action);
            });
    }

    /**
     * Runs Check Status: triggers an on-device telemetry collection (`gatherTelemetry`), waits
     * for its WS event to report `done`, then re-fetches {@link getTelemetry} and hands the
     * fresh reading down to the Details tab.
     *
     * @param licenseId - UUID of the license to check.
     */
    private checkDeviceStatus(licenseId: string): void {
        this.gatherTelemetry(licenseId)
            .pipe(
                withLoading(this.isSendingAction),
                catchError((err: unknown) => {
                    this.actionResultMessage.set(this.toCheckStatusError(err));
                    this.actionFailed.set(true);
                    this.pendingAction.set(null);
                    this.completedAction.set('check-status');
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(({ reading, cooledDown }) => {
                this.telemetry.set(reading);
                this.pendingAction.set(null);
                if (cooledDown)
                    this.actionResultMessage.set(CHECK_STATUS_RESULT_MESSAGES.cooledDown);
                this.completedAction.set('check-status');
            });
    }

    /**
     * Runs Speedtest: gathers fresh telemetry, which includes a speedtest,
     * and hands the reading down. Inside PulseCore's cooldown nothing new runs, so the last saved
     * reading is shown with an inline note instead.
     */
    public runSpeedtest(): void {
        const id = this.licenseId();
        if (!id || this.isRunningSpeedtest()) return;

        this.speedtestMessage.set(null);
        this.gatherTelemetry(id)
            .pipe(
                withLoading(this.isRunningSpeedtest),
                catchError((err: unknown) => {
                    this.speedtestMessage.set(this.toSpeedtestError(err));
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(({ reading, cooledDown }) => {
                this.telemetry.set(reading);
                if (cooledDown) this.speedtestMessage.set(SPEEDTEST_RESULT_MESSAGES.cooledDown);
            });
    }

    /**
     * Triggers an on-device telemetry collection and reads the result back. Inside PulseCore's
     * cooldown the earlier run's reading is returned without waiting on the socket.
     *
     * @param licenseId - UUID of the license to gather telemetry for.
     * @returns The telemetry reading, and whether the cooldown applied. Errors with `timedOut` or
     * `failed` when the device did not report a successful run.
     */
    private gatherTelemetry(
        licenseId: string,
    ): Observable<{ reading: ApiDeviceTelemetry; cooledDown: boolean }> {
        return this.licensesService.triggerGatherTelemetry(licenseId).pipe(
            switchMap((ack) => {
                if (ack.cooledDown)
                    return this.licensesService
                        .getTelemetry(licenseId)
                        .pipe(map((reading) => ({ reading, cooledDown: true })));

                return this.playerEventsSocketService.waitForOutcome(ack.reqId, 1).pipe(
                    switchMap((outcome) => {
                        if (outcome.timedOut) throw new Error('timedOut');
                        if (outcome.failedCount > 0) throw new Error('failed');
                        return this.licensesService.getTelemetry(licenseId);
                    }),
                    map((reading) => ({ reading, cooledDown: false })),
                );
            }),
        );
    }

    /**
     * Picks the inline message for a failed Run Speedtest.
     *
     * @param err - The error the speedtest request failed with.
     * @returns The message matching the failure, or a generic retry message.
     */
    private toSpeedtestError(err: unknown): string {
        if (err instanceof Error && (err.message === 'timedOut' || err.message === 'failed'))
            return SPEEDTEST_RESULT_MESSAGES.noReading;
        if (err instanceof HttpErrorResponse && err.status === 404)
            return SPEEDTEST_RESULT_MESSAGES.notRegistered;
        if (err instanceof HttpErrorResponse && err.status === 400)
            return SPEEDTEST_RESULT_MESSAGES.unsupported;
        if (err instanceof HttpErrorResponse && err.status === 403)
            return SPEEDTEST_RESULT_MESSAGES.forbidden;
        return SPEEDTEST_RESULT_MESSAGES.failed;
    }

    /**
     * Picks the result modal message for a failed Check Status.
     *
     * @param err - The error the status request failed with.
     * @returns Why no device is registered (404), why it isn't supported (400), why nothing came
     * back over the WS (timed out or every device failed), or a generic retry message.
     */
    private toCheckStatusError(err: unknown): string {
        if (err instanceof Error && (err.message === 'timedOut' || err.message === 'failed'))
            return CHECK_STATUS_RESULT_MESSAGES.noReading;
        if (err instanceof HttpErrorResponse && err.status === 404)
            return CHECK_STATUS_RESULT_MESSAGES.notRegistered;
        if (err instanceof HttpErrorResponse && err.status === 400)
            return CHECK_STATUS_RESULT_MESSAGES.unsupported;
        return CHECK_STATUS_RESULT_MESSAGES.failed;
    }

    /** Dismisses the confirmation modal without acting. */
    public onCancelAction(): void {
        this.pendingAction.set(null);
    }

    /** Dismisses the success modal. */
    public onDismissSuccess(): void {
        this.completedAction.set(null);
    }

    /**
     * Opens any clickable item into its corresponding page.
     * Example: clicking the dealer name opens a new tab for that specific dealer, same goes for hosts and others
     * @param page - A string indicator that would determine which page to open. Eg Dealer Name meaning we open the dealer page
     * @param id - The id of the item to open. E.g dealer id or hosts id
     */
    protected onItemNameClick(page: string, id: string): void {
        console.log(page, id);
        switch (page.toLowerCase()) {
            case 'dealer':
                window.open(`/dealers/${id}`, '_blank');
                break;
            case 'hostname':
                window.open(`/hosts/${id}`, '_blank');
                break;
            default:
                break;
        }
    }

    /** Opens the pair-device modal so the user can link a device to this license. */
    public onOpenPairDevice(): void {
        this.showPairDeviceModal.set(true);
    }

    /**
     * Closes the pair-device modal. When a device was just linked, the license is filled with its
     * player data and the Demo Screen Setup opens so the license has something to play.
     */
    public onClosePairDevice(): void {
        this.showPairDeviceModal.set(false);
        if (!this.justPaired) return;

        this.justPaired = false;
        this.populatePairedLicense();
        this.showDemoScreenSetup.set(true);
    }

    /** Closes the Demo Screen Setup modal and reloads the license that now plays the demo screen. */
    public onDemoScreenApplied(): void {
        this.showDemoScreenSetup.set(false);
        this.licensesService.clearCache(this.licenseId());
        this.getLicenseById(this.licenseId());
    }

    /** Remembers that a device attached itself to this license; the page fills in once the pair-device modal is closed. */
    public onDevicePaired(): void {
        this.justPaired = true;
    }

    /**
     * Flips the page over to the paired view, refetches the license so the details tab renders
     * against the now-paired record, and reads the newly paired device's telemetry, since there
     * was no device to read on page load.
     */
    private populatePairedLicense(): void {
        this.hasSerialKey.set(true);
        this.licensesService.clearCache(this.licenseId());
        this.getLicenseById(this.licenseId());
        this.getTelemetry(this.licenseId());
    }

    /** Opens dealer detail page in a new tab. */
    public onDealerNameClick(): void {
        if (this.dealerClientInfoId()) {
            window.open(`/dealers/${this.dealerClientInfoId()}`, '_blank');
        }
    }

    /**
     * Handles tab change events
     * @param visibleIndex - The position of the selected tab among the visible tabs
     */
    public onTabChange(visibleIndex: number): void {
        const index = this.visibleTabIndexes()[visibleIndex] ?? 0;
        this.activeTab.set(index);

        this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { tab: SINGLE_LICENSE_TAB_QUERY_VALUES[index] || null },
            queryParamsHandling: 'merge',
            replaceUrl: true,
        });
    }

    /**
     * Signal to track selected rows in the license table.
     */
    public selectedRows = signal<Record<string, unknown>[]>([]);

    /**
     * Column definitions for the license table.
     */
    public licenseColumns = SINGLE_LICENSE_TABLE_COLUMNS;

    /**
     * Data shown in the license table.
     */
    public licenseTableData = signal<Record<string, unknown>[]>(SINGLE_LICENSE_TABLE_DATA);

    /**
     * Computed list of toolbar buttons, reacting to selection changes.
     */
    public toolbarButtons = computed<TableToolbarButton[]>(() => {
        const selectionCount = this.selectedRows().length;
        return [
            {
                buttonName: 'Bulk Delete',
                icon: 'delete',
                variant: selectionCount > 2 ? 'danger' : 'secondary',
            },
            {
                buttonName: 'Export',
                icon: 'export',
                variant: 'accent',
            },
        ];
    });

    /** Handles toolbar action click events. */
    public onToolbarAction(action: string): void {
        Logger.log('SingleLicenseComponent', 'Toolbar action clicked:', action);
    }

    /** Handles timezone selection change. */
    public onTimezoneChange(event: DropdownOption | null): void {
        Logger.log('SingleLicenseComponent', 'Timezone changed:', event);
    }

    /** Handles date range picker changes. */
    public onDatesChange(dates: { start: Date; end: Date } | null): void {
        Logger.log('SingleLicenseComponent', 'Dates changed:', dates);
    }

    /** Handles cell click events from the license table. */
    public onLicenseCellClick(event: {
        field: string;
        value: unknown;
        row: Record<string, unknown>;
    }): void {
        Logger.log('SingleLicenseComponent', 'Cell clicked:', event);
    }

    /** Handles selection change events from the license table. */
    public onLicenseSelectionChange(selectedRows: Record<string, unknown>[]): void {
        this.selectedRows.set(selectedRows);
    }

    /**
     * @private
     * @description Starts the "Timezone" field's running clock: stops any clock already ticking
     * (guards against a stray second interval if this ever runs twice), stores the resolved
     * timezone, renders it immediately, then re-renders once a second.
     * @param timezoneName - The resolved IANA timezone name to render and keep ticking against.
     * @returns {void}
     */
    private startTimezoneClock(timezoneName: string): void {
        this.stopTimezoneClock();
        this.hostTimezone.set(timezoneName);
        this.tickTimezoneClock();
        this.timezoneClockInterval = setInterval(() => this.tickTimezoneClock(), 1000);
    }

    /**
     * @private
     * @description Re-renders the "Timezone" field's value against the current instant. Called
     * once immediately when the clock starts and every second after, via
     * {@link timezoneClockInterval}, so the displayed time keeps advancing rather than freezing at
     * whatever moment the timezone lookup resolved.
     * @returns {void}
     */
    private tickTimezoneClock(): void {
        const timezoneName = this.hostTimezone();
        if (!timezoneName) return;
        this.setSecondaryFieldValue(
            'Timezone',
            `${timezoneName} - ${formatTimezoneLabel(timezoneName)}`,
        );
    }

    /**
     * @private
     * @description Stops the "Timezone" field's running clock, if one is ticking.
     * @returns {void}
     */
    private stopTimezoneClock(): void {
        if (this.timezoneClockInterval === null) return;
        clearInterval(this.timezoneClockInterval);
        this.timezoneClockInterval = null;
    }

    /**
     * @private
     * @description Re-renders the "Business Hours" field against the host's own timezone, so the
     * day it names is the host's current day rather than the viewer's. Called once the timezone
     * lookup resolves; until then the field reads the viewer's local day.
     * @param timezoneName - The resolved IANA timezone name of the host location.
     * @returns {void}
     */
    private refreshBusinessHoursField(timezoneName: string): void {
        this.setSecondaryFieldValue(
            'Business Hours',
            formatTodayBusinessHours(this.businessHours(), timezoneName),
        );
    }

    /**
     * @private
     * @description Writes a value into one entry of {@link licenseData}'s secondary field list,
     * matched by label, leaving every other entry untouched.
     * @param label - The label of the field to write to.
     * @param value - The display value to render in that field.
     * @returns {void}
     */
    private setSecondaryFieldValue(label: string, value: string): void {
        this.licenseData.update((prev) => ({
            ...prev,
            secondary: prev.secondary.map((item) =>
                item.label === label ? { ...item, value } : item,
            ),
        }));
    }

    /** ===================================== API Calls ======================================= */

    /**
     * @private
     * @description Reads the device's current telemetry reading and hands it down to the
     * Details tab. Fired once on page load; {@link checkDeviceStatus} fires it again after a
     * live refresh.
     * @param licenseId - UUID of the license to read telemetry for.
     */
    private getTelemetry(licenseId: string): void {
        this.licensesService
            .getTelemetry(licenseId)
            .pipe(
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((reading) => this.telemetry.set(reading));
    }

    /**
     * Fetches license details by the given extracted id
     */
    private getLicenseById(licenseId: string): void {
        this.licensesService
            .getLicenseById(licenseId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (license) => {
                    const businessHours = parseBusinessHours(
                        license.businessHours ?? license.hostLocation?.businessHours,
                    );
                    this.businessHours.set(businessHours);
                    this.licenseAlias.set(license.alias ?? '');
                    MainLayoutStore.setBreadcrumb(license.alias || licenseId);
                    this.hasSerialKey.set((license.deviceInfo?.serialKey ?? '').trim().length > 0);
                    this.isLicenseLoading.set(false);

                    this.licenseData.set({
                        primary: {
                            alias: license.alias ?? '—',
                            tags: toTagLabels(license.tags),
                        },
                        secondary: [
                            {
                                label: 'Dealer',
                                value: license.owner
                                    ? `${license.owner.firstName ?? ''} ${license.owner.lastName ?? ''}`.trim() ||
                                      '—'
                                    : '—',
                                clickable: !!license.ownerId,
                                id: license.ownerId,
                            },
                            {
                                label: 'Business Hours',
                                value: formatTodayBusinessHours(businessHours),
                                info: businessHours.length > 0,
                            },
                            {
                                label: 'RPi Time',
                                value: license.deviceInfo?.localDatetime
                                    ? formatDateTimeWithSeconds(license.deviceInfo.localDatetime)
                                    : '—',
                                restart: true,
                            },
                            {
                                label: 'Hostname',
                                value: license.hostLocation?.hostLocationName || '—',
                                clickable: !!license.hostLocation?.hostLocationId,
                                id: license.hostLocation?.hostLocationId,
                            },
                            { label: 'Timezone', value: 'Loading...' },

                            { label: 'License Key', value: license.licenseKey || '—', copy: true },
                        ],
                    });

                    const ownerId = license.ownerId;
                    const timezoneId = license.hostLocation?.timezoneId;

                    forkJoin({
                        dealer: ownerId
                            ? this.dealerService
                                  .getDealerByUserId(ownerId)
                                  .pipe(catchError(() => of(null)))
                            : of(null),
                        timezone: timezoneId
                            ? this.timezoneService
                                  .getById(timezoneId)
                                  .pipe(catchError(() => of(null)))
                            : of(null),
                    })
                        .pipe(takeUntilDestroyed(this.destroyRef))
                        .subscribe({
                            next: ({ dealer, timezone }) => {
                                const clientInformationId =
                                    dealer?.data?.clientInformation?.clientInformationId;

                                if (clientInformationId) {
                                    this.dealerClientInfoId.set(clientInformationId);
                                }

                                const timezoneName = timezone?.data?.timezoneName;
                                if (timezoneName) {
                                    this.startTimezoneClock(timezoneName);
                                    this.refreshBusinessHoursField(timezoneName);
                                } else {
                                    this.setSecondaryFieldValue('Timezone', '—');
                                }
                            },
                        });
                },
                error: (err: unknown) => {
                    Logger.error('SingleLicenseComponent', 'getLicenseById failed:', err);
                    MainLayoutStore.setBreadcrumb(licenseId);
                    this.isLicenseLoading.set(false);
                    this.licenseNotFound.set(true);
                },
            });
    }

    /** Sends the "Go Back" button on the not-found state to the licenses list. */
    protected onNotFoundGoBack(): void {
        window.location.href = '/licenses';
    }

    /**
     * Persists the edited alias.
     *
     * @remarks An empty or unchanged draft closes the field without a request. The heading is
     * updated only after the PATCH succeeds, so a failure leaves the stored alias on screen and
     * the field open with the draft intact.
     *
     * @returns {void}
     */
    public saveAlias(): void {
        const id = this.licenseId();
        const alias = this.aliasDraft().trim();

        if (!id || this.isSavingAlias()) return;
        if (!alias || alias === this.licenseData().primary.alias) {
            this.cancelAliasEdit();
            return;
        }

        this.isSavingAlias.set(true);

        this.licensesService
            .update(id, { alias })
            .pipe(
                catchError((err: unknown) => {
                    Logger.error('SingleLicenseComponent', 'Alias update failed:', err);
                    this.isSavingAlias.set(false);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.licenseData.update((prev) => ({
                    ...prev,
                    primary: { ...prev.primary, alias },
                }));
                this.showUpdateSuccessModal.set(true);
                this.isSavingAlias.set(false);
                this.isEditingAlias.set(false);
                this.aliasDraft.set('');
            });
    }
}
