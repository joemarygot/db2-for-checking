/** Angular Imports */
import { CdkConnectedOverlay, ConnectedPosition } from '@angular/cdk/overlay';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
    Component,
    computed,
    DestroyRef,
    inject,
    input,
    OnInit,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/** Third Party Imports */
import { DatePicker } from '@ntv360/component-pantry';
import { catchError, filter, forkJoin, fromEvent, of } from 'rxjs';

/** Core Imports */
import { ApiContentSchedule } from '@core/services/content-schedules/content-schedules.interfaces';
import { ContentSchedulesService } from '@core/services/content-schedules/content-schedules.service';
import { PlaylistsService } from '@core/services/playlists/playlists.service';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';
import { withLoading } from '@shared/utils';

/** Local Imports */
import { UiPlaylistCard } from '@features/playlists/interfaces';
import {
    addDays,
    formatMinutes,
    getPlayWindow,
    getScheduleStatus,
    isPlayingAt,
    readContentSchedule,
    SCHEDULE_REPEATS,
    shortScheduleText,
    toIsoDay,
    UiContentScheduleState,
} from '@features/playlists/utils/content-schedule.util';
import { mapPlaylistContentsToCards } from '@features/playlists/utils/playlist-card.util';

/** Calendar views. */
export type UiCalendarView = 'day' | 'week' | 'month';

/** Colour a content's bars take: its schedule status, Do Not Play, or no schedule. */
export type UiCalendarStatus = 'active' | 'upcoming' | 'expired' | 'off' | 'none';

/** One content of the playlist, in play order. */
export interface UiCalendarRow {
    /** Playlist-content id. */
    key: string;
    /** Position in the playlist. */
    position: number;
    /** Content or Block name. */
    title: string;
    /** Thumbnail URL; empty when there is none. */
    image: string;
    /** Saved schedule name, `Custom`, `No Schedule` or `Do Not Play`. */
    scheduleName: string;
    /** Caption under the name. */
    caption: string;
    /** How the content is scheduled. */
    state: UiContentScheduleState;
    /** Bar colour. */
    status: UiCalendarStatus;
    /** Whether it is playing right now. */
    isPlaying: boolean;
    /** Whether the row is a block. */
    isBlock: boolean;
    /** How many contents the block holds; 0 for anything else. */
    itemCount: number;
}

/** What one content shows on one day. */
export interface UiCalendarTrack {
    /** All day with no schedule, a bar, not on that day, or Do Not Play. */
    kind: 'all' | 'bar' | 'none' | 'off';
    /** Bar start, as a percentage of the day. */
    left: number;
    /** Bar length, as a percentage of the day. */
    width: number;
    /** Bar text, eg. `9 AM - 5 PM`. */
    label: string;
}

/** One day of the month view. */
export interface UiCalendarMonthDay {
    /** The day, `YYYY-MM-DD`. */
    key: string;
    /** The date. */
    date: Date;
    /** Whether the day belongs to another month. */
    isOut: boolean;
    /** Whether the day is today. */
    isToday: boolean;
    /** One-off and weekly contents shown as chips. */
    chips: { key: string; title: string; status: UiCalendarStatus; tip: string }[];
    /** Recurring and all-day counts, eg. `3 recurring · 2 all day`. */
    summary: string;
}

/** A group of the day pop-up: contents sharing a recurring window, or the all-day ones. */
export interface UiCalendarPopGroup {
    /** Group key. */
    key: string;
    /** Start time, or empty for the all-day group. */
    time: string;
    /** Schedule name, or `All Day`. */
    name: string;
    /** Repeat label, or `always in rotation`. */
    repeat: string;
    /** Colour of the start time. */
    status: UiCalendarStatus;
    /** Contents in the group. */
    rows: UiCalendarRow[];
}

/** Short weekday names, Sunday first. */
const DOW: string[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Short month names. */
const MONTHS_SHORT: string[] = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
];

/** Full month names. */
const MONTHS_LONG: string[] = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
];

/** Contents loaded for the calendar. */
const CALENDAR_FETCH_LIMIT: number = 500;

