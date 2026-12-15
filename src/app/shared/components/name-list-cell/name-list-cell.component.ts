/** Angular Imports */
import { Component, computed, input } from '@angular/core';

/** Third Party Imports */
import { Popover, PopoverConfig } from '@ntv360/component-pantry';

/** One name in the cell, with an optional small tag after it. */
export interface NameListItem {
    /** Name shown in the cell. */
    name: string;
    /** Small tag after the name, such as a region code. */
    tag?: string;
}

/** Table cell that shows the first names of a list and a "+N more" tag that lists the rest. */
@Component({
    selector: 'app-name-list-cell',
    standalone: true,
    imports: [Popover],
    templateUrl: './name-list-cell.component.html',
    styleUrl: './name-list-cell.component.scss',
})
export class NameListCellComponent {
    /** Names to show. */
    public items = input<NameListItem[]>([]);

    /** How many names show before the "+N more" tag. */
    public limit = input<number>(1);

    /** Names that show in the cell. */
    protected visible = computed<NameListItem[]>(() => this.items().slice(0, this.limit()));

    /** How many names are left for the tag. */
    protected hiddenCount = computed<number>(() => Math.max(this.items().length - this.limit(), 0));

    /** Placement and behaviour of the list that opens on the tag. */
    protected popoverConfig: PopoverConfig = {
        placement: 'bottom',
        arrow: false,
        offset: 8,
        trigger: 'manual',
        closeOnClickOutside: false,
        closeOnEscape: false,
        maxWidth: '320px',
    };
}
