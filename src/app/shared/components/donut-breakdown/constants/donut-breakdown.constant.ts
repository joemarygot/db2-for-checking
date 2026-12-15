/** Slice colours handed out in order to items that bring none of their own. */
export const DONUT_BREAKDOWN_COLORS: readonly string[] = [
    '#A9DA5C',
    '#095AF3',
    '#FFAE00',
    '#F6284E',
    '#7017E6',
    '#C99EEF',
    '#D10BDB',
    '#FBFF00',
    '#00CED1',
    '#FF6347',
    '#32CD32',
    '#FFD700',
];

/** Colour of the single ring drawn while every value is zero. */
export const DONUT_BREAKDOWN_EMPTY_COLOR: string = '#e5e7eb';

/** Diameter of the donut, in pixels, until a consumer sets one. */
export const DONUT_BREAKDOWN_DEFAULT_SIZE: number = 180;

/** Size of the donut's hole as a percentage of its radius, until a consumer sets one. */
export const DONUT_BREAKDOWN_DEFAULT_HOLE_SIZE: number = 72;
