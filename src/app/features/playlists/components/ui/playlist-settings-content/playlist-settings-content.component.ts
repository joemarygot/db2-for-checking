/** Angular Imports */
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    input,
    OnInit,
    output,
    signal,
    untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';

/** Third Party Imports */
import {
    Button,
    DatePicker,
    Input,
    Textarea,
    Timepicker,
    TimeValue,
    ToggleButton,
} from '@ntv360/component-pantry';

/** Core Imports */
import { UiPlaylistScreen } from '@core';
import {
    ApiContentSchedule,
    ContentScheduleRepeat,
} from '@core/services/content-schedules/content-schedules.interfaces';
import { ContentSchedulesService } from '@core/services/content-schedules/content-schedules.service';

/** Shared Imports */
import { ToastService } from '@shared';
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import { TabsComponent } from '@features/playlists/components/single-playlist/shared/tabs/tabs.component';
import { SchedulePickerComponent } from '@features/playlists/components/ui/schedule-picker/schedule-picker.component';
import { SchedulePreviewComponent } from '@features/playlists/components/ui/schedule-preview/schedule-preview.component';
import { DURATION_LOCKED_NOTE, MIXED_PLACEHOLDER } from '@features/playlists/constants';
import {
    PlaylistScheduleType,
    PlaylistSettingsChannelInfo,
    PlaylistSettingsData,
    PlaylistSettingsField,
    PlaylistWhitelistHost,
} from '@features/playlists/interfaces';
import {
    SCHEDULE_REPEATS,
    SCHEDULE_WEEK_DAYS,
    toIsoDay,
    UiScheduleOption,
    UiScheduleWindow,
    windowFromSaved,
    windowFromSettings,
    windowToSettings,
} from '@features/playlists/utils/content-schedule.util';

/** Content Schedule option id for No Schedule (Default Play). */
const SCHEDULE_NONE: string = '';

/** Content Schedule option id for Do Not Play. */
const SCHEDULE_OFF: string = '__off';

/** Content Schedule option id for a custom window that matches no saved schedule. */
const SCHEDULE_CUSTOM: string = '__custom';

/** Content Schedule picker value while a bulk selection's schedules differ. */
const SCHEDULE_MIXED: string = '__mixed';

/** Longest schedule name the New Schedule form accepts. */
const SCHEDULE_NAME_MAX_LENGTH: number = 60;

/**
 * Builds the schedule a fixed mode emits, with no play window.
 *
 * @param type - Default Play or Do Not Play.
 * @returns The schedule.
 */
function fixedSchedule(
    type: Exclude<PlaylistScheduleType, 'custom'>,
): NonNullable<PlaylistSettingsData['schedule']> {
    return {
        type,
        alternateWeeks: false,
        dateRange: { start: null, end: null },
        playTime: { start: null, end: null, is24hours: true },
        daysToPlay: { selectedDays: [...SCHEDULE_WEEK_DAYS], playAllDays: true },
    };
}

/**
 * Writes a timepicker value as the window's `HH:mm`.
 *
 * @param value - The timepicker value.
 * @returns The time, or null when nothing is picked.
 */
function toWindowTime(value: TimeValue | null): string | null {
    if (!value) return null;
    return `${String(value.hours).padStart(2, '0')}:${String(value.minutes).padStart(2, '0')}`;
}

/** Longest block name the form accepts */
const BLOCK_NAME_MAX_LENGTH = 100;

/** Character cap on the block description, matching the design's `0/500` counter */
const BLOCK_DESCRIPTION_MAX_LENGTH = 500;

/** Seconds a block plays for when the channel offers no suggested minimum */
const DEFAULT_BLOCK_DURATION = 250;

/**
 * Renders a playtime figure the way the Channel card spells it, or the project's empty placeholder.
 *
 * @param value - Seconds, or null/undefined when the figure is unknown.
 * @returns The formatted `"<n> sec"` string, rounded to whole seconds, or `'—'`.
 */
function formatSeconds(value: number | null | undefined): string {
    return value === null || value === undefined ? '—' : `${Math.round(value)} sec`;
}

