/** Angular Imports */
import { Component, computed, input, output } from '@angular/core';

/** Third Party Imports */
import { Card } from '@ntv360/component-pantry';

/** Shared Imports */
import { ButtonComponent } from '@shared/components/button';

/** Local Imports */
import {
    ALERT_CARD_BUTTON_COLOR,
    ALERT_CARD_SPRITE_PATH,
    ALERT_CARD_TONE_COLORS,
} from './constants';
import { AlertCardTone, AlertCardToneColors } from './interfaces';

/** Row card flagging one issue: a tinted icon, a title, a description and an action button. */
@Component({
    selector: 'app-alert-card',
    standalone: true,
    imports: [ButtonComponent, Card],
    templateUrl: './alert-card.component.html',
    styleUrl: './alert-card.component.scss',
})
export class AlertCardComponent {
    /** Border and label color of the action button */
    protected readonly buttonColor = ALERT_CARD_BUTTON_COLOR;

    /** Issue headline, e.g. `31 screens offline for 24h+` */
    public readonly title = input.required<string>();

    /** Sprite symbol id of the icon, e.g. `wifi-slash` */
    public readonly iconKey = input.required<string>();

    /** Optional one-line explanation under the title */
    public readonly description = input<string>('');

    /** Color family of the icon tile */
    public readonly tone = input<AlertCardTone>('danger');

    /** Optional button label; empty hides the button */
    public readonly actionLabel = input<string>('');

    /** Emits when the action button is clicked */
    public readonly action = output<void>();

    /** Sprite href of the icon */
    protected readonly iconHref = computed<string>(
        () => `${ALERT_CARD_SPRITE_PATH}#${this.iconKey()}`,
    );

    /** Icon and tile colors of the current tone */
    protected readonly toneColors = computed<AlertCardToneColors>(
        () => ALERT_CARD_TONE_COLORS[this.tone()],
    );

    /** Emits the action when the button is clicked. */
    protected onAction(): void {
        this.action.emit();
    }
}
