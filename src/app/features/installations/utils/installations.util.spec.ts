import { ApiInstallation } from '@core/services/installations/installations.interfaces';

import { InstallationFilters, UIInstallation } from '../interfaces/installations.interface';
import {
    buildCalendarCells,
    classifyInstallation,
    groupByHost,
    mapInstallation,
    matchesInstallation,
    matchesUpcoming,
    toPercent,
} from './installations.util';

const TODAY = new Date(2026, 10, 10);

function api(overrides: Partial<ApiInstallation> = {}): ApiInstallation {
    return {
        id: 'i1',
        licenseId: 'l1',
        licenseAlias: 'License #1',
        licenseKey: 'aaaa-bbbb',
        hostId: 'h1',
        hostName: 'Iron Works Gym',
        hostAddress: '1 Main St',
        dealerAlias: '001-IBNLI',
        playerStatus: 'Not Paired',
        installationDate: new Date(2026, 10, 10, 12).toISOString(),
        requestDate: new Date(2026, 10, 1, 12).toISOString(),
        progress: {
            done: 3,
            total: 12,
            sections: [
                { title: 'Pre-Install TV', done: 2, total: 2 },
                { title: 'Pre-Install Player (Pi)', done: 1, total: 4 },
                { title: 'Actual Install (Game Day)', done: 0, total: 6 },
            ],
        },
        ...overrides,
    };
}

function onDay(day: number, overrides: Partial<ApiInstallation> = {}): UIInstallation {
    return row({ installationDate: new Date(2026, 10, day, 12).toISOString(), ...overrides });
}

function row(overrides: Partial<ApiInstallation> = {}): UIInstallation {
    return mapInstallation(api(overrides), TODAY)!;
}

const NO_FILTERS: InstallationFilters = { status: [], player: [], alias: [] };

