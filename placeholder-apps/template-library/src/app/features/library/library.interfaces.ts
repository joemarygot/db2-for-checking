/** Layout drawn in a card's preview. */
export type UIThumbLayout = 'split' | 'promo' | 'photo';

/** Colour scheme of a card's preview. */
export type UIThumbTheme = 'navy' | 'cream' | 'forest' | 'slate' | 'plum' | 'white';

/** One service template in the library. */
export interface UITemplate {
    /** Template id. */
    id: string;
    /** Business name the template is built for. */
    name: string;
    /** Trade the template belongs to. */
    trade: string;
    /** Short description, may be empty. */
    description: string;
    /** Framework tag shown on the card, may be empty. */
    framework: string;
    /** Headline drawn in the preview. */
    headline: string;
    /** Layout of the preview. */
    layout: UIThumbLayout;
    /** Colours of the preview. */
    theme: UIThumbTheme;
}
