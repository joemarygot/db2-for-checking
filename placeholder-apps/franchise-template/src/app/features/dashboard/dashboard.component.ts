/** Angular Imports */
import { Component, computed, signal } from '@angular/core';

/** Local Imports */
import { IconComponent } from '../../shared/icon/icon.component';
import {
    DEVELOPERS,
    QUEUE_TILES,
    RANGES,
    STATS_BY_RANGE,
    STATUS_LABELS,
    STAT_TILES,
    TICKETS,
    TICKET_TABS,
} from './dashboard.constants';
import {
    UIQueueTile,
    UIRange,
    UIRangeOption,
    UIStatTile,
    UITicket,
    UITicketStatus,
    UITicketTab,
} from './dashboard.interfaces';

/** Admin dashboard: range picker, stat tiles and the tickets table. */
@Component({
    selector: 'app-dashboard',
    standalone: true,
    imports: [IconComponent],
    templateUrl: './dashboard.component.html',
    styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
    /** Buttons of the range picker. */
    public ranges: UIRangeOption[] = RANGES;

    /** Big coloured tiles. */
    public statTiles: UIStatTile[] = STAT_TILES;

    /** Small dark tiles. */
    public queueTiles: UIQueueTile[] = QUEUE_TILES;

    /** Developers that can be assigned. */
    public developers = DEVELOPERS;

    /** Picked range. */
    public range = signal<UIRange>('14d');

    /** Numbers of every tile for the picked range. */
    public stats = computed<Record<string, number>>(() => STATS_BY_RANGE[this.range()]);

    /** Caption of the picked range. */
    public rangeCaption = computed<string>(
        () => this.ranges.find((r) => r.id === this.range())?.caption ?? '',
    );

    /** Ticket rows, with developer changes applied. */
    public tickets = signal<UITicket[]>(TICKETS);

    /** Tabs of the table with their counts. */
    public tabs = computed<Array<UITicketTab & { count: number }>>(() =>
        TICKET_TABS.map((tab) => ({ ...tab, count: this.filterByTab(tab).length })),
    );

    /** Id of the open tab. */
    public tabId = signal<string>('in-progress');

    /** Text typed in the table search. */
    public search = signal<string>('');

    /** Rows shown in the table. */
    public rows = computed<UITicket[]>(() => {
        const tab = TICKET_TABS.find((t) => t.id === this.tabId()) ?? TICKET_TABS[0];
        const term = this.search().trim().toLowerCase();
        return this.filterByTab(tab).filter(
            (t) =>
                !term ||
                [t.client, t.contact, t.template].some((v) => v.toLowerCase().includes(term)),
        );
    });

    /**
     * Picks the date range.
     *
     * @param id - Range id.
     */
    public pickRange(id: UIRange): void {
        this.range.set(id);
    }

    /**
     * Opens a table tab.
     *
     * @param id - Tab id.
     */
    public pickTab(id: string): void {
        this.tabId.set(id);
    }

    /**
     * Stores the table search text.
     *
     * @param event - Input event of the search box.
     */
    public onSearch(event: Event): void {
        this.search.set((event.target as HTMLInputElement).value);
    }

    /**
     * Assigns a developer to a ticket.
     *
     * @param id - Ticket id.
     * @param event - Change event of the developer select.
     */
    public onDeveloper(id: string, event: Event): void {
        const developer = (event.target as HTMLSelectElement).value;
        this.tickets.update((list) => list.map((t) => (t.id === id ? { ...t, developer } : t)));
    }

    /**
     * Pads a number to two digits, e.g. "04".
     *
     * @param value - The number.
     * @returns Padded text.
     */
    public pad(value: number): string {
        return String(value).padStart(2, '0');
    }

    /**
     * Gives the text of a status pill.
     *
     * @param status - Ticket status.
     * @returns Pill text.
     */
    public statusLabel(status: UITicketStatus): string {
        return STATUS_LABELS[status];
    }

    /**
     * Tickets that belong to a tab.
     *
     * @param tab - The tab.
     * @returns Matching tickets.
     */
    private filterByTab(tab: UITicketTab): UITicket[] {
        return this.tickets().filter((t) => !tab.statuses.length || tab.statuses.includes(t.status));
    }
}
