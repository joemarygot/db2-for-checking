/** Angular Imports */
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { Component, input, output, Signal, signal, viewChild } from '@angular/core';

/** Third Party Imports */
import { Button, Tabs } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiHostLocation, UpdateHostDto } from '@core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import { EDIT_HOST_TABS } from '../../constants';
import { EditHostTab } from '../../interface';
import { DetailsComponent, HoursComponent } from './tabs';

/** Details/Hours tabs and the Delete, Cancel and Update footer of the Edit Host modal. */
@Component({
    selector: 'app-edit-screen',
    imports: [Tabs, Button, DetailsComponent, HoursComponent],
    templateUrl: './edit-screen.component.html',
    styleUrl: './edit-screen.component.scss',
})
export class EditScreenComponent {
    /** Shared modal button configs. */
    protected readonly modalButtons = MODAL_BUTTONS;

    /** The host being edited; null while it loads. */
    public readonly hostData = input<ApiHostLocation | null>(null);

    /** Emitted when Delete Host is pressed. */
    public readonly deleteClick = output<void>();

    /** Emitted when Cancel is pressed. */
    public readonly cancelClick = output<void>();

    /** Emitted when Update is pressed, with the changes made across both tabs. */
    public readonly updateClick = output<UpdateHostDto>();

    /** Path to the SVG sprite file. */
    protected readonly spritePath: string = 'assets/icons/icons-sprite.svg';

    /** SVG icon lookup. */
    protected readonly icons: typeof SVG_ICONS = SVG_ICONS;

    /** Tabs of the modal. */
    protected readonly tabs: EditHostTab[] = [...EDIT_HOST_TABS];

    /** Index of the active tab; Details by default. */
    protected readonly activeTab = signal<number>(0);

    /** Details tab, read for its changed fields on Update and its errors to gate the button. */
    protected readonly detailsTab: Signal<DetailsComponent> = viewChild.required(DetailsComponent);

    /** Hours tab, read for its business hours on Update and its errors to gate the button. */
    protected readonly hoursTab: Signal<HoursComponent> = viewChild.required(HoursComponent);

    /**
     * @protected
     * @description Emits the changes from both tabs for the update confirmation.
     */
    protected onUpdate(): void {
        this.updateClick.emit({
            ...this.detailsTab().buildUpdatePayload(),
            businessHours: this.hoursTab().buildBusinessHoursPayload(),
        });
    }
}
