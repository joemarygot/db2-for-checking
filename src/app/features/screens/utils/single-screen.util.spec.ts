/** Core Imports */
import { ApiDeviceTelemetry, ApiLicense } from '@core';

/** Shared Imports */
import { hexToRgba } from '@shared/utils';

/** Local Imports */
import {
    SINGLE_SCREEN_HEALTHY_SPEED_COLOR,
    SINGLE_SCREEN_LICENSE_STATUS_COLORS,
    SINGLE_SCREEN_LOW_SPEED_COLOR,
    SINGLE_SCREEN_SPEED_BG_OPACITY,
} from '../constants/single-screen.constants';
import {
    applyTelemetryToRow,
    readScreenNotes,
    toSingleScreenLicenseRow,
    toSpeedCell,
} from './single-screen.util';

describe('single-screen.util', () => {
    describe('toSpeedCell', () => {
        it('[E1] shows "—" with no colours for a missing or unreadable speed', () => {
            const empty = { label: '—', color: null, background: null };

            expect(toSpeedCell(null)).toEqual(empty);
            expect(toSpeedCell(undefined)).toEqual(empty);
            expect(toSpeedCell('')).toEqual(empty);
            expect(toSpeedCell('fast')).toEqual(empty);
        });

        it('[E2] paints a speed below 5 MB/s as slow and exactly 5 MB/s as healthy', () => {
            expect(toSpeedCell(4.9).color).toBe(SINGLE_SCREEN_LOW_SPEED_COLOR);
            expect(toSpeedCell(5).color).toBe(SINGLE_SCREEN_HEALTHY_SPEED_COLOR);
        });

        it('[E3] shows a numeric string to two decimals in Mbps and tints the badge from its colour', () => {
            expect(toSpeedCell('7.6')).toEqual({
                label: '7.60 Mbps',
                color: SINGLE_SCREEN_HEALTHY_SPEED_COLOR,
                background: hexToRgba(
                    SINGLE_SCREEN_HEALTHY_SPEED_COLOR,
                    SINGLE_SCREEN_SPEED_BG_OPACITY,
                ),
            });
        });
    });

    describe('toSingleScreenLicenseRow', () => {
        it('[E4] falls back to the Unassigned colour and "—" placeholders for empty fields', () => {
            const row = toSingleScreenLicenseRow({} as ApiLicense, 'Unknown');

            expect(row).toEqual({
                id: '',
                licenseKey: '—',
                status: 'Unassigned',
                statusColor: SINGLE_SCREEN_LICENSE_STATUS_COLORS['Unassigned'],
                alias: '—',
                internetType: '—',
                internetSpeed: { label: '—', color: null, background: null },
                isActivated: false,
            });
            expect(toSingleScreenLicenseRow({} as ApiLicense, undefined).statusColor).toBe(
                SINGLE_SCREEN_LICENSE_STATUS_COLORS['Unassigned'],
            );
        });
    });

    describe('applyTelemetryToRow', () => {
        const storedRow = toSingleScreenLicenseRow(
            {
                licenseId: 'l-1',
                internetMetric: { internetType: 'LAN', downloadMbps: 2 },
            } as unknown as ApiLicense,
            'Inactive',
        );
        const onlineTelemetry = {
            piStatus: 'Online',
            playerStatus: { value: 'running', reportedAt: '' },
            connectionType: { value: 'wired', reportedAt: '' },
            speedtest: { downloadMbps: 39.65, uploadMbps: 116.05, pingMs: 5, reportedAt: '' },
        } as ApiDeviceTelemetry;

        it('[UAC 11c] shows an online, playing license as Active', () => {
            const row = applyTelemetryToRow(storedRow, onlineTelemetry);

            expect(row.status).toBe('Active');
            expect(row.statusColor).toBe(SINGLE_SCREEN_LICENSE_STATUS_COLORS['Active']);
        });

        it('[UAC 11e] shows the live internet type and speed, e.g. "Wired" and "39.65 Mbps"', () => {
            const row = applyTelemetryToRow(storedRow, onlineTelemetry);

            expect(row.internetType).toBe('Wired');
            expect(row.internetSpeed.label).toBe('39.65 Mbps');
        });

        it('shows the license as Inactive when the Pi or the player is offline', () => {
            const row = applyTelemetryToRow(
                toSingleScreenLicenseRow({ licenseId: 'l-1' } as ApiLicense, 'Active'),
                { ...onlineTelemetry, piStatus: 'Offline' },
            );

            expect(row.status).toBe('Inactive');
        });

        it('[NTV-686 E7] shows Inactive when the Pi is online but the player is not', () => {
            const row = applyTelemetryToRow(storedRow, {
                ...onlineTelemetry,
                playerStatus: { value: 'stopped', reportedAt: '' },
            });

            expect(row.status).toBe('Inactive');
        });

        it('[NTV-686 E7] turns a Pending license Active once its Pi and player are online', () => {
            const row = applyTelemetryToRow(
                toSingleScreenLicenseRow({ licenseId: 'l-1' } as ApiLicense, 'Pending'),
                onlineTelemetry,
            );

            expect(row.status).toBe('Active');
        });

        it('keeps an Unassigned license Unassigned whatever the device reports', () => {
            const row = applyTelemetryToRow(
                toSingleScreenLicenseRow({ licenseId: 'l-1' } as ApiLicense, 'Unassigned'),
                onlineTelemetry,
            );

            expect(row.status).toBe('Unassigned');
        });

        it('keeps the stored internet type and speed when the telemetry carries no reading', () => {
            const row = applyTelemetryToRow(storedRow, {} as ApiDeviceTelemetry);

            expect(row.internetType).toBe('LAN');
            expect(row.internetSpeed).toEqual(toSpeedCell(2));
        });
    });

    describe('readScreenNotes', () => {
        it('[E5] returns the notes string, or "" when notes are missing or not text', () => {
            expect(readScreenNotes({ notes: 'Mounted by the entrance' })).toBe(
                'Mounted by the entrance',
            );
            expect(readScreenNotes({ notes: 42 })).toBe('');
            expect(readScreenNotes({})).toBe('');
            expect(readScreenNotes(null)).toBe('');
            expect(readScreenNotes(undefined)).toBe('');
        });
    });
});
