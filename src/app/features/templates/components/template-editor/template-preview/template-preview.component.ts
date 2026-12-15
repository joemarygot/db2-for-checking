/** Angular Imports */
import {
    AfterViewInit,
    Component,
    computed,
    ElementRef,
    input,
    linkedSignal,
    OnDestroy,
    output,
    signal,
    viewChild,
} from '@angular/core';

/** Third Party Imports */
import { Toast } from '@ntv360/component-pantry';

/** Shared Imports */
import { SVG_ICONS, SVG_SPRITE_PATH } from '@shared/constants';

/** Local Imports */
import {
    EDITOR_TOAST_DURATION,
    isPortrait,
    PREVIEW_FRAME_PX,
    PREVIEW_IDLE_MS,
    PREVIEW_LABELS,
    PREVIEW_NAV,
    PREVIEW_TOGGLES,
    PreviewNavOption,
    PreviewOptions,
    PreviewToggleOption,
    ScreenTemplate,
    ZoneRenderMode,
} from '..';
import { TemplateScreenComponent } from '../template-screen/template-screen.component';

@Component({
    selector: 'app-template-preview',
    standalone: true,
    imports: [TemplateScreenComponent, Toast],
    templateUrl: './template-preview.component.html',
    styleUrl: './template-preview.component.scss',
    host: {
        '(document:keydown)': 'onKeydown($event)',
        '(document:fullscreenchange)': 'onFullscreenChange()',
    },
})
export class TemplatePreviewComponent implements AfterViewInit, OnDestroy {
    /** Templates that can be browsed. */
    public templates = input.required<ScreenTemplate[]>();

    /** Index shown first. */
    public startIndex = input<number>(0);

    /** Shows the "Use / edit" button (gallery only). */
    public showEdit = input<boolean>(false);

    /** Emits when the preview closes. */
    public closed = output<void>();

    /** Emits the template to open in the editor. */
    public edit = output<ScreenTemplate>();

    /** Overlay element, for focus and the Fullscreen API. */
    private overlay = viewChild<ElementRef<HTMLElement>>('overlay');

    /** Shared SVG icon ids. */
    public icons = SVG_ICONS;

    /** Path to the shared SVG sprite. */
    public spritePath: string = SVG_SPRITE_PATH;

    /** Button copy. */
    public labels = PREVIEW_LABELS;

    /** Toast duration. */
    public toastDuration: number = EDITOR_TOAST_DURATION;

    /** Display toggle buttons. */
    public toggles: PreviewToggleOption[] = PREVIEW_TOGGLES;

    /** Previous and next buttons. */
    public navButtons: PreviewNavOption[] = PREVIEW_NAV;

    /** Index of the shown template. */
    public index = linkedSignal<number>(() =>
        Math.max(0, Math.min(this.startIndex(), this.templates().length - 1)),
    );

    /** Display options. */
    public options = signal<PreviewOptions>({
        showLabels: true,
        showSample: false,
        hideFrame: false,
    });

    /** Whether controls are hidden after inactivity. */
    public isIdle = signal<boolean>(false);

    /** Whether the overlay is in browser full screen. */
    public isFullscreen = signal<boolean>(false);

    /** Toast message, or null. */
    public toastMessage = signal<string | null>(null);

    /** The shown template. */
    public template = computed<ScreenTemplate>(() => this.templates()[this.index()]);

    /** Whether there is more than one template to browse. */
    public canBrowse = computed<boolean>(() => this.templates().length > 1);

    /** Whether each display toggle shows as on. */
    public activeToggles = computed<Record<keyof PreviewOptions, boolean>>(() => {
        const options = this.options();
        return { ...options, showLabels: options.showLabels && !options.showSample };
    });

    /** What zones show. */
    public renderMode = computed<ZoneRenderMode>(() => {
        const options = this.options();
        if (options.showSample) return 'sample';
        return options.showLabels ? 'labelDims' : 'none';
    });

