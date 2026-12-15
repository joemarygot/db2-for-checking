import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button, Card, Input, Timepicker, ToggleButton } from '@ntv360/component-pantry';
import { SVG_ICONS } from '@shared/constants';
import { SETTINGS_LIST } from '../../../../constants/settings.constants';
import { RebootTime } from '../../../interface';

@Component({
    selector: 'app-settings',
    imports: [Card, ToggleButton, Input, Button, Timepicker, FormsModule],
    templateUrl: './settings.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './settings.component.scss',
})
export class SettingsComponent {
    /**
     * Reference to navbar icon constants.
     */
    public icons = SVG_ICONS;

    /**
     * Path to the SVG sprite file for navbar icons.
     */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /**
     * List of settings to be displayed in the settings tab.
     */
    public settingsList = SETTINGS_LIST;

    /**
     * List of reboot times for the player.
     */
    public rebootTimes = signal<RebootTime[]>([
        { id: 1, time: { hours: 12, minutes: 0 } },
        { id: 2, time: { hours: 12, minutes: 0 } },
        { id: 3, time: { hours: 12, minutes: 0 } },
        { id: 4, time: { hours: 12, minutes: 0 } },
        { id: 5, time: { hours: 12, minutes: 0 } },
        { id: 6, time: { hours: 12, minutes: 0 } },
    ]);

    /**
     * Resets a reboot time to 00:00.
     * @param id - The ID of the reboot time to reset.
     */
    public resetRebootTime(id: number): void {
        this.rebootTimes.update((times) =>
            times.map((t) => (t.id === id ? { ...t, time: { hours: 0, minutes: 0 } } : t)),
        );
    }
}
