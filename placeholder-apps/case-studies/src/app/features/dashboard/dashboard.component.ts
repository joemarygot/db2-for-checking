/** Angular Imports */
import { Component, computed, signal } from '@angular/core';

/** Local Imports */
import { IconComponent } from '../../shared/icon/icon.component';
import {
    ACTIVITY,
    DRAFTS,
    FEATURED,
    QUICK_ACTIONS,
    STATUS_ROWS,
    TOTAL_CASE_STUDIES,
} from './dashboard.constants';
import {
    UIActivity,
    UIDraft,
    UIFeatured,
    UIQuickAction,
    UIStatusRow,
} from './dashboard.interfaces';

/** Dashboard: latest published case study, content status, drafts, quick actions and activity. */
@Component({
    selector: 'app-dashboard',
    standalone: true,
    imports: [IconComponent],
    templateUrl: './dashboard.component.html',
    styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
    /** Latest published case study. */
    public featured: UIFeatured = FEATURED;

    /** Rows of the content status card. */
    public statusRows: UIStatusRow[] = STATUS_ROWS;

    /** Case studies counted in the dashboard. */
    public total = TOTAL_CASE_STUDIES;

    /** Case studies live on websites. */
    public live = STATUS_ROWS[0].count;

    /** Share of case studies that are live, in percent. */
    public livePercent = Math.round((this.live / this.total) * 100);

    /** Drafts in progress. */
    public drafts: UIDraft[] = DRAFTS;

    /** Quick actions. */
    public quickActions: UIQuickAction[] = QUICK_ACTIONS;

    /** Recent changes. */
    public activity: UIActivity[] = ACTIVITY;

    /** Client picked in the drafts card, or empty for all. */
    public draftClient = signal<string>('');

    /** Clients that have drafts. */
    public draftClients = [...new Set(DRAFTS.map((d) => d.client))];

    /** Drafts shown for the picked client. */
    public shownDrafts = computed<UIDraft[]>(() =>
        this.drafts.filter((d) => !this.draftClient() || d.client === this.draftClient()),
    );

    /**
     * Picks the client in the drafts card.
     *
     * @param event - Change event of the select.
     */
    public onDraftClient(event: Event): void {
        this.draftClient.set((event.target as HTMLSelectElement).value);
    }
}
