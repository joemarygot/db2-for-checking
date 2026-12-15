/** Angular Imports */
import {
    AfterViewInit,
    Component,
    computed,
    ElementRef,
    inject,
    OnDestroy,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';

/** Core Imports */
import { TemplatesService } from '@core';

/** Shared Imports */
import { SVG_ICONS, SVG_SPRITE_PATH } from '@shared/constants';

/** Local Imports */
import { blankTemplate, CREATE_DIALOG_LABELS, ScreenTemplate, toScreenTemplate } from '..';
import { TEMPLATES_PAGE_LIMIT } from '../../../constants/templates.constants';
import { TemplateScreenComponent } from '../template-screen/template-screen.component';

@Component({
    selector: 'app-create-template-dialog',
    standalone: true,
    imports: [TemplateScreenComponent],
    templateUrl: './create-template-dialog.component.html',
    styleUrl: './create-template-dialog.component.scss',
    host: { '(document:keydown.escape)': 'closed.emit()' },
})
export class CreateTemplateDialogComponent implements AfterViewInit, OnDestroy {
    /** Templates API service (list is cached, shared with the gallery). */
    private templatesService = inject(TemplatesService);

    /** Dialog element, focused on open. */
    private dialog = viewChild<ElementRef<HTMLElement>>('dialog');

    /** Emits when the dialog closes without creating. */
    public closed = output<void>();

    /** Emits the chosen source template id, or null for blank. */
    public create = output<string | null>();

    /** Shared SVG icon ids. */
    public icons = SVG_ICONS;

    /** Path to the shared SVG sprite. */
    public spritePath: string = SVG_SPRITE_PATH;

    /** Dialog copy. */
    public labels = CREATE_DIALOG_LABELS;

    /** The blank starting point. */
    public blank: ScreenTemplate = blankTemplate();

    /** Selected source id, or null for blank. */
    public selectedId = signal<string | null>(null);

    /** Existing templates. */
    private templatesResource = rxResource({
        stream: () =>
            this.templatesService.getAll({ page: 1, limit: TEMPLATES_PAGE_LIMIT }).pipe(
                map((templates) => templates.map((template) => toScreenTemplate(template))),
                catchError(() => of([])),
            ),
    });

    /** Existing templates to copy from. */
    public templates = computed<ScreenTemplate[]>(() =>
        this.templatesResource.hasValue() ? this.templatesResource.value() : [],
    );

    /** Element focused before the dialog opened. */
    private previousFocus: HTMLElement | null = document.activeElement as HTMLElement | null;

    /** Moves focus into the dialog. */
    public ngAfterViewInit(): void {
        this.dialog()?.nativeElement.focus();
    }

    /** Restores focus. */
    public ngOnDestroy(): void {
        this.previousFocus?.focus();
    }

    /**
     * CSS width fitting a template thumbnail in its tile at its ratio.
     *
     * @param template - The template.
     * @returns The width.
     */
    public fitWidth(template: ScreenTemplate): string {
        return `min(100cqw, calc(100cqh * ${template.width / template.height}))`;
    }

    /**
     * Creates from a source right away (double-click).
     *
     * @param id - Source id, or null for blank.
     */
    public onQuickCreate(id: string | null): void {
        this.selectedId.set(id);
        this.create.emit(id);
    }

    /**
     * Closes when the backdrop itself is pressed.
     *
     * @param event - The pointer press.
     */
    public onBackdrop(event: MouseEvent): void {
        if (event.target === event.currentTarget) this.closed.emit();
    }

    /**
     * Stops the page behind from scrolling when the wheel turns over the backdrop.
     *
     * @param event - The wheel event.
     */
    public onBackdropWheel(event: WheelEvent): void {
        if (!this.dialog()?.nativeElement.contains(event.target as Node)) event.preventDefault();
    }
}
