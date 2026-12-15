/** Angular Imports */
import { Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { CheckboxCardComponent } from '@shared/components/checkbox-card/checkbox-card.component';

/** Third Party Imports */
import { Button, Checkbox, Modal } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiChecklistTemplate } from '@core/services/checklist-templates/checklist-templates.interfaces';

/** Shared Imports */
import { SearchbarComponent } from '@shared';
import { SVG_ICONS } from '@shared/constants';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';

/** Local Imports */
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';
import { InsertTemplateEvent } from '../../../../../interface/installations.interface';

/** Modal that previews a saved template and inserts its sections into the license checklist. */
@Component({
    selector: 'app-insert-template-modal',
    standalone: true,
    imports: [
        ModalCloseComponent,
        Button,
        Checkbox,
        Modal,
        SearchbarComponent,
        CheckboxCardComponent,
    ],
    templateUrl: './insert-template-modal.component.html',
    styleUrl: './insert-template-modal.component.scss',
})
export class InsertTemplateModalComponent {
    /** Shared modal button configs. */
    public modalButtons = MODAL_BUTTONS;

    /** Whether the modal is visible. */
    public isVisible = input.required<boolean>();

    /** Saved templates to pick from. */
    public templates = input.required<ApiChecklistTemplate[]>();

    /** Emits the picked template and whether it replaces the current checklist. */
    public insertTemplate = output<InsertTemplateEvent>();

    /** Emits when the user opens Manage templates. */
    public manage = output<void>();

    /** Emits when the modal closes without inserting. */
    public cancel = output<void>();

    /** Sprite icon ids. */
    protected readonly icons: typeof SVG_ICONS = SVG_ICONS;

    /** Path to the icon sprite file. */
    protected readonly spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Text typed in the search box. */
    protected readonly searchTerm = signal<string>('');

    /** Whether the template replaces the current checklist. */
    protected readonly replaceCurrent = signal<boolean>(false);

    /** Id of the picked template; falls back to the default template, then the first one. */
    protected readonly selectedId = linkedSignal<string | null>(
        () =>
            this.templates().find((t) => t.isDefault)?.templateId ??
            this.templates()[0]?.templateId ??
            null,
    );

    /** Templates matching the search text. */
    protected readonly filteredTemplates = computed<ApiChecklistTemplate[]>(() => {
        const term = this.searchTerm().trim().toLowerCase();
        return this.templates().filter((t) => t.name.toLowerCase().includes(term));
    });

    /** The picked template, if it still exists. */
    protected readonly selectedTemplate = computed<ApiChecklistTemplate | null>(
        () => this.templates().find((t) => t.templateId === this.selectedId()) ?? null,
    );

    /** Label of the insert button. */
    protected readonly insertLabel = computed<string>(() => {
        const count = this.selectedTemplate()?.sections.length ?? 0;
        return `Insert ${count} ${count === 1 ? 'section' : 'sections'}`;
    });

    /**
     * Builds the one-line summary shown under a template name.
     *
     * @param template - The template to summarise.
     * @returns Text such as "Shared · 4 sections · 12 tasks".
     */
    protected summaryOf(template: ApiChecklistTemplate): string {
        const sections = template.sections.length;
        const tasks = template.sections.reduce((sum, s) => sum + s.tasks.length, 0);
        return `${template.access} · ${sections} ${sections === 1 ? 'section' : 'sections'} · ${tasks} ${tasks === 1 ? 'task' : 'tasks'}`;
    }

    /** Emits the insert event for the picked template. */
    protected onInsert(): void {
        const template = this.selectedTemplate();
        if (!template) return;

        this.insertTemplate.emit({ template, replace: this.replaceCurrent() });
        this.replaceCurrent.set(false);
    }

    /** Closes the modal and resets the form. */
    protected onCancel(): void {
        this.replaceCurrent.set(false);
        this.searchTerm.set('');
        this.cancel.emit();
    }
}
