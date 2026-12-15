/** Angular Imports */
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';

/** Third Party Imports */
import { Button, ToggleButton } from '@ntv360/component-pantry';

/** Shared Imports */
import { ColorPickerComponent } from '@shared/components/color-picker/color-picker.component';
import { SVG_ICONS, SVG_SPRITE_PATH } from '@shared/constants';

/** Local Imports */
import {
    ASPECT_PRESETS,
    AspectPresetOption,
    EDITOR_LABELS,
    EDITOR_SHORTCUT_HINTS,
    HEX_COLOR_PATTERN,
    RESOLUTION_LIMITS,
    TemplateEditorStateService,
    ZONE_ALIGN_OPTIONS,
    ZONE_METRIC_GROUPS,
    ZONE_MIN_SIZE,
    ZONE_NAME_MAX_LENGTH,
    ZONE_PANEL_ACTIONS,
    ZONE_STRETCH_OPTIONS,
    ZONE_SWATCHES,
    ZoneAction,
    ZoneActionOption,
    ZoneAlignmentOption,
    ZoneMetric,
    ZoneMetricGroup,
} from '..';

@Component({
    selector: 'app-zone-properties-panel',
    standalone: true,
    host: { '(document:pointerdown)': 'onDocumentPointerDown($event)' },
    imports: [Button, ColorPickerComponent, NgTemplateOutlet, ToggleButton],
    templateUrl: './zone-properties-panel.component.html',
    styleUrl: './zone-properties-panel.component.scss',
})
export class ZonePropertiesPanelComponent {
    /** Template editor state service. */
    public templateEditorStateService = inject(TemplateEditorStateService);

    /** Shared SVG icon ids. */
    public icons = SVG_ICONS;

    /** Path to the shared SVG sprite. */
    public spritePath: string = SVG_SPRITE_PATH;

    /** UI copy. */
    public labels = EDITOR_LABELS;

    /** Longest zone name the API accepts */
    public nameMaxLength: number = ZONE_NAME_MAX_LENGTH;

    /** Shortcut hints shown in the panel footer. */
    public shortcuts: string[][] = EDITOR_SHORTCUT_HINTS;

    /** Whether the colour picker is open. */
    public isColorPickerOpen = signal<boolean>(false);

    /** Whether the shortcut hints are open. */
    public isShortcutsOpen = signal<boolean>(false);

    /** Lock, duplicate and delete buttons. */
    public zoneActions: ZoneActionOption[] = ZONE_PANEL_ACTIONS;

    /** Colour swatches. */
    public swatches: string[] = ZONE_SWATCHES;

    /** Align buttons. */
    public alignOptions: ZoneAlignmentOption[] = ZONE_ALIGN_OPTIONS;

    /** Stretch buttons. */
    public stretchOptions: ZoneAlignmentOption[] = ZONE_STRETCH_OPTIONS;

    /** Position and size fields. */
    public metricGroups: ZoneMetricGroup[] = ZONE_METRIC_GROUPS;

    /** Resolution limits. */
    public resolution = RESOLUTION_LIMITS;

    /** 16:9 and 9:16 resolution presets */
    public aspectPresets: AspectPresetOption[] = ASPECT_PRESETS;

    /** Label of the preset matching the screen's current ratio, or null for a custom ratio */
    public activeAspect = computed<string | null>(() => {
        const { width, height } = this.templateEditorStateService.template();
        const match = this.aspectPresets.find(
            (preset) => width * preset.size.height === height * preset.size.width,
        );
        return match?.label ?? null;
    });

    /** Opens or closes the colour picker. */
    public toggleColorPicker(): void {
        this.isColorPickerOpen.update((isOpen) => !isOpen);
    }

    /**
     * Closes the colour picker when a press lands outside it.
     *
     * @param event - The pointer event.
     */
    public onDocumentPointerDown(event: PointerEvent): void {
        if (!this.isColorPickerOpen()) return;
        const target = event.target as HTMLElement | null;
        if (!target?.closest('.props__color-box')) this.isColorPickerOpen.set(false);
    }

    /** Opens or closes the shortcut hints. */
    public toggleShortcuts(): void {
        this.isShortcutsOpen.update((isOpen) => !isOpen);
    }

    /** Records one history step when a field gains focus. */
    public onFieldFocus(): void {
        this.templateEditorStateService.beginChange();
    }

    /**
     * Renames the selected zone.
     *
     * @param value - The new name.
     */
    public onZoneName(value: string): void {
        const zone = this.templateEditorStateService.selectedZone();
        if (zone) this.templateEditorStateService.updateZone(zone.id, { name: value });
    }

