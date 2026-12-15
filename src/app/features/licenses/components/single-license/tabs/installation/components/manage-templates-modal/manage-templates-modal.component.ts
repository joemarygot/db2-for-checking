/** Angular Imports */
import { DatePipe } from '@angular/common';
import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Third Party Imports */
import { Button, Modal } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiChecklistTemplate } from '@core/services/checklist-templates/checklist-templates.interfaces';

/** Shared Imports */
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
import { NtvTableCellDirective, SearchbarComponent, TableComponent } from '@shared';
import { SVG_ICONS } from '@shared/constants';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { TableColumn } from '@shared/interfaces';

/** Local Imports */
import {
    ManageTemplateFilter,
    RenameTemplateEvent,
} from '../../../../../interface/installations.interface';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Access badge text colour. */
const ACCESS_BADGE_COLORS: Record<string, string> = {
    Shared: '#095AF3',
    'Only you': '#586176',
};

/** Access badge background, the text colour at 12% alpha. */
const ACCESS_BADGE_BACKGROUNDS: Record<string, string> = {
    Shared: '#095AF31F',
    'Only you': '#5861761F',
};

/** A template as a table row. */
interface TemplateRow extends ApiChecklistTemplate {
    /** Row id the table keys on. */
    id: string;
    /** Contents cell text. */
    contents: string;
}

/** Modal listing the saved templates, where they can be renamed, set as default or deleted. */
@Component({
    selector: 'app-manage-templates-modal',
    standalone: true,
    imports: [
        Button,
        ConfirmationModalComponent,
        DatePipe,
        FormsModule,
        Modal,
        ModalCloseComponent,
        NtvTableCellDirective,
        SearchbarComponent,
        TableComponent,
    ],
    templateUrl: './manage-templates-modal.component.html',
    styleUrl: './manage-templates-modal.component.scss',
})
export class ManageTemplatesModalComponent {
    /** Whether the modal is visible. */
    public isVisible = input.required<boolean>();

    /** Saved templates. */
    public templates = input.required<ApiChecklistTemplate[]>();

    /** Emits the id of the template picked as default. */
    public setDefault = output<string>();

    /** Emits a template id and its new name. */
    public rename = output<RenameTemplateEvent>();

    /** Emits the ids of the templates to delete. */
    public deleteTemplates = output<string[]>();

    /** Emits when the user goes back to the Insert modal. */
    public back = output<void>();

    /** Emits when the modal closes. */
    public closed = output<void>();

    /** Shared modal button configs. */
    protected readonly modalButtons = MODAL_BUTTONS;

    /** Table columns. */
    protected readonly columns: TableColumn[] = [
        { field: 'name', header: 'Template', width: '240px', noCapitalize: true },
        {
            field: 'access',
            header: 'Access',
            width: '110px',
            type: 'badge',
            colorMap: ACCESS_BADGE_COLORS,
            bgColorMap: ACCESS_BADGE_BACKGROUNDS,
        },
        { field: 'contents', header: 'Contents', width: '160px' },
        { field: 'usedOn', header: 'Used on', width: '120px' },
        { field: 'lastUsed', header: 'Last used', width: '120px' },
        { field: 'actions', header: 'Actions', width: '120px' },
    ];

    /** Sprite icon ids. */
    protected readonly icons: typeof SVG_ICONS = SVG_ICONS;

    /** Path to the icon sprite file. */
    protected readonly spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Text typed in the search box. */
    protected readonly searchTerm = signal<string>('');

    /** Active filter chip. */
    protected readonly filter = signal<ManageTemplateFilter>('all');

    /** Ids of the ticked rows. */
    protected readonly selectedIds = signal<ReadonlySet<string>>(new Set());

    /** Ids waiting on the delete confirmation. */
    protected readonly pendingDeleteIds = signal<string[]>([]);

    /** Message shown in the delete confirmation. */
    protected readonly deleteMessage = computed<string>(() => {
        const ids = this.pendingDeleteIds();
        if (ids.length === 1) {
            const name = this.templates().find((t) => t.templateId === ids[0])?.name ?? 'this template';
            return `Are you sure you want to delete '${name}'? Existing checklists will not change. This action cannot be undone.`;
        }
        return `Are you sure you want to delete ${ids.length} templates? Existing checklists will not change. This action cannot be undone.`;
    });

    /** Id of the template shown as a rename box, if any. */
    protected readonly editingId = signal<string | null>(null);

