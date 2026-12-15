import { GraphConfig, GraphVariant } from '@ntv360/component-pantry';

/**
 * Placeholder widths for the license-info grid's loading state.
 *
 * @remarks One entry per field the grid renders, in the order they appear. The widths approximate
 * the real content so the `max-content` columns settle at roughly their final size and the row
 * does not jump when the license resolves.
 */
export const SINGLE_LICENSE_INFO_SKELETON: { label: string; value: string }[] = [
    { label: '44px', value: '80px' },
    { label: '95px', value: '175px' },
    { label: '58px', value: '160px' },
    { label: '68px', value: '190px' },
    { label: '66px', value: '235px' },
    { label: '76px', value: '240px' },
];

/** Configuration for the line graph. */
export const LINE_GRAPH_CONFIG: GraphConfig = {
    variant: GraphVariant.LineWithFilterLegend,
    size: 'custom',
    customSize: {
        width: '100%',
        height: '450px',
    },
    header: 'Training Performance',
    subHeader: 'Overview of training sessions and results',
    series: [
        {
            name: 'Training',
            data: [20, 35, 25, 45, 35, 50, 40],
        },
        {
            name: 'Success',
            data: [15, 32, 20, 40, 32, 45, 38],
        },
        {
            name: 'Failed',
            data: [5, 12, 5, 5, 12, 5, 2],
        },
    ],
    colors: ['#008FFB', '#8DCB2C', '#FF4560'],
    headerMetrics: [
        { label: 'Training', value: 35, color: '#008FFB' },
        { label: 'Success', value: 32, color: '#8DCB2C' },
        { label: 'Failed', value: 12, color: '#FF4560' },
    ],
};

/** Configuration for the bar graph. */
export const BAR_GRAPH_CONFIG: GraphConfig = {
    variant: GraphVariant.BarWithFilterLegend,
    size: 'custom',
    customSize: {
        width: '100%',
        height: '450px',
    },
    header: 'Training Performance',
    subHeader: 'Overview of training sessions and results',
    series: [
        {
            name: 'Training',
            data: [20, 35, 25, 45, 35, 50, 40],
        },
        {
            name: 'Success',
            data: [15, 32, 20, 40, 32, 45, 38],
        },
        {
            name: 'Failed',
            data: [5, 12, 5, 5, 12, 5, 2],
        },
    ],
    colors: ['#008FFB', '#8DCB2C', '#FF4560'],
    headerMetrics: [
        { label: 'Training', value: 35, color: '#008FFB' },
        { label: 'Success', value: 32, color: '#8DCB2C' },
        { label: 'Failed', value: 12, color: '#FF4560' },
    ],
};

/** Number of channel contents to load for preview modal */
export const CHANNEL_PREVIEW_LIMIT: number = 50;
