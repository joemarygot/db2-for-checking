/** Angular imports */
import {
    CdkDrag,
    CdkDragDrop,
    CdkDragHandle,
    CdkDropList,
    moveItemInArray,
} from '@angular/cdk/drag-drop';
import { DatePipe } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    linkedSignal,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { catchError, EMPTY, forkJoin, map, Observable, of, switchMap } from 'rxjs';

/** Core imports */
import { ApiChecklists, AuthService, LicensesService } from '@core';
import { ChecklistTemplatesService } from '@core/services/checklist-templates/checklist-templates.service';

/** Component imports */
import {
    AutocompleteOption,
    Checkbox,
    DatePicker,
    Popover,
    Skeleton,
} from '@ntv360/component-pantry';
import { ButtonComponent, ConfirmationModalComponent, ToastService } from '@shared';
import { EditChecklistModalComponent } from './components/edit-checklist-modal/edit-checklist-modal.component';
import { InsertTemplateModalComponent } from './components/insert-template-modal/insert-template-modal.component';
import { ManageTemplatesModalComponent } from './components/manage-templates-modal/manage-templates-modal.component';

/** Local imports */
import { CreateChecklistDto } from '@core/dto';
import { ApiChecklistTemplate } from '@core/services/checklist-templates/checklist-templates.interfaces';
import { ApiEntityChecklist } from '@core/services/licenses/licenses.interfaces';
import {
    ChecklistTaskItem,
    CombinedChecklist,
    InsertTemplateEvent,
    InstallationProgress,
    RenameTemplateEvent,
    SectionMenuAction,
    SectionMenuOption,
} from '@features/licenses/components/interface/installations.interface';
import { SECTION_MENU_OPTIONS } from '@features/licenses/constants/installation-section-menu.constant';
import {
    INSTALLATION_CHECKLIST_ENTITY_ID,
    INSTALLATION_MIN_LOADING_MS,
    TASK_ROW_ACTIONS,
    TEMPLATE_ACTIONS,
} from '@features/licenses/constants/installation.constant';
import { SVG_ICONS } from '@shared/constants';
import {
    formatDateMedium,
    formatDateOnly,
    startOfDay,
    toValidDate,
    withLoading,
} from '@shared/utils';

/** Installation tab of the single license page: progress card, section checklists and the add-section form. */
@Component({
    selector: 'app-installation',
    imports: [
        ButtonComponent,
        FormsModule,
        EditChecklistModalComponent,
        InsertTemplateModalComponent,
        ManageTemplatesModalComponent,
        ConfirmationModalComponent,
        Checkbox,
        DatePicker,
        Skeleton,
        DatePipe,
        CdkDrag,
        CdkDragHandle,
        CdkDropList,
        Popover,
    ],
    templateUrl: './installation.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './installation.component.scss',
})
export class InstallationComponent {
    /** Licenses service used for every checklist request. */
    private readonly licensesService = inject(LicensesService);

    /** Templates service used for the Insert, Manage and Save as new actions. */
    private readonly templatesService = inject(ChecklistTemplatesService);

    /** Toast service for success messages. */
    private readonly toastService = inject(ToastService);

    /** Auth service, source of the signed-in user stamped on saved work. */
    private readonly authService = inject(AuthService);

    /** Destroy ref that ends every subscription with the component. */
    private readonly destroyRef = inject(DestroyRef);

    /** Route read once for the license id. */
    private readonly route = inject(ActivatedRoute);

    /** Text box at the bottom that adds a section. */
    private readonly addSectionInput = viewChild<ElementRef<HTMLInputElement>>('addSectionInput');

    /** Inline text box shown while a task is being renamed. */
    protected readonly taskEditInput = viewChild<ElementRef<HTMLInputElement>>('taskEditInput');

    /** Sprite icon ids. */
    protected readonly icons: typeof SVG_ICONS = SVG_ICONS;

    /** Path to the icon sprite file. */
    protected readonly spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Options listed in each section's "..." menu. */
    protected readonly sectionMenuOptions: SectionMenuOption[] = SECTION_MENU_OPTIONS;

    /** Template action buttons in the sidebar footer. */
    protected readonly templateActions = TEMPLATE_ACTIONS;

    /** Action buttons rendered for each checklist task row. */
    protected readonly taskRowActions = TASK_ROW_ACTIONS;

    /** Whether a checklist title is being saved. */
    protected readonly isSavingTitle = signal<boolean>(false);

    /** Whether a task change is being saved. */
    protected readonly isSavingTask = signal<boolean>(false);

    /** Whether a section is being saved. */
    protected readonly isSavingSection = signal<boolean>(false);

    /** Keeps the skeleton up until the minimum loading time has passed. */
    private readonly manualLoading = signal<boolean>(false);

    /** Timestamp of the moment the last load started. */
    private readonly loadingStartedAt = signal<number>(0);

    /** Title picked in the Add Task form. */
    protected readonly selectedTitle = signal<string>('');

