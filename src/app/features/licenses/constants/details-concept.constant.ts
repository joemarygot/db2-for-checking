/** Local Imports */
import { SVG_ICONS } from '@shared/constants';
import { SystemGroup } from '../interfaces';

/**
 * Character cap applied to System Info values that can run long — an IPv6 address reaches 39
 * characters, which overruns its grid column. A value only clips when it exceeds this, and only
 * a clipped value grows the copy icon, so short addresses stay plain text.
 */
export const LONG_VALUE_TRUNCATE_LIMIT: number = 18;

/**
 * Telemetry values across `piStatus`/`playerStatus`/`tvStatus`/`displayStatus` that read as
 * online — the four fields use different vocab ('Online', 'running', 'on', 'connected') for
 * the same up/down state, so every reading not in this set renders as 'OFFLINE'.
 */
export const ONLINE_TELEMETRY_VALUES: ReadonlySet<string> = new Set([
    'online',
    'running',
    'on',
    'connected',
]);

/** Gap kept between zones, and between a zone and the canvas edge, in pixels. This matches the padding in the zone-thumb as well */
export const ZONE_GAP_PX: number = 1.5;

/** Icon shown in each Pi and Player Status card, by the status's label. */
export const STATUS_ICONS: Readonly<Record<string, string>> = {
    'Pi Status': SVG_ICONS.raspberryPi,
    'Player Status': SVG_ICONS.play,
    'TV Status': SVG_ICONS.tv,
    'Display Status': SVG_ICONS.tv,
};

/** Shorter labels the Details tab shows, by the label the data carries. */
export const DISPLAY_LABELS: Readonly<Record<string, string>> = {
    'Pi Status': 'Pi',
    'Player Status': 'Player',
    'TV Status': 'TV',
    'Display Status': 'Display',
    'Connection Status': 'Connection',
    'Connection Type': 'Type',
    'Download Speed': 'Download',
    'Upload Speed': 'Upload',
    'Pi Version': 'Pi version',
    'RAM/Memory': 'RAM',
    'Player Version': 'Player',
    'Server Version': 'Server',
    'UI Version': 'UI',
    'Chromium Version': 'Chromium',
    'Mac Address': 'MAC Address',
};

/** System Info columns, and the rows (by data label) each one holds. */
export const SYSTEM_GROUPS: readonly SystemGroup[] = [
    {
        title: 'Type',
        labels: [
            'Connection Status',
            'Connection Type',
            'Current IP',
            'Previous IP',
            'Mac Address',
        ],
    },
    { title: 'Speed', labels: ['Download Speed', 'Upload Speed'] },
    { title: 'Hardware', labels: ['Pi Version', 'RAM/Memory', 'Storage'] },
    {
        title: 'Software',
        labels: ['Player Version', 'Server Version', 'UI Version', 'Chromium Version'],
    },
];
