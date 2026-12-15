import {
    ChangeDetectionStrategy,
    Component,
    effect,
    ElementRef,
    input,
    viewChild,
} from '@angular/core';
import lottie, { AnimationItem } from 'lottie-web';

@Component({
    selector: 'app-empty',
    standalone: true,
    imports: [],
    templateUrl: './empty.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './empty.component.scss',
})
export class EmptyComponent {
    /** ViewChild for the lottie animation container */
    readonly lottieContainer = viewChild<ElementRef>('lottieContainer');

    /** The heading text to display. Defaults to 'No Records Found' */
    public title = input<string>('No Records Found');

    /** Optional subtitle/description text below the heading */
    public description = input<string>('');

    /**
     * The lottie animation's file name with its extension (under assets/lottie-animations/).
     * Defaults to the branded crimson/orange 'no-items-found-branded.json'; 'No Items Found.json'
     * is the old green one.
     */
    public animationFilename = input<string>('no-items-found-branded.json');

    /** Whether to loop the lottie animation. Defaults to `true` */
    public loop = input<boolean>(true);

    /** The width of the animation container. Defaults to '200px' */
    public animationWidth = input<string>('200px');

    /** The height of the animation container. Defaults to '200px' */
    public animationHeight = input<string>('200px');

    private animationInstance: AnimationItem | null = null;

    constructor() {
        effect(() => {
            // track the input to re-run if the animation file changes
            const filename = this.animationFilename();
            const container = this.lottieContainer();

            if (container) {
                this.loadAnimation(filename, container);
            }
        });
    }

    /**
     * Loads the lottie animation into the container
     */
    private loadAnimation(animationFilename: string, container: ElementRef): void {
        // Destroy previous instance if it exists
        if (this.animationInstance) {
            this.animationInstance.destroy();
            this.animationInstance = null;
        }

        const path = `assets/lottie-animations/${animationFilename}`;

        this.animationInstance = lottie.loadAnimation({
            container: container.nativeElement,
            renderer: 'svg',
            loop: this.loop(),
            autoplay: true,
            path,
        });
    }
}
