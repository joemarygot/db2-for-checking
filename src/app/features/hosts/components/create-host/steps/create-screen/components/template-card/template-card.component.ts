/** Angular Imports */
import { Component, input, output } from '@angular/core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import { TemplatePreviewZone } from '@features/hosts/constants/create-screen.constant';
import { TemplatePreviewComponent } from '../template-preview/template-preview.component';

/**
 * Selectable card showing a template layout, its name and an optional description.
 *
 * @example
 * <app-template-card title="Quad Split" [zones]="zones" [selected]="true" (picked)="pick()" />
 */
@Component({
    selector: 'app-template-card',
    imports: [TemplatePreviewComponent],
    templateUrl: './template-card.component.html',
    styleUrl: './template-card.component.scss',
})
export class TemplateCardComponent {
    /** Name printed under the preview. */
    public readonly title = input.required<string>();

    /** Optional second line under the name. */
    public readonly description = input<string>('');

    /** Zones drawn in the preview. */
    public readonly zones = input.required<TemplatePreviewZone[]>();

    /** Whether the card is the current selection. */
    public readonly selected = input<boolean>(false);

    /** Emitted when the card is clicked. */
    public readonly picked = output<void>();

    /** Shared SVG icon lookup + sprite path for inline icons. */
    protected icons = SVG_ICONS;
    protected spritePath = 'assets/icons/icons-sprite.svg';
}
