/** Angular Imports */
import { Component, computed, ElementRef, output, signal, viewChild } from '@angular/core';

/** Third Party Imports */
import { Button, Modal } from '@ntv360/component-pantry';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import {
    LINK_DEVICE_TUTORIAL_MODAL_WIDTH,
    LINK_DEVICE_TUTORIAL_STEPS,
    LINK_DEVICE_TUTORIAL_VIDEO,
    LinkDeviceTutorialStep,
} from '../../constants/link-device-tutorial.constants';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';

/** Modal that plays the "Set up a device with the AirWave app" video, one step at a time. */
@Component({
    selector: 'app-link-device-tutorial-modal',
    standalone: true,
    imports: [Button, Modal],
    templateUrl: './link-device-tutorial-modal.component.html',
    styleUrl: './link-device-tutorial-modal.component.scss',
})
export class LinkDeviceTutorialModalComponent {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Video element that plays the tutorial. */
    private video = viewChild<ElementRef<HTMLVideoElement>>('video');

    /** Emits when the tutorial is closed. */
    public closed = output<void>();

    /** Sprite icon ids. */
    protected readonly icons: typeof SVG_ICONS = SVG_ICONS;

    /** Path to the icon sprite file. */
    protected readonly spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Path to the tutorial video. */
    protected readonly videoSrc: string = LINK_DEVICE_TUTORIAL_VIDEO;

    /** Width handed to the pantry modal. */
    protected readonly modalWidth: string = LINK_DEVICE_TUTORIAL_MODAL_WIDTH;

    /** Steps shown in the stepper. */
    protected readonly steps: LinkDeviceTutorialStep[] = LINK_DEVICE_TUTORIAL_STEPS;

    /** Second the video is at. */
    private currentTime = signal<number>(0);

    /** Position of the step the video is in. */
    protected readonly currentStep = computed<number>(() => {
        const time = this.currentTime();
        let step = 0;
        this.steps.forEach((s, index) => {
            if (time >= s.startSeconds) step = index;
        });
        return step;
    });

    /** Keeps the stepper in step with the video. */
    protected onTimeUpdate(): void {
        this.currentTime.set(this.video()?.nativeElement.currentTime ?? 0);
    }

    /**
     * Jumps the video to the start of a step and plays it.
     *
     * @param step - Position of the step to jump to.
     */
    protected goToStep(step: number): void {
        const element = this.video()?.nativeElement;
        const target = this.steps[step];
        if (!element || !target) return;

        element.currentTime = target.startSeconds;
        this.currentTime.set(target.startSeconds);
        void element.play();
    }

    /** Goes to the step before the current one. */
    protected onPrevious(): void {
        this.goToStep(Math.max(0, this.currentStep() - 1));
    }

    /** Goes to the step after the current one. */
    protected onNext(): void {
        this.goToStep(Math.min(this.steps.length - 1, this.currentStep() + 1));
    }

    /** Closes the tutorial. */
    protected onClose(): void {
        this.closed.emit();
    }
}
