import type { ButtonVariant } from '@ntv360/component-pantry';

import type { UiScheduleTone } from '@features/playlists/utils/schedule-status.util';

/** One action button of the Media Contents toolbar: Mark All, Bulk Modify or Bulk Delete. */
export interface UiPlaylistToolbarAction {
    /** Stable key; also the suffix of the button's `data-testid` (`single-playlist-<id>`). */
    id: string;
    /** Text shown on the button. */
    label: string;
    /** Id of the icon in the shared SVG sprite. */
    icon: string;
    /** Pantry variant the button is bound to. */
    variant: ButtonVariant;
    /** Filled look once armed: navy, or red for a destructive action. `null` leaves it idle. */
    solid: 'navy' | 'danger' | null;
    /** Whether the button is currently disabled. */
    disabled: boolean;
    /** Handler for a click, for actions that already do something. */
    onClick?: () => void;
}

/** One entry of the schedule colour legend in the Media Contents header. */
export interface UiScheduleLegendItem {
    /** Stable key; also the suffix of the item's `data-testid`. */
    id: string;
    /** Text shown beside the dot. */
    label: string;
    /** Explanation shown as a tooltip. */
    tip: string;
    /** Schedule tone whose colour the dot takes. */
    tone: UiScheduleTone;
}
