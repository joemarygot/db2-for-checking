/** Angular Imports */
import {
    afterNextRender,
    Component,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    Injector,
    input,
    output,
    signal,
    viewChild,
} from '@angular/core';

/** Local Imports */
import { UIGenreTag } from '../../collections.interfaces';

/** Horizontal gap between tags, matching the `gap-1` in the stylesheet */
const TAG_GAP_PX: number = 4;

/**
 * One line of genre tags, each in its own colours. Tags that don't fit collapse into a trailing
 * "+N" tag, whose hover the host turns into the genres popover.
 *
 * @description
 * Every tag is also rendered in a hidden, unclipped measuring row; on each resize the widths
 * there decide how many visible tags fit beside the "+N" tag.
 *
 * @example
 * <app-genre-tags
 *     [genres]="channel.genres"
 *     (moreEnter)="openGenrePopover($event, channel)"
 *     (moreLeave)="scheduleGenrePopoverHide()" />
 */
@Component({
    selector: 'app-genre-tags',
    standalone: true,
    templateUrl: './genre-tags.component.html',
    styleUrl: './genre-tags.component.scss',
})
export class GenreTagsComponent {
    /** Host element, whose width is the line to fill */
    private host = inject<ElementRef<HTMLElement>>(ElementRef);

    /** Teardown for the resize observer */
    private destroyRef = inject(DestroyRef);

    /** Injector handed to `afterNextRender` from inside an effect */
    private injector = inject(Injector);

    /** Genres in display order */
    public genres = input<UIGenreTag[]>([]);

    /** Side of the line the tags sit against */
    public align = input<'start' | 'end'>('start');

    /** Emits the "+N" tag when the pointer enters it */
    public moreEnter = output<HTMLElement>();

    /** Emits when the pointer leaves the "+N" tag */
    public moreLeave = output<void>();

    /** How many tags fit on the line ahead of the "+N" tag */
    public visibleCount = signal<number>(0);

    /** Hidden row holding every tag plus a sample "+N" tag, for measuring */
    private measurer = viewChild.required<ElementRef<HTMLElement>>('measurer');

    constructor() {
        afterNextRender(() => {
            const observer: ResizeObserver = new ResizeObserver(() => this.fit());
            observer.observe(this.host.nativeElement);
            this.destroyRef.onDestroy(() => observer.disconnect());
        });

        // Re-fit once the measuring row has re-rendered for a new genre list.
        effect(() => {
            this.genres();
            afterNextRender(() => this.fit(), { injector: this.injector });
        });
    }

    /** Works out how many tags fit, reserving room for the "+N" tag when some don't. */
    private fit(): void {
        const available: number = this.host.nativeElement.clientWidth;
        const children: HTMLElement[] = Array.from(this.measurer().nativeElement.children).filter(
            (child): child is HTMLElement => child instanceof HTMLElement,
        );
        const more: HTMLElement | undefined = children.pop();
        const widths: number[] = children.map((child) => child.offsetWidth);

        const total: number = widths.reduce((sum, width, index) => {
            return sum + width + (index > 0 ? TAG_GAP_PX : 0);
        }, 0);
        if (total <= available) {
            this.visibleCount.set(widths.length);
            return;
        }

        const reserve: number = (more?.offsetWidth ?? 0) + TAG_GAP_PX;
        let used: number = 0;
        let count: number = 0;
        for (const width of widths) {
            const next: number = used + (count > 0 ? TAG_GAP_PX : 0) + width;
            if (next + reserve > available) break;
            used = next;
            count++;
        }
        // Always show at least one tag; it truncates if even that is too wide.
        this.visibleCount.set(Math.max(1, count));
    }
}
