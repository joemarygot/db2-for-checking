/** Angular Imports */
import { Component, computed, input, linkedSignal, output } from '@angular/core';

/** Third Party Imports */
import { Button, Modal } from '@ntv360/component-pantry';

/** Shared Imports */
import {
    AutocompleteComponent,
    AutocompleteConfig,
} from '@shared/components/autocomplete/autocomplete.component';
import { SVG_ICONS, SVG_SPRITE_PATH } from '@shared/constants';

/** Local Imports */
import {
    HIDE_TEMPLATE_ACTIONS,
    HIDE_TEMPLATE_LABELS,
    TEMPLATE_DUMMY_DEALERS,
} from '../../constants/templates.constants';
import {
    HideTemplateAction,
    HideTemplateActionOption,
    HideTemplateLabels,
} from '../../interfaces/templates.interfaces';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** A dealer in the picker. */
interface DealerOption {
    /** Dealer name. */
    label: string;
    /** Dealer id. */
    value: string;
}

@Component({
    selector: 'app-hide-template-modal',
    standalone: true,
    imports: [AutocompleteComponent, ModalCloseComponent, Button, Modal],
    templateUrl: './hide-template-modal.component.html',
    styleUrl: './hide-template-modal.component.scss',
})
export class HideTemplateModalComponent {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Name of the template being hidden */
    public templateName = input.required<string>();

    /** Dealer ids the template is already hidden from */
    public hiddenDealerIds = input<string[]>([]);

    /** Emits the picked dealer ids when the user confirms */
    public hide = output<string[]>();

    /** Emits when the modal is dismissed */
    public closed = output<void>();

    /** Shared SVG icon ids */
    protected icons: typeof SVG_ICONS = SVG_ICONS;

    /** Path to the shared SVG sprite */
    protected spritePath: string = SVG_SPRITE_PATH;

    /** Modal copy */
    protected labels: HideTemplateLabels = HIDE_TEMPLATE_LABELS;

    /** Footer buttons */
    protected actions: HideTemplateActionOption[] = HIDE_TEMPLATE_ACTIONS;

    /** Dealers offered in the picker */
    protected dealerOptions: DealerOption[] = TEMPLATE_DUMMY_DEALERS.map((dealer) => ({
        label: dealer.label,
        value: String(dealer.value),
    }));

    /** Picker config: searchable multi-select with checkboxes */
    protected dealerConfig: AutocompleteConfig = {
        placeholder: HIDE_TEMPLATE_LABELS.placeholder,
        searchable: true,
        multiple: true,
    };

    /** Picked dealers, starting from the ones already hidden */
    protected selectedDealers = linkedSignal<DealerOption[]>(() =>
        this.hiddenDealerIds().map(
            (id) =>
                this.dealerOptions.find((option) => option.value === id) ?? {
                    label: id,
                    value: id,
                },
        ),
    );

    /** Picked dealer ids */
    protected selectedDealerIds = computed<string[]>(() =>
        this.selectedDealers().map((dealer) => dealer.value),
    );

    /** Picked dealers' names, shown under the picker */
    protected selectedDealerNames = computed<string[]>(() =>
        this.selectedDealerIds().map(
            (id) => this.dealerOptions.find((option) => option.value === id)?.label ?? id,
        ),
    );

    /** Whether Hide is enabled: at least one dealer picked */
    protected canHide = computed<boolean>(() => this.selectedDealerIds().length > 0);

    /**
     * Runs a footer button's action.
     *
     * @param action - The clicked button's action.
     */
    protected onAction(action: HideTemplateAction): void {
        if (action === 'confirm') this.onHide();
        else this.closed.emit();
    }

    /** Emits the picked dealers */
    protected onHide(): void {
        if (this.canHide()) this.hide.emit(this.selectedDealerIds());
    }
}
