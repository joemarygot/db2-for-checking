/** Angular Imports */
import { Component, input } from '@angular/core';

/** Local Imports */
import { TemplatePreviewZone } from '@features/hosts/constants/create-screen.constant';

/**
 * Miniature of a template layout: each zone is drawn in its palette colour with its name.
 *
 * @example
 * <app-template-preview [zones]="template.previewZones" />
 */
@Component({
    selector: 'app-template-preview',
    imports: [],
    templateUrl: './template-preview.component.html',
    styleUrl: './template-preview.component.scss',
})
export class TemplatePreviewComponent {
    /** Zones to draw, already converted to percentages. */
    public readonly zones = input.required<TemplatePreviewZone[]>();
}
