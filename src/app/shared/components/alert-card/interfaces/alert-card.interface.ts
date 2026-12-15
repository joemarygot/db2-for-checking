/** Color family of an alert card's icon tile */
export type AlertCardTone = 'danger' | 'warning' | 'info' | 'success';

/** Icon and tile colors of one tone */
export interface AlertCardToneColors {
    /** Icon color */
    icon: string;
    /** Icon tile background color */
    tint: string;
}