@Component({
    selector: 'app-playlist-settings-content',
    imports: [
        Button,
        DatePicker,
        Input,
        ReactiveFormsModule,
        SchedulePickerComponent,
        SchedulePreviewComponent,
        TabsComponent,
        Textarea,
        Timepicker,
        ToggleButton,
    ],
    templateUrl: './playlist-settings-content.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './playlist-settings-content.component.scss',
})
export class PlaylistSettingsContentComponent implements OnInit {
    /** Default static values for playlist settings */
    public static readonly DEFAULT_VALUES = {
        START_TIME: '00:00:00',
        END_TIME: '23:59:59',
        IS_FULLSCREEN: true,
        DAYS_OF_WEEK: [1, 2, 3, 4, 5, 6, 0],
        DAY_MAP: {
            Mon: 1,
            Tue: 2,
            Wed: 3,
            Thu: 4,
            Fri: 5,
            Sat: 6,
            Sun: 0,
        } as Record<string, number>,
    };

    /** Controls the visibility of fullscreen checkbox */
    public showForTM = input<boolean>(false);

    /** Controls the visibility of playlist tabs */
    public showPlaylistTabs = input<boolean>(true);

    /** The visible tabs for this component */
    public visibleTabs = input<('basics' | 'play-where' | 'content-schedule')[]>([
        'basics',
        'play-where',
        'content-schedule',
    ]);

    /**
     * Which Basics layout to draw — `single` is the duration + fullscreen pair, `block` swaps in
     * the Block name/description section and the Channel card.
     */
    public contentType = input<'single' | 'block'>('single');

    /**
     * Channel summary for the Basics tab's Channel card (`block` only).
     *
     * @remarks
     * Null when the block has no channel; every row falls back to `'—'` for a missing figure.
     */
    public channelInfo = input<PlaylistSettingsChannelInfo | null>(null);

    /** Licenses the playlist plays on, listed per host on the Play Where tab */
    public whitelistScreens = input<UiPlaylistScreen[]>([]);

    /** Whether the Play Where whitelist is still being fetched */
    public isWhitelistLoading = input<boolean>(false);

    /** Initial settings data */
    public initialData = input<PlaylistSettingsData | null>(null);

    /** Bulk Modify's mode: tracks changed settings, shows Mixed ones and re-seeds the untouched */
    public bulkMode = input<boolean>(false);

    /** Settings whose values differ across the bulk-selected items (`bulkMode` only) */
    public mixedFields = input<PlaylistSettingsField[]>([]);

    /** Locks the Duration field, for a bulk selection made up only of videos */
    public isDurationLocked = input<boolean>(false);

    /** Emits when any settings change */
    public settingsChange = output<PlaylistSettingsData>();

    /** Emits the settings the user has changed so far (`bulkMode` only) */
    public changedFieldsChange = output<PlaylistSettingsField[]>();

    /** Saved schedules endpoint */
    private contentSchedulesService = inject(ContentSchedulesService);

    /** Toast notifications */
    private toastService = inject(ToastService);

    /** Ties subscriptions to the component's lifetime */
    private destroyRef = inject(DestroyRef);

    /** Emits the key of the tab the user switched to */
    public tabChange = output<'basics' | 'play-where' | 'content-schedule'>();

    /** Placeholder a Mixed bulk setting shows */
    protected readonly mixedPlaceholder: string = MIXED_PLACEHOLDER;

    /** Note under the locked Duration field */
    protected readonly durationLockedNote: string = DURATION_LOCKED_NOTE;

    /** Content duration form control; blank only while a bulk selection's duration is Mixed */
    protected contentDurationFC = new FormControl<number | null>(20, {
        validators: [Validators.required, Validators.min(5), Validators.max(3600)],
    });

    /** Settings the user has changed in `bulkMode` */
    private changedFields = signal<PlaylistSettingsField[]>([]);

    /** Whether {@link ngOnInit} already seeded the form, so later seeds only touch unchanged settings */
    private hasSeededInitialData: boolean = false;

    /** Whether the block duration came from the initial data, which a late channel default must keep */
    private hasSeededBlockDuration: boolean = false;

    /** Block name form control (`block` content type only) */
    protected blockNameFC = new FormControl<string>('', {
        nonNullable: true,
        validators: [Validators.required, Validators.maxLength(BLOCK_NAME_MAX_LENGTH)],
    });

    /** Block description form control — optional, capped at the design's 500 characters */
    protected blockDescriptionFC = new FormControl<string>('', {
        nonNullable: true,
        validators: [Validators.maxLength(BLOCK_DESCRIPTION_MAX_LENGTH)],
    });

    /** Block play duration form control (`block` content type only) */
    protected blockDurationFC = new FormControl<number>(DEFAULT_BLOCK_DURATION, {
        nonNullable: true,
        validators: [Validators.required, Validators.min(5), Validators.max(3600)],
    });

