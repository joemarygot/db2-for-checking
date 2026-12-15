/** Third Party Imports */
import { ZoneData } from '@ntv360/component-pantry';

/**
 * Page size used when fetching an assigned playlist's contents.
 *
 * @remarks
 * The contents panel pulls a page at a time and reveals a Show More button while the
 * response reports `hasNextPage`.
 */
export const PLAYLIST_CONTENTS_PAGE_LIMIT = 30;

/**
 * Page size used when paging the dealer's playlists into the zone picker.
 */
export const DEALER_PLAYLISTS_PAGE_LIMIT = 30;

/**
 * Marker put on a picker option for a playlist created inline during this wizard.
 *
 * @remarks
 * Rides on the pantry option's `group` field — the only per-option slot the autocomplete
 * renders beside the label — and the step's SCSS restyles that span into a badge.
 */
export const NEW_PLAYLIST_OPTION_TAG = 'New';

/**
 * Geometry of a single preset zone (1920×1080 space), merged with the draft's
 * zone name to build the `ntv-template` preview.
 */
export type ZoneLayoutRect = Pick<
    ZoneData,
    'xPos' | 'yPos' | 'width' | 'height' | 'zIndex' | 'backgroundColor'
>;

/**
 * Hardcoded zone layouts keyed by the selected template's zone count.
 *
 * @remarks
 * Stand-in until the templates endpoint returns positional zones; the Assign
 * Playlist preview merges these rects with the draft's zone names in order
 * (index 0 = the template's main zone).
 */
export const ZONE_LAYOUT_PRESETS: Record<number, ZoneLayoutRect[]> = {
    1: [{ xPos: 0, yPos: 0, width: 1920, height: 1080, zIndex: 1, backgroundColor: '#1F3B4D' }],
    2: [
        { xPos: 0, yPos: 0, width: 1280, height: 1080, zIndex: 1, backgroundColor: '#6FAE3E' },
        { xPos: 1280, yPos: 0, width: 640, height: 1080, zIndex: 1, backgroundColor: '#A98B4F' },
    ],
    3: [
        { xPos: 768, yPos: 0, width: 1152, height: 1080, zIndex: 1, backgroundColor: '#6FAE3E' },
        { xPos: 0, yPos: 0, width: 768, height: 540, zIndex: 1, backgroundColor: '#A98B4F' },
        { xPos: 0, yPos: 540, width: 768, height: 540, zIndex: 1, backgroundColor: '#5FA98C' },
    ],
    4: [
        { xPos: 0, yPos: 0, width: 1280, height: 880, zIndex: 1, backgroundColor: '#6FAE3E' },
        { xPos: 1280, yPos: 0, width: 640, height: 440, zIndex: 1, backgroundColor: '#A98B4F' },
        { xPos: 1280, yPos: 440, width: 640, height: 440, zIndex: 1, backgroundColor: '#5FA98C' },
        { xPos: 0, yPos: 880, width: 1920, height: 200, zIndex: 1, backgroundColor: '#1F3B4D' },
    ],
};
