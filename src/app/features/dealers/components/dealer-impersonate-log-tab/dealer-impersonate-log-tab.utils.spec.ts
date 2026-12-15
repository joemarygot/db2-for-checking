import { ApiDealerImpersonationLog } from '@core/services/dealer/dealer-admin-tabs.interfaces';

import {
    buildImpersonationSession,
    formatSessionDuration,
    mapImpersonationLogRow,
    toApiDay,
} from './dealer-impersonate-log-tab.utils';

/** A 35-second session on 2 December 2026 from 1:00 PM local time. */
const LOG: ApiDealerImpersonationLog = {
    impersonationLogId: 'log-1',
    dealerId: 'dealer-1',
    impersonatorName: 'Alex Admin',
    note: 'dfsdf',
    activity: 'Logout',
    startedAt: new Date(2026, 11, 2, 13, 0, 0).toISOString(),
    endedAt: new Date(2026, 11, 2, 13, 0, 35).toISOString(),
    durationSeconds: 35,
    recordingUrl: null,
    actions: [
        { occurredAt: new Date(2026, 11, 2, 13, 0).toISOString(), description: 'Opened Dashboard' },
    ],
};

describe('dealer impersonate log utils', () => {
    it('formats a session length as hours, minutes and seconds', () => {
        expect(formatSessionDuration(35)).toBe('0h 00m 35s');
        expect(formatSessionDuration(4515)).toBe('1h 15m 15s');
    });

    it('maps a session to a table row with short dates and times', () => {
        const row = mapImpersonationLogRow(LOG);
        expect(row.impersonator).toBe('Alex Admin');
        expect(row.startSession).toBe('12/02/26 01:00 PM');
        expect(row.endSession).toBe('12/02/26 01:00 PM');
        expect(row.duration).toBe('0h 00m 35s');
    });

    it('builds the replay title from the dealer alias, the start and the day', () => {
        const session = buildImpersonationSession(LOG, '001-IBNLI');
        expect(session.title).toBe(
            `001-IBNLI_Session_${new Date(LOG.startedAt).getTime()}_12/02/26`,
        );
        expect(session.startTime).toBe('01:00 PM');
        expect(session.actions).toEqual([{ time: '01:00 PM', description: 'Opened Dashboard' }]);
    });

    it('formats a day for the API', () => {
        expect(toApiDay(new Date(2026, 0, 5))).toBe('2026-01-05');
    });
});