    /**
     * Applies a typed position or size while it is valid; out-of-range values wait for blur.
     *
     * @param metric - The field.
     * @param value - The typed value.
     */
    public onMetricInput(metric: ZoneMetric, value: string): void {
        const zone = this.templateEditorStateService.selectedZone();
        const parsed = Math.round(Number(value));
        if (!zone || zone.isLocked || value === '' || !Number.isFinite(parsed)) return;
        const min = metric === 'width' || metric === 'height' ? ZONE_MIN_SIZE : 0;
        if (parsed < min) return;
        this.templateEditorStateService.updateZone(zone.id, { [metric]: parsed });
    }

    /**
     * Commits a position or size on blur, clamped.
     *
     * @param metric - The field.
     * @param input - The input element.
     */
    public onMetricChange(metric: ZoneMetric, input: HTMLInputElement): void {
        const zone = this.templateEditorStateService.selectedZone();
        if (!zone) return;
        const parsed = Math.round(Number(input.value));
        if (!zone.isLocked && Number.isFinite(parsed) && input.value !== '')
            this.templateEditorStateService.updateZone(zone.id, { [metric]: parsed });
        input.value = String(this.templateEditorStateService.selectedZone()?.[metric] ?? '');
    }

    /**
     * Sets the selected zone's colour, or the background when nothing is selected.
     *
     * @param color - `#RRGGBB` colour.
     * @param record - Whether to record a history step first.
     */
    public onColor(color: string, record: boolean): void {
        const value = color.toUpperCase();
        if (!HEX_COLOR_PATTERN.test(value)) return;
        if (record) this.templateEditorStateService.beginChange();
        const zone = this.templateEditorStateService.selectedZone();
        if (zone) this.templateEditorStateService.updateZone(zone.id, { color: value });
        else this.templateEditorStateService.updateTemplate({ backgroundColor: value });
    }

    /**
     * Applies a typed hex colour, or restores the current one when invalid.
     *
     * @param input - The hex input.
     */
    public onHexChange(input: HTMLInputElement): void {
        let value = input.value.trim();
        if (!value.startsWith('#')) value = `#${value}`;
        if (HEX_COLOR_PATTERN.test(value)) this.onColor(value, false);
        input.value = this.currentColor();
    }

    /**
     * Colour shown in the colour fields.
     *
     * @returns The selected zone's colour, or the background.
     */
    public currentColor(): string {
        return (
            this.templateEditorStateService.selectedZone()?.color ??
            this.templateEditorStateService.template().backgroundColor
        );
    }

    /**
     * Whether a swatch is the current colour.
     *
     * @param swatch - The swatch colour.
     * @returns True when it matches.
     */
    public isSwatchOn(swatch: string): boolean {
        return swatch.toLowerCase() === this.currentColor().toLowerCase();
    }

    /**
     * Sets the template description.
     *
     * @param value - The description.
     */
    public onDescription(value: string): void {
        this.templateEditorStateService.updateTemplate({ description: value });
    }

    /**
     * Applies a typed resolution on change.
     *
     * @param width - Width input.
     * @param height - Height input.
     */
    public onResolutionChange(width: HTMLInputElement, height: HTMLInputElement): void {
        const template = this.templateEditorStateService.template();
        this.templateEditorStateService.resizeScreen(
            Number(width.value) || template.width,
            Number(height.value) || template.height,
        );
        width.value = String(this.templateEditorStateService.template().width);
        height.value = String(this.templateEditorStateService.template().height);
    }

    /**
     * Switches the screen to a preset resolution, scaling the zones to match.
     *
     * @param preset - The clicked 16:9 or 9:16 preset.
     */
    public onAspectPreset(preset: AspectPresetOption): void {
        this.templateEditorStateService.resizeScreen(preset.size.width, preset.size.height);
    }

    /**
     * Adds or removes the full-screen background zone.
     *
     * @param enabled - The toggle's new state.
     */
    public onBackgroundZone(enabled: boolean): void {
        this.templateEditorStateService.setBackgroundZone(enabled);
    }

    /**
     * Sets or clears the selected zone as the main zone.
     *
     * @param isMain - Toggle templateEditorStateService.
     */
    public onMainZone(isMain: boolean): void {
        const zone = this.templateEditorStateService.selectedZone();
        if (zone) this.templateEditorStateService.setMainZone(zone.id, isMain);
    }

    /**
     * Runs a zone action button.
     *
     * @param zoneId - The selected zone's id.
     * @param action - The clicked button's action.
     */
    public onZoneAction(zoneId: string, action: ZoneAction): void {
        if (action === 'lock') this.templateEditorStateService.toggleLock(zoneId);
        else if (action === 'duplicate') this.templateEditorStateService.duplicate(zoneId);
        else if (action === 'delete') this.templateEditorStateService.deleteZone(zoneId);
    }
}
