/** Angular Imports */
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';

/** Core Imports */
import { ApiAdvertiserProofReport } from '@core/services/advertisers/advertisers.interface';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import { ProofReportView } from '../../interfaces/proof-report.interfaces';
import { buildProofReportView } from '../../utils/proof-report.util';

/** Dots of the pattern on the cover, in rows of eight. */
const COVER_DOTS: { x: number; y: number }[] = Array.from({ length: 40 }, (_, index) => ({
    x: 4 + (index % 8) * 16,
    y: 4 + Math.floor(index / 8) * 16,
}));

/** Pop-up body that previews the four pages of a Proof of Play Report. */
@Component({
    selector: 'app-proof-report-preview',
    standalone: true,
    imports: [NgTemplateOutlet],
    templateUrl: './proof-report-preview.component.html',
    styleUrl: './proof-report-preview.component.scss',
})
export class ProofReportPreviewComponent {
    /** Report to preview. */
    public report = input.required<ApiAdvertiserProofReport>();

    /** Emitted when the user closes the preview. */
    public closed = output<void>();

    /** Path to the shared icon sprite. */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** Shared icon names. */
    protected icons = SVG_ICONS;

    /** Address of the logo on the pages. */
    protected logoPath = 'ntv-main-logo.png';

    /** Dots of the pattern on the cover. */
    protected coverDots = COVER_DOTS;

    /** Number of pages in the report. */
    protected pageCount = 4;

    /** Figures the pages show, formatted. */
    protected view = computed<ProofReportView>(() => buildProofReportView(this.report()));
}