    /** Whether to set the content to fullscreen */
    protected setFullscreen = signal<boolean>(false);

    /** Path to the global SVG sprite */
    protected readonly spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon key map for `<use href>` references */
    protected readonly icons = SVG_ICONS;

    /** Character cap carried by the block name field */
    protected readonly nameMaxLength = BLOCK_NAME_MAX_LENGTH;

    /** Character cap carried by the description textarea */
    protected readonly descriptionMaxLength = BLOCK_DESCRIPTION_MAX_LENGTH;

    /**
     * Seconds the block duration field defaults to — the channel's suggested minimum when one is
     * known, rounded up and kept within the field's 5–3600 range, otherwise the design's 250.
     */
    protected blockDurationDefault = computed<number>(() => {
        const suggested: number = Math.ceil(Number(this.channelInfo()?.suggestedMinimumPlayTime));
        if (!(suggested > 0)) return DEFAULT_BLOCK_DURATION;
        return Math.min(Math.max(suggested, 5), 3600);
    });

    /** Playtime rows of the Channel card, in the design's order */
    protected channelStats = computed<{ label: string; value: string }[]>(() => {
        const info = this.channelInfo();
        return [
            { label: 'Average Time:', value: formatSeconds(info?.averageTime) },
            { label: 'Longest:', value: formatSeconds(info?.longest) },
            { label: 'Shortest:', value: formatSeconds(info?.shortest) },
            {
                label: 'Suggested minimum play time:',
                value: formatSeconds(info?.suggestedMinimumPlayTime),
            },
        ];
    });

    /** License IDs whitelisted on the Play Where tab */
    protected whitelistedLicenseIds = signal<string[]>([]);

    /** Host IDs whose license list is expanded on the Play Where tab */
    protected expandedHostIds = signal<string[]>([]);

    /** {@link whitelistScreens} grouped by host, in first-seen order */
    protected whitelistHosts = computed<PlaylistWhitelistHost[]>(() => {
        const hosts = new Map<string, PlaylistWhitelistHost>();

        for (const screen of this.whitelistScreens()) {
            const host = hosts.get(screen.hostId) ?? {
                hostId: screen.hostId,
                hostName: screen.host,
                licenses: [],
                activeCount: 0,
                inactiveCount: 0,
            };
            host.licenses.push(screen);
            if (screen.isActive) host.activeCount++;
            else host.inactiveCount++;
            hosts.set(screen.hostId, host);
        }

        return [...hosts.values()];
    });

    /** Whether every listed license is whitelisted — drives the Toggle All switch */
    protected isAllWhitelisted = computed<boolean>(() => {
        const screens = this.whitelistScreens();
        const whitelisted = new Set(this.whitelistedLicenseIds());
        return screens.length > 0 && screens.every((screen) => whitelisted.has(screen.licenseId));
    });

    /** Current main tab */
    protected currentTab = signal<number>(0);

    /** Saved schedules offered in the Content Schedule dropdown */
    public savedSchedules = signal<ApiContentSchedule[]>([]);

    /** Content Schedule option picked: none, Do Not Play, the seeded custom window or a saved schedule */
    public scheduleId = signal<string>(SCHEDULE_NONE);

    /** The custom schedule the form opened on, emitted unchanged while it stays picked */
    private seededSchedule = signal<PlaylistSettingsData['schedule'] | null>(null);

    /** Whether the New Schedule form is open */
    public isNewScheduleOpen = signal<boolean>(false);

    /** Whether a new schedule is being saved */
    public isSavingSchedule = signal<boolean>(false);

    /** New Schedule name */
    public newNameFC = new FormControl<string>('', {
        nonNullable: true,
        validators: [Validators.required, Validators.maxLength(SCHEDULE_NAME_MAX_LENGTH)],
    });

    /** New Schedule start day */
    public newStartDate = signal<Date>(new Date());

    /** New Schedule end day */
    public newEndDate = signal<Date>(new Date());

    /** New Schedule start time */
    public newStartTimeFC = new FormControl<TimeValue | null>({ hours: 9, minutes: 0 });

    /** New Schedule end time */
    public newEndTimeFC = new FormControl<TimeValue | null>({ hours: 17, minutes: 0 });

    /** New Schedule start time, mirrored for the computed draft */
    private newStartTime = signal<TimeValue | null>({ hours: 9, minutes: 0 });

