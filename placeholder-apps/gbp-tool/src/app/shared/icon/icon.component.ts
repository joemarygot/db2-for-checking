/** Angular Imports */
import { Component, computed, input } from '@angular/core';

/** Local Imports */
import { ICON_PATHS, IconName } from './icon.constants';

/** Inline outline icon that inherits the text colour. */
@Component({
    selector: 'app-icon',
    standalone: true,
    template: `
        <svg
            [attr.width]="size()"
            [attr.height]="size()"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            [attr.stroke-width]="stroke()"
            stroke-linecap="round"
            stroke-linejoin="round">
            @for (d of paths(); track $index) {
                <path [attr.d]="d" />
            }
        </svg>
    `,
    styles: `
        :host {
            display: inline-flex;
            flex-shrink: 0;
        }
    `,
})
export class IconComponent {
    /** Icon to draw. */
    public name = input.required<IconName>();

    /** Width and height in pixels. */
    public size = input<number>(16);

    /** Stroke width on the 24px grid. */
    public stroke = input<number>(2);

    /** Path data of the chosen icon. */
    public paths = computed<readonly string[]>(() => ICON_PATHS[this.name()]);
}
