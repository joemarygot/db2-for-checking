/** Angular Imports */
import {
    AfterViewInit,
    Component,
    computed,
    DestroyRef,
    inject,
    OnDestroy,
    signal,
    TemplateRef,
    viewChild,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

/** Third Party Imports */
import { Button, Toast } from '@ntv360/component-pantry';

/** Core Imports */
import { CanComponentDeactivate, TemplatesService } from '@core';
import { MainLayoutStore, SubNavbarService } from '@layouts/main-layout';
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
import { SVG_ICONS, SVG_SPRITE_PATH } from '@shared/constants';
import { withLoading } from '@shared/utils';

/** Local Imports */
import {
    blankTemplate,
    cloneTemplateAsNew,
    EDITOR_LABELS,
    EDITOR_TOAST_DURATION,
    findTemplateSaveError,
    NUDGE_KEYS,
    NUDGE_STEP,
    NUDGE_STEP_LARGE,
    ScreenTemplate,
    TemplateEditorStateService,
    toCreateTemplateDto,
    toScreenTemplate,
} from '.';
import { TEMPLATES_PAGE_LIMIT, TEMPLATES_ROUTE } from '../../constants/templates.constants';
import { EditorCanvasComponent } from './editor-canvas/editor-canvas.component';
import { EditorSidePanelComponent } from './editor-side-panel/editor-side-panel.component';
import { EditorTopBarComponent } from './editor-top-bar/editor-top-bar.component';
import { TemplatePreviewComponent } from './template-preview/template-preview.component';
import { ZonePropertiesPanelComponent } from './zone-properties-panel/zone-properties-panel.component';

@Component({
    selector: 'app-template-editor',
    standalone: true,
    imports: [
        Button,
        ConfirmationModalComponent,
        EditorCanvasComponent,
        EditorSidePanelComponent,
        EditorTopBarComponent,
        TemplatePreviewComponent,
        Toast,
        ZonePropertiesPanelComponent,
    ],
    providers: [TemplateEditorStateService],
    templateUrl: './template-editor.component.html',
    styleUrl: './template-editor.component.scss',
    host: { '(document:keydown)': 'onKeydown($event)' },
})
export class TemplateEditorComponent implements CanComponentDeactivate, AfterViewInit, OnDestroy {
    /** Template editor state service. */
    public templateEditorStateService = inject(TemplateEditorStateService);

    /** Templates API service. */
    private templatesService = inject(TemplatesService);

    /** Hides the sub-navbar date and hosts the Preview and Save buttons. */
    private subNavbarService = inject(SubNavbarService);

    /** Preview and Save buttons projected into the sub-navbar. */
    protected subNavBarContent = viewChild<TemplateRef<unknown>>('subNavBarContent');

    /** Shared SVG icon ids. */
    public icons: typeof SVG_ICONS = SVG_ICONS;

    /** Path to the shared SVG sprite. */
    public spritePath: string = SVG_SPRITE_PATH;

    /** Reads the `from` query param. */
    private route = inject(ActivatedRoute);

    /** Returns to the Templates page. */
    private router = inject(Router);

    /** Tears down subscriptions. */
    private destroyRef = inject(DestroyRef);

    /** UI copy. */
    public labels = EDITOR_LABELS;

    /** Toast duration. */
    public toastDuration: number = EDITOR_TOAST_DURATION;

    /** Existing templates, offered as layouts. */
    private templatesResource = rxResource({
        stream: () =>
            this.templatesService.getAll({ page: 1, limit: TEMPLATES_PAGE_LIMIT }).pipe(
                map((templates) => templates.map((template) => toScreenTemplate(template))),
                catchError(() => of([])),
            ),
    });

    /** Layouts offered in the Design tab. */
    public layouts = computed<ScreenTemplate[]>(() =>
        this.templatesResource.hasValue() ? this.templatesResource.value() : [],
    );

    /** Whether the save request is in flight. */
    public isSaving = signal<boolean>(false);

    /** Whether Save is enabled: at least one zone and not saving. */
    public canSave = computed<boolean>(
        () => this.templateEditorStateService.template().zones.length > 0 && !this.isSaving(),
    );

    /** Whether the preview overlay is open. */
    public showPreview = signal<boolean>(false);

    /** Whether the save success modal is open. */
    public showSuccessModal = signal<boolean>(false);

    /** Whether the leave-without-saving modal is open. */
    public showLeaveModal = signal<boolean>(false);

    /** Layout waiting on the switch-layout confirmation, or null */
    public pendingLayout = signal<ScreenTemplate | null>(null);

    /** Whether the save-with-overlapping-zones confirmation is open */
    public showSaveOverlapModal = signal<boolean>(false);

    /** Whether any dialog or the preview is open, which pauses editor shortcuts */
    public isDialogOpen = computed<boolean>(
        () =>
            this.showPreview() ||
            this.showLeaveModal() ||
            this.showSuccessModal() ||
            this.showSaveOverlapModal() ||
            !!this.pendingLayout(),
    );

    /** Toast message, or null. */
    public toastMessage = signal<string | null>(null);

    /** Toast variant. */
    public toastVariant = signal<'success' | 'error' | 'info'>('info');

    /** The open preview's template list (the current, unsaved state). */
    public previewTemplates = computed<ScreenTemplate[]>(() => [
        this.templateEditorStateService.template(),
    ]);

    /** Resolves the pending route guard once the leave modal is answered. */
    private resolveLeave: ((leave: boolean) => void) | null = null;

    constructor() {
        MainLayoutStore.setBreadcrumb(EDITOR_LABELS.breadcrumb);
        this.subNavbarService.setHideDate(true);
        this.loadStartingTemplate();
    }

    /** Projects the Preview and Save buttons into the sub-navbar. */
    public ngAfterViewInit(): void {
        const content = this.subNavBarContent();
        if (content) this.subNavbarService.setContent(content);
    }

    /** Clears the breadcrumb and sub-navbar buttons and restores the sub-navbar date. */
    public ngOnDestroy(): void {
        MainLayoutStore.clearBreadcrumb();
        this.subNavbarService.clearContent();
        this.subNavbarService.setHideDate(false);
    }

    /**
     * Asks before leaving with unsaved changes.
     *
     * @returns True to leave, or a promise resolved by the leave modal.
     */
    public canDeactivate(): boolean | Promise<boolean> {
        if (!this.templateEditorStateService.isDirty()) return true;
        this.showLeaveModal.set(true);
        return new Promise<boolean>((resolve) => (this.resolveLeave = resolve));
    }

    /** Drops unsaved changes without asking. */
    public discardDraft(): void {
        this.templateEditorStateService.markSaved();
    }

    /**
     * Answers the leave modal.
     *
     * @param leave - Whether to leave and discard changes.
     */
    public onLeaveAnswer(leave: boolean): void {
        this.showLeaveModal.set(false);
        this.resolveLeave?.(leave);
        this.resolveLeave = null;
    }

    /** Saves the template if valid, asking first when non-background zones overlap */
    public onSave(): void {
        const template = this.templateEditorStateService.template();
        if (!template.zones.length || this.isSaving()) return;
        const error = findTemplateSaveError(template);
        if (error) {
            if (error.zoneId) this.templateEditorStateService.select(error.zoneId);
            this.showToast(error.message, 'error');
            return;
        }
        if (this.templateEditorStateService.zoneOverlaps().length) {
            this.showSaveOverlapModal.set(true);
            return;
        }
        this.saveTemplate();
    }

    /**
     * Answers the save-with-overlapping-zones modal.
     *
     * @param confirmed - Whether to save anyway.
     */
    public onSaveOverlapAnswer(confirmed: boolean): void {
        this.showSaveOverlapModal.set(false);
        if (confirmed) this.saveTemplate();
    }

    /** Closes the success modal and returns to the Templates page. */
    public onSuccessClose(): void {
        this.showSuccessModal.set(false);
        this.router.navigateByUrl(TEMPLATES_ROUTE);
    }

    /**
     * Applies a picked layout, asking first when there are unsaved changes.
     *
     * @param layout - The picked template.
     */
    public onLayoutSelected(layout: ScreenTemplate): void {
        if (this.templateEditorStateService.isDirty()) {
            this.pendingLayout.set(layout);
            return;
        }
        this.applyLayout(layout);
    }

    /**
     * Answers the switch-layout modal.
     *
     * @param confirmed - Whether to discard the current changes and switch.
     */
    public onSwitchLayoutAnswer(confirmed: boolean): void {
        const layout = this.pendingLayout();
        this.pendingLayout.set(null);
        if (confirmed && layout) this.applyLayout(layout);
    }

    /** Says whether smart snapping is now on. */
    public onSnapToggled(): void {
        this.showToast(
            this.templateEditorStateService.snapEnabled()
                ? EDITOR_LABELS.snapOn
                : EDITOR_LABELS.snapOff,
            'info',
        );
    }

    /**
     * Editor shortcuts; ignored while typing (except save) or while a dialog or the preview is open.
     *
     * @param event - The key press.
     */
    public onKeydown(event: KeyboardEvent): void {
        if (this.isDialogOpen()) return;
        const isCommand = event.ctrlKey || event.metaKey;
        const key = event.key.toLowerCase();
        if (isCommand && key === 's') {
            event.preventDefault();
            this.onSave();
            return;
        }
        if (this.isTyping(event)) return;

        if (isCommand && (key === 'y' || (key === 'z' && event.shiftKey))) {
            event.preventDefault();
            this.templateEditorStateService.redo();
        } else if (isCommand && key === 'z') {
            event.preventDefault();
            this.templateEditorStateService.undo();
        } else if (isCommand && key === 'd') {
            event.preventDefault();
            this.templateEditorStateService.duplicateSelected();
        } else if (isCommand && key === 'c' && this.templateEditorStateService.selectedZone()) {
            event.preventDefault();
            this.templateEditorStateService.copySelected();
        } else if (isCommand && key === 'v') {
            event.preventDefault();
            this.templateEditorStateService.paste();
        } else if (key === 'p' && !isCommand) {
            this.showPreview.set(true);
        } else if (key === 'escape') {
            this.templateEditorStateService.select(null);
        } else if (
            (key === 'delete' || key === 'backspace') &&
            this.templateEditorStateService.selectedZone()
        ) {
            event.preventDefault();
            this.templateEditorStateService.deleteSelected();
        } else if (NUDGE_KEYS[event.key] && this.templateEditorStateService.selectedZone()) {
            event.preventDefault();
            const step = event.shiftKey ? NUDGE_STEP_LARGE : NUDGE_STEP;
            const [dx, dy] = NUDGE_KEYS[event.key];
            this.templateEditorStateService.nudgeSelected(dx * step, dy * step, !event.repeat);
        }
    }

    /** Creates the template and opens the success modal */
    private saveTemplate(): void {
        this.templatesService
            .create(toCreateTemplateDto(this.templateEditorStateService.template()))
            .pipe(withLoading(this.isSaving), takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: () => {
                    this.templateEditorStateService.markSaved();
                    this.showSuccessModal.set(true);
                },
                error: () => this.showToast(EDITOR_LABELS.saveError, 'error'),
            });
    }

    /**
     * Replaces the zones with a layout's and says which one was applied.
     *
     * @param layout - The template to copy from.
     */
    private applyLayout(layout: ScreenTemplate): void {
        this.templateEditorStateService.applyLayout(layout);
        this.showToast(`${EDITOR_LABELS.applied} “${layout.name}”`, 'success');
    }

    /**
     * Shows a toast.
     *
     * @param message - The message.
     * @param variant - The variant.
     */
    private showToast(message: string, variant: 'success' | 'error' | 'info'): void {
        this.toastMessage.set(null);
        this.toastVariant.set(variant);
        queueMicrotask(() => this.toastMessage.set(message));
    }

    /** Starts from the template in `?from=`, or blank; nothing is saved until Save. */
    private loadStartingTemplate(): void {
        const sourceId = this.route.snapshot.queryParamMap.get('from');
        if (!sourceId) {
            this.templateEditorStateService.load(blankTemplate(), true);
            return;
        }
        this.templateEditorStateService.load(blankTemplate(), true);
        this.templatesService
            .getById(sourceId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (template) =>
                    this.templateEditorStateService.load(
                        cloneTemplateAsNew(toScreenTemplate(template)),
                        true,
                    ),
                error: () => this.showToast(EDITOR_LABELS.loadError, 'error'),
            });
    }

    /**
     * Whether a key event comes from a text field.
     *
     * @param event - The key event.
     * @returns True when typing in a field.
     */
    private isTyping(event: KeyboardEvent): boolean {
        const target = event.target as HTMLElement | null;
        return (
            !!target &&
            (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
        );
    }
}
