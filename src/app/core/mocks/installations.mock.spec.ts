import { ApiInstallation } from '@core/services/installations/installations.interfaces';
import { ApiEntityChecklist, ApiLicense } from '@core/services/licenses/licenses.interfaces';

import { resolveMock } from './mock-backend.handler';

interface ListBody<T> {
    data: T[];
}

function installations(): ApiInstallation[] {
    return (resolveMock('GET', '/api/installations', undefined).body as ListBody<ApiInstallation>)
        .data;
}

function licenses(): ApiLicense[] {
    return (resolveMock('GET', '/api/licenses?limit=500', undefined).body as ListBody<ApiLicense>)
        .data;
}

describe('installations mock, connected to the licenses mock', () => {
    it('lists only licenses that exist on the Licenses page, with a host and a date', () => {
        const byId = new Map(licenses().map((license) => [license.licenseId, license]));
        const rows = installations();

        expect(rows.length).toBeGreaterThan(20);
        for (const row of rows) {
            const license = byId.get(row.licenseId);
            expect(license).toBeDefined();
            expect(row.licenseKey).toBe(license!.licenseKey);
            expect(row.hostId).toBe(license!.hostLocationId);
            expect(row.installationDate).toBe(license!.installDate);
        }
    });

    it('builds progress from the checklists the license Installation tab shows', () => {
        const entities = (
            resolveMock('GET', '/api/entity-checklists', undefined)
                .body as ListBody<ApiEntityChecklist>
        ).data;

        for (const row of installations()) {
            const own = entities.filter((entity) => entity.targetId === row.licenseId);
            const tasks = own.flatMap(
                (entity) =>
                    JSON.parse(entity.items as unknown as string) as { completed: boolean }[],
            );
            expect(row.progress.sections.length).toBe(own.length);
            expect(row.progress.total).toBe(tasks.length);
            expect(row.progress.done).toBe(tasks.filter((task) => task.completed).length);
        }
    });

    it('marks installed licenses complete and leaves unpaired ones unfinished', () => {
        const rows = installations();
        const installed = rows.filter((row) => row.playerStatus !== 'Not Paired');
        const waiting = rows.filter(
            (row) => row.playerStatus === 'Not Paired' && row.progress.total > 0,
        );

        expect(installed.length).toBeGreaterThan(0);
        expect(waiting.length).toBeGreaterThanOrEqual(8);
        installed.forEach((row) => expect(row.progress.done).toBe(row.progress.total));
        waiting.forEach((row) => expect(row.progress.done).toBeLessThan(row.progress.total));
    });

    it('includes unpaired licenses with a date but no checklist, on past and future days', () => {
        const today = new Date().setHours(0, 0, 0, 0);
        const empty = installations().filter((row) => row.progress.total === 0);

        expect(empty.length).toBeGreaterThanOrEqual(5);
        empty.forEach((row) => {
            expect(row.playerStatus).toBe('Not Paired');
            expect(row.progress.sections).toEqual([]);
        });
        const days = empty.map(
            (row) => new Date(row.installationDate).setHours(0, 0, 0, 0) - today,
        );
        expect(days.some((day) => day >= 0)).toBe(true);
    });

    it('spreads unpaired installations across the past and the future', () => {
        const today = new Date().setHours(0, 0, 0, 0);
        const days = installations()
            .filter((row) => row.playerStatus === 'Not Paired')
            .map((row) => new Date(row.installationDate).setHours(0, 0, 0, 0) - today);

        expect(days.some((day) => day < 0)).toBe(true);
        expect(days.some((day) => day > 0)).toBe(true);
    });

    it('moves an installation when its license date is changed', () => {
        const target = installations().find((row) => row.playerStatus === 'Not Paired')!;

        resolveMock('PATCH', `/api/licenses/${target.licenseId}`, { installDate: '2031-03-14' });

        const moved = installations().find((row) => row.licenseId === target.licenseId)!;
        const date = new Date(moved.installationDate);
        expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2031, 2, 14]);

        const license = licenses().find((item) => item.licenseId === target.licenseId)!;
        expect(license.installDate).toBe(moved.installationDate);
    });

    it('shows a checklist change made on the license in the installation progress', () => {
        const target = installations().find(
            (row) => row.playerStatus === 'Not Paired' && row.progress.total > 0,
        )!;
        const entities = (
            resolveMock('GET', '/api/entity-checklists', undefined)
                .body as ListBody<ApiEntityChecklist>
        ).data.filter((entity) => entity.targetId === target.licenseId);
        const first = entities[0];
        const tasks = JSON.parse(first.items as unknown as string) as { completed: boolean }[];
        tasks[tasks.length - 1].completed = true;

        resolveMock('PATCH', `/api/entity-checklists/${first.entityChecklistId}`, {
            items: JSON.stringify(tasks),
        });

        const after = installations().find((row) => row.licenseId === target.licenseId)!;
        expect(after.progress.done).toBeGreaterThanOrEqual(target.progress.done);
        expect(after.progress.sections[0].done).toBe(tasks.filter((task) => task.completed).length);
    });
});
