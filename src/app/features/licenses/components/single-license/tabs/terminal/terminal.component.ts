import { ChangeDetectionStrategy, Component } from '@angular/core';

import { Card } from '@ntv360/component-pantry';
import { TableComponent } from '@shared/components';

import { ACTIVITY_LOG_COLUMNS, ACTIVITY_LOG_DATA } from '../../../../constants';

@Component({
    selector: 'app-terminal',
    imports: [Card, TableComponent],
    templateUrl: './terminal.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './terminal.component.scss',
})
export class TerminalComponent {
    /**
     * Activity log columns
     */
    public activityLogColumns = ACTIVITY_LOG_COLUMNS;

    /**
     * Activity log data
     */
    public activityLogData = ACTIVITY_LOG_DATA;
}
