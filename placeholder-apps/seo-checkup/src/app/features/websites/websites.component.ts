/** Angular Imports */
import { Component, computed, signal } from '@angular/core';

/** Local Imports */
import { IconComponent } from '../../shared/icon/icon.component';
import { FRAMEWORK_LABELS, STEPS, WEBSITES } from './websites.constants';
import { UIFramework, UIScoreBand, UIStep, UISummaryTile, UIWebsite } from './websites.interfaces';

/** All websites page: side list, intro, summary tiles and the scores table. */
@Component({
    selector: 'app-websites',
    standalone: true,
    imports: [IconComponent],
    templateUrl: './websites.component.html',
    styleUrl: './websites.component.scss',
})
export class WebsitesComponent {
    /** Steps of the "How this works" card. */
    public steps: UIStep[] = STEPS;

    /** All websites. */
    public websites: UIWebsite[] = WEBSITES;

    /** Whether the "How this works" card is shown. */
    public showSteps = signal<boolean>(true);

    /** Text typed in the side list search. */
    public sideSearch = signal<string>('');

    /** Text typed in the table search. */
    public tableSearch = signal<string>('');

    /** Websites shown in the side list. */
    public sideList = computed<UIWebsite[]>(() => this.filter(this.sideSearch()));

    /** Websites shown in the table. */
    public tableRows = computed<UIWebsite[]>(() => this.filter(this.tableSearch()));

    /** Summary tiles, worked out from the websites. */
    public summary: UISummaryTile[] = this.buildSummary();

    /** Hides the "How this works" card. */
    public hideSteps(): void {
        this.showSteps.set(false);
    }

    /**
     * Stores the side list search text.
     *
     * @param event - Input event of the search box.
     */
    public onSideSearch(event: Event): void {
        this.sideSearch.set((event.target as HTMLInputElement).value);
    }

    /**
     * Stores the table search text.
     *
     * @param event - Input event of the search box.
     */
    public onTableSearch(event: Event): void {
        this.tableSearch.set((event.target as HTMLInputElement).value);
    }

    /**
     * Gives the colour band of a score.
     *
     * @param score - Score out of 100.
     * @returns Colour band.
     */
    public band(score: number): UIScoreBand {
        return score >= 90 ? 'good' : score >= 50 ? 'fair' : 'poor';
    }

    /**
     * Gives the words under an overall score.
     *
     * @param score - Overall score out of 100.
     * @returns Short verdict.
     */
    public verdict(score: number): string {
        return score >= 90 ? 'Good' : score >= 50 ? 'Needs improvement' : 'Poor';
    }

    /**
     * Gives the name of a framework.
     *
     * @param framework - Framework id.
     * @returns Display name.
     */
    public frameworkLabel(framework: UIFramework): string {
        return FRAMEWORK_LABELS[framework];
    }

    /**
     * Websites whose name or address holds the text.
     *
     * @param text - Search text.
     * @returns Matching websites.
     */
    private filter(text: string): UIWebsite[] {
        const term = text.trim().toLowerCase();
        return this.websites.filter(
            (w) => !term || w.name.toLowerCase().includes(term) || w.url.includes(term),
        );
    }

    /**
     * Works out the summary tiles.
     *
     * @returns The four tiles.
     */
    private buildSummary(): UISummaryTile[] {
        const scored = this.websites.filter((w) => w.overall !== null);
        const mean = scored.reduce((sum, w) => sum + (w.overall ?? 0), 0) / (scored.length || 1);
        const pages = scored.reduce((sum, w) => sum + w.pages, 0);
        const unscored = this.websites.length - scored.length;
        return [
            { label: 'Mean overall', value: mean.toFixed(1), note: `across ${scored.length} websites` },
            {
                label: 'Websites',
                value: String(this.websites.length),
                note: `${unscored} without a score`,
            },
            { label: 'Audited', value: String(scored.length), note: 'with a complete audit' },
            { label: 'Pages scored', value: String(pages), note: 'in the latest audits' },
        ];
    }
}
