/** Third Party Imports */
import { DropdownOption } from '@ntv360/component-pantry';

/** Local Imports */
import { DealerAdPeriod } from '../interfaces/dealer-overview.interfaces';

/** Path of the shared icon sprite. */
export const OVERVIEW_SPRITE_PATH: string = 'assets/icons/icons-sprite.svg';

/** Short month names, in order. */
export const OVERVIEW_MONTHS: readonly string[] = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
];

/** Chart style options of Network Growth. */
export const OVERVIEW_CHART_TYPES: DropdownOption[] = [
    { label: 'Line chart', value: 'line' },
    { label: 'Bar chart', value: 'bar' },
];

/** Period options of the Ad plays card. */
export const OVERVIEW_AD_PERIODS: DropdownOption[] = [
    { label: 'This week', value: 'week' },
    { label: 'Last week', value: 'last-week' },
    { label: 'This month', value: 'month' },
    { label: 'Last 30 days', value: 'last-30' },
    { label: 'Custom range', value: 'custom' },
];

/** What each period is compared with. */
export const OVERVIEW_AD_COMPARISONS: Record<DealerAdPeriod, string> = {
    week: 'vs last week',
    'last-week': 'vs the week before',
    month: 'vs the days just before',
    'last-30': 'vs previous 30 days',
    custom: 'vs the days just before',
};

/** Sort tabs of the Ad plays chart. */
export const OVERVIEW_AD_TABS: { label: string }[] = [
    { label: 'Most plays' },
    { label: 'Biggest drops' },
];

/** Bars shown in the Ad plays chart. */
export const OVERVIEW_AD_BAR_COUNT: number = 5;

/** Summary card icons and colours. */
export const OVERVIEW_CARD_STYLES = {
    screens: { iconKey: 'tv-regular', iconColor: '#8E0064', bgColor: '#8E00641F' },
    hosts: { iconKey: 'host', iconColor: '#095AF3', bgColor: '#095AF31F' },
    advertisers: { iconKey: 'ads', iconColor: '#26A69A', bgColor: '#26A69A1F' },
} as const;

/** Colours of the Content Status bar, one per source, light to dark. */
export const OVERVIEW_CONTENT_SHADES: readonly string[] = [
    'bg-success-100',
    'bg-success-200',
    'bg-success-300',
    'bg-success-400',
    'bg-success-500',
];
