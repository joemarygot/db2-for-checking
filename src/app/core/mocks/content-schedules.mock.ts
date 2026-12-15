/** Core Imports */
import {
    ApiContentSchedule,
    ContentScheduleRepeat,
    CreateContentScheduleDto,
} from '@core/services/content-schedules/content-schedules.interfaces';

/** Local Imports */
import { MockRoute } from './mock-backend.types';
import { createStore, list, MockStore, single } from './mock-backend.util';

/**
 * Formats a date as `YYYY-MM-DD` in local time.
 *
 * @param date - The date.
 * @returns The day.
 */
function toDay(date: Date): string {
    const pad = (n: number): string => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * The next Saturday from today, or today when it is one.
 *
 * @returns The day, `YYYY-MM-DD`.
 */
function nextSaturday(): string {
    const date = new Date();
    date.setDate(date.getDate() + ((6 - date.getDay() + 7) % 7));
    return toDay(date);
}

/**
 * Builds one seeded schedule starting today (or on the given day).
 *
 * @param id - Schedule id.
 * @param name - Schedule name.
 * @param repeat - How it repeats.
 * @param startTime - Daily start, `HH:mm`.
 * @param endTime - Daily end, `HH:mm`.
 * @param day - First day, `YYYY-MM-DD`; today when omitted.
 * @returns The schedule.
 */
function seed(
    id: string,
    name: string,
    repeat: ContentScheduleRepeat,
    startTime: string,
    endTime: string,
    day: string = toDay(new Date()),
): ApiContentSchedule {
    return {
        contentScheduleId: id,
        name,
        repeat,
        startDate: day,
        endDate: day,
        startTime,
        endTime,
        createdAt: new Date().toISOString(),
    };
}

/** In-memory saved-schedule store. */
const SCHEDULE_STORE: MockStore<ApiContentSchedule> = createStore<ApiContentSchedule>(
    [
        seed('sch-bh', 'Business Hours (Mon-Fri)', 'weekdays', '09:00', '17:00'),
        seed('sch-wp', 'Weekend Promo', 'weekly', '10:00', '18:00', nextSaturday()),
        seed('sch-br', 'Breakfast Rush', 'weekdays', '06:00', '10:00'),
        seed('sch-ls', 'Lunch Special', 'daily', '11:00', '14:00'),
        seed('sch-hh', 'Happy Hour', 'weekdays', '16:00', '19:00'),
        seed('sch-ln', 'Late Night', 'weekdays', '21:00', '24:00'),
    ],
    'contentScheduleId',
);

/** Mock routes for saved content schedules. */
export const CONTENT_SCHEDULES_MOCK_ROUTES: MockRoute[] = [
    {
        method: 'GET',
        path: '/api/content-schedules',
        handler: () => list(SCHEDULE_STORE.all()),
    },
    {
        method: 'POST',
        path: '/api/content-schedules',
        handler: (req) => {
            const body = req.body as CreateContentScheduleDto;
            return single(
                SCHEDULE_STORE.create({
                    contentScheduleId: `sch-${Date.now().toString(36)}`,
                    ...body,
                    createdAt: new Date().toISOString(),
                }),
            );
        },
    },
];
