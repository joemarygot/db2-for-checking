/** Angular Imports */
import { Component, computed, input } from '@angular/core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import {
    describeSchedule,
    formatMinutes,
    formatShortDay,
    getNextShowing,
    getPreviewCells,
    getScheduleStatus,
    SCHEDULE_WEEK_DAYS,
    UiSchedulePreviewCell,
    UiScheduleStatus,
    UiScheduleWindow,
} from '@features/playlists/utils/content-schedule.util';

/** Card with a schedule's summary, a two-week calendar of the days it plays and its next showing. */
@Component({
    selector: 'app-schedule-preview',
    standalone: true,
    templateUrl: './schedule-preview.component.html',
    styleUrl: './schedule-preview.component.scss',
})
export class SchedulePreviewComponent {
    /** The schedule to preview. */
    public schedule = input.required<UiScheduleWindow>();

    /** Today; the current time unless a test pins it. */
    public now = input<Date>(new Date());

    /** Weekday headers, Monday first. */
    public readonly weekDays: string[] = SCHEDULE_WEEK_DAYS;

    /** Path to the global SVG sprite. */
    public readonly spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon key map for `<use href>` references. */
    public readonly icons = SVG_ICONS;

    /** Plain-language summary. */
    public summary = computed<string>(() => describeSchedule(this.schedule()));

    /** Status that colours the days it plays. */
    public status = computed<UiScheduleStatus>(() =>
        getScheduleStatus(this.schedule(), this.now()),
    );

    /** The fourteen calendar days. */
    public cells = computed<UiSchedulePreviewCell[]>(() =>
        getPreviewCells(this.schedule(), this.now()),
    );

    /** Next showing line, or `Not scheduled`. */
    public nextShowing = computed<string>(() => {
        const next = getNextShowing(this.schedule(), this.now());
        return next
            ? `${formatShortDay(next.day)}, ${formatMinutes(next.from)} - ${formatMinutes(next.to)}`
            : 'Not scheduled';
    });
}
