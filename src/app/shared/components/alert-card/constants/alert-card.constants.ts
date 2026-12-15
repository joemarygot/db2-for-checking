/** Local Imports */
import { AlertCardTone, AlertCardToneColors } from '../interfaces';

/** Icon and tile colors per tone, from the design's semantic colors at 12% for the tile */
export const ALERT_CARD_TONE_COLORS: Record<AlertCardTone, AlertCardToneColors> = {
    danger: { icon: '#E73535', tint: '#E735351F' },
    warning: { icon: '#FFA500', tint: '#FFA5001F' },
    info: { icon: '#095AF3', tint: '#095AF31F' },
    success: { icon: '#3ADB30', tint: '#3ADB301F' },
};

/** Border and label color of the action button */
export const ALERT_CARD_BUTTON_COLOR: string = '#586176';

/** Path of the shared icon sprite */
export const ALERT_CARD_SPRITE_PATH: string = 'assets/icons/icons-sprite.svg';