    /** Line under the name: orientation, size, zone count and position in the list. */
    public meta = computed<string>(() => {
        const template = this.template();
        const zones = template.zones.length;
        const position = this.canBrowse()
            ? ` · ${this.index() + 1} of ${this.templates().length}`
            : '';
        return `${isPortrait(template) ? 'Portrait' : 'Landscape'} TV · ${template.width} × ${template.height} · ${zones} zone${zones === 1 ? '' : 's'}${position}`;
    });

    /** Whether the screen fills the display with no frame or padding: hide-frame or full screen */
    public isEdgeToEdge = computed<boolean>(() => this.options().hideFrame || this.isFullscreen());

    /** TV frame width: as large as fits at the template's ratio. */
    public frameWidth = computed<string>(() => {
        const template = this.template();
        const ratio = template.width / template.height;
        const frame = this.isEdgeToEdge() ? 0 : PREVIEW_FRAME_PX * 2;
        return `min(100cqw, calc((100cqh - ${frame}px) * ${ratio} + ${frame}px))`;
    });

    /** Element focused before the preview opened. */
    private previousFocus: HTMLElement | null = null;

    /** Pending idle timer. */
    private idleTimer: ReturnType<typeof setTimeout> | null = null;

    constructor() {
        this.previousFocus = document.activeElement as HTMLElement | null;
    }

    /** Focuses the overlay and starts the idle timer. */
    public ngAfterViewInit(): void {
        this.overlay()?.nativeElement.focus();
        this.wake();
    }

    /** Leaves full screen, stops the timer and restores focus. */
    public ngOnDestroy(): void {
        if (this.idleTimer) clearTimeout(this.idleTimer);
        if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
        this.previousFocus?.focus();
    }

    /** Shows controls and restarts the idle timer. */
    public wake(): void {
        this.isIdle.set(false);
        if (this.idleTimer) clearTimeout(this.idleTimer);
        this.idleTimer = setTimeout(() => this.isIdle.set(true), PREVIEW_IDLE_MS);
    }

    /**
     * Toggles a display option.
     *
     * @param key - The option.
     */
    public toggle(key: keyof PreviewOptions): void {
        this.options.update((options) => ({ ...options, [key]: !options[key] }));
    }

    /**
     * Shows the next or previous template, wrapping around.
     *
     * @param step - 1 next, -1 previous.
     */
    public go(step: number): void {
        const count = this.templates().length;
        this.index.update((index) => (index + step + count) % count);
    }

    /** Enters or leaves browser full screen; falls back to edge-to-edge when refused. */
    public toggleFullscreen(): void {
        const overlay = this.overlay()?.nativeElement;
        if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => undefined);
            return;
        }
        if (!overlay?.requestFullscreen) {
            this.fallbackToEdgeToEdge();
            return;
        }
        overlay.requestFullscreen().catch(() => this.fallbackToEdgeToEdge());
    }

    /** Tracks browser full screen. */
    public onFullscreenChange(): void {
        this.isFullscreen.set(!!document.fullscreenElement);
    }

    /** Opens the shown template in the editor. */
    public onEdit(): void {
        this.edit.emit(this.template());
    }

    /**
     * Preview shortcuts: Esc, arrows, S, L, I, F.
     *
     * @param event - The key press.
     */
    public onKeydown(event: KeyboardEvent): void {
        this.wake();
        const key = event.key.toLowerCase();
        if (key === 'escape') {
            event.stopPropagation();
            if (!document.fullscreenElement) this.closed.emit();
        } else if (key === 'arrowright' && this.canBrowse()) this.go(1);
        else if (key === 'arrowleft' && this.canBrowse()) this.go(-1);
        else if (key === 's') this.toggle('showSample');
        else if (key === 'l') this.toggle('showLabels');
        else if (key === 'i') this.toggle('hideFrame');
        else if (key === 'f') this.toggleFullscreen();
    }

    /** Switches to edge-to-edge and says why. */
    private fallbackToEdgeToEdge(): void {
        this.options.update((options) => ({ ...options, hideFrame: true }));
        this.toastMessage.set(PREVIEW_LABELS.fullscreenRefused);
    }
}
