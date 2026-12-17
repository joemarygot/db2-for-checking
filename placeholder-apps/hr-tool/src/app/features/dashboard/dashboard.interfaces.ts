/** Local Imports */
import { IconName } from '../../shared/icon/icon.constants';

/** One link of the side navigation. */
export interface UINavItem {
    /** Page id. */
    id: string;
    /** Text of the link. */
    label: string;
    /** Icon before the text. */
    icon: IconName;
    /** Whether the link opens another site. */
    isExternal?: boolean;
}

/** State of one scheduled announcement on a day. */
export type UIRunStatus = 'upcoming' | 'played' | 'failed' | 'paused';

/** One entry of the calendar legend. */
export interface UILegendItem {
    /** State the entry explains. */
    status: UIRunStatus;
    /** Text of the entry. */
    label: string;
}

/** One cell of the month grid. */
export interface UICalendarDay {
    /** Date the cell stands for. */
    date: Date;
    /** Day of the month. */
    day: number;
    /** Whether the day belongs to the shown month. */
    isInMonth: boolean;
    /** Whether the day is today. */
    isToday: boolean;
    /** One state per announcement that runs that day. */
    runs: UIRunStatus[];
}

/** An announcement that repeats on a schedule. */
export interface UIAnnouncement {
    /** Short name. */
    title: string;
    /** Name of the audio file. */
    audioName: string;
    /** Start time, 24-hour "HH:mm". */
    start: string;
    /** Length in minutes. */
    minutes: number;
    /** Days of the week it runs on, 0 = Sunday. */
    weekdays: number[];
    /** First date it runs on, "YYYY-MM-DD". */
    startsOn: string;
    /** Text under the title in the today list. */
    detail: string;
    /** How many times the audio plays. */
    repeats: number;
}

/** One row of the today list. */
export interface UITodayRow {
    /** Time range, e.g. "5:00 PM – 5:01 PM". */
    timeRange: string;
    /** Short name. */
    title: string;
    /** Text under the title. */
    detail: string;
    /** State of the run. */
    status: UIRunStatus;
}

/** The speaker device that plays announcements. */
export interface UIAnnouncer {
    /** Display name. */
    name: string;
    /** Device id. */
    deviceId: string;
    /** Whether the device is connected. */
    isConnected: boolean;
}
