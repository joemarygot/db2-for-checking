import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Button, Card, Input } from '@ntv360/component-pantry';
import { TableComponent } from '@shared/components';
import { SVG_ICONS } from '@shared/constants';

import { ACTIVITY_LOG_COLUMNS, ACTIVITY_LOG_DATA } from '../../constants';

@Component({
    selector: 'app-terminal',
    imports: [Card, Button, Input, TableComponent, FormsModule],
    templateUrl: './terminal.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './terminal.component.scss',
})
export class TerminalComponent {
    /**
     * Path to the SVG sprite file.
     */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /**
     * Reference to icon constants.
     */
    public icons = SVG_ICONS;

    /**
     * Command input text
     */
    public command = signal('');

    /**
     * Terminal logs/history text
     */
    public terminalLogs = signal('');

    /**
     * Activity log columns
     */
    public activityLogColumns = ACTIVITY_LOG_COLUMNS;

    /**
     * Activity log data
     */
    public activityLogData = ACTIVITY_LOG_DATA;

    /**
     * Appends the current command to terminal logs and clears input
     */
    public runCommand(): void {
        const cmd = this.command().trim();
        if (!cmd) return;

        const timestamp = new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
        });
        const logEntry = `[${timestamp}] > ${cmd}\n`;

        this.terminalLogs.update((logs: string) => logs + logEntry);
        this.command.set('');
    }
}