/** Legend entries, in the design's order. */
const LEGEND: { status: UiCalendarStatus; label: string }[] = [
    { status: 'active', label: 'Active' },
    { status: 'upcoming', label: 'In Queue' },
    { status: 'expired', label: 'Expired' },
    { status: 'none', label: 'No schedule' },
];

/** Where the day pop-up opens: under its day, lined up on the left, or on the right when there is no room; above the day when there is no room below. */
const POP_POSITIONS: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 6 },
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 6 },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -6 },
    { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -6 },
];

/**
 * Spells a day as `Dec 10`.
 *
 * @param date - The day.
 * @returns The day.
 */
function monthDay(date: Date): string {
    return `${MONTHS_SHORT[date.getMonth()]} ${date.getDate()}`;
}

/**
 * Text of a bar, eg. `9 AM - 5 PM`, or `All Day` for the whole day.
 *
 * @param from - Start in minutes.
 * @param to - End in minutes.
 * @returns The text.
 */
function barText(from: number, to: number): string {
    return from === 0 && to >= 1440
        ? 'All Day'
        : `${formatMinutes(from, true)} - ${formatMinutes(to, true)}`;
}

/**
 * What a content shows on one day.
 *
 * @param row - The content.
 * @param date - The day.
 * @returns The track.
 */
function trackOf(row: UiCalendarRow, date: Date): UiCalendarTrack {
    const empty = { left: 0, width: 0, label: '' };
    if (row.state.kind === 'none') return { kind: 'all', ...empty, label: 'All Day' };
    if (row.state.kind === 'off') return { kind: 'off', ...empty };

    const slot = getPlayWindow(row.state.window, date);
    if (!slot) return { kind: 'none', ...empty };
    return {
        kind: 'bar',
        left: (slot.from / 1440) * 100,
        width: ((slot.to - slot.from) / 1440) * 100,
        label: barText(slot.from, slot.to),
    };
}

/** The playlist's Calendar tab: every content in play order against a day, a week or a month. */
@Component({
    selector: 'app-playlist-calendar',
    standalone: true,
    imports: [CdkConnectedOverlay, DatePicker, NgTemplateOutlet],
    templateUrl: './playlist-calendar.component.html',
    styleUrl: './playlist-calendar.component.scss',
})
export class PlaylistCalendarComponent implements OnInit {
    /** Playlist whose contents are drawn. */
    public playlistId = input<string>('');

    /** Playlist name, heading the day pop-up. */
    public playlistName = input<string>('');

    /** Playlist endpoints. */
    private playlistsService = inject(PlaylistsService);

    /** Saved schedules endpoint. */
    private contentSchedulesService = inject(ContentSchedulesService);

    /** Ties subscriptions and the clock to the component's lifetime. */
    private destroyRef = inject(DestroyRef);

    /** Whether the contents are loading. */
    public isLoading = signal<boolean>(false);

    /** The playlist's contents as cards. */
    private cards = signal<UiPlaylistCard[]>([]);

    /** Saved schedules, for the names under each content. */
    private savedSchedules = signal<ApiContentSchedule[]>([]);

    /** The current moment; ticks every minute. */
    public now = signal<Date>(new Date());

    /** Picked view. */
    public view = signal<UiCalendarView>('week');

    /** Day the view is anchored on. */
    public anchor = signal<Date>(addDays(new Date(), 0));

    /** Day pop-up of the month view, and the button it hangs from. */
    public popDay = signal<{ date: Date; origin: HTMLElement } | null>(null);

    /** The day pop-up's overlay, moved along with its day when the page scrolls. */
    private popOverlay = viewChild(CdkConnectedOverlay);

    /** The page document, listened to for scrolling. */
    private document = inject(DOCUMENT);

    /** View buttons. */
    public readonly views: { value: UiCalendarView; label: string }[] = [
        { value: 'day', label: 'Day' },
        { value: 'week', label: 'Week' },
        { value: 'month', label: 'Month' },
    ];

    /** Legend entries. */
    public readonly legend = LEGEND;

    /** Weekday headers of the month view. */
    public readonly weekdayNames: string[] = DOW;

    /** Day pop-up positions. */
    public readonly popPositions: ConnectedPosition[] = POP_POSITIONS;

