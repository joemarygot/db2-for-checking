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
import { Router, RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';

/** Third Party Imports */
import { Button, Popover, ScreenTemplate, Skeleton, Toast } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiTemplate, TemplatesService } from '@core';

/** Layout Imports */
import { SubNavbarService } from '@layouts/main-layout/components';

/** Shared Imports */
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
import { SVG_ICONS, SVG_SPRITE_PATH } from '@shared/constants';
import { withLoading } from '@shared/utils';

/** Feature Imports */
import { toScreenTemplateDefinition } from '@features/screens/utils/screen-template.util';

/** Local Imports */
import { HideTemplateModalComponent } from './components/hide-template-modal/hide-template-modal.component';
import { CreateTemplateDialogComponent } from './components/template-editor/create-template-dialog/create-template-dialog.component';
import { ZoneSampleMedia } from './components/template-editor/template-editor.interfaces';
import { toScreenTemplate } from './components/template-editor/template-editor.utils';
import { TemplateScreenComponent } from './components/template-editor/template-screen/template-screen.component';
import {
    TEMPLATE_CARD_ACTIONS,
    TEMPLATE_DEFAULT_CANVAS_HEIGHT,
    TEMPLATE_DEFAULT_CANVAS_WIDTH,
    TEMPLATES_CREATE_ROUTE,
    TEMPLATES_HOVER_SAMPLES,
    TEMPLATES_LABELS,
    TEMPLATES_MENU_SELECTOR,
    TEMPLATES_PAGE_LIMIT,
    TEMPLATES_SKELETON_COUNT,
    TEMPLATES_TOAST_DURATION,
} from './constants/templates.constants';
import {
    TemplateCardAction,
    TemplateCardActionOption,
    TemplatesLabels,
    UITemplate,
} from './interfaces/templates.interfaces';

@Component({
    selector: 'app-templates',
    standalone: true,
    imports: [
        Button,
        ConfirmationModalComponent,
        CreateTemplateDialogComponent,
        HideTemplateModalComponent,
        Popover,
        RouterLink,
        ScreenTemplate,
        Skeleton,
        TemplateScreenComponent,
        Toast,
    ],
    templateUrl: './templates.component.html',
    styleUrl: './templates.component.scss',
    host: {
        '(document:click)': 'onDocumentClick($event)',
    },
})
export class TemplatesComponent implements AfterViewInit, OnDestroy {
    /** Templates API service. */
    private templatesService = inject(TemplatesService);

    /** Sub-Navbar service used to project content into its view. */
    private subNavbarService = inject(SubNavbarService);

    /** Sub-Navbar content template. */
    protected subNavBarContent = viewChild<TemplateRef<unknown>>('subNavBarContent');

    /** Shared SVG icon ids. */
    public icons: typeof SVG_ICONS = SVG_ICONS;

    /** Path to the shared SVG sprite. */
    public spritePath: string = SVG_SPRITE_PATH;

    /** Skeleton placeholders shown while loading. */
    public skeletons: number[] = TEMPLATES_SKELETON_COUNT;

    /** Fallback canvas width. */
    public defaultCanvasWidth: number = TEMPLATE_DEFAULT_CANVAS_WIDTH;

    /** Fallback canvas height. */
    public defaultCanvasHeight: number = TEMPLATE_DEFAULT_CANVAS_HEIGHT;

    /** Templates with their screen usage counts. */
    private templatesResource = rxResource<UITemplate[], unknown>({
        stream: () =>
            this.templatesService.getAll({ page: 1, limit: TEMPLATES_PAGE_LIMIT }).pipe(
                map((templates) => templates.map((template) => this.toUITemplate(template))),
                catchError(() => of([])),
            ),
    });

    /** Template cards to render. */
    public templates = computed<UITemplate[]>(() => this.templatesResource.value() ?? []);

    /** Whether templates are loading. */
    public isLoading = computed<boolean>(() => this.templatesResource.isLoading());

    /** Router, to open the editor. */
    private router = inject(Router);

    /** Whether the Create Template dialog is open. */
    public showCreateDialog = signal<boolean>(false);

    /** Id of the hovered card, which shows the sample image in its zones, or null */
    public hoveredId = signal<string | null>(null);

    /** Sample image shown in every zone of the hovered card */
    public samples: ZoneSampleMedia[] = TEMPLATES_HOVER_SAMPLES;

    /** Tears down subscriptions */
    private destroyRef = inject(DestroyRef);

    /** Page copy */
    public labels: TemplatesLabels = TEMPLATES_LABELS;

    /** Items in each card's menu */
    protected cardActions: TemplateCardActionOption[] = TEMPLATE_CARD_ACTIONS;

    /** Template waiting on the delete confirmation, or null */
    protected pendingDelete = signal<UITemplate | null>(null);

    /** Template open in the Hide from Dealers modal, or null */
    public pendingHide = signal<UITemplate | null>(null);

    /** Dealer ids each template is hidden from, keyed by template id (local only for now) */
    public hiddenDealers = signal<Record<string, string[]>>({});

    /** Dealer ids the template in the Hide modal is already hidden from */
    public pendingHideDealerIds = computed<string[]>(() => {
        const template = this.pendingHide();
        return template ? (this.hiddenDealers()[template.id] ?? []) : [];
    });

    /** Whether the delete request is in flight */
    public isDeleting = signal<boolean>(false);

    /** Toast message, or null */
    public toastMessage = signal<string | null>(null);

    /** Toast variant */
    public toastVariant = signal<'success' | 'error' | 'info'>('info');

