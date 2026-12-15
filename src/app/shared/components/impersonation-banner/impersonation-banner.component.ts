/** Angular Imports */
import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Third Party Imports */
import { Button, ButtonConfig, Modal } from '@ntv360/component-pantry';

/** Core Imports */
import { ImpersonationService } from '@core/services/impersonation/impersonation.service';
import { ImpersonationStore } from '@core/services/impersonation/impersonation.store';

/** Shared Imports */
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';
import { SVG_ICONS } from '@shared/constants';

/** Space in pixels kept between the dragged panel and the window edges. */
const VIEWPORT_MARGIN = 8;

/**
 * Floating panel shown while an admin impersonates a dealer: a draggable timer with an end
 * button, the Impersonator Controls card with session notes and recent actions, the End
 * Impersonate Session modal and the red border around the window.
 *
 * @description
 * Reads everything from {@link ImpersonationStore}; mount it once inside the main layout and it
 * shows and hides itself with the session.
 */
@Component({
    selector: 'app-impersonation-banner',
    standalone: true,
    imports: [Button, ModalCloseComponent, DatePipe, FormsModule, Modal],
    templateUrl: './impersonation-banner.component.html',
    styleUrl: './impersonation-banner.component.scss',
})
export class ImpersonationBannerComponent {
    /** Injected store exposing the current impersonation state. */
    private readonly store = inject(ImpersonationStore);

    /** Injected service used to end the session. */
    private readonly service = inject(ImpersonationService);

    /** Destroy hook, used to drop drag listeners. */
    private readonly destroyRef = inject(DestroyRef);

    /** Grey fill of the Cancel button in the End Impersonate Session modal. */
    public readonly cancelButtonConfig: Partial<ButtonConfig> = {
        variant: 'primary',
        color: 'custom',
        customColor: '#e5e7eb',
        gradient: false,
    };

    /** Primary fill of the End Session button. */
    public readonly endButtonConfig: Partial<ButtonConfig> = { variant: 'primary' };

    /** Path to the shared svg sprite. */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon key lookup map. */
    public icons = SVG_ICONS;

    /** Whether a session is active. */
    public readonly isActive = this.store.isActive;

    /** Current impersonated dealer context. */
    public readonly context = this.store.context;

    /** Elapsed time split into hours, minutes and seconds. */
    public readonly timeSegments = computed(() => this.store.elapsedDisplay().split(':'));

    /** Who the admin is signed in as, shown as a tooltip on the controls header. */
    public readonly signedInLabel = computed(() => {
        const context = this.context();
        if (!context) return '';
        return context.dealerAlias
            ? `Signed in as ${context.dealerName} (${context.dealerAlias})`
            : `Signed in as ${context.dealerName}`;
    });

    /** Steps recorded so far, newest first. */
    public readonly actions = this.store.actions;

    /** Whether the Impersonator Controls card is expanded. */
    public readonly isControlsOpen = signal<boolean>(false);

    /** Whether the End Impersonate Session modal is open. */
    public readonly isEndModalOpen = signal<boolean>(false);

    /** Note being typed in the controls card. */
    public readonly draftNote = signal<string>('');

    /** Notes being edited in the End Impersonate Session modal. */
    public readonly endNotes = signal<string>('');

    /** Whether the session is being ended. */
    public readonly isEnding = signal<boolean>(false);

    /** Panel position after a drag, or null for its default bottom-right corner. */
    public readonly position = signal<{ left: number; top: number } | null>(null);

    /** Stops listening to the pointer once a drag ends. */
    private stopDrag: (() => void) | null = null;

    constructor() {
        this.destroyRef.onDestroy(() => this.stopDrag?.());
    }

    /** Expands or collapses the Impersonator Controls card. */
    public toggleControls(): void {
        this.isControlsOpen.update((open) => !open);
    }

    /** Saves the typed note to the session and empties the box; a blank note is ignored. */
    public saveNote(): void {
        if (this.store.addNote(this.draftNote())) this.draftNote.set('');
    }

    /** Opens the End Impersonate Session modal, filled with the notes so far. */
    public openEndModal(): void {
        this.endNotes.set(this.store.notes().join('\n'));
        this.isEndModalOpen.set(true);
    }

    /** Closes the End Impersonate Session modal and keeps the session running. */
    public closeEndModal(): void {
        if (!this.isEnding()) this.isEndModalOpen.set(false);
    }

    /** Ends the session with the notes from the modal. */
    public endSession(): void {
        this.isEnding.set(true);
        this.service.stop('manual', this.endNotes()).subscribe({
            next: () => this.resetPanel(),
            error: () => this.resetPanel(),
        });
    }

    /**
     * Starts dragging the panel by its timer card; the End button inside it still just clicks.
     *
     * @param event - Pointer down on the timer card.
     */
    public startDrag(event: PointerEvent): void {
        if ((event.target as HTMLElement).closest('button')) return;
        const panel = (event.currentTarget as HTMLElement).closest('.impersonation-banner');
        if (!panel) return;
        event.preventDefault();
        const box = panel.getBoundingClientRect();
        const offsetX = event.clientX - box.left;
        const offsetY = event.clientY - box.top;

        const move = (moveEvent: PointerEvent): void => {
            const maxLeft = window.innerWidth - box.width - VIEWPORT_MARGIN;
            const maxTop = window.innerHeight - box.height - VIEWPORT_MARGIN;
            this.position.set({
                left: clamp(moveEvent.clientX - offsetX, VIEWPORT_MARGIN, maxLeft),
                top: clamp(moveEvent.clientY - offsetY, VIEWPORT_MARGIN, maxTop),
            });
        };
        const up = (): void => this.stopDrag?.();
        const block = (blockedEvent: Event): void => blockedEvent.preventDefault();

        this.stopDrag?.();
        window.getSelection()?.removeAllRanges();
        document.body.style.userSelect = 'none';
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
        window.addEventListener('selectstart', block);
        window.addEventListener('dragstart', block);
        this.stopDrag = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', up);
            window.removeEventListener('selectstart', block);
            window.removeEventListener('dragstart', block);
            document.body.style.userSelect = '';
            this.stopDrag = null;
        };
    }

    /** Puts the panel back to its starting state for the next session. */
    private resetPanel(): void {
        this.isEnding.set(false);
        this.isEndModalOpen.set(false);
        this.isControlsOpen.set(false);
        this.draftNote.set('');
        this.endNotes.set('');
        this.position.set(null);
    }
}

/**
 * Keeps a value between two bounds.
 *
 * @param value - The value.
 * @param min - Lowest allowed value.
 * @param max - Highest allowed value.
 * @returns The value within the bounds.
 */
function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), Math.max(min, max));
}
