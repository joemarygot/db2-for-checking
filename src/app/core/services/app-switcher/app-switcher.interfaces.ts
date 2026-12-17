/** Availability of an app in the registry. */
export type ApiAppStatus = 'live' | 'beta' | 'hidden';

/** Category the registry groups apps into. */
export interface ApiAppCategory {
    /** Stable category id. */
    id: string;
    /** Display name. */
    name: string;
    /** Position of the category in the panel. */
    order: number;
}

/** One NTV360 app listed in the registry. */
export interface ApiRegistryApp {
    /** Stable id, never reused. Every app passes its own id as `currentAppId`. */
    id: string;
    /** Display name. */
    name: string;
    /** Id of the category the app belongs to. */
    category: string;
    /** Name from the shared icon set. */
    icon: string;
    /** Address of the app's logo; the tile shows the NTV360 logo when absent. Proposed field. */
    logo?: string;
    /** Whether the logo is a full-bleed square that fills the tile. Proposed field. */
    logoFill?: boolean;
    /** Whether the logo is light and needs a dark tile behind it. Proposed field. */
    logoOnDark?: boolean;
    /** Address of the app for the current environment. */
    url: string;
    /** Position of the app inside its category. */
    order: number;
    /** Whether the app is live, in beta or hidden. */
    status: ApiAppStatus;
}

/** Reply of the registry `GET /api/apps` call. */
export interface ApiAppRegistry {
    /** Categories in display order. */
    categories: ApiAppCategory[];
    /** Apps the signed-in user can open. */
    apps: ApiRegistryApp[];
    /** Favorites shown to a user who has not pinned any yet. */
    defaultFavorites: string[];
}

/** Reply of `GET /api/me/app-favorites`. */
export interface ApiAppFavorites {
    /** Pinned app ids, in order. */
    appIds: string[];
}

/** Body of `PUT /api/me/app-favorites`. */
export interface SaveAppFavoritesDto {
    /** Pinned app ids, in order. */
    appIds: string[];
}

/** Layout of the switcher panel. */
export type AppSwitcherVariant = 'grid' | 'list' | 'palette';

/** How a picked app opens. */
export type AppSwitcherOpenIn = 'same-tab' | 'new-tab';

/** Account details shown in the account strip. */
export interface AppSwitcherUser {
    /** Full name. */
    name: string;
    /** Role name. */
    role: string;
    /** Initials shown in the avatar. */
    initials: string;
}

/** One category with the apps left after search, ready to render. */
export interface UIAppGroup {
    /** Category id. */
    id: string;
    /** Category name. */
    name: string;
    /** Apps of the category. */
    apps: ApiRegistryApp[];
}