    /** Task texts typed in the Add Task form. */
    protected readonly taskDescriptions = signal<string[]>(['']);

    /** Title typed in the create-checklist input. */
    protected readonly checklistTitle = signal<string>('');

    /** Title typed in the Add section input. */
    protected readonly newSectionTitle = signal<string>('');

    /** Whether the Add Task form is open. */
    protected readonly isAddingTask = signal<boolean>(false);

    /** Ids of the sections collapsed by the user. */
    protected readonly collapsedSectionIds = signal<ReadonlySet<string>>(new Set());

    /** Tasks whose date shows the full date and time, keyed by section id and label. */
    protected readonly expandedTaskDates = signal<ReadonlySet<string>>(new Set());

    /** Task currently shown as an inline text box, if any. */
    protected readonly editingTask = signal<{
        entityChecklistId: string;
        taskIndex: number;
    } | null>(null);

    /** Section the edit and delete modals act on. */
    protected readonly activeChecklist = signal<ApiChecklists | null>(null);

    /** Task the delete modal acts on. */
    protected readonly activeEntityTask = signal<{
        entityChecklistId: string;
        taskIndex: number;
        label: string;
    } | null>(null);

    /** Whether the rename section modal is open. */
    protected readonly showEditModal = signal<boolean>(false);

    /** Whether the delete section modal is open. */
    protected readonly showDeleteModal = signal<boolean>(false);

    /** Whether the Insert from template modal is open. */
    protected readonly showInsertModal = signal<boolean>(false);

    /** Whether the Manage templates modal is open. */
    protected readonly showManageModal = signal<boolean>(false);

    /** Whether the delete task modal is open. */
    protected readonly showDeleteTaskModal = signal<boolean>(false);

    /** Saved templates, empty until the first response. */
    protected readonly templatesData = computed<ApiChecklistTemplate[]>(() =>
        this.templatesResource.hasValue() ? this.templatesResource.value() : [],
    );

    /** Name of the default template shown in the sidebar footer. */
    protected readonly defaultTemplateName = computed<string>(
        () => this.templatesData().find((t) => t.isDefault)?.name ?? '—',
    );

    /** Checklist definitions, empty until the first response. */
    protected readonly checklistData = computed<ApiChecklists[]>(() =>
        this.checklistsResource.hasValue() ? this.checklistsResource.value() : [],
    );

    /** Entity checklists, empty until the first response. */
    protected readonly entityChecklistsData = computed<ApiEntityChecklist[]>(() =>
        this.entityChecklistsResource.hasValue() ? this.entityChecklistsResource.value() : [],
    );

    /** Whether the first fetch of either list is running; refreshes after a save do not count. */
    protected readonly isLoading = computed<boolean>(
        () =>
            this.checklistsResource.status() === 'loading' ||
            this.entityChecklistsResource.status() === 'loading',
    );

    /** License id from the route. */
    private readonly targetId = computed<string>(() => this.route.snapshot.paramMap.get('id')!);

    /** The license record, read for its installation dates. */
    private readonly licenseResource = rxResource({
        params: () => this.targetId(),
        stream: ({ params }) => this.licensesService.getLicenseById(params),
    });

    /** Installation date shown in the header picker; follows the stored value until a save. */
    protected readonly installDate = linkedSignal<Date | null>(() =>
        this.licenseResource.hasValue()
            ? toValidDate(this.licenseResource.value().installDate)
            : null,
    );

    /** Date the installation was requested; read-only. */
    protected readonly installRequestDate = computed<Date | null>(() =>
        this.licenseResource.hasValue()
            ? toValidDate(this.licenseResource.value().installRequestDate)
            : null,
    );

    /** Request date as shown in the header, or the em dash when there is none. */
    protected readonly installRequestLabel = computed<string>(() =>
        formatDateMedium(this.installRequestDate()),
    );

    /** True while the installation date is being saved. */
    protected readonly isSavingInstallDate = signal<boolean>(false);

    /** Whether the skeleton shows, held up to the minimum loading time. */
    protected readonly minDurationLoading = computed<boolean>(
        () => this.isLoading() || this.manualLoading(),
    );

    /** Sections of this license merged by title, ready to render. */
    protected readonly combinedChecklists = computed<CombinedChecklist[]>(() => {
        const entities = this.entityChecklistsData().filter((e) => e.targetId === this.targetId());
        const checklists = this.checklistData();
        const collapsed = this.collapsedSectionIds();
        const uniqueByTitle = new Map<string, CombinedChecklist>();

        entities.forEach((entity) => {
            const title =
                checklists.find((c) => c.checklistId === entity.checklistId)?.title ||
                'Unknown Checklist';
            const items = this.readEntityItems(entity);
            const existing = uniqueByTitle.get(title);

            if (!existing) {
                const completedCount = items.filter((i) => i.completed).length;
                uniqueByTitle.set(title, {
                    entityChecklistId: entity.entityChecklistId,
                    title,
                    items,
                    progress: items.length ? Math.round((completedCount / items.length) * 100) : 0,
                    completedCount,
                    isExpanded: !collapsed.has(entity.entityChecklistId),
                });
                return;
            }

            for (const item of items) {
                if (!existing.items.some((i) => i.label === item.label)) existing.items.push(item);
            }
            const completedCount = existing.items.filter((i) => i.completed).length;
            existing.completedCount = completedCount;
            existing.progress = existing.items.length
                ? Math.round((completedCount / existing.items.length) * 100)
                : 0;
        });

        return Array.from(uniqueByTitle.values());
    });

