import { NgStyle } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Popover } from '@ntv360/component-pantry';
import { TableAction } from '@shared/interfaces/table.interface';
import { isTableActionDisabled } from '@shared/utils';
import { TableActionService } from './table-actions.service';

@Component({
    selector: 'app-table-actions',
    standalone: true,
    imports: [Popover, NgStyle],
    templateUrl: './table-actions.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './table-actions.component.scss',
})
export class TableActionsComponent {
    /**
     * Service reference since emit function don't work with ngTemplate context, the app table can't reach the emitted event
     */
    private _tableActionService = inject(TableActionService);
    /**
     * The rest of table actions, hidden in a popover.
     */
    public actions = input<TableAction[]>([]);

    /**
     * Row input data from app table
     */
    public rowData = input<any>();

    /** Whether an overflow action is disabled for this row.
     * @param action - The row action
     * @returns True when the action's `disabledWhenEmpty` field is empty on the row
     */
    protected isDisabled(action: TableAction): boolean {
        return isTableActionDisabled(action, this.rowData());
    }

    /** Closes the popover and emits the action, unless the action is disabled.
     * @param action - The clicked action
     * @param popover - The overflow popover holding the action
     * @param event - The click event
     */
    protected onActionItemClick(action: TableAction, popover: Popover, event: MouseEvent): void {
        if (this.isDisabled(action)) return;

        popover.toggle(event);
        this.handleTableAction(action.name);
    }

    /**
     * Handles the click event for table actions
     * @param name The name of the action
     */
    protected handleTableAction(name: string): void {
        if (name) {
            this._tableActionService.emit(name, this.rowData());
        }
    }
}
