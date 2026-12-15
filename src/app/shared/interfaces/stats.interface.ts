/**
 * Main interface for the Stats Carcd component
 */

export interface StatsData {
    title: string;
    description: string;
    iconKey?: string;
    variant?: 'dark' | 'light';
    customColor?: {
        iconColor: string;
        bgColor: string;
    };
    total?: string;
    stats?: Stats[];
    showIcon?: boolean;
}

/** Either for just normal stat with  a label and value or a trend stat with a label, value and trend */
export type StatVariant = 'trend' | 'normal';

export interface Stats {
    label: string;
    value: string;
    colorClass?: string;
    labelColor?: string;
    /** Sprite icon key rendered before the label. Omit for a label-only stat. */
    iconKey?: string;
    variant?: StatVariant;
    trend?: {
        value?: 'up' | 'down';
        colorClass?: string;
    };
}

/**
 * Interface for the trend color class for stats
 */
export interface TrendColorClass {
    up: string;
    down: string;
}
