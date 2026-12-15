import { BusinessDayHours, HostStepperStep } from './create-host.interfaces';

/**
 * Id prefix for playlists created inline in the wizard but not yet persisted.
 *
 * @remarks
 * A zone assignment carrying an id with this prefix references a `createdPlaylists`
 * entry rather than a real playlist, so callers (contents fetch, final submit) can
 * tell the two apart.
 */
export const LOCAL_PLAYLIST_ID_PREFIX: string = 'local-playlist-';

/**
 * Default play duration, in seconds, for non-video content with no duration of its own.
 * Used in the Assign Playlist preview and sent on submit.
 */
export const DEFAULT_CONTENT_DURATION_SECONDS: number = 20;

/**
 * The four main steps of the host installation wizard, rendered in the sidebar stepper.
 *
 * @remarks
 * Labels and order mirror the legacy host-installation flow exactly:
 * Create a Host → Create Screen → Set Installation Date → Review Information.
 */
export const INSTALLATION_STEPS: HostStepperStep[] = [
    {
        id: 'create-host',
        subtitle: 'Step 1',
        label: 'Create a Host',
        description: 'Search a business or fill the host form manually',
    },
    {
        id: 'create-screen',
        subtitle: 'Step 2',
        label: 'Create a Screen',
        description: 'Set up the screen for this host, then assign playlists to its zones',
    },
    {
        id: 'set-installation',
        subtitle: 'Step 3',
        label: 'Set Installation Date',
        description: 'Schedule when each license gets installed',
    },
    {
        id: 'review-information',
        subtitle: 'Step 4',
        label: 'Review Information',
        description: 'Check everything before you submit',
    },
];

/**
 * Builds the default seven-day business-hours configuration.
 *
 * @remarks
 * Every day starts enabled with a single `09:00`→`17:00` window; a fresh array is
 * returned on each call so independent host drafts never share period references.
 *
 * @returns A new {@link BusinessDayHours} array, Sunday through Saturday.
 */
export function createDefaultBusinessHours(): BusinessDayHours[] {
    const days: { day: string; abbr: string }[] = [
        { day: 'Sunday', abbr: 'Sun' },
        { day: 'Monday', abbr: 'Mon' },
        { day: 'Tuesday', abbr: 'Tue' },
        { day: 'Wednesday', abbr: 'Wed' },
        { day: 'Thursday', abbr: 'Thu' },
        { day: 'Friday', abbr: 'Fri' },
        { day: 'Saturday', abbr: 'Sat' },
    ];

    return days.map(({ day, abbr }) => ({
        day,
        abbr,
        enabled: false,
        is24Hours: false,
        periods: [{ open: '09:00', close: '17:00' }],
    }));
}

/** Full day name → the short key the API's `businessHours` JSON is keyed by. */
export const BUSINESS_HOURS_DAY_KEYS: Record<string, string> = {
    Sunday: 'sun',
    Monday: 'mon',
    Tuesday: 'tue',
    Wednesday: 'wed',
    Thursday: 'thu',
    Friday: 'fri',
    Saturday: 'sat',
};