    /** Toast duration */
    public toastDuration: number = TEMPLATES_TOAST_DURATION;

    /** Card menu that is open, or null; only one is open at a time */
    private openMenu: Popover | null = null;

    /**
     * Opens a card's menu without following the card link, closing any other open menu.
     *
     * @param event - The click.
     * @param menu - The card's menu popover.
     */
    public onMenuToggle(event: MouseEvent, menu: Popover): void {
        event.preventDefault();
        event.stopPropagation();
        if (this.openMenu && this.openMenu !== menu) this.openMenu.hide();
        menu.toggle(event);
        this.openMenu = menu.isVisible() ? menu : null;
    }

    /**
     * Closes the open card menu when the click lands outside it.
     *
     * @param event - The document click.
     */
    public onDocumentClick(event: MouseEvent): void {
        const target = event.target as HTMLElement | null;
        if (!this.openMenu || target?.closest(TEMPLATES_MENU_SELECTOR)) return;
        this.closeMenu();
    }

    /**
     * Runs a card menu item; a blocked Delete stays open so its reason stays visible.
     *
     * @param event - The click.
     * @param template - The card's template.
     * @param action - The picked item.
     * @param menu - The card's menu popover.
     */
    public onCardAction(
        event: MouseEvent,
        template: UITemplate,
        action: TemplateCardAction,
        menu: Popover,
    ): void {
        event.preventDefault();
        event.stopPropagation();
        if (action === 'delete') {
            if (template.deleteBlockedReason) return;
            this.pendingDelete.set(template);
        } else {
            this.pendingHide.set(template);
        }
        this.closeMenu(menu);
    }

    /**
     * Records which dealers a template is hidden from (local only until the API is ready).
     *
     * @param dealerIds - The picked dealer ids.
     */
    public onHideConfirm(dealerIds: string[]): void {
        const template = this.pendingHide();
        if (!template) return;
        this.hiddenDealers.update((current) => ({ ...current, [template.id]: dealerIds }));
        this.pendingHide.set(null);
        const dealers = dealerIds.length === 1 ? '1 dealer' : `${dealerIds.length} dealers`;
        this.showToast(`${this.labels.hidden} ${dealers}`, 'success');
    }

    /**
     * Answers the delete confirmation.
     *
     * @param confirmed - Whether to delete.
     */
    public onDeleteAnswer(confirmed: boolean): void {
        const template = this.pendingDelete();
        if (!confirmed || !template) {
            this.pendingDelete.set(null);
            return;
        }
        this.templatesService
            .delete(template.id)
            .pipe(withLoading(this.isDeleting), takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: () => {
                    this.pendingDelete.set(null);
                    this.showToast(this.labels.deleted, 'success');
                    this.templatesResource.reload();
                },
                error: (err: unknown) => {
                    this.pendingDelete.set(null);
                    this.showToast(this.toDeleteErrorMessage(err), 'error');
                },
            });
    }

    /**
     * Shows the sample image in the hovered card's zones.
     *
     * @param id - The hovered template id.
     */
    public onCardHover(id: string): void {
        this.hoveredId.set(id);
    }

    /** Stops the sample preview when the pointer leaves a card */
    public onCardLeave(): void {
        this.hoveredId.set(null);
    }

    /**
     * Opens the editor, starting blank or from a copied template.
     *
     * @param sourceId - Template to copy, or null for blank.
     */
    public onCreate(sourceId: string | null): void {
        this.showCreateDialog.set(false);
        this.router.navigate([TEMPLATES_CREATE_ROUTE], {
            queryParams: sourceId ? { from: sourceId } : {},
        });
    }

    /** Projects the sub-navbar content. */
    public ngAfterViewInit(): void {
        const content = this.subNavBarContent();
        if (content) this.subNavbarService.setContent(content);
    }

    /** Clears the sub-navbar content. */
    public ngOnDestroy(): void {
        this.subNavbarService.clearContent();
    }

    /**
     * Maps a raw template to a card, using the screen count the API sends with it.
     *
     * @param template - The raw template.
     * @returns The card data.
     */
    private toUITemplate(template: ApiTemplate): UITemplate {
        const screenCount = template.screenCount ?? 0;
        return {
            ...toScreenTemplateDefinition(template),
            screenCount,
            deleteBlockedReason: screenCount > 0 ? this.inUseReason(screenCount) : null,
            screen: toScreenTemplate(template),
        };
    }

    /**
     * Why a template used by screens can't be deleted.
     *
     * @param screenCount - Number of screens using the template.
     * @returns The reason shown under the disabled Delete item.
     */
    private inUseReason(screenCount: number): string {
        const screens = screenCount === 1 ? '1 screen' : `${screenCount} screens`;
        return `Can’t delete: used in ${screens}. Move them to another template first.`;
    }

    /**
     * Picks the API's reason for a failed delete, falling back to a generic message.
     *
     * @param err - The failed request.
     * @returns The message to show.
     */
    private toDeleteErrorMessage(err: unknown): string {
        const body = (err as { error?: { errors?: unknown } } | null)?.error;
        const reason = Array.isArray(body?.errors) ? body.errors[0] : null;
        return typeof reason === 'string' && reason ? reason : this.labels.deleteError;
    }

    /**
     * Closes the open card menu, or the given one.
     *
     * @param menu - Menu to close; defaults to the open one.
     */
    private closeMenu(menu: Popover | null = this.openMenu): void {
        menu?.hide();
        if (menu === this.openMenu) this.openMenu = null;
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
}
