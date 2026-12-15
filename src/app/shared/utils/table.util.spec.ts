/** Local Imports */
import { TableAction } from '@shared/interfaces/table.interface';
import { getTableActionTooltip, isTableActionDisabled } from './table.util';

describe('table.util row actions', () => {
    const pushAction: TableAction = {
        icon: 'upload',
        name: 'Push Updates to All Licenses',
        disabledWhenEmpty: 'assignedLicenses',
        disabledTooltip: 'No licenses assigned to this playlist yet.',
    };

    const deleteAction: TableAction = { icon: 'outline-trash', name: 'Delete' };

    describe('isTableActionDisabled', () => {
        it('disables the action when its field is an empty array', () => {
            expect(isTableActionDisabled(pushAction, { assignedLicenses: [] })).toBe(true);
        });

        it('enables the action when its field has entries', () => {
            expect(isTableActionDisabled(pushAction, { assignedLicenses: ['l-1'] })).toBe(false);
        });

        it('disables the action when its field is zero, empty, null or missing', () => {
            expect(isTableActionDisabled(pushAction, { assignedLicenses: 0 })).toBe(true);
            expect(isTableActionDisabled(pushAction, { assignedLicenses: '' })).toBe(true);
            expect(isTableActionDisabled(pushAction, { assignedLicenses: null })).toBe(true);
            expect(isTableActionDisabled(pushAction, {})).toBe(true);
        });

        it('never disables an action without disabledWhenEmpty', () => {
            expect(isTableActionDisabled(deleteAction, { assignedLicenses: [] })).toBe(false);
        });

        it('leaves the action enabled when there is no row', () => {
            expect(isTableActionDisabled(pushAction, null)).toBe(false);
            expect(isTableActionDisabled(pushAction, undefined)).toBe(false);
        });
    });

    describe('getTableActionTooltip', () => {
        it('explains why the action is disabled', () => {
            expect(getTableActionTooltip(pushAction, { assignedLicenses: [] })).toBe(
                'No licenses assigned to this playlist yet.',
            );
        });

        it('falls back to the action name while it is enabled', () => {
            expect(getTableActionTooltip(pushAction, { assignedLicenses: ['l-1'] })).toBe(
                'Push Updates to All Licenses',
            );
        });

        it('falls back to the action name when a disabled action has no tooltip', () => {
            const { disabledTooltip, ...withoutTooltip } = pushAction;
            expect(disabledTooltip).toBeDefined();
            expect(getTableActionTooltip(withoutTooltip, { assignedLicenses: [] })).toBe(
                'Push Updates to All Licenses',
            );
        });
    });
});