    /** Path to the global SVG sprite. */
    public readonly spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon key map for `<use href>` references. */
    public readonly icons = SVG_ICONS;

    /** Hour marks of the week view's day headers. */
    public readonly weekTicks = [0, 6, 12, 18].map((h) => ({
        left: (h * 60 * 100) / 1440,
        label: formatMinutes(h * 60, true),
    }));

    /** Hour marks of the day view. */
    public readonly dayTicks = [0, 3, 6, 9, 12, 15, 18, 21].map((h) => ({
        left: (h * 60 * 100) / 1440,
        label: formatMinutes(h * 60, true),
    }));

    /** Every content, in play order. */
    public rows = computed<UiCalendarRow[]>(() => {
        const now = this.now();
        const names = new Map(
            this.savedSchedules().map((s) => [s.contentScheduleId, s.name] as const),
        );

        return this.cards().map((card, i) => {
            const isSlot = card.kind === 'single' && !!card.isSlot;
            const state: UiContentScheduleState = isSlot
                ? { kind: 'none' }
                : readContentSchedule(card.schedule);
            const scheduleName =
                state.kind === 'none'
                    ? 'No Schedule'
                    : state.kind === 'off'
                      ? 'Do Not Play'
                      : (state.contentScheduleId && names.get(state.contentScheduleId)) || 'Custom';
            const caption = isSlot
                ? 'Slot · waiting for content'
                : `${scheduleName} · ${
                      state.kind === 'none'
                          ? 'always in rotation'
                          : state.kind === 'off'
                            ? 'never plays'
                            : shortScheduleText(state.window)
                  }`;

            return {
                key: card.id,
                position: i + 1,
                title: isSlot ? 'Empty slot' : card.name,
                image: card.kind === 'single' ? card.thumbnail : (card.items[0]?.thumbnail ?? ''),
                scheduleName,
                caption,
                state,
                status: state.kind === 'window' ? getScheduleStatus(state.window, now) : state.kind,
                isPlaying: !isSlot && isPlayingAt(state, now),
                isBlock: card.kind === 'block',
                itemCount: card.kind === 'block' ? card.items.length : 0,
            };
        });
    });

    /** How many contents are playing now. */
    public playingCount = computed<number>(() => this.rows().filter((r) => r.isPlaying).length);

    /** The seven days of the anchored week, Sunday first. */
    public weekDays = computed<Date[]>(() => {
        const anchor = this.anchor();
        const sunday = addDays(anchor, -anchor.getDay());
        return Array.from({ length: 7 }, (_, i) => addDays(sunday, i));
    });

    /** Day headers of the week view. */
    public weekHeaders = computed<{ key: string; name: string; day: string; isToday: boolean }[]>(
        () => {
            const today = toIsoDay(this.now());
            return this.weekDays().map((date) => ({
                key: toIsoDay(date),
                name: DOW[date.getDay()],
                day: monthDay(date),
                isToday: toIsoDay(date) === today,
            }));
        },
    );

    /** Week view rows, each with one track per day. */
    public weekGrid = computed<{ row: UiCalendarRow; tracks: UiCalendarTrack[] }[]>(() => {
        const days = this.weekDays();
        return this.rows().map((row) => ({ row, tracks: days.map((d) => trackOf(row, d)) }));
    });

    /** Day view rows, each with its track on the anchored day. */
    public dayGrid = computed<{ row: UiCalendarRow; track: UiCalendarTrack }[]>(() => {
        const anchor = this.anchor();
        return this.rows().map((row) => ({ row, track: trackOf(row, anchor) }));
    });

    /** Whether the anchored day is today. */
    public isAnchorToday = computed<boolean>(
        () => toIsoDay(this.anchor()) === toIsoDay(this.now()),
    );

    /** Index of today in the week, or -1. */
    public todayIndex = computed<number>(() => this.weekHeaders().findIndex((d) => d.isToday));

    /** Where the Now line sits, as a percentage of the day. */
    public nowLeft = computed<number>(() => {
        const now = this.now();
        return ((now.getHours() * 60 + now.getMinutes()) / 1440) * 100;
    });

