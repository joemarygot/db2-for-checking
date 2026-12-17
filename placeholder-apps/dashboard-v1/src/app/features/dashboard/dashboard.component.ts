/** Angular Imports */
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component } from '@angular/core';

/** Local Imports */
import { IconComponent } from '../../shared/icon/icon.component';
import { ENTITY_CARDS, STAT_CARDS, SUMMARY_CARDS } from './dashboard.constants';
import { UIEntityCard, UIStatCard } from './dashboard.interfaces';

/** Admin home: welcome line, entity counts, activity stats and installation summaries. */
@Component({
    selector: 'app-dashboard',
    standalone: true,
    imports: [DatePipe, IconComponent, NgTemplateOutlet],
    templateUrl: './dashboard.component.html',
    styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
    /** First name used in the welcome line. Made-up person. */
    public firstName = 'Alex';

    /** Today's date, shown under the page title. */
    public today = new Date();

    /** Entity cards in the top row. */
    public entityCards: UIEntityCard[] = ENTITY_CARDS;

    /** Stat cards in the middle row. */
    public statCards: UIStatCard[] = STAT_CARDS;

    /** Smaller cards in the bottom row. */
    public summaryCards: UIStatCard[] = SUMMARY_CARDS;
}
