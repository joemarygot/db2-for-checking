/** Angular Imports */
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

/** Local Imports */
import { SVG_ICONS } from '@shared/constants';
import { Toast } from './toast.interfaces';
import { ToastService } from './toast.service';

@Component({
    selector: 'app-toast',
    standalone: true,
    templateUrl: './toast.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './toast.component.scss',
})
export class ToastComponent {
    /** Injected toast queue service. */
    private readonly toastService = inject(ToastService);

    /** Path to the shared svg sprite for icons inside each toast. */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon key lookup map. */
    public icons = SVG_ICONS;

    /** Read-only signal of the active toasts. */
    public readonly toasts = this.toastService.toasts;

    /**
     * Resolves the icon key to render for a given toast severity.
     *
     * @param toast - Toast entry.
     * @returns Sprite icon key.
     */
    public iconFor(toast: Toast): string {
        switch (toast.severity) {
            case 'success':
                return this.icons['toastCircleCheck'];
            case 'error':
                return this.icons['toastCircleExclamation'];
            case 'warning':
                return this.icons['warning'];
            case 'info':
            default:
                return this.icons['infoCircle'];
        }
    }

    /**
     * Closes a toast on user click.
     *
     * @param id - Toast identifier.
     */
    public onClose(id: string): void {
        this.toastService.dismiss(id);
    }

    /**
     * Runs a toast's inline action, then dismisses the toast.
     *
     * @param toast - Toast entry whose action was clicked.
     */
    public onAction(toast: Toast): void {
        toast.action?.handler();
        this.toastService.dismiss(toast.id);
    }
}
