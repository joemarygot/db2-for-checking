/** Local Imports */
import { SingleUserTab } from './single-user.interfaces';

/** Path to the shared SVG sprite used by this screen */
export const SINGLE_USER_ICONS_SPRITE_PATH = 'assets/icons/icons-sprite.svg';

/** Tabs for every role except Dealer Admin. */
export const SINGLE_USER_TABS: SingleUserTab[] = [
    { label: 'Profile', key: 'profile' },
    { label: 'Activity', key: 'activity' },
];

/** Tabs for a Dealer Admin, who also manages a list of dealers. */
export const SINGLE_USER_DEALER_ADMIN_TABS: SingleUserTab[] = [
    { label: 'Profile', key: 'profile' },
    { label: 'Dealers', key: 'dealers' },
    { label: 'Activity', key: 'activity' },
];

/** Rows the Dealers tab shows per Show More. */
export const SINGLE_USER_DEALERS_PAGE_SIZE: number = 10;

/** Longest contact number a user can have, in digits. */
export const SINGLE_USER_CONTACT_MAX_LENGTH: number = 10;

/** Image types accepted for a new profile photo. */
export const SINGLE_USER_AVATAR_MIME_TYPES: string[] = ['image/jpeg', 'image/jpg', 'image/png'];
