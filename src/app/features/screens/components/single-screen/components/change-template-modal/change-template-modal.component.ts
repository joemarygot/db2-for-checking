/** Angular Imports */
import {
    afterRenderEffect,
    Component,
    computed,
    effect,
    ElementRef,
    inject,
    input,
    linkedSignal,
    output,
    signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

/** Third Party Imports */
import {
    Button,
    Modal,
    ScreenTemplateDefinition,
    Skeleton,
    StepClickEvent,
    StepData,
    Stepper,
    StepperConfig,
    TemplatePicker,
} from '@ntv360/component-pantry';

/** Core Imports */
import { ApiTemplate, TemplatesService } from '@core';

/** Shared Imports */
import { SUB_STEPPER_CONFIG } from '@shared/constants';
import { Logger } from '@shared/utils';

/** Local Imports */
import {
    CHANGE_TEMPLATE_MODAL_WIDTH,
    CHANGE_TEMPLATE_PICKER_COLUMNS,
    CHANGE_TEMPLATE_STEPS,
    CREATE_SCREEN_PRIMARY_BUTTON,
    CREATE_SCREEN_SECONDARY_BUTTON,
    CREATE_SCREEN_SECONDARY_TEXT_COLOR,
    CREATE_SCREEN_TEMPLATE_LIMIT,
} from '@features/screens/constants';
import {
    ChangeTemplateResult,
    CreateScreenZoneAssignment,
    ScreenActionButton,
    SingleScreenZoneRow,
} from '@features/screens/interfaces';
import {
    filterAllowedTemplates,
    includeCurrentTemplate,
    toScreenTemplateDefinition,
} from '@features/screens/utils';
import { AssignPlaylistStepComponent } from '../../../create-screen/steps/assign-playlist';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Change Template modal: picks a new template for the screen, then a playlist for each of its zones. */
@Component({
    selector: 'app-change-template-modal',
    standalone: true,
    imports: [ModalCloseComponent, AssignPlaylistStepComponent, Button, Modal, Skeleton, Stepper, TemplatePicker],
    templateUrl: './change-template-modal.component.html',
    styleUrl: './change-template-modal.component.scss',
})
export class ChangeTemplateModalComponent {
    /** Templates API, the source of the picker's templates. */
    private templatesService = inject(TemplatesService);

    /** This component's element, searched for the template cards' zones. */
    private host = inject<ElementRef<HTMLElement>>(ElementRef);

    /** Modal width from the design. */
    protected readonly modalWidth = CHANGE_TEMPLATE_MODAL_WIDTH;

    /** Columns of the template grid. */
    protected readonly pickerColumns = CHANGE_TEMPLATE_PICKER_COLUMNS;

    /** Progress bar look: the shared sub-stepper, labels only, clickable. */
    protected readonly stepperConfig: StepperConfig = {
        ...SUB_STEPPER_CONFIG,
        clickable: true,
        showDescriptions: false,
        size: 'md',
    };

    /** Whether the modal is open. */
    public isVisible = input.required<boolean>();

    /** The screen's current template. */
    public currentTemplate = input<ScreenTemplateDefinition | null>(null);

    /** The current template's zones with their playlists, listed in the Current Template card. */
    public currentZones = input<SingleScreenZoneRow[]>([]);

    /** Dealer whose playlists the zones can be assigned. */
    public dealerId = input<string>('');

    /** Whether the Change Template Confirmation is open over the modal, which then ignores Escape. */
    public isConfirming = input<boolean>(false);

    /** Emits when the modal is closed without saving. */
    public modalClose = output<void>();

    /** Emits the new template and its zone playlists on Save Changes. */
    public saveChanges = output<ChangeTemplateResult>();

    /** Zero-based index of the active step. */
    protected currentStep = signal<number>(0);

    /** Id of the template picked in step 1, starting on the screen's current template. */
    protected selectedTemplateId = linkedSignal<string | null>(
        () => this.currentTemplate()?.id ?? null,
    );

    /** Playlist assigned to each zone of the picked template, keyed by zone id. */
    protected assignments = signal<Record<string, CreateScreenZoneAssignment>>({});

    /** Templates Create Screen offers, plus the screen's own so it can start checked. */
    protected templates = computed<ScreenTemplateDefinition[]>(() => {
        const all = this.templatesResource.hasValue() ? this.templatesResource.value() : [];
        const currentId = this.currentTemplate()?.id ?? null;
        return includeCurrentTemplate(filterAllowedTemplates(all), all, currentId).map(
            toScreenTemplateDefinition,
        );
    });

    /** Whether the templates are loading. */
    protected isTemplatesLoading = computed<boolean>(() => this.templatesResource.isLoading());

    /** The picked template. */
    protected selectedTemplate = computed<ScreenTemplateDefinition | null>(
        () => this.templates().find((t) => t.id === this.selectedTemplateId()) ?? null,
    );

    /** Whether a template other than the current one is picked. */
    private isTemplateChanged = computed<boolean>(
        () => !!this.selectedTemplate() && this.selectedTemplateId() !== this.currentTemplate()?.id,
    );

    /** Whether every zone of the picked template has a playlist. */
    private areZonesAssigned = computed<boolean>(() => {
        const zones = this.selectedTemplate()?.zones ?? [];
        const assignments = this.assignments();
        return zones.length > 0 && zones.every((zone) => !!assignments[zone.id ?? zone.name]);
    });

    /** Steps shown in the progress bar; every step before the active one is completed. */
    protected steps = computed<StepData[]>(() =>
        CHANGE_TEMPLATE_STEPS.map((step, index) => ({
            ...step,
            active: index === this.currentStep(),
            completed: index < this.currentStep(),
        })),
    );

    /** Footer buttons: Cancel and Proceed on the first step, Back and Save Changes on the last. */
    protected footerButtons = computed<ScreenActionButton[]>(() => {
        const isLast = this.currentStep() === CHANGE_TEMPLATE_STEPS.length - 1;
        return [
            {
                action: isLast ? 'back' : 'cancel',
                label: isLast ? 'Back' : 'Cancel',
                config: CREATE_SCREEN_SECONDARY_BUTTON,
                textColor: CREATE_SCREEN_SECONDARY_TEXT_COLOR,
                testId: isLast ? 'change-template-back' : 'change-template-cancel',
            },
            {
                action: isLast ? 'save' : 'proceed',
                label: isLast ? 'Save Changes' : 'Proceed',
                config: CREATE_SCREEN_PRIMARY_BUTTON,
                disabled: isLast ? !this.areZonesAssigned() : !this.isTemplateChanged(),
                testId: isLast ? 'change-template-save' : 'change-template-proceed',
            },
        ];
    });

    public constructor() {
        afterRenderEffect(() => {
            this.templates();
            this.currentStep();
            this.addZoneTooltips();
        });

        effect(() => {
            const error = this.templatesResource.error();
            if (error)
                Logger.error('ChangeTemplateModalComponent', 'Failed to load templates:', error);
        });
    }

    /**
     * Picks a template; a different one starts with no zone playlists.
     * @param template - The picked template
     */
    protected onTemplateSelected(template: ScreenTemplateDefinition): void {
        if (template.id === this.selectedTemplateId()) return;
        this.selectedTemplateId.set(template.id);
        this.assignments.set({});
    }

    /**
     * Moves back to an earlier step from the progress bar; moving ahead needs a new template.
     * @param event - The clicked step
     */
    protected onStepClick(event: StepClickEvent): void {
        if (event.index < this.currentStep() || this.isTemplateChanged())
            this.currentStep.set(event.index);
    }

    /**
     * Runs a footer button's action.
     * @param action - The clicked button's action
     */
    protected onFooterAction(action: string): void {
        if (action === 'cancel') this.modalClose.emit();
        if (action === 'back') this.currentStep.set(0);
        if (action === 'proceed' && this.isTemplateChanged()) this.currentStep.set(1);
        if (action === 'save') this.onSave();
    }

    /** Puts each template card zone's full name in its hover tooltip, as narrow zones truncate it. */
    private addZoneTooltips(): void {
        this.host.nativeElement
            .querySelectorAll<HTMLElement>('ntv-template-card ntv-screen-zone')
            .forEach((zone) => {
                const name = zone.querySelector('.screen-zone-preview__label')?.textContent?.trim();
                if (name && zone.title !== name) zone.title = name;
            });
    }

    /** Hands the picked template and its zone playlists back. */
    private onSave(): void {
        const template = this.selectedTemplate();
        if (!template || !this.areZonesAssigned()) return;
        this.saveChanges.emit({ template, assignments: this.assignments() });
    }

    /** Every template, fetched once when the modal opens. */
    private templatesResource = rxResource<ApiTemplate[], void>({
        stream: () =>
            this.templatesService.getAll({ page: 1, limit: CREATE_SCREEN_TEMPLATE_LIMIT }),
    });
}
