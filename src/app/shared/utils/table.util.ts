import { TableAction } from '@shared/interfaces/table.interface';
import { TableToolbarButton } from '@shared/interfaces/table-toolbar.interface';

/**
 * Generates the standard toolbar buttons (Bulk Delete, Export) used across most tables.
 * Includes reactive logic to change the "Bulk Delete" button to a danger variant
 * when multiple rows are selected.
 *
 * @param selectionCount - Number of currently selected rows.
 * @returns Array of standard toolbar button configurations.
 */
export function getStandardToolbarButtons(selectionCount: number): TableToolbarButton[] {
    return [
        {
            buttonName: 'Bulk Delete',
            icon: 'delete',
            variant: selectionCount > 2 ? 'danger' : 'secondary',
        },
        {
            buttonName: 'Export',
            icon: 'export',
            variant: 'accent',
        },
    ];
}

/**
 * Determines which data should be exported based on the current user selection.
 * If data is selected, returns only the selection. Otherwise, returns all data.
 *
 * @param selectedRows - Array of user-selected rows.
 * @param allData - Array containing all data currently in the table.
 * @returns The dataset to be exported.
 */
export function getExportData<T>(selectedRows: T[], allData: T[]): T[] {
    return selectedRows.length > 0 ? selectedRows : allData;
}

/**
 * @public
 * @description Whether a row action is disabled because its `disabledWhenEmpty` field is empty on the row.
 * @param action - The row action
 * @param row - The row the action belongs to
 * @returns True when the field is an empty array, zero, an empty string, null or missing
 */
export function isTableActionDisabled(action: TableAction, row: object | null | undefined): boolean {
    if (!action.disabledWhenEmpty || !row) return false;

    const value = Reflect.get(row, action.disabledWhenEmpty);
    return Array.isArray(value) ? value.length === 0 : !value;
}

/**
 * @public
 * @description The tooltip for a row action: why it is disabled, or its name when it is enabled.
 * @param action - The row action
 * @param row - The row the action belongs to
 * @returns The tooltip text
 */
export function getTableActionTooltip(action: TableAction, row: object | null | undefined): string {
    return isTableActionDisabled(action, row) && action.disabledTooltip
        ? action.disabledTooltip
        : action.name;
}