    /** Range label beside the arrows. */
    public rangeLabel = computed<string>(() => {
        const anchor = this.anchor();
        if (this.view() === 'month')
            return `${MONTHS_LONG[anchor.getMonth()]} ${anchor.getFullYear()}`;

        const days = this.weekDays();
        return `${monthDay(days[0])} - ${monthDay(days[6])}, ${days[6].getFullYear()}`;
    });

    /** Days of the month view, from the Sunday on or before the 1st. */
    public monthDays = computed<UiCalendarMonthDay[]>(() => {
        const anchor = this.anchor();
        const today = toIsoDay(this.now());
        const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
        const start = addDays(first, -first.getDay());
        const length = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
        const weeks = Math.ceil((first.getDay() + length) / 7);
        const rows = this.rows();

        return Array.from({ length: weeks * 7 }, (_, i) => {
            const date = addDays(start, i);
            const isOut = date.getMonth() !== anchor.getMonth();
            const chips: UiCalendarMonthDay['chips'] = [];
            let recurring = 0;
            let allDay = 0;

            if (!isOut) {
                for (const row of rows) {
                    const track = trackOf(row, date);
                    if (track.kind === 'all') allDay++;
                    if (track.kind !== 'bar' || row.state.kind !== 'window') continue;

                    const repeat = row.state.window.repeat;
                    if (repeat === 'weekly' || repeat === 'none') {
                        chips.push({
                            key: row.key,
                            title: row.title,
                            status: row.status,
                            tip: `${row.title} · ${track.label}`,
                        });
                    } else {
                        recurring++;
                    }
                }
            }

            return {
                key: toIsoDay(date),
                date,
                isOut,
                isToday: toIsoDay(date) === today,
                chips,
                summary: [
                    recurring ? `${recurring} recurring` : '',
                    allDay ? `${allDay} all day` : '',
                ]
                    .filter(Boolean)
                    .join(' · '),
            };
        });
    });

    /** Title of the day pop-up. */
    public popTitle = computed<string>(() => {
        const pop = this.popDay();
        if (!pop) return '';
        const name = this.playlistName();
        return `${name ? `${name} ` : ''}${monthDay(pop.date)}`;
    });

    /** Groups of the day pop-up: recurring windows by start time, then the all-day contents. */
    public popGroups = computed<UiCalendarPopGroup[]>(() => {
        const pop = this.popDay();
        if (!pop) return [];

        const groups = new Map<string, UiCalendarPopGroup & { from: number }>();
        const allDay: UiCalendarRow[] = [];

        for (const row of this.rows()) {
            if (row.state.kind === 'none') {
                allDay.push(row);
                continue;
            }
            if (row.state.kind !== 'window') continue;

            const window = row.state.window;
            if (window.repeat === 'weekly' || window.repeat === 'none') continue;
            const slot = getPlayWindow(window, pop.date);
            if (!slot) continue;

            const key = `${window.t1}|${window.t2}|${window.repeat}`;
            const group = groups.get(key) ?? {
                key,
                from: slot.from,
                time: formatMinutes(slot.from, true),
                name: row.scheduleName,
                repeat:
                    SCHEDULE_REPEATS.find((r) => r.key === window.repeat)?.label.replace(
                        / \(.*\)/,
                        '',
                    ) ?? 'Custom',
                status: row.status,
                rows: [],
            };
            group.rows.push(row);
            groups.set(key, group);
        }

        const sorted: UiCalendarPopGroup[] = [...groups.values()].sort((a, b) => a.from - b.from);
        if (allDay.length) {
            sorted.push({
                key: 'all-day',
                time: '',
                name: 'All Day',
                repeat: 'always in rotation',
                status: 'none',
                rows: allDay,
            });
        }
        return sorted;
    });

    /** Count line under the pop-up title. */
    public popSummary = computed<string>(() => {
        const groups = this.popGroups();
        const recurring = groups
            .filter((g) => g.key !== 'all-day')
            .reduce((n, g) => n + g.rows.length, 0);
        const allDay = groups.find((g) => g.key === 'all-day')?.rows.length ?? 0;
        return [
            recurring ? `${recurring} recurring schedule${recurring === 1 ? '' : 's'}` : '',
            allDay ? `${allDay} always in rotation` : '',
        ]
            .filter(Boolean)
            .join(' · ');
    });

