/** Angular Imports */
import { Component, computed, signal } from '@angular/core';

/** Local Imports */
import { IconComponent } from '../../shared/icon/icon.component';
import { DUMMY_BUSINESSES, TOTAL_BUSINESSES } from './businesses.constants';
import { UIBusiness } from './businesses.interfaces';

/** Businesses list: header with the Google search action, filters and the overview table. */
@Component({
    selector: 'app-businesses',
    standalone: true,
    imports: [IconComponent],
    templateUrl: './businesses.component.html',
    styleUrl: './businesses.component.scss',
})
export class BusinessesComponent {
    /** Total businesses in the account. */
    public total = TOTAL_BUSINESSES;

    /** Text typed in the table search box. */
    public searchTerm = signal<string>('');

    /** Rows that match the search by name or location. */
    public rows = computed<UIBusiness[]>(() => {
        const term = this.searchTerm().trim().toLowerCase();
        return DUMMY_BUSINESSES.filter(
            (row) =>
                !term ||
                row.name.toLowerCase().includes(term) ||
                row.location.toLowerCase().includes(term),
        );
    });

    /**
     * Updates the search text.
     *
     * @param event - Input event of the search box.
     */
    public onSearch(event: Event): void {
        this.searchTerm.set((event.target as HTMLInputElement).value);
    }

    /**
     * Builds the avatar letters for a name.
     *
     * @param name - Business or person name.
     * @returns Up to two capital letters.
     */
    public initialsOf(name: string): string {
        return name
            .split(' ')
            .filter((word) => /^[a-z]/i.test(word))
            .slice(0, 2)
            .map((word) => word.charAt(0))
            .join('')
            .toUpperCase();
    }
}
