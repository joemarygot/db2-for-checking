/** Local Imports */
import { UIAnnouncement, UIAnnouncer, UILegendItem, UINavItem } from './dashboard.interfaces';

/** Links of the side navigation. */
export const NAV_ITEMS: UINavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
    { id: 'audio', label: 'Audio Announcements', icon: 'broadcast' },
    { id: 'daily', label: 'Daily Schedule', icon: 'calendarClock' },
    { id: 'schedules', label: 'Schedules', icon: 'calendar' },
    { id: 'rooms', label: 'Room Booking', icon: 'door' },
    { id: 'tasks', label: 'Tasks', icon: 'listChecks' },
    { id: 'kb', label: 'Knowledge Base', icon: 'book', isExternal: true },
];

/** Version shown in the sidebar footer. */
export const APP_VERSION = 'v0.1.0';

/** Time zone the schedule is shown in. */
export const TIME_ZONE = 'Asia/Manila';

/** Entries of the calendar legend. */
export const LEGEND: UILegendItem[] = [
    { status: 'upcoming', label: 'Upcoming' },
    { status: 'played', label: 'Played' },
    { status: 'failed', label: 'Failed / Missed' },
    { status: 'paused', label: 'Paused' },
];

/** Short names of the week days, Sunday first. */
export const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Speaker device. Made-up data. */
export const ANNOUNCER: UIAnnouncer = {
    name: 'OfficeSpeaker',
    deviceId: 'office-pi-01',
    isConnected: true,
};

/** Repeating announcements. Made-up data. */
export const ANNOUNCEMENTS: UIAnnouncement[] = [
    {
        title: '5 PM closing reminder',
        audioName: '5 PM Closing Reminder',
        start: '17:00',
        minutes: 1,
        weekdays: [1, 2, 3, 4, 5],
        startsOn: '2026-11-30',
        detail: '5 PM Closing Reminder · Repeats',
        repeats: 2,
    },
    {
        title: 'Tap Out',
        audioName: 'Tap Out',
        start: '17:45',
        minutes: 1,
        weekdays: [1, 2, 3, 4, 5],
        startsOn: '2026-12-07',
        detail: 'Tap Out · Weekdays',
        repeats: 2,
    },
];