    /** New Schedule end time, mirrored for the computed draft */
    private newEndTime = signal<TimeValue | null>({ hours: 17, minutes: 0 });

    /** New Schedule name, mirrored for the computed draft */
    private newName = signal<string>('');

    /** New Schedule repeat */
    public newRepeat = signal<ContentScheduleRepeat>('none');

    /** Character cap on the New Schedule name */
    public readonly scheduleNameMaxLength: number = SCHEDULE_NAME_MAX_LENGTH;

    /** Repeat dropdown options */
    public readonly repeatOptions: UiScheduleOption[] = SCHEDULE_REPEATS.map((repeat) => ({
        id: repeat.key,
        name: repeat.label,
    }));

    /** Schedule mode the picked option stands for */
    public scheduleType = computed<PlaylistScheduleType>(() => {
        const id = this.scheduleId();
        if (id === SCHEDULE_NONE) return 'default';
        if (id === SCHEDULE_OFF) return 'do-not-play';
        return 'custom';
    });

    /** Content Schedule dropdown options */
    public scheduleOptions = computed<UiScheduleOption[]>(() => [
        { id: SCHEDULE_NONE, name: 'No Schedule' },
        { id: SCHEDULE_OFF, name: 'Do Not Play' },
        ...(this.seededSchedule()?.type === 'custom'
            ? [{ id: SCHEDULE_CUSTOM, name: 'Custom schedule' }]
            : []),
        ...this.savedSchedules().map((schedule) => ({
            id: schedule.contentScheduleId,
            name: schedule.name,
        })),
    ]);

    /** Value the dropdown shows; a seeded saved schedule that is no longer listed shows as Custom schedule */
    public pickerValue = computed<string>(() => {
        if (this.isMixed('schedule')) return SCHEDULE_MIXED;

        const id = this.scheduleId();
        const listed = this.scheduleOptions().some((option) => option.id === id);
        return listed || !this.seededSchedule() ? id : SCHEDULE_CUSTOM;
    });

    /** The saved schedule picked, if any */
    private pickedSaved = computed<ApiContentSchedule | undefined>(() =>
        this.savedSchedules().find((schedule) => schedule.contentScheduleId === this.scheduleId()),
    );

    /** Play window of the picked option, previewed under the dropdown */
    public scheduleWindow = computed<UiScheduleWindow | null>(() => {
        if (this.isMixed('schedule') || this.scheduleType() !== 'custom') return null;

        const saved = this.pickedSaved();
        return saved
            ? windowFromSaved(saved)
            : windowFromSettings(this.seededSchedule() ?? undefined);
    });

    /** The New Schedule form's window, or null while its dates and times do not make one */
    public newScheduleWindow = computed<UiScheduleWindow | null>(() => {
        const t1 = toWindowTime(this.newStartTime());
        const t2 = toWindowTime(this.newEndTime());
        if (!t1 || !t2) return null;

        const start = toIsoDay(this.newStartDate());
        const end = toIsoDay(this.newEndDate());
        if (end < start || (end === start && t2 <= t1)) return null;

        return { start, end, t1, t2, repeat: this.newRepeat() };
    });

    /** Whether the New Schedule form can be saved */
    public canSaveNewSchedule = computed<boolean>(
        () =>
            !!this.newScheduleWindow() &&
            !!this.newName().trim() &&
            this.newName().length <= SCHEDULE_NAME_MAX_LENGTH &&
            !this.isSavingSchedule(),
    );

    /** Whether the Basics tab shows the Content Schedule field */
    public showSchedule = computed<boolean>(() => this.visibleTabs().includes('content-schedule'));

