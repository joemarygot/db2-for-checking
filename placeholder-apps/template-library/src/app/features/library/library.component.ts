/** Angular Imports */
import { Component, computed, signal } from '@angular/core';

/** Local Imports */
import { IconComponent } from '../../shared/icon/icon.component';
import { TEMPLATES, TEMPLATE_TOTAL, TRADES } from './library.constants';
import { UITemplate } from './library.interfaces';

/** Library page: trade filters, search and the grid of template cards. */
@Component({
    selector: 'app-library',
    standalone: true,
    imports: [IconComponent],
    templateUrl: './library.component.html',
    styleUrl: './library.component.scss',
})
export class LibraryComponent {
    /** Trades used as filters. */
    public trades = TRADES;

    /** Picked trade, or empty for all. */
    public trade = signal<string>('');

    /** Text typed in the search box. */
    public search = signal<string>('');

    /** Templates that match the trade and search. */
    public templates = computed<UITemplate[]>(() => {
        const term = this.search().trim().toLowerCase();
        return TEMPLATES.filter(
            (t) =>
                (!this.trade() || t.trade === this.trade()) &&
                (!term ||
                    [t.name, t.trade, t.description, t.framework].some((v) =>
                        v.toLowerCase().includes(term),
                    )),
        );
    });

    /** Count shown next to the title. */
    public total = computed<number>(() =>
        !this.trade() && !this.search().trim() ? TEMPLATE_TOTAL : this.templates().length,
    );

    /**
     * Picks a trade filter.
     *
     * @param trade - Trade name, or empty for all.
     */
    public pickTrade(trade: string): void {
        this.trade.set(trade);
    }

    /**
     * Stores the search text.
     *
     * @param event - Input event of the search box.
     */
    public onSearch(event: Event): void {
        this.search.set((event.target as HTMLInputElement).value);
    }

    /**
     * Gives the card number, e.g. "01".
     *
     * @param index - Position in the grid.
     * @returns Two-digit number.
     */
    public number(index: number): string {
        return String(index + 1).padStart(2, '0');
    }
}
