/** Third Party Imports */
import { ButtonConfig, StepData } from '@ntv360/component-pantry';

/** Brand-gradient fill for Next / Add Channels */
export const ADD_CHANNELS_PRIMARY_BUTTON: Partial<ButtonConfig> = { variant: 'primary' };

/**
 * Flat #E6E7EA fill for Previous. Routed through `color: 'custom'` with the gradient off — a
 * plain CSS background can't override the pantry's gradient.
 */
export const ADD_CHANNELS_SECONDARY_BUTTON: Partial<ButtonConfig> = {
    variant: 'primary',
    color: 'custom',
    customColor: '#e6e7ea',
    gradient: false,
};

/** Navy label on the flat Previous button (pantry takes the colour as a string input) */
export const ADD_CHANNELS_SECONDARY_TEXT_COLOR: string = '#091635';

/** Width of the Add Channels modal (Figma 900px) */
export const ADD_CHANNELS_MODAL_WIDTH: string = '900px';

/** Field the picker lists channels by */
export const ADD_CHANNELS_SORT_BY: string = 'channelName';

/** Channels fetched per page while scrolling the picker */
export const ADD_CHANNELS_PAGE_SIZE: number = 20;

/** Distance from the grid's bottom, in px, at which the next page starts loading */
export const ADD_CHANNELS_SCROLL_THRESHOLD_PX: number = 120;

/** Skeleton tiles shown while the first page loads — three rows of the five-column grid */
export const ADD_CHANNELS_SKELETONS: number[] = Array.from({ length: 15 }, (_, i) => i);

/** Wizard steps: pick channels, then confirm them */
export const ADD_CHANNELS_STEPS: StepData[] = [
    { id: '1', label: 'Select Channels' },
    { id: '2', label: 'Preview' },
];