    constructor() {
        effect(() => {
            this.emitChanges();
        });

        effect(() => {
            const data = this.initialData();
            const mixed = this.mixedFields();
            if (!this.bulkMode() || !data) return;
            untracked(() => this.reseedUnchangedFields(data, mixed));
        });

        // Set the whitelistedLicensedIds once the data is loaded
        // toggles the ntv-toggle buttons based on the licenses
        effect(() => {
            const data = this.initialData();
            if (this.bulkMode() || !data) return;
            untracked(() => this.whitelistedLicenseIds.set([...(data.licenses ?? [])]));
        });

        effect(() => {
            const fallback: number = this.blockDurationDefault();
            untracked(() => this.applyBlockDurationDefault(fallback));
        });

        effect(() => {
            const locked = this.isDurationLocked();
            untracked(() =>
                locked
                    ? this.contentDurationFC.disable({ emitEvent: false })
                    : this.contentDurationFC.enable({ emitEvent: false }),
            );
        });

        this.contentDurationFC.valueChanges.subscribe(() => {
            this.markFieldChanged('duration');
            this.emitChanges();
        });
        this.blockNameFC.valueChanges.subscribe(() => {
            this.emitChanges();
        });
        this.blockDescriptionFC.valueChanges.subscribe(() => {
            this.emitChanges();
        });
        this.blockDurationFC.valueChanges.subscribe(() => {
            this.emitChanges();
        });
        this.newNameFC.valueChanges
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((value) => this.newName.set(value));
        this.newStartTimeFC.valueChanges
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((value) => this.newStartTime.set(value));
        this.newEndTimeFC.valueChanges
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((value) => this.newEndTime.set(value));
    }

    /**
     * Sets the initial values of the form controls and signals based on the input data
     */
    ngOnInit(): void {
        const data = this.initialData();

        if (this.showForTM()) this.setFullscreen.set(true);

        if (data) {
            this.seedDuration(data);
            this.blockNameFC.setValue(data.block?.name ?? '', { emitEvent: false });
            this.blockDescriptionFC.setValue(data.block?.description ?? '', { emitEvent: false });
            this.blockDurationFC.setValue(data.block?.duration ?? this.blockDurationDefault(), {
                emitEvent: false,
            });
            this.hasSeededBlockDuration = data.block?.duration !== undefined;
            this.setFullscreen.set(data.setFullscreen);
            this.seedSchedule(data);
            this.whitelistedLicenseIds.set([...(data.licenses ?? [])]);
        }

        this.loadSavedSchedules();
        this.hasSeededInitialData = true;
        this.applyBlockDurationDefault(this.blockDurationDefault());
    }

    /**
     * Message for a half-filled date range — a custom schedule needs both ends, since a missing
     * end would otherwise be defaulted silently.
     *
     * @param range - The date range picked on the Schedule tab.
     * @returns The message, or null when both or neither end is picked.
     */
    public static getDateRangeError(range: {
        start: string | Date | null;
        end: string | Date | null;
    }): string | null {
        if (range.start && !range.end) return 'Please select an end date.';
        if (!range.start && range.end) return 'Please select a start date.';
        return null;
    }

    /**
     * Gets the default start ISO datetime (now)
     */
    public static get defaultStartDatetime(): string {
        return new Date().toISOString();
    }

    /**
     * Gets the default end ISO datetime (5 years from now)
     */
    public static get defaultEndDatetime(): string {
        const d = new Date();
        d.setFullYear(d.getFullYear() + 5);
        return d.toISOString();
    }

    /**
     * Formats a stored time — 12h ('4:00 PM') or 24h ('16:00' / '16:00:00') — to '16:00:00'.
     * @param time The time string to format
     * @param defaultTime The default value to return if time is invalid
     */
    public static formatTime(time: string | null, defaultTime: string): string {
        if (!time) return defaultTime;
        const parts = time.split(' ');
        if (parts.length < 2) {
            const [hours, minutes, seconds] = time.split(':');
            if (!hours || !minutes) return defaultTime;
            return `${hours.padStart(2, '0')}:${minutes.padStart(2, '0')}:${(seconds ?? '00').padStart(2, '0')}`;
        }

        const [timePart, modifier] = parts;
        let [hours, minutes] = timePart.split(':');
        let h = parseInt(hours, 10);
        if (modifier === 'AM' && h === 12) h = 0;
        if (modifier === 'PM' && h !== 12) h += 12;
        return `${String(h).padStart(2, '0')}:${minutes.padStart(2, '0')}:00`;
    }

    /** Mapped tabs based on input */
    protected get tabs() {
        const allTabs = [
            { id: 0, key: 'basics', label: 'Basics', iconKey: 'gear' },
            { id: 1, key: 'play-where', label: 'Play Where', iconKey: 'map-folded' },
        ];
        return allTabs.filter((t) => this.visibleTabs().includes(t.key as any));
    }

