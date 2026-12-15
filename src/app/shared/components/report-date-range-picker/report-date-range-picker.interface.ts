/** A complete reporting window, both ends picked */
export interface PickedDateRange {
    /** First day of the window */
    start: Date;
    /** Last day of the window, not earlier than `start` */
    end: Date;
}

/** One cell of the month grid */
export interface CalendarDay {
    /** The day, at local midnight */
    date: Date;
    /** Day of the month shown in the cell */
    label: number;
    /** Whether the day belongs to the month on show, rather than padding the first or last week */
    isCurrentMonth: boolean;
    /** Whether the day is today */
    isToday: boolean;
    /** Whether the day is the first of the picked window */
    isStart: boolean;
    /** Whether the day is the last of the picked window */
    isEnd: boolean;
    /** Whether the day falls inside the picked window, ends included */
    isInRange: boolean;
}