    /** Loads the contents and saved schedules, and starts the minute clock. */
    ngOnInit(): void {
        this.loadContents();

        const timer = setInterval(() => this.now.set(new Date()), 60_000);
        this.destroyRef.onDestroy(() => clearInterval(timer));

        // The page scrolls inside the layout, not the window, so the overlay's own scroll
        // handling never sees it; listen in the capture phase to hear every scroller.
        fromEvent<Event>(this.document, 'scroll', { capture: true, passive: true })
            .pipe(
                filter(() => !!this.popDay()),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((event) => this.onPageScroll(event));
    }

    /**
     * Keeps the day pop-up on its day while the page scrolls, and closes it once the day has
     * scrolled out of view.
     *
     * @param event - The scroll.
     */
    private onPageScroll(event: Event): void {
        const origin = this.popDay()?.origin;
        if (!origin) return;

        const scroller = event.target instanceof Element ? event.target : null;
        const view = scroller?.getBoundingClientRect() ?? {
            top: 0,
            bottom: window.innerHeight,
        };
        const day = origin.getBoundingClientRect();
        if (day.bottom < view.top || day.top > view.bottom) {
            this.popDay.set(null);
            return;
        }
        this.popOverlay()?.overlayRef?.updatePosition();
    }

    /**
     * Switches the view.
     *
     * @param view - The picked view.
     */
    public onViewChange(view: UiCalendarView): void {
        this.popDay.set(null);
        this.view.set(view);
    }

    /**
     * Moves back or forward a day, a week or a month.
     *
     * @param step - `-1` for back, `1` for forward.
     */
    public onStep(step: number): void {
        const anchor = this.anchor();
        this.popDay.set(null);
        if (this.view() === 'month') {
            this.anchor.set(new Date(anchor.getFullYear(), anchor.getMonth() + step, 1));
            return;
        }
        this.anchor.set(addDays(anchor, step * (this.view() === 'week' ? 7 : 1)));
    }

    /**
     * Sets the day of the day view.
     *
     * @param date - The picked day.
     */
    public onDayPicked(date: Date): void {
        this.anchor.set(addDays(date, 0));
    }

    /**
     * Opens the day pop-up from a month cell, or closes it when it is already open there.
     *
     * @param day - The month cell.
     * @param event - The click.
     */
    public onOpenPop(day: UiCalendarMonthDay, event: MouseEvent): void {
        const current = this.popDay();
        if (current && toIsoDay(current.date) === day.key) {
            this.popDay.set(null);
            return;
        }
        this.popDay.set({ date: day.date, origin: event.currentTarget as HTMLElement });
    }

    /**
     * Closes the day pop-up on a click outside it, ignoring the button it hangs from.
     *
     * @param event - The click.
     */
    public onPopOutsideClick(event: MouseEvent): void {
        const origin = this.popDay()?.origin;
        if (origin?.contains(event.target as Node)) return;
        this.popDay.set(null);
    }

    /**
     * Spells a day the way the date picker's trigger does.
     *
     * @param date - The day.
     * @returns The day as `MM / DD / YYYY`.
     */
    public formatPickerDate(date: Date): string {
        const pad = (n: number): string => String(n).padStart(2, '0');
        return `${pad(date.getMonth() + 1)} / ${pad(date.getDate())} / ${date.getFullYear()}`;
    }

    /** Loads the playlist's contents in play order and the saved schedules. */
    private loadContents(): void {
        const playlistId = this.playlistId();
        if (!playlistId) return;

        forkJoin({
            contents: this.playlistsService
                .getPlaylistContents(playlistId, {
                    limit: CALENDAR_FETCH_LIMIT,
                    page: 1,
                    sortBy: 'sequence',
                    sortOrder: 'ASC',
                })
                .pipe(catchError(() => of(null))),
            schedules: this.contentSchedulesService.getAll().pipe(catchError(() => of([]))),
        })
            .pipe(withLoading(this.isLoading), takeUntilDestroyed(this.destroyRef))
            .subscribe(({ contents, schedules }) => {
                this.savedSchedules.set(schedules);
                this.cards.set(mapPlaylistContentsToCards(contents?.data?.playlistContents ?? []));
            });
    }
}
