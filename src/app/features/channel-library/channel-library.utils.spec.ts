import { ApiChannelContentReport } from '@core';

import { formatDateMedium } from '@shared/utils';
import { toReportRows } from './channel-library.utils';

describe('toReportRows', () => {
    const report: ApiChannelContentReport = {
        channelName: 'Beyond the Blue',
        playlistName: 'Morning Lobby Rotation',
        blockName: 'Space Block',
        totalPlay: 0,
        startDate: '2025-10-06',
        endDate: '2025-10-16',
    };

    it('is empty for no reports', () => {
        expect(toReportRows([])).toEqual([]);
    });

    it('maps a report to the table’s columns, the play count as text', () => {
        expect(toReportRows([{ ...report, totalPlay: 189 }])).toEqual([
            {
                id: '1',
                channel: 'Beyond the Blue',
                playlist: 'Morning Lobby Rotation',
                block: 'Space Block',
                totalPlay: '189',
                startDate: 'Oct 06, 2025',
                endDate: 'Oct 16, 2025',
            },
        ]);
    });

    it('shows an em dash, not a zero, until something has played', () => {
        expect(toReportRows([report])[0]['totalPlay']).toBe('—');
    });

    it('gives every row its own id', () => {
        const ids = toReportRows([report, report, report]).map((row) => row['id']);

        expect(new Set(ids).size).toBe(3);
    });

    it('[NTV-312 E2] passes a full timestamp through instead of appending a time to it', () => {
        // Only a bare `YYYY-MM-DD` needs the local-midnight fix; anything else is already exact.
        const [row] = toReportRows([
            { ...report, startDate: '2025-03-09T15:30:00Z', endDate: '2025-03-10T15:30:00Z' },
        ]);

        expect(row['startDate']).toBe(formatDateMedium('2025-03-09T15:30:00Z'));
        expect(row['endDate']).toBe(formatDateMedium('2025-03-10T15:30:00Z'));
    });

    it('keeps the requested day, whatever the browser’s time zone', () => {
        // A bare day read as UTC would show as the day before west of Greenwich.
        const [row] = toReportRows([{ ...report, startDate: '2025-01-01', endDate: '2025-12-31' }]);

        expect(row['startDate']).toBe('Jan 01, 2025');
        expect(row['endDate']).toBe('Dec 31, 2025');
    });
});
