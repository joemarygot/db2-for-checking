/** Local Imports */
import { LICENSE_EXPORT_BUTTON, LICENSE_EXPORT_EMPTY_TOOLTIP } from '../constants';
import { buildLicenseToolbarButtons } from './license-toolbar.util';

describe('license-toolbar.util', () => {
    describe('buildLicenseToolbarButtons', () => {
        describe('Export button', () => {
            it('is offered to users who may export', () => {
                const buttons = buildLicenseToolbarButtons(0, true);

                expect(buttons.map((button) => button.buttonName)).toEqual([
                    'Bulk Delete',
                    'Export',
                ]);
            });

            it('is left out for users who may not export', () => {
                const buttons = buildLicenseToolbarButtons(0, false);

                expect(buttons.map((button) => button.buttonName)).toEqual(['Bulk Delete']);
            });

            it('stays offered whatever the selection', () => {
                [0, 1, 2, 10].forEach((selectionCount) => {
                    const names = buildLicenseToolbarButtons(selectionCount, true).map(
                        (button) => button.buttonName,
                    );

                    expect(names).toContain('Export');
                });
            });

            describe('when there is no license to export', () => {
                const exportOf = (selectionCount = 0) =>
                    buildLicenseToolbarButtons(selectionCount, true, false).find(
                        (button) => button.buttonName === 'Export',
                    );

                it('stays in the toolbar but is disabled', () => {
                    expect(exportOf()?.disabled).toBe(true);
                });

                it('explains why on hover', () => {
                    expect(exportOf()?.disabledTooltip).toBe('No license to export');
                    expect(LICENSE_EXPORT_EMPTY_TOOLTIP).toBe('No license to export');
                });

                it('keeps the accent look and export icon', () => {
                    expect(exportOf()?.variant).toBe('accent');
                    expect(exportOf()?.icon).toBe('export');
                });

                it('is still left out for users who may not export', () => {
                    const names = buildLicenseToolbarButtons(0, false, false).map(
                        (button) => button.buttonName,
                    );

                    expect(names).toEqual(['Bulk Delete']);
                });

                it('does not change the shared Export button definition', () => {
                    exportOf();

                    expect(LICENSE_EXPORT_BUTTON.disabled).toBeUndefined();
                    expect(LICENSE_EXPORT_BUTTON.disabledTooltip).toBeUndefined();
                });
            });

            it('is enabled, with no tooltip, once licenses are present', () => {
                const exportButton = buildLicenseToolbarButtons(0, true, true).find(
                    (button) => button.buttonName === 'Export',
                );

                expect(exportButton?.disabled).toBeUndefined();
                expect(exportButton?.disabledTooltip).toBeUndefined();
            });

            it('is enabled when the licenses argument is left out', () => {
                const exportButton = buildLicenseToolbarButtons(0, true).find(
                    (button) => button.buttonName === 'Export',
                );

                expect(exportButton?.disabled).toBeUndefined();
            });

            it('is drawn in the accent colour with the export icon', () => {
                const exportButton = buildLicenseToolbarButtons(0, true).find(
                    (button) => button.buttonName === 'Export',
                );

                expect(exportButton?.variant).toBe('accent');
                expect(exportButton?.icon).toBe('export');
            });

            it('is never disabled', () => {
                const exportButton = buildLicenseToolbarButtons(0, true).find(
                    (button) => button.buttonName === 'Export',
                );

                expect(exportButton?.disabled).toBeFalsy();
            });

            it('is the shared export button definition', () => {
                expect(buildLicenseToolbarButtons(0, true)[1]).toBe(LICENSE_EXPORT_BUTTON);
            });
        });

        describe('Bulk Delete button', () => {
            it('is always shown, whether or not the user may export', () => {
                expect(buildLicenseToolbarButtons(0, true)[0].buttonName).toBe('Bulk Delete');
                expect(buildLicenseToolbarButtons(0, false)[0].buttonName).toBe('Bulk Delete');
            });

            [0, 1].forEach((selectionCount) => {
                it(`is disabled and greyed out with ${selectionCount} selected`, () => {
                    const [bulkDelete] = buildLicenseToolbarButtons(selectionCount, true);

                    expect(bulkDelete.disabled).toBe(true);
                    expect(bulkDelete.variant).toBe('secondary');
                    expect(bulkDelete.color).toBe('custom');
                    expect(bulkDelete.customColor).toBe('#e5e7eb');
                    expect(bulkDelete.textColor).toBe('#5b6478');
                });
            });

            [2, 5].forEach((selectionCount) => {
                it(`is enabled and dangerous with ${selectionCount} selected`, () => {
                    const [bulkDelete] = buildLicenseToolbarButtons(selectionCount, true);

                    expect(bulkDelete.disabled).toBe(false);
                    expect(bulkDelete.variant).toBe('danger');
                    expect(bulkDelete.color).toBeUndefined();
                    expect(bulkDelete.customColor).toBeUndefined();
                    expect(bulkDelete.textColor).toBeUndefined();
                });
            });
        });
    });
});
