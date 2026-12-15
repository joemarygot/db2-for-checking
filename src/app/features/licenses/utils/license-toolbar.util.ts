/** Local Imports */
import { TableToolbarButton } from '@shared/interfaces';
import { LICENSE_EXPORT_BUTTON, LICENSE_EXPORT_EMPTY_TOOLTIP } from '../constants';

/** Builds the toolbar buttons above the licenses table.
 *
 * @param selectionCount - How many rows are currently ticked.
 * @param canExport - Whether the signed-in user may export; Export is left out when not.
 * @param hasLicenses - Whether the table has any license to export; Export is disabled, with a tooltip, when not.
 *
 * @returns Bulk Delete, followed by Export when the user may export.
 */
export function buildLicenseToolbarButtons(
    selectionCount: number,
    canExport: boolean,
    hasLicenses: boolean = true,
): TableToolbarButton[] {
    const bulkDelete: TableToolbarButton = {
        buttonName: 'Bulk Delete',
        icon: 'delete',
        variant: selectionCount > 1 ? 'danger' : 'secondary',
        disabled: selectionCount <= 1,
        color: selectionCount <= 1 ? 'custom' : undefined,
        customColor: selectionCount <= 1 ? '#e5e7eb' : undefined,
        textColor: selectionCount <= 1 ? '#5b6478' : undefined,
    };

    const exportButton: TableToolbarButton = hasLicenses
        ? LICENSE_EXPORT_BUTTON
        : {
              ...LICENSE_EXPORT_BUTTON,
              disabled: true,
              disabledTooltip: LICENSE_EXPORT_EMPTY_TOOLTIP,
          };

    return canExport ? [bulkDelete, exportButton] : [bulkDelete];
}
