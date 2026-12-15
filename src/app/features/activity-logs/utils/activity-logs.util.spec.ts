import { ApiActivityFeedRow } from '@core';

import {
    buildActivityFilterOptions,
    collectActivityUserIds,
    formatActivityChanges,
    formatChangeFieldLabel,
    mapActivityFeedRowToUi,
    resolveActivityFilterSelection,
    resolveActivityTimeRange,
} from './activity-logs.util';

describe('activity-logs utils', () => {
    it('formats changed fields as previous → new, with a placeholder for empty values', () => {
        expect(
            formatActivityChanges({ changed: { Alias: ['Old', 'New'], Notes: [null, 'Hi'] } }),
        ).toEqual(['Alias: Old → New', 'Notes: — → Hi']);
    });

    it('labels mapped field keys and Title Cases unmapped ones', () => {
        expect(formatChangeFieldLabel('address_line1')).toBe('Address');
        expect(formatChangeFieldLabel('zip')).toBe('Zip Code');
        expect(formatChangeFieldLabel('install_date')).toBe('Install Date');
        expect(formatChangeFieldLabel('googlePlaceId')).toBe('Google Place Id');
        expect(formatChangeFieldLabel('Name')).toBe('Name');
    });

    it('returns no changes when none were recorded', () => {
        expect(formatActivityChanges(undefined)).toEqual([]);
        expect(formatActivityChanges({})).toEqual([]);
    });

    it('builds the Activity Target sentence and a past-tense action', () => {
        const ui = mapActivityFeedRowToUi({
            eventId: 'e1',
            logId: 'AL-1',
            itemType: 'evt',
            time: '2026-10-01T16:41:00.000Z',
            activityCode: 'licenses_delete',
            action: 'Delete',
            actor: {},
            target: { type: 'licenses', name: 'LIC-50488' },
            organization: {},
        });

        expect(ui.activityTarget).toBe('Deleted license LIC-50488');
        expect(ui.action).toBe('Deleted');
        expect(ui.details.target).toBe('LIC-50488');
    });

    it('falls back to the module when the row has no target', () => {
        const ui = mapActivityFeedRowToUi({
            eventId: 'e2',
            logId: 'AL-2',
            itemType: 'evt',
            time: '2026-11-25T14:53:00.000Z',
            activityCode: 'proposals_update',
            action: 'Update',
            module: 'Proposals',
            actor: {},
            target: {},
            organization: {},
        });

        expect(ui.activityTarget).toBe('Updated Proposals');
    });

    it('falls back to the placeholder for missing actor, target and session fields', () => {
        const ui = mapActivityFeedRowToUi({
            eventId: 'e1',
            logId: 'AL-1',
            itemType: 'evt',
            time: '2026-10-01T16:41:00.000Z',
            activityCode: 'x',
            actor: {},
            target: {},
            organization: {},
        });

        expect(ui).toMatchObject({
            id: 'e1',
            activityTarget: '—',
            user: '—',
            role: '—',
            module: '—',
            action: '—',
        });
        expect(ui.details).toMatchObject({ ipAddress: '—', device: '—', changes: [] });
    });

    it('resolves timeframe bounds', () => {
        const now = new Date(2026, 10, 25, 14, 30);

        expect(resolveActivityTimeRange({ label: 'All', value: 'all', days: null }, now)).toEqual(
            {},
        );
        expect(
            resolveActivityTimeRange({ label: 'Today', value: 'today', days: 0 }, now).from,
        ).toBe(new Date(2026, 10, 25, 0, 0).toISOString());
        expect(resolveActivityTimeRange({ label: '7', value: 'last7', days: 7 }, now).from).toBe(
            new Date(2026, 10, 18, 14, 30).toISOString(),
        );
    });

    it('builds Module and Action radio sections with an All default', () => {
        const [modules, actions] = buildActivityFilterOptions({
            entityTypes: [],
            modules: ['Hosts'],
            actions: ['Update'],
            actorTypes: [],
            statuses: [],
            transports: [],
            activityCodes: [],
        });

        expect(modules.isRadio).toBe(true);
        expect(modules.children?.map((child) => child.label)).toEqual([
            'All',
            'Channel Library',
            'Device Control',
            'Folders',
            'Hosts',
        ]);
        expect(modules.children?.[0]).toMatchObject({ checked: true, isDefault: true });
        expect(actions.children?.map((child) => child.id)).toEqual(['action', 'action']);
    });

    it('lists an extra module only once when the meta endpoint already returns it', () => {
        const [modules] = buildActivityFilterOptions({
            entityTypes: [],
            modules: ['Folders', 'Hosts'],
            actions: [],
            actorTypes: [],
            statuses: [],
            transports: [],
            activityCodes: [],
        });

        expect(modules.children?.filter((child) => child.label === 'Folders').length).toBe(1);
    });

    it('reads the checked module and action, treating "All" as empty', () => {
        const groups = [
            {
                label: 'Module',
                children: [{ label: 'All', id: 'module', value: 'all', checked: true }],
            },
            {
                label: 'Action',
                children: [{ label: 'Update', id: 'action', value: 'Update', checked: true }],
            },
        ];

        expect(resolveActivityFilterSelection(groups)).toEqual({ module: '', action: 'Update' });
    });

    it('[E1] collects unique user ids from user-id fields only, dropping blanks and other fields', () => {
        const rows: ApiActivityFeedRow[] = [
            {
                eventId: 'e1',
                logId: 'AL-1',
                itemType: 'evt',
                time: '2026-10-01T16:41:00.000Z',
                activityCode: 'x',
                actor: {},
                target: {},
                organization: {},
                details: { changed: { created_by: [null, 'user-1'], Name: ['Old', 'New'] } },
            },
            {
                eventId: 'e2',
                logId: 'AL-2',
                itemType: 'evt',
                time: '2026-10-01T16:41:00.000Z',
                activityCode: 'x',
                actor: {},
                target: {},
                organization: {},
                details: { changed: { updated_by: ['user-1', ''] } },
            },
        ];

        expect(collectActivityUserIds(rows)).toEqual(['user-1']);
    });

    it('[E2] resolves a user-id field to its name, falling back to the raw id when unmapped', () => {
        expect(
            formatActivityChanges(
                { changed: { updated_by: ['user-1', 'user-2'] } },
                {
                    'user-1': 'Jane Doe',
                },
            ),
        ).toEqual(['Updated By: Jane Doe → user-2']);
    });

    it('[E6] offers only the extra modules and no actions when meta has not loaded yet', () => {
        const [modules, actions] = buildActivityFilterOptions(undefined);

        expect(modules.children?.map((child) => child.label)).toEqual([
            'All',
            'Channel Library',
            'Device Control',
            'Folders',
        ]);
        expect(actions.children?.map((child) => child.label)).toEqual(['All']);
    });
});