    /** Overall completion across every section, for the Installation Progress card. */
    protected readonly overallProgress = computed<InstallationProgress>(() => {
        const checklists = this.combinedChecklists();
        const total = checklists.reduce((sum, checklist) => sum + checklist.items.length, 0);
        const done = checklists.reduce(
            (sum, checklist) => sum + checklist.items.filter((item) => item.completed).length,
            0,
        );
        const percent = total ? Math.round((done / total) * 100) : 0;
        const status = done === 0 ? 'Not Started' : done === total ? 'Completed' : 'In Progress';

        return { total, done, percent, status };
    });

    /** Title options for the Add Task autocomplete. */
    protected readonly taskTitleOptions = computed<AutocompleteOption[]>(() =>
        Array.from(new Set(this.checklistData().map((item) => item.title))).map((title) => ({
            value: title,
            label: title,
        })),
    );

    /** Whether the Add Task form is missing a title or has a blank task. */
    protected readonly isAddTaskDisabled = computed<boolean>(
        () =>
            !this.selectedTitle() ||
            this.taskDescriptions().some((desc) => !desc || desc.trim() === ''),
    );

    /** Whether Save task can publish the tasks typed into the open Add Task form. */
    protected readonly canSaveTask = computed<boolean>(
        () => this.isAddingTask() && !this.isAddTaskDisabled() && !this.isSavingTask(),
    );

    constructor() {
        effect(() => {
            this.taskEditInput()?.nativeElement.focus();
        });

        effect(() => {
            if (this.isLoading()) {
                this.manualLoading.set(true);
                this.loadingStartedAt.set(Date.now());
                return;
            }

            const elapsedTime = Date.now() - untracked(this.loadingStartedAt);
            const remainingTime = Math.max(0, INSTALLATION_MIN_LOADING_MS - elapsedTime);

            if (remainingTime > 0) setTimeout(() => this.manualLoading.set(false), remainingTime);
            else this.manualLoading.set(false);
        });
    }

    /** Runs the option picked from a section's "..." menu.
     *
     * @param action - The menu option that was picked
     * @param checklist - The section the menu belongs to
     */
    protected onSectionMenuAction(action: SectionMenuAction, checklist: CombinedChecklist): void {
        switch (action) {
            case 'duplicate':
                this.duplicateSection(checklist);
                return;
            case 'save-template':
                this.saveSectionAsTemplate(checklist);
                return;
            case 'move-up':
                this.moveSection(checklist, -1);
                return;
            case 'move-down':
                this.moveSection(checklist, 1);
                return;
            case 'delete': {
                const row = this.checklistData().find((item) => item.title === checklist.title);
                if (row) this.onActionClick({ action: 'delete', row });
                return;
            }
        }
    }

    /**
     * Runs a template action button from the sidebar footer.
     *
     * @param key - The action that was clicked
     */
    protected onTemplateAction(key: 'insert' | 'saveAsNew'): void {
        if (key === 'insert') this.showInsertModal.set(true);
        else this.saveChecklistAsTemplate();
    }

    /** Scrolls to the Add section box and puts the cursor in it. */
    protected focusAddSection(): void {
        const input = this.addSectionInput()?.nativeElement;
        input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        input?.focus();
    }

    /** Closes the Insert from template modal. */
    protected onCloseInsertModal(): void {
        this.showInsertModal.set(false);
    }

    /** Swaps the Insert modal for the Manage templates modal. */
    protected onOpenManageModal(): void {
        this.showInsertModal.set(false);
        this.showManageModal.set(true);
    }

    /** Closes the Manage templates modal. */
    protected onCloseManageModal(): void {
        this.showManageModal.set(false);
    }

    /** Swaps the Manage templates modal back for the Insert modal. */
    protected onBackToTemplates(): void {
        this.showManageModal.set(false);
        this.showInsertModal.set(true);
    }