    /**
     * Emits the aggregated playlist settings data to the parent component
     */
    protected emitChanges(): void {
        const data: PlaylistSettingsData = {
            duration: Number(this.contentDurationFC.value) || 20,
            setFullscreen: this.setFullscreen(),
            licenses: this.whitelistedLicenseIds(),
            ...(this.contentType() === 'block'
                ? {
                      block: {
                          name: this.blockNameFC.value,
                          description: this.blockDescriptionFC.value,
                          duration:
                              Number(this.blockDurationFC.value) || this.blockDurationDefault(),
                      },
                  }
                : {}),
            schedule: this.buildSchedule(),
        };
        this.settingsChange.emit(data);
    }

    /**
     * Whitelists or clears every license on the Play Where tab.
     *
     * @param checked - Whether the Toggle All switch was turned on.
     */
    protected onToggleAllWhitelist(checked: boolean): void {
        this.markFieldChanged('play-where');
        this.whitelistedLicenseIds.set(
            checked ? this.whitelistScreens().map((screen) => screen.licenseId) : [],
        );
    }

    /**
     * Whether every license at a host is whitelisted.
     *
     * @param host - The host row.
     * @returns True when all of the host's licenses are whitelisted.
     */
    protected isHostWhitelisted(host: PlaylistWhitelistHost): boolean {
        const whitelisted = this.whitelistedLicenseIds();
        return host.licenses.every((license) => whitelisted.includes(license.licenseId));
    }

    /**
     * Whitelists or clears every license at a host.
     *
     * @param host - The host row whose switch was flipped.
     * @param checked - Whether the switch was turned on.
     */
    protected onToggleHostWhitelist(host: PlaylistWhitelistHost, checked: boolean): void {
        const hostLicenseIds = host.licenses.map((license) => license.licenseId);
        this.markFieldChanged('play-where');
        this.whitelistedLicenseIds.update((ids) => {
            const rest = ids.filter((id) => !hostLicenseIds.includes(id));
            return checked ? [...rest, ...hostLicenseIds] : rest;
        });
    }

    /**
     * Whitelists or clears a single license.
     *
     * @param licenseId - The license whose switch was flipped.
     * @param checked - Whether the switch was turned on.
     */
    protected onToggleLicenseWhitelist(licenseId: string, checked: boolean): void {
        this.markFieldChanged('play-where');
        this.whitelistedLicenseIds.update((ids) => {
            const rest = ids.filter((id) => id !== licenseId);
            return checked ? [...rest, licenseId] : rest;
        });
    }

    /**
     * Expands or collapses a host's license list.
     *
     * @param hostId - The host row that was clicked.
     */
    protected onToggleHostExpanded(hostId: string): void {
        this.expandedHostIds.update((ids) =>
            ids.includes(hostId) ? ids.filter((id) => id !== hostId) : [...ids, hostId],
        );
    }

    /**
     * Handles the click event of a tab
     * @param tabId The ID of the tab that was clicked
     */
    protected onTabClick(tabId: number): void {
        this.currentTab.set(tabId);

        const tab = this.tabs.find((t) => t.id === tabId);
        if (tab) this.tabChange.emit(tab.key as 'basics' | 'play-where' | 'content-schedule');
    }

    /**
     * Prevents non-numeric characters from being typed in numeric inputs.
     * @param event The keyboard event
     */
    protected onKeydown(event: KeyboardEvent): void {
        const allowedKeys = ['Backspace', 'Tab', 'ArrowLeft', 'ArrowRight', 'Delete', 'Enter'];
        if (allowedKeys.includes(event.key)) return;

        // Allow only numbers 0-9
        if (!/^\d$/.test(event.key)) {
            event.preventDefault();
        }
    }

    /**
     * Placeholder method for handling blur events on content duration input.
     * Resets the input to the default value (20) if it is empty or less than 5 seconds
     */
    protected onBlur(): void {
        const val = this.contentDurationFC.value;
        if (!val && this.isMixed('duration')) return;
        if (!val || val.toString() === '') {
            this.contentDurationFC.setValue(20);
        } else if (val < 5) {
            this.contentDurationFC.setValue(5);
        } else if (val > 3600) {
            this.contentDurationFC.setValue(3600);
        }
    }

    /**
     * Gets the error message for the block duration form control. An out-of-range value is left
     * as typed and flagged here rather than corrected.
     *
     * @returns The error message, or an empty string while the field is untouched or valid.
     */
    protected getBlockDurationErrorMessage(): string {
        const errors = this.blockDurationFC.errors;
        if (!this.blockDurationFC.touched) {
            return '';
        }
        if (errors?.['required']) {
            return 'Block duration is required.';
        }
        if (errors?.['min']) {
            return 'Block duration must be at least 5 seconds.';
        }
        if (errors?.['max']) {
            return 'Block duration cannot exceed 3600 seconds (1 hour).';
        }
        return '';
    }