    /** Text in the rename box. */
    protected readonly editName = signal<string>('');

    /** Filter chips with their counts. */
    protected readonly filterChips = computed<{ key: ManageTemplateFilter; label: string }[]>(
        () => {
            const all = this.templates();
            return [
                { key: 'all', label: `All · ${all.length}` },
                {
                    key: 'shared',
                    label: `Shared · ${all.filter((t) => t.access === 'Shared').length}`,
                },
                {
                    key: 'mine',
                    label: `Created by you · ${all.filter((t) => t.createdByMe).length}`,
                },
                {
                    key: 'never-used',
                    label: `Never used · ${all.filter((t) => !t.usedOnCount).length}`,
                },
            ];
        },
    );

    /** Templates matching the search text and the active chip. */
    protected readonly visibleTemplates = computed<ApiChecklistTemplate[]>(() => {
        const term = this.searchTerm().trim().toLowerCase();
        const filter = this.filter();
        return this.templates().filter((t) => {
            if (term && !t.name.toLowerCase().includes(term)) return false;
            if (filter === 'shared') return t.access === 'Shared';
            if (filter === 'mine') return t.createdByMe;
            if (filter === 'never-used') return !t.usedOnCount;
            return true;
        });
    });

    /** Number of ticked rows that still exist. */
    protected readonly selectedCount = computed<number>(
        () => this.templates().filter((t) => this.selectedIds().has(t.templateId)).length,
    );

    /** Table rows for the visible templates. */
    protected readonly rows = computed<TemplateRow[]>(() =>
        this.visibleTemplates().map((t) => ({
            ...t,
            id: t.templateId,
            contents: this.contentsOf(t),
        })),
    );

    /**
     * Builds the contents cell text.
     *
     * @param template - The template to summarise.
     * @returns Text such as "4 sections · 12 tasks".
     */
    protected contentsOf(template: ApiChecklistTemplate): string {
        const sections = template.sections.length;
        const tasks = template.sections.reduce((sum, s) => sum + s.tasks.length, 0);
        return `${sections} ${sections === 1 ? 'section' : 'sections'} · ${tasks} ${tasks === 1 ? 'task' : 'tasks'}`;
    }

    /**
     * Stores the ids of the rows ticked in the table.
     *
     * @param rows - The currently ticked rows.
     */
    protected onSelectionChange(rows: TemplateRow[]): void {
        this.selectedIds.set(new Set(rows.map((row) => row.id)));
    }

    /**
     * Turns a template name into a rename box.
     *
     * @param template - The template to rename.
     */
    protected startRename(template: ApiChecklistTemplate): void {
        this.editingId.set(template.templateId);
        this.editName.set(template.name);
    }

    /** Saves the rename box and closes it. */
    protected commitRename(): void {
        const id = this.editingId();
        const name = this.editName().trim();
        const current = this.templates().find((t) => t.templateId === id);
        this.editingId.set(null);
        if (!id || !name || name === current?.name) return;

        this.rename.emit({ templateId: id, name });
    }

    /** Closes the rename box without saving. */
    protected cancelRename(): void {
        this.editingId.set(null);
    }

    /**
     * Deletes one template.
     *
     * @param templateId - The template to delete.
     */
    protected onDelete(templateId: string): void {
        this.pendingDeleteIds.set([templateId]);
    }

    /** Asks to delete every ticked template. */
    protected onDeleteSelected(): void {
        const ids = this.templates()
            .filter((t) => this.selectedIds().has(t.templateId))
            .map((t) => t.templateId);
        this.pendingDeleteIds.set(ids);
    }

    /** Deletes the templates waiting on the confirmation. */
    protected onConfirmDelete(): void {
        const ids = this.pendingDeleteIds();
        this.pendingDeleteIds.set([]);
        this.selectedIds.update((current) => {
            const next = new Set(current);
            ids.forEach((id) => next.delete(id));
            return next;
        });
        this.deleteTemplates.emit(ids);
    }

    /** Closes the delete confirmation without deleting. */
    protected onCancelDelete(): void {
        this.pendingDeleteIds.set([]);
    }

    /** Closes the modal and clears its state. */
    protected onClose(): void {
        this.selectedIds.set(new Set());
        this.pendingDeleteIds.set([]);
        this.editingId.set(null);
        this.searchTerm.set('');
        this.filter.set('all');
        this.closed.emit();
    }
}