    /**
     * Adds a template's sections to this license, optionally replacing the current checklist, and offers an undo.
     *
     * @param event - The template and whether it replaces the current checklist
     */
    protected onInsertTemplate(event: InsertTemplateEvent): void {
        const userId = this.authService.user()?.data.userId || '';
        const sections = event.template.sections;
        const known = new Map(this.checklistData().map((c) => [c.title, c.checklistId]));
        const missingTitles = Array.from(new Set(sections.map((s) => s.title))).filter(
            (title) => !known.has(title),
        );
        const previous = event.replace
            ? this.entityChecklistsData().filter((e) => e.targetId === this.targetId())
            : [];

        const definitions$: Observable<ApiChecklists[]> = missingTitles.length
            ? forkJoin(
                  missingTitles.map((title) =>
                      this.licensesService.createChecklist({
                          title,
                          description: '',
                          entityId: INSTALLATION_CHECKLIST_ENTITY_ID,
                          items: '[]',
                          createdBy: userId,
                      }),
                  ),
              )
            : of([]);
        const removal$: Observable<void[]> = previous.length
            ? forkJoin(
                  previous.map((e) =>
                      this.licensesService.deleteEntityChecklistById(e.entityChecklistId),
                  ),
              )
            : of([]);

        forkJoin([definitions$, removal$])
            .pipe(
                switchMap(([created]) => {
                    created.forEach((c) => known.set(c.title, c.checklistId));
                    return sections.length
                        ? forkJoin(
                              sections.map((section) =>
                                  this.licensesService.createEntityChecklist({
                                      targetId: this.targetId(),
                                      checklistId: known.get(section.title)!,
                                      items: JSON.stringify(
                                          section.tasks.map((task) => this.buildTaskItem(task)),
                                      ),
                                      createdBy: userId,
                                  }),
                              ),
                          )
                        : of([]);
                }),
                withLoading(this.isSavingSection),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (inserted) => {
                    this.showInsertModal.set(false);
                    this.checklistsResource.reload();
                    this.entityChecklistsResource.reload();
                    this.templatesService
                        .update(event.template.templateId, { markUsed: true })
                        .pipe(takeUntilDestroyed(this.destroyRef))
                        .subscribe({ next: () => this.templatesResource.reload() });
                    this.toastService.show({
                        severity: 'success',
                        message: `Inserted ${sections.length} ${sections.length === 1 ? 'section' : 'sections'} from "${event.template.name}"`,
                        action: {
                            label: 'Undo',
                            handler: () => this.undoInsert(inserted, previous),
                        },
                    });
                },
            });
    }

    /**
     * Reverses an insert by removing the added sections and restoring any that were replaced.
     *
     * @param inserted - Sections the insert created
     * @param previous - Sections the insert replaced
     */
    private undoInsert(inserted: ApiEntityChecklist[], previous: ApiEntityChecklist[]): void {
        const ops: Observable<unknown>[] = [
            ...inserted.map((e) =>
                this.licensesService.deleteEntityChecklistById(e.entityChecklistId),
            ),
            ...previous.map((e) =>
                this.licensesService.createEntityChecklist({
                    targetId: e.targetId,
                    checklistId: e.checklistId,
                    items: JSON.stringify(this.readEntityItems(e)),
                    createdBy: this.authService.user()?.data.userId || '',
                }),
            ),
        ];
        if (!ops.length) return;

        forkJoin(ops)
            .pipe(
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({ next: () => this.entityChecklistsResource.reload() });
    }

    /** Saves this license's sections and tasks as a new template. */
    private saveChecklistAsTemplate(): void {
        const sections = this.combinedChecklists().map((checklist) => ({
            title: checklist.title,
            tasks: checklist.items.map((item) => item.label),
        }));
        if (!sections.length) {
            this.toastService.warning('Add a section before saving a template.');
            return;
        }

        const name = `Installation template ${this.templatesData().length + 1}`;
        this.templatesService
            .create({ name, sections })
            .pipe(
                withLoading(this.isSavingSection),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.templatesResource.reload();
                    this.toastService.success(`Saved as "${name}".`, 'Template saved');
                },
            });
    }

    /**
     * Makes a template the default for new licenses.
     *
     * @param templateId - The template to make default
     */
    protected onSetDefaultTemplate(templateId: string): void {
        this.templatesService
            .update(templateId, { isDefault: true })
            .pipe(
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({ next: () => this.templatesResource.reload() });
    }

    /**
     * Renames a template.
     *
     * @param event - The template id and its new name
     */
    protected onRenameTemplate(event: RenameTemplateEvent): void {
        this.templatesService
            .update(event.templateId, { name: event.name })
            .pipe(
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({ next: () => this.templatesResource.reload() });
    }

    /**
     * Deletes templates and confirms with a toast.
     *
     * @param ids - Ids of the templates to delete
     */
    protected onDeleteTemplates(ids: string[]): void {
        if (!ids.length) return;

        this.templatesService
            .bulkDelete({ ids })
            .pipe(
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.templatesResource.reload();
                    this.toastService.success(
                        `${ids.length} ${ids.length === 1 ? 'template was' : 'templates were'} deleted.`,
                        'Templates deleted',
                    );
                },
            });
    }

    /** Moves a section one place up or down; the new order is kept for this view.
     *
     * @param checklist - The section to move
     * @param direction - `-1` moves it up, `1` moves it down
     */
    private moveSection(checklist: CombinedChecklist, direction: -1 | 1): void {
        const entities = [...this.entityChecklistsData()];
        const target = entities.find((e) => e.entityChecklistId === checklist.entityChecklistId);
        if (!target) return;

        const sameTarget = entities
            .map((entity, index) => ({ entity, index }))
            .filter((x) => x.entity.targetId === target.targetId);
        const position = sameTarget.findIndex(
            (x) => x.entity.entityChecklistId === checklist.entityChecklistId,
        );
        const neighbour = sameTarget[position + direction];
        if (position < 0 || !neighbour) return;

        const current = sameTarget[position];
        [entities[current.index], entities[neighbour.index]] = [
            entities[neighbour.index],
            entities[current.index],
        ];
        this.entityChecklistsResource.set(entities);
    }

    /** Scrolls the checklist to a section from the Sections list.
     * @param entityChecklistId - The section to bring into view
     */
    protected scrollToSection(entityChecklistId: string): void {
        document
            .getElementById(`installation-section-${entityChecklistId}`)
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    /** Opens or closes the Add Task form, clearing it when it closes.*/
    protected toggleAddTask(): void {
        this.isAddingTask.update((value) => !value);
        if (this.isAddingTask()) return;

        this.selectedTitle.set('');
        this.taskDescriptions.set(['']);
    }

    /** Adds an empty task input to the Add Task form. */
    protected addTaskInput(): void {
        this.taskDescriptions.update((descriptions) => [...descriptions, '']);
    }

    /** Removes a task input from the Add Task form.
     *
     * @param index - Position of the input to remove
     */
    protected removeTaskInput(index: number): void {
        this.taskDescriptions.update((descriptions) => descriptions.filter((_, i) => i !== index));
    }

    /** Opens the delete or rename modal for the clicked section.
     *
     * @param event - The action name and the section row
     */
    protected onActionClick(event: { action: string; row: ApiChecklists }): void {
        switch (event.action) {
            case 'delete':
                this.activeChecklist.set(event.row);
                this.showDeleteModal.set(true);
                break;
            case 'edit':
                this.activeChecklist.set(event.row);
                this.showEditModal.set(true);
                break;
            default:
                break;
        }
    }

    /** Closes the delete section modal without deleting. */
    protected onDeleteCancel(): void {
        this.showDeleteModal.set(false);
        this.activeChecklist.set(null);
    }

    /** Closes the rename section modal without saving. */
    protected onCloseEditModal(): void {
        this.showEditModal.set(false);
        this.activeChecklist.set(null);
    }

    /** Opens the clicked license in a new window.
     *
     * @param event - The clicked cell's field, value and row
     */
    protected onCellClick(event: {
        field: string;
        value: unknown;
        row: Record<string, unknown>;
    }): void {
        if (!event.row['id']) return;

        window.open(`/dealers/licenses/${event.row['id']}`, '_blank');
    }

    /** Expands or collapses a section.
     *
     * @param checklist - The section to toggle
     */
    protected toggleCollapse(checklist: CombinedChecklist): void {
        this.collapsedSectionIds.update((current) => {
            const next = new Set(current);
            if (!next.delete(checklist.entityChecklistId)) next.add(checklist.entityChecklistId);
            return next;
        });
    }

    /** Tells whether a task is currently shown as an inline text box.
     *
     * @param entityChecklistId - The section the task belongs to
     * @param taskIndex - The task's position in the section
     * @returns True when that task is being renamed
     */
    protected isEditingTask(entityChecklistId: string, taskIndex: number): boolean {
        const editing = this.editingTask();
        return editing?.entityChecklistId === entityChecklistId && editing.taskIndex === taskIndex;
    }

    /** Turns a task into an inline text box for renaming.
     *
     * @param entityChecklistId - The section the task belongs to
     * @param taskIndex - The task's position in the section
     */
    protected startTaskEdit(entityChecklistId: string, taskIndex: number): void {
        this.editingTask.set({ entityChecklistId, taskIndex });
    }

    /** Closes the inline text box without saving. */
    protected cancelTaskEdit(): void {
        this.editingTask.set(null);
    }

    /** Tells whether a task's date shows the full date and time.
     *
     * @param entityChecklistId - The section the task belongs to
     * @param label - The task's label
     * @returns True when the full date and time is showing
     */
    protected isTaskDateExpanded(entityChecklistId: string, label: string): boolean {
        return this.expandedTaskDates().has(`${entityChecklistId}|${label}`);
    }

    /** Switches a task's date between the short date and the full date with time.
     *
     * @param entityChecklistId - The section the task belongs to
     * @param label - The task's label
     */
    protected toggleTaskDate(entityChecklistId: string, label: string): void {
        const key = `${entityChecklistId}|${label}`;
        this.expandedTaskDates.update((current) => {
            const next = new Set(current);
            if (!next.delete(key)) next.add(key);
            return next;
        });
    }

    /** Opens the delete modal for a task.
     *
     * @param entityChecklistId - The section the task belongs to
     * @param taskIndex - The task's position in the section
     * @param label - The task's label, shown in the modal
     */
    protected onDeleteTask(entityChecklistId: string, taskIndex: number, label: string): void {
        this.activeEntityTask.set({ entityChecklistId, taskIndex, label });
        this.showDeleteTaskModal.set(true);
    }

    /** Closes the delete task modal without deleting. */
    protected onCloseDeleteTaskModal(): void {
        this.showDeleteTaskModal.set(false);
        this.activeEntityTask.set(null);
    }

    /** Builds a new task stamped with the signed-in user and the current time.
     *
     * @param label - The task text
     * @returns The task ready to be saved
     */
    private buildTaskItem(label: string): ChecklistTaskItem {
        const user = this.authService.user()?.data;
        const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ');

        return {
            label,
            completed: false,
            createdBy: user?.userId || '',
            createdByName: fullName || user?.userName || '',
            createdAt: new Date().toISOString(),
        };
    }

    /** Parses a section's stored task list, tolerating string or array payloads.
     *
     * @param entity - The section to read
     * @returns A copy of its tasks, or an empty list when the payload is unreadable
     */
    private readEntityItems(entity: ApiEntityChecklist): ChecklistTaskItem[] {
        try {
            const parsed: unknown =
                typeof entity.items === 'string'
                    ? JSON.parse(entity.items as string)
                    : entity.items;
            return Array.isArray(parsed) ? [...(parsed as ChecklistTaskItem[])] : [];
        } catch {
            return [];
        }
    }

    /** Reads the new title's id out of the create response, which the API wraps in `data`.
     *
     * @param response - The create-title response, or an existing title row
     * @returns The checklist id to attach the section to
     */
    private resolveChecklistId(response: ApiChecklists | { data: ApiChecklists }): string {
        return 'data' in response ? response.data.checklistId : response.checklistId;
    }

    /** ==================================== API Calls ==================================== */

    /** Checklist definitions fetched from the API. */
    /**
     * Saves the installation date picked in the header, keeping it on or after the request date.
     *
     * @param date - The date picked in the header picker.
     */
    protected onInstallDateSelected(date: Date): void {
        const previous = this.installDate();
        const requested = this.installRequestDate();
        if (previous && startOfDay(previous).getTime() === startOfDay(date).getTime()) return;
        if (requested && startOfDay(date) < startOfDay(requested)) {
            this.toastService.error(
                `Installation date cannot be earlier than the request date (${this.installRequestLabel()}).`,
            );
            this.installDate.set(previous ? new Date(previous) : null);
            return;
        }

        this.installDate.set(date);
        this.licensesService
            .update(this.targetId(), { installDate: formatDateOnly(date) })
            .pipe(
                withLoading(this.isSavingInstallDate),
                catchError(() => {
                    this.installDate.set(previous);
                    this.toastService.error('We could not save the installation date. Try again.');
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() =>
                this.toastService.success(
                    `Installation set for ${formatDateMedium(date)}.`,
                    'Installation date updated',
                ),
            );
    }

    private readonly checklistsResource = rxResource({
        stream: () => this.licensesService.getAllChecklists().pipe(map((res) => [...res.data])),
    });

    /** Templates fetched from the API. */
    private readonly templatesResource = rxResource({
        stream: () => this.templatesService.getAll(),
    });

    /** Entity checklists fetched from the API; also holds the optimistic edits until the next reload. */
    private readonly entityChecklistsResource = rxResource({
        stream: () =>
            this.licensesService.getAllEntityChecklists().pipe(map((res) => [...res.data])),
    });

    /** Shows a section's new task list at once and saves it, restoring the previous list if the request fails.
     *
     * @param entity - The section being updated
     * @param nextItems - The complete task list to save
     * @param refresh - Reloads the sections after a successful save when true
     */
    private persistEntityItems(
        entity: ApiEntityChecklist,
        nextItems: ChecklistTaskItem[],
        refresh: boolean = true,
    ): void {
        const previous = this.entityChecklistsData();
        this.entityChecklistsResource.set(
            previous.map((e) =>
                e.entityChecklistId === entity.entityChecklistId
                    ? { ...e, items: nextItems as unknown as ApiEntityChecklist['items'] }
                    : e,
            ),
        );

        this.licensesService
            .updateEntityChecklistById(entity.entityChecklistId, {
                targetId: entity.targetId,
                checklistId: entity.checklistId,
                items: JSON.stringify(nextItems),
                updatedBy: this.authService.user()?.data.userId || '',
            })
            .pipe(
                catchError(() => {
                    this.entityChecklistsResource.set(previous);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    if (refresh) this.entityChecklistsResource.reload();
                },
            });
    }

    /** Saves a task's checked state, restoring the previous state if the request fails.
     *
     * @param entityChecklistId - The section that owns the task
     * @param itemIndex - The task's position in the section
     * @param completed - The new checked state
     */
    protected toggleChecklistItem(
        entityChecklistId: string,
        itemIndex: number,
        completed: boolean,
    ): void {
        const entity = this.entityChecklistsData().find(
            (e) => e.entityChecklistId === entityChecklistId,
        );
        if (!entity) return;

        const nextItems = this.readEntityItems(entity).map((item, index) =>
            index === itemIndex ? { ...item, completed } : item,
        );
        this.persistEntityItems(entity, nextItems, false);
    }

    /** Saves the inline text box value as the task's label; blank or unchanged values only close it.
     *
     * @param entityChecklistId - The section the task belongs to
     * @param taskIndex - The task's position in the section
     * @param label - The text typed into the text box
     */
    protected saveTaskEdit(entityChecklistId: string, taskIndex: number, label: string): void {
        if (!this.isEditingTask(entityChecklistId, taskIndex)) return;
        this.editingTask.set(null);

        const trimmed = label.trim();
        const entity = this.entityChecklistsData().find(
            (e) => e.entityChecklistId === entityChecklistId,
        );
        if (!entity || !trimmed) return;

        const items = this.readEntityItems(entity);
        if (!items[taskIndex] || items[taskIndex].label === trimmed) return;

        const nextItems = items.map((item, index) =>
            index === taskIndex ? { ...item, label: trimmed } : item,
        );
        this.persistEntityItems(entity, nextItems);
    }

    /** Reorders a section's tasks after a drag and drop and saves the new order.
     *
     * @param entityChecklistId - The section that was reordered
     * @param event - The drop event emitted by the section's list
     */
    protected onTaskDrop(entityChecklistId: string, event: CdkDragDrop<unknown>): void {
        if (event.previousIndex === event.currentIndex) return;

        const entity = this.entityChecklistsData().find(
            (e) => e.entityChecklistId === entityChecklistId,
        );
        if (!entity) return;

        const nextItems = this.readEntityItems(entity);
        moveItemInArray(nextItems, event.previousIndex, event.currentIndex);
        this.persistEntityItems(entity, nextItems, false);
    }

    /** Adds a task typed into a section's inline input.
     *
     * @param entityChecklistId - The section the task belongs to
     * @param label - The task text typed by the user
     */
    protected onAddInlineTask(entityChecklistId: string, label: string): void {
        const trimmed = label.trim();
        const entity = this.entityChecklistsData().find(
            (e) => e.entityChecklistId === entityChecklistId,
        );
        if (!trimmed || !entity) return;

        this.persistEntityItems(entity, [
            ...this.readEntityItems(entity),
            this.buildTaskItem(trimmed),
        ]);
    }

    /** Deletes the task chosen in the delete modal and confirms with a toast. */
    protected onDeleteTaskConfirm(): void {
        const active = this.activeEntityTask();
        if (!active) return;

        const entity = this.entityChecklistsData().find(
            (e) => e.entityChecklistId === active.entityChecklistId,
        );
        if (!entity) return;

        const items = this.readEntityItems(entity);
        items.splice(active.taskIndex, 1);

        this.licensesService
            .updateEntityChecklistById(active.entityChecklistId, {
                targetId: entity.targetId,
                checklistId: entity.checklistId,
                items: JSON.stringify(items),
                updatedBy: this.authService.user()?.data.userId || '',
            })
            .pipe(
                withLoading(this.isSavingTask),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.toastService.success(`"${active.label}" was deleted.`, 'Task deleted');
                    this.onCloseDeleteTaskModal();
                    this.entityChecklistsResource.reload();
                },
            });
    }

    /** Deletes the section chosen in the delete modal and confirms with a toast. */
    protected onDeleteConfirm(): void {
        const activeItem = this.activeChecklist();
        if (!activeItem) return;

        const entitiesToDelete = this.entityChecklistsData().filter(
            (e) => e.checklistId === activeItem.checklistId && e.targetId === this.targetId(),
        );
        const deleteOps: Observable<void>[] = [
            this.licensesService.deleteChecklistById(activeItem.checklistId),
            ...entitiesToDelete.map((entity) =>
                this.licensesService.deleteEntityChecklistById(entity.entityChecklistId),
            ),
        ];

        forkJoin(deleteOps)
            .pipe(
                withLoading(this.isSavingTask),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.toastService.success(
                        `"${activeItem.title}" was deleted.`,
                        'Section deleted',
                    );
                    this.showDeleteModal.set(false);
                    this.activeChecklist.set(null);
                    this.checklistsResource.reload();
                    this.entityChecklistsResource.reload();
                },
            });
    }

    /** Saves the renamed section title.
     *
     * @param newTitle - The updated title
     */
    protected onSaveTitle(newTitle: string): void {
        const activeItem = this.activeChecklist();
        if (!activeItem) return;

        const updateData: CreateChecklistDto = {
            title: newTitle,
            description: activeItem.description || '',
            entityId: INSTALLATION_CHECKLIST_ENTITY_ID,
            items: JSON.stringify(
                Array.isArray(activeItem.items)
                    ? activeItem.items
                    : activeItem.items
                      ? [activeItem.items]
                      : [],
            ),
            updatedBy: this.authService.user()?.data.userId || '',
        };

        this.licensesService
            .updateChecklistById(activeItem.checklistId, updateData)
            .pipe(
                withLoading(this.isSavingTask),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.showEditModal.set(false);
                    this.activeChecklist.set(null);
                    this.checklistsResource.reload();
                },
            });
    }

    /** Creates a checklist title from the create-checklist input. */
    protected onCreateChecklist(): void {
        if (!this.checklistTitle()) return;

        const newData: CreateChecklistDto = {
            title: this.checklistTitle(),
            description: '',
            entityId: INSTALLATION_CHECKLIST_ENTITY_ID,
            items: '{}',
            createdBy: this.authService.user()?.data.userId || '',
        };

        this.licensesService
            .createChecklist(newData)
            .pipe(
                withLoading(this.isSavingTitle),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.checklistTitle.set('');
                    this.checklistsResource.reload();
                },
            });
    }

    /** Adds a section for the typed title, creating the title first when it does not exist yet. */
    protected onCreateSection(): void {
        const title = this.newSectionTitle().trim();
        if (!title || this.isSavingSection()) return;

        const userId = this.authService.user()?.data.userId || '';
        const existing = this.checklistData().find((item) => item.title === title);

        const checklist$: Observable<ApiChecklists> = existing
            ? of(existing)
            : this.licensesService.createChecklist({
                  title,
                  description: '',
                  entityId: INSTALLATION_CHECKLIST_ENTITY_ID,
                  items: '{}',
                  createdBy: userId,
              });

        checklist$
            .pipe(
                switchMap((checklist) =>
                    this.licensesService.createEntityChecklist({
                        targetId: this.targetId(),
                        checklistId: this.resolveChecklistId(checklist),
                        items: '[]',
                        createdBy: userId,
                    }),
                ),
                withLoading(this.isSavingSection),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.newSectionTitle.set('');
                    this.checklistsResource.reload();
                    this.entityChecklistsResource.reload();
                },
            });
    }

    /**
     * Adds the tasks typed in the Add Task form to the picked section, creating the section when it is new.
     */
    protected onAddTask(): void {
        const checklists = this.checklistData();
        const title = this.selectedTitle();
        const checklistId = checklists.find((c) => c.title === title)?.checklistId;

        if (!checklistId) {
            this.toastService.error('Checklist not found');
            return;
        }

        const existingEntity = this.entityChecklistsData().find((e) => {
            if (e.targetId !== this.targetId()) return false;
            return checklists.find((c) => c.checklistId === e.checklistId)?.title === title;
        });

        const newItems = this.taskDescriptions()
            .filter((desc) => desc.trim() !== '')
            .map((desc) => this.buildTaskItem(desc));
        const userId = this.authService.user()?.data.userId || '';

        const request$: Observable<unknown> = existingEntity
            ? this.licensesService.updateEntityChecklistById(existingEntity.entityChecklistId, {
                  targetId: existingEntity.targetId,
                  checklistId: existingEntity.checklistId,
                  items: JSON.stringify([...this.readEntityItems(existingEntity), ...newItems]),
                  updatedBy: userId,
              })
            : this.licensesService.createEntityChecklist({
                  targetId: this.targetId(),
                  checklistId,
                  items: JSON.stringify(newItems),
                  createdBy: userId,
              });

        request$
            .pipe(
                withLoading(this.isSavingTask),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.taskDescriptions.set(['']);
                    this.selectedTitle.set('');
                    this.toggleAddTask();
                    this.entityChecklistsResource.reload();
                },
            });
    }

    /** Copies a section's tasks into a new section under the same checklist, unchecked and stamped with the current user.
     *
     * @param checklist - The section to duplicate
     */
    private duplicateSection(checklist: CombinedChecklist): void {
        const entity = this.entityChecklistsData().find(
            (e) => e.entityChecklistId === checklist.entityChecklistId,
        );
        if (!entity) return;

        const items = this.readEntityItems(entity).map((item) => this.buildTaskItem(item.label));

        this.licensesService
            .createEntityChecklist({
                targetId: entity.targetId,
                checklistId: entity.checklistId,
                items: JSON.stringify(items),
                createdBy: this.authService.user()?.data.userId || '',
            })
            .pipe(
                withLoading(this.isSavingSection),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.entityChecklistsResource.reload();
                },
            });
    }

    /** Saves a section's tasks as a reusable checklist definition.
     *
     * @param checklist - The section to save as a template
     */
    private saveSectionAsTemplate(checklist: CombinedChecklist): void {
        const entity = this.entityChecklistsData().find(
            (e) => e.entityChecklistId === checklist.entityChecklistId,
        );
        const definition = this.checklistData().find((c) => c.checklistId === entity?.checklistId);
        if (!entity || !definition) return;

        const items = this.readEntityItems(entity).map((item) => ({
            label: item.label,
            completed: false,
        }));

        this.licensesService
            .createChecklist({
                title: `${checklist.title} (Template)`,
                description: definition.description,
                entityId: definition.entityId,
                items: JSON.stringify(items),
                createdBy: this.authService.user()?.data.userId || '',
            })
            .pipe(
                withLoading(this.isSavingSection),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.checklistsResource.reload();
                },
            });
    }
}