    /**
     * Gets the error message for the block name form control
     * @returns The error message or an empty string
     */
    protected getBlockNameErrorMessage(): string {
        const errors = this.blockNameFC.errors;
        if (!this.blockNameFC.touched) {
            return '';
        }
        if (errors?.['required']) {
            return 'Block name is required.';
        }
        if (errors?.['maxlength']) {
            return `Block name cannot exceed ${BLOCK_NAME_MAX_LENGTH} characters.`;
        }
        return '';
    }

    /**
     * Gets the error message for content duration form control
     * @returns The error message or an empty string
     */
    protected getErrorMessage(): string {
        const errors = this.contentDurationFC.errors;
        if (!this.contentDurationFC.touched || this.isMixed('duration')) {
            return '';
        }
        if (errors?.['required']) {
            return 'Duration is required. Default is 20 seconds.';
        }
        if (errors?.['min']) {
            return 'Content duration must be at least 5 seconds';
        }
        if (errors?.['max']) {
            return 'Content duration cannot exceed 3600 seconds (1 hour)';
        }
        return '';
    }

    /**
     * Picks a Content Schedule option.
     *
     * @param id - The option id.
     */
    public onScheduleChange(id: string): void {
        this.markFieldChanged('schedule');
        this.isNewScheduleOpen.set(false);
        this.scheduleId.set(id);
        this.emitChanges();
    }

    /** Opens the New Schedule form on today, 9:00 AM to 5:00 PM, not repeating */
    public openNewSchedule(): void {
        const today = new Date();
        this.newNameFC.reset('');
        this.newStartDate.set(today);
        this.newEndDate.set(today);
        this.newStartTimeFC.setValue({ hours: 9, minutes: 0 });
        this.newEndTimeFC.setValue({ hours: 17, minutes: 0 });
        this.newRepeat.set('none');
        this.isNewScheduleOpen.set(true);
    }

    /** Closes the New Schedule form without saving */
    public closeNewSchedule(): void {
        this.isNewScheduleOpen.set(false);
    }

    /**
     * Sets the New Schedule start day, moving the end day along when it falls before it.
     *
     * @param date - The picked day.
     */
    public onNewStartDate(date: Date): void {
        this.newStartDate.set(date);
        if (toIsoDay(this.newEndDate()) < toIsoDay(date)) this.newEndDate.set(date);
    }

    /**
     * Sets the New Schedule end day.
     *
     * @param date - The picked day.
     */
    public onNewEndDate(date: Date): void {
        this.newEndDate.set(date);
    }

    /**
     * Sets the New Schedule repeat.
     *
     * @param id - The picked repeat key.
     */
    public onNewRepeat(id: string): void {
        this.newRepeat.set(id as ContentScheduleRepeat);
    }

    /**
     * Spells a day the way the date picker's trigger does, so it opens showing the picked day.
     *
     * @param date - The day.
     * @returns The day as `MM / DD / YYYY`.
     */
    public formatPickerDate(date: Date): string {
        const pad = (n: number): string => String(n).padStart(2, '0');
        return `${pad(date.getMonth() + 1)} / ${pad(date.getDate())} / ${date.getFullYear()}`;
    }

