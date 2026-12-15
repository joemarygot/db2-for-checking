/** Angular imports */
import { Component, input } from '@angular/core';

/** Component imports */
import { Template } from '@ntv360/component-pantry';

/** Core imports */
import { UiScreenPreview } from '@core';

/** Renders a screen's live template zones, or a placeholder until a screen is picked. */
@Component({
    selector: 'app-screen-preview',
    imports: [Template],
    templateUrl: './screen-preview.component.html',
    styleUrl: './screen-preview.component.scss',
})
export class ScreenPreviewComponent {
    /** Preview to render, or null for the placeholder */
    public readonly preview = input<UiScreenPreview | null>(null);

    /** Shows a skeleton while the preview loads */
    public readonly isLoading = input<boolean>(false);
}
