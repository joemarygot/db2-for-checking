/** Angular Imports */
import { Component, input } from '@angular/core';

/** Shared Imports */
import { FilterDropdownComponent } from '@shared/components/filter-dropdown/filter-dropdown.component';
import { getFilterChipBackground, getFilterChipColor } from '@shared/utils';

/**
 * The chips row of a Filter by dropdown, for filter rows without the shared table toolbar. It
 * looks and behaves like the toolbar's own row.
 */
@Component({
    selector: 'app-advertiser-filter-chips',
    standalone: true,
    templateUrl: './advertiser-filter-chips.component.html',
    styleUrl: './advertiser-filter-chips.component.scss',
})
export class AdvertiserFilterChipsComponent {
    /** The Filter by dropdown whose selections are shown. */
    public dropdown = input<FilterDropdownComponent>();

    /** Colour of a chip's group. */
    protected chipColor = getFilterChipColor;

    /** Background tint of a chip's group. */
    protected chipBackground = getFilterChipBackground;
}