    /** Saves the New Schedule, adds it to the list and picks it */
    public saveNewSchedule(): void {
        const window = this.newScheduleWindow();
        if (!window || !this.canSaveNewSchedule()) return;

        this.isSavingSchedule.set(true);
        this.contentSchedulesService
            .create({
                name: this.newName().trim(),
                repeat: this.newRepeat(),
                startDate: window.start,
                endDate: window.end,
                startTime: window.t1,
                endTime: window.t2,
            })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (schedule) => {
                    this.isSavingSchedule.set(false);
                    this.savedSchedules.update((list) => [
                        schedule,
                        ...list.filter((s) => s.contentScheduleId !== schedule.contentScheduleId),
                    ]);
                    this.onScheduleChange(schedule.contentScheduleId);
                    this.toastService.success(`“${schedule.name}” schedule saved`);
                },
                error: () => {
                    this.isSavingSchedule.set(false);
                    this.toastService.error('The schedule could not be saved. Try again.');
                },
            });
    }

    /**
     * Moves an untouched block duration onto the channel's suggested minimum once it loads — left
     * alone when the user typed one or the form opened on a saved duration.
     *
     * @param fallback - The duration the field now defaults to.
     */
    private applyBlockDurationDefault(fallback: number): void {
        if (!this.hasSeededInitialData || this.hasSeededBlockDuration) return;
        if (this.blockDurationFC.dirty || this.blockDurationFC.value === fallback) return;

        this.blockDurationFC.setValue(fallback);
    }

    /** Loads the saved schedules for the Content Schedule dropdown */
    private loadSavedSchedules(): void {
        if (!this.showSchedule()) return;

        this.contentSchedulesService
            .getAll()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (schedules) => this.savedSchedules.set(schedules),
                error: () => this.savedSchedules.set([]),
            });
    }

    /**
     * The schedule the form emits for the picked option.
     *
     * @returns The schedule, in the shape the savers send.
     */
    private buildSchedule(): NonNullable<PlaylistSettingsData['schedule']> {
        const type = this.scheduleType();
        if (type !== 'custom') return fixedSchedule(type);

        const saved = this.pickedSaved();
        if (saved) return windowToSettings(windowFromSaved(saved), saved.contentScheduleId);

        return this.seededSchedule() ?? fixedSchedule('default');
    }

    /**
     * @protected
     * @description Flips Set to Fullscreen and records it as a changed setting.
     * @param checked - Whether Set to Fullscreen was turned on
     */
    protected onFullscreenChange(checked: boolean): void {
        this.markFieldChanged('fullscreen');
        this.setFullscreen.set(checked);
        this.emitChanges();
    }

    /**
     * @protected
     * @description Whether a setting still shows as Mixed — differing across the bulk selection and untouched.
     * @param field - The setting to check
     * @returns True while the setting should read Mixed
     */
    protected isMixed(field: PlaylistSettingsField): boolean {
        return (
            this.bulkMode() &&
            this.mixedFields().includes(field) &&
            !this.changedFields().includes(field)
        );
    }

    /**
     * @private
     * @description Records a setting the user changed and emits the list, in `bulkMode` only.
     * @param field - The setting the user changed
     */
    private markFieldChanged(field: PlaylistSettingsField): void {
        if (!this.bulkMode() || this.changedFields().includes(field)) return;
        if (field === 'duration' && this.isDurationLocked()) return;

        this.changedFields.update((fields) => [...fields, field]);
        this.changedFieldsChange.emit(this.changedFields());
    }

    /**
     * @private
     * @description Sets the Duration field, leaving it blank while a bulk selection's duration is Mixed.
     * @param data - The values to seed from
     */
    private seedDuration(data: PlaylistSettingsData): void {
        const isBlank = this.bulkMode() && this.mixedFields().includes('duration');
        this.contentDurationFC.setValue(isBlank ? null : data.duration, { emitEvent: false });
    }

    /**
     * @private
     * @description Picks the Content Schedule option the given values stand for, falling back to No Schedule.
     * @param data - The values to seed from
     */
    private seedSchedule(data: PlaylistSettingsData): void {
        const schedule = data.schedule;
        const type = schedule?.type ?? 'default';

        this.isNewScheduleOpen.set(false);
        this.seededSchedule.set(type === 'custom' ? (schedule ?? null) : null);
        this.scheduleId.set(
            type === 'do-not-play'
                ? SCHEDULE_OFF
                : type === 'custom'
                  ? (schedule?.contentScheduleId ?? SCHEDULE_CUSTOM)
                  : SCHEDULE_NONE,
        );
    }

    /**
     * @private
     * @description Re-seeds every setting the user hasn't changed, once the bulk selection shrinks.
     * @param data - The remaining items' shared values
     * @param mixed - Settings that still differ across the remaining items
     */
    private reseedUnchangedFields(
        data: PlaylistSettingsData,
        mixed: PlaylistSettingsField[],
    ): void {
        if (!this.hasSeededInitialData) return;

        const changed = this.changedFields();
        if (!changed.includes('duration')) {
            const isBlank = mixed.includes('duration');
            this.contentDurationFC.setValue(isBlank ? null : data.duration, { emitEvent: false });
        }
        if (!changed.includes('fullscreen')) this.setFullscreen.set(data.setFullscreen);
        if (!changed.includes('play-where')) this.whitelistedLicenseIds.set([...data.licenses]);
        if (!changed.includes('schedule')) this.seedSchedule(data);

        this.emitChanges();
    }
}
