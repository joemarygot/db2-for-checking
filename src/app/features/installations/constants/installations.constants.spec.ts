import { sortDataByField } from '@ntv360/component-pantry';

import { INSTALLATION_COLUMNS } from './installations.constants';

const ROWS = [
    {
        licenseKey: 'B54C',
        hostName: 'Harborview Dental',
        address: '600 Pratt St',
        dealerAlias: 'BLU-WAVE',
        statusLabel: 'Scheduled',
        progressPercent: 60,
        playerStatus: 'Online',
        installationDateLabel: '01/05/2027',
        requestDateLabel: '12/20/2026',
    },
    {
        licenseKey: 'A111',
        hostName: 'Desert Sun Salon',
        address: '3344 E Camelback Rd',
        dealerAlias: '001-IBNLI',
        statusLabel: 'Installed',
        progressPercent: 20,
        playerStatus: 'Not Paired',
        installationDateLabel: '12/09/2026',
        requestDateLabel: '11/28/2026',
    },
    {
        licenseKey: 'C999',
        hostName: 'Magnolia Medical',
        address: '800 Peachtree St NE',
        dealerAlias: '482-FL',
        statusLabel: 'Due/Overdue',
        progressPercent: 100,
        playerStatus: 'Offline',
        installationDateLabel: '03/02/2026',
        requestDateLabel: '02/10/2026',
    },
];

describe('installation list columns', () => {
    it('sorts every column in the order a user expects', () => {
        for (const column of INSTALLATION_COLUMNS) {
            const field = column.field as keyof (typeof ROWS)[number];
            const sorted = sortDataByField(ROWS, field, 'asc', INSTALLATION_COLUMNS);
            const values = sorted.map((row) => row[field]);

            if (field === 'installationDateLabel' || field === 'requestDateLabel') {
                const times = values.map((value) => new Date(String(value)).getTime());
                expect(times).toEqual([...times].sort((a, b) => a - b));
            } else if (field === 'progressPercent') {
                expect(values).toEqual([20, 60, 100]);
            } else {
                expect(values).toEqual(
                    [...values].sort((a, b) => String(a).localeCompare(String(b))),
                );
                expect(values).not.toEqual(ROWS.map((row) => row[field]));
            }
        }
    });
});