describe('installations util', () => {
    describe('classifyInstallation', () => {
        it('marks a paired player installed whatever the date', () => {
            expect(classifyInstallation(new Date(2026, 0, 1), 'Online', TODAY)).toBe('installed');
        });

        it('marks today and later scheduled', () => {
            expect(classifyInstallation(TODAY, 'Not Paired', TODAY)).toBe('scheduled');
            expect(classifyInstallation(new Date(2026, 10, 20), 'Not Paired', TODAY)).toBe(
                'scheduled',
            );
        });

        it('marks up to 30 days late overdue and older expired', () => {
            expect(classifyInstallation(new Date(2026, 10, 9), 'Not Paired', TODAY)).toBe(
                'overdue',
            );
            expect(classifyInstallation(new Date(2026, 9, 11), 'Not Paired', TODAY)).toBe(
                'overdue',
            );
            expect(classifyInstallation(new Date(2026, 9, 10), 'Not Paired', TODAY)).toBe(
                'expired',
            );
            expect(classifyInstallation(new Date(2026, 9, 9), 'Not Paired', TODAY)).toBe('expired');
        });
    });

    it('drops an installation with no valid date', () => {
        expect(mapInstallation(api({ installationDate: 'nope' }), TODAY)).toBeNull();
    });

    describe('progress mapping', () => {
        it('maps the checklist summary to a percent, a label and per-section percents', () => {
            const mapped = row();
            expect(mapped.progressPercent).toBe(25);
            expect(mapped.progressLabel).toBe('3 of 12 tasks');
            expect(mapped.sections.map((section) => section.percent)).toEqual([100, 25, 0]);
        });

        it('reads an empty checklist as 0% and flags it as missing', () => {
            const mapped = row({ progress: { done: 0, total: 0, sections: [] } });
            expect(mapped.hasChecklist).toBe(false);
            expect(row().hasChecklist).toBe(true);
            expect(mapped.progressPercent).toBe(0);
            expect(mapped.sections).toEqual([]);
            expect(toPercent(0, 0)).toBe(0);
        });
    });

    describe('matchesUpcoming', () => {
        it('keeps every row for All', () => {
            expect(matchesUpcoming(onDay(30), 'all', TODAY)).toBe(true);
        });

        it('keeps scheduled rows from today to three days out for Next 3 days', () => {
            expect(matchesUpcoming(onDay(10), 'next3', TODAY)).toBe(true);
            expect(matchesUpcoming(onDay(13), 'next3', TODAY)).toBe(true);
            expect(matchesUpcoming(onDay(14), 'next3', TODAY)).toBe(false);
        });

        it('keeps scheduled rows up to Saturday for This week', () => {
            expect(matchesUpcoming(onDay(14), 'week', TODAY)).toBe(true);
            expect(matchesUpcoming(onDay(15), 'week', TODAY)).toBe(false);
        });

        it('leaves out installed licenses from the upcoming chips', () => {
            expect(matchesUpcoming(onDay(11, { playerStatus: 'Online' }), 'next3', TODAY)).toBe(
                false,
            );
        });
    });

    it('groups licenses by host and status with a plural count', () => {
        const groups = groupByHost([
            row({ id: 'a' }),
            row({ id: 'b' }),
            row({ id: 'c', hostId: 'h2' }),
        ]);
        expect(groups.length).toBe(2);
        expect(groups[0].countLabel).toBe('2 Licenses');
        expect(groups[1].countLabel).toBe('1 License');
    });

    describe('buildCalendarCells', () => {
        it('pads the month to whole weeks, Sunday first', () => {
            const cells = buildCalendarCells(new Date(2026, 10, 1), new Map(), null, TODAY);
            expect(cells.length % 7).toBe(0);
            expect(cells[0].date.getDay()).toBe(0);
            expect(cells.find((cell) => cell.isToday)?.dayNumber).toBe(10);
        });

        it('shows two hosts and counts the rest behind a more label', () => {
            const rows = ['h1', 'h2', 'h3', 'h4', 'h5'].map((hostId) =>
                row({ id: hostId, hostId }),
            );
            const cells = buildCalendarCells(
                new Date(2026, 10, 1),
                new Map([[rows[0].dayKey, rows]]),
                null,
                TODAY,
            );
            const cell = cells.find((c) => c.isToday)!;
            expect(cell.tags.length).toBe(2);
            expect(cell.moreLabel).toBe('+3 more Hosts');
        });

        it('flags an overdue host hidden behind more', () => {
            const day = new Date(2026, 10, 7, 12).toISOString();
            const rows = [
                row({ id: 'a', hostId: 'a', playerStatus: 'Online', installationDate: day }),
                row({ id: 'b', hostId: 'b', playerStatus: 'Online', installationDate: day }),
                row({ id: 'c', hostId: 'c', installationDate: day }),
            ];
            const cells = buildCalendarCells(
                new Date(2026, 10, 1),
                new Map([[rows[0].dayKey, rows]]),
                null,
                TODAY,
            );
            expect(cells.find((c) => c.dayNumber === 7 && !c.isOtherMonth)?.hasHiddenOverdue).toBe(
                true,
            );
        });
    });

    describe('matchesInstallation', () => {
        it('searches host and key, and alias only for admins', () => {
            expect(matchesInstallation(row(), NO_FILTERS, 'iron', null, false)).toBe(true);
            expect(matchesInstallation(row(), NO_FILTERS, 'ibnli', null, true)).toBe(true);
            expect(matchesInstallation(row(), NO_FILTERS, 'ibnli', null, false)).toBe(false);
        });

        it('filters by status label, player status and alias', () => {
            expect(
                matchesInstallation(
                    row(),
                    { ...NO_FILTERS, status: ['Scheduled'] },
                    '',
                    null,
                    true,
                ),
            ).toBe(true);
            expect(
                matchesInstallation(row(), { ...NO_FILTERS, status: ['Overdue'] }, '', null, true),
            ).toBe(false);
            expect(
                matchesInstallation(row(), { ...NO_FILTERS, player: ['Online'] }, '', null, true),
            ).toBe(false);
            expect(
                matchesInstallation(row(), { ...NO_FILTERS, alias: ['001-IBNLI'] }, '', null, true),
            ).toBe(true);
        });

        it('limits to the date window, ends included', () => {
            const range = { start: new Date(2026, 10, 10), end: new Date(2026, 10, 12) };
            expect(matchesInstallation(row(), NO_FILTERS, '', range, true)).toBe(true);
            expect(
                matchesInstallation(
                    row(),
                    NO_FILTERS,
                    '',
                    { start: new Date(2026, 10, 11), end: new Date(2026, 10, 12) },
                    true,
                ),
            ).toBe(false);
        });
    });
});
