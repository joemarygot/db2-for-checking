import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Button } from '@ntv360/component-pantry';

import { ExportService } from '@core';
import { UILicense } from '@features';
import { TableComponent, TableToolbarButton, TableToolbarComponent } from '@shared';
import { SVG_ICONS } from '@shared/constants';

import { LICENSE_COLUMNS_TAB, LICENSE_DATA_TAB } from '@features/hosts/constants';

@Component({
    selector: 'app-licenses',
    imports: [TableToolbarComponent, TableComponent, Button],
    templateUrl: './licenses.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './licenses.component.scss',
})
export class LicensesComponent {
    /**
     * Injected export service for CSV export.
     */
    private exportService = inject(ExportService);

    /**
     * Column definitions for the license table.
     */
    public licenseColumns = LICENSE_COLUMNS_TAB;

    /**
     * Data for the license table.
     */
    public licenseData = LICENSE_DATA_TAB;

    /**
     * Signal to track selected rows in the table.
     */
    public selectedRows = signal<UILicense[]>([]);

    /**
     * Reference to navbar icon constants.
     */
    public icons = SVG_ICONS;

    /**
     * Path to the SVG sprite file.
     */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /**
     * Computed list of toolbar buttons, reacting to selection changes.
     */
    public toolbarButtons = computed<TableToolbarButton[]>(() => {
        const selectionCount = this.selectedRows().length;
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
    });

    /**
       * Handles cell click events from the table (for columns with hasRedirect: true).
       *Triggers when the user clicks on a cell that has a redirect link.
  
       * @param event - The cell event containing field name, value, and row data
       */
    public onCellClick(event: { field: string; value: any; row: any }): void {
        // Open single license page in a new window
        if (event.row.id) {
            const url = `/licenses/${event.row.id}`;
            window.open(url, '_blank');
        }
    }

    /**
     * Handles selection change events from the table.
     *Triggers when the user selects or deselects a row.
     *
     * @param selectedRows - The array of currently selected rows
     */
    public onSelectionChange(selectedRows: UILicense[]): void {
        this.selectedRows.set(selectedRows);
    }

    /**
     * Handles toolbar action click events.
     * This returns the action name, Example Clicked the Delete Button will return 'Bulk Delete'
     *
     * @param action - The action name
     */
    public onToolbarAction(action: string): void {
        if (action === 'Export') {
            const dataToExport =
                this.selectedRows().length > 0 ? this.selectedRows() : this.licenseData;

            this.exportService.exportToExcel(dataToExport, 'Licenses', this.licenseColumns);
        }
    }
}
