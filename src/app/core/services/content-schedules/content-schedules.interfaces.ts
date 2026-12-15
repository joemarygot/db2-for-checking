/** How a saved content schedule repeats after its first occurrence. */
export type ContentScheduleRepeat = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';

/** A saved content schedule offered in the Content Schedule dropdown (proposed contract). */
export interface ApiContentSchedule {
    /** Schedule id */
    contentScheduleId: string;
    /** Name shown in the dropdown, e.g. `Business Hours (Mon-Fri)` */
    name: string;
    /** How the schedule repeats */
    repeat: ContentScheduleRepeat;
    /** First day it plays, `YYYY-MM-DD` */
    startDate: string;
    /** Last day of the first occurrence, `YYYY-MM-DD` */
    endDate: string;
    /** Daily start time, `HH:mm` */
    startTime: string;
    /** Daily end time, `HH:mm`; `24:00` runs to midnight */
    endTime: string;
    /** ISO creation timestamp */
    createdAt: string;
}

/** Body for `POST /api/content-schedules` (proposed contract). */
export interface CreateContentScheduleDto {
    /** Name shown in the dropdown */
    name: string;
    /** How the schedule repeats */
    repeat: ContentScheduleRepeat;
    /** First day it plays, `YYYY-MM-DD` */
    startDate: string;
    /** Last day of the first occurrence, `YYYY-MM-DD` */
    endDate: string;
    /** Daily start time, `HH:mm` */
    startTime: string;
    /** Daily end time, `HH:mm` */
    endTime: string;
}
