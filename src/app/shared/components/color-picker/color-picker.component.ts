/** Angular Imports */
import { Component, computed, effect, input, output, signal } from '@angular/core';

/** Shared Imports */
import { hexToHsv, hsvToHex, isHexColor } from '../../utils/color.util';

/** Hue slider gradient, red through every hue back to red. */
const HUE_GRADIENT =
    'linear-gradient(90deg, #FF0000 0%, #FFFF00 17%, #00FF00 33%, #00FFFF 50%, #0000FF 67%, #FF00FF 83%, #FF0000 100%)';

/** Browser eye dropper, which not every browser ships. */
interface EyeDropperApi {
    /** Opens the dropper and resolves with the picked pixel. */
    open(): Promise<{ sRGBHex: string }>;
}

@Component({
    selector: 'app-color-picker',
    standalone: true,
    templateUrl: './color-picker.component.html',
    styleUrl: './color-picker.component.scss',
})
export class ColorPickerComponent {
    /** Current colour as `#RRGGBB`. */
    public value = input.required<string>();

    /** Emits a new `#RRGGBB` colour while the user picks. */
    public colorChange = output<string>();

    /** Emits once before a pick begins, so the host can record one undo step. */
    public pickStart = output<void>();

    /** Hue in degrees. */
    public hue = signal<number>(0);

    /** Saturation, 0 to 1. */
    public saturation = signal<number>(1);

    /** Brightness, 0 to 1. */
    public brightness = signal<number>(1);

    /** Hue slider gradient. */
    public hueGradient: string = HUE_GRADIENT;

    /** Whether the browser can open its eye dropper. */
    public isEyeDropperSupported: boolean = 'EyeDropper' in window;

    /** Picked colour as `#RRGGBB`. */
    public hex = computed<string>(() => hsvToHex(this.hue(), this.saturation(), this.brightness()));

    /** Hex digits shown in the field, without the leading `#`. */
    public hexDigits = computed<string>(() => this.hex().slice(1));

    /** Background of the colour area: white to the hue across, clear to black down. */
    public areaBackground = computed<string>(
        () =>
            `linear-gradient(180deg, transparent 0%, #000000 100%), linear-gradient(90deg, #FFFFFF 0%, hsl(${this.hue()} 100% 50%) 100%)`,
    );

    /** Background of the opacity slider fill, clear to the picked colour. */
    public alphaGradient = computed<string>(
        () => `linear-gradient(90deg, transparent 0%, ${this.hex()} 100%)`,
    );

    public constructor() {
        effect(() => {
            const incoming = this.value();
            if (incoming.toUpperCase() === this.hex()) return;
            const parsed = hexToHsv(incoming);
            if (!parsed) return;
            if (parsed.s > 0 && parsed.v > 0) this.hue.set(parsed.h);
            this.saturation.set(parsed.s);
            this.brightness.set(parsed.v);
        });
    }

    /**
     * Starts dragging in the colour area.
     *
     * @param event - The pointer event.
     */
    public onAreaDown(event: PointerEvent): void {
        this.startDrag(event, (x, y) => {
            this.saturation.set(x);
            this.brightness.set(1 - y);
        });
    }

    /**
     * Starts dragging on the hue slider.
     *
     * @param event - The pointer event.
     */
    public onHueDown(event: PointerEvent): void {
        this.startDrag(event, (x) => this.hue.set(x * 360));
    }

    /**
     * Applies a typed hex value, or restores the picked one when invalid.
     *
     * @param event - The change event of the hex field.
     */
    public onHexChange(event: Event): void {
        const input = event.target as HTMLInputElement;
        const typed = `#${input.value.trim().replace(/^#/, '')}`;
        const parsed = typed.length === 7 && isHexColor(typed) ? hexToHsv(typed) : null;
        if (parsed) {
            if (parsed.s > 0 && parsed.v > 0) this.hue.set(parsed.h);
            this.saturation.set(parsed.s);
            this.brightness.set(parsed.v);
            this.colorChange.emit(this.hex());
        }
        input.value = this.hexDigits();
    }

    /** Opens the browser eye dropper and applies the picked pixel. */
    public onEyeDropper(): void {
        const Dropper = (window as unknown as { EyeDropper: new () => EyeDropperApi }).EyeDropper;
        this.pickStart.emit();
        new Dropper()
            .open()
            .then((result) => {
                const parsed = hexToHsv(result.sRGBHex);
                if (!parsed) return;
                if (parsed.s > 0 && parsed.v > 0) this.hue.set(parsed.h);
                this.saturation.set(parsed.s);
                this.brightness.set(parsed.v);
                this.colorChange.emit(this.hex());
            })
            .catch(() => undefined);
    }

    /**
     * Tracks a pointer drag over an element and reports its position as 0 to 1 fractions.
     *
     * @param event - The pointer down event.
     * @param apply - Receives the horizontal and vertical fractions on every move.
     */
    private startDrag(event: PointerEvent, apply: (x: number, y: number) => void): void {
        const target = event.currentTarget as HTMLElement;
        target.setPointerCapture(event.pointerId);
        this.pickStart.emit();

        const move = (moveEvent: PointerEvent): void => {
            const rect = target.getBoundingClientRect();
            const x = Math.min(1, Math.max(0, (moveEvent.clientX - rect.left) / rect.width));
            const y = Math.min(1, Math.max(0, (moveEvent.clientY - rect.top) / rect.height));
            apply(x, y);
            this.colorChange.emit(this.hex());
        };
        const end = (): void => {
            target.removeEventListener('pointermove', move);
            target.removeEventListener('pointerup', end);
            target.removeEventListener('pointercancel', end);
        };

        target.addEventListener('pointermove', move);
        target.addEventListener('pointerup', end);
        target.addEventListener('pointercancel', end);
        move(event);
    }
}
