import { TrendColorClass } from '@shared/interfaces';

/**
 * Default color class for stats based on trend: the design's red and green, each a 12% tint of its
 * own colour. Kept off the theme-mapped danger and accent classes so a trend stays red or green
 * in dark mode too.
 */
export const STAT_COLOR_CLASS: TrendColorClass = {
    up: 'text-success-main bg-success-main/[0.12]',
    down: 'text-danger-550 bg-danger-550/[0.12]',
};

/** Neutral badge for a trend that did not change (0%): grey text on a 12% tint, with no arrow. */
export const STAT_FLAT_TREND_CLASS: string =
    'text-primary-400 bg-primary-main/[0.12] rounded-[5px] px-2 py-1 font-normal';
