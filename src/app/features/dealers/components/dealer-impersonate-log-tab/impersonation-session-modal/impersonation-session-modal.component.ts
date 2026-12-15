/** Angular Imports */
import {
    Component,
    computed,
    DestroyRef,
    HostListener,
    inject,
    input,
    output,
    signal,
} from '@angular/core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import { IMPERSONATION_REPLAY_TICK_MS } from '../../../constants';
import { UiImpersonationSession } from '../../../interfaces';

/** Rows of the stand-in Screens page drawn inside the replay. */
const REPLAY_ROWS: number[] = [1, 2, 3, 4, 5, 6, 7];

/** Stat cards of the stand-in Screens page drawn inside the replay. */
const REPLAY_STATS: { value: number; label: string }[] = [
    { value: 97, label: 'Total screens' },
    { value: 43, label: 'Hosts' },
    { value: 24, label: 'Advertisers' },
];

/** Replay of an impersonation session with its details. */
@Component({
    selector: 'app-impersonation-session-modal',
    standalone: true,
    templateUrl: './impersonation-session-modal.component.html',
    styleUrl: './impersonation-session-modal.component.scss',
})
export class ImpersonationSessionModalComponent {
    private destroyRef = inject(DestroyRef);

    /** The session to replay. */
    public session = input.required<UiImpersonationSession>();

    /** Emitted when the modal closes. */
    public closed = output<void>();

    /** Path to the shared SVG sprite. */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Sprite icon lookup. */
    public icons: typeof SVG_ICONS = SVG_ICONS;

    /** Rows of the stand-in Screens page. */
    public readonly replayRows = REPLAY_ROWS;

    /** Stat cards of the stand-in Screens page. */
    public readonly replayStats = REPLAY_STATS;

    /** Seconds of the session played so far. */
    public elapsed = signal<number>(0);

    /** Whether the replay is running. */
    public isPlaying = signal<boolean>(false);

    /** Share of the session played, from 0 to 100. */
    public progress = computed(() => {
        const total = this.session().durationSeconds;
        return total > 0 ? Math.min(100, (this.elapsed() / total) * 100) : 0;
    });

    /** Timer moving the replay while it runs. */
    private timer: ReturnType<typeof setInterval> | null = null;

    constructor() {
        this.destroyRef.onDestroy(() => this.stopTimer());
    }

    /** Starts the replay, or pauses it while it runs. */
    public togglePlay(): void {
        if (this.isPlaying()) {
            this.pause();
            return;
        }
        if (this.elapsed() >= this.session().durationSeconds) this.elapsed.set(0);
        this.isPlaying.set(true);
        this.timer = setInterval(() => this.tick(), IMPERSONATION_REPLAY_TICK_MS);
    }

    /**
     * Jumps the replay to the clicked point of the progress bar.
     *
     * @param event - Click on the progress bar.
     */
    public seek(event: MouseEvent): void {
        const bar = event.currentTarget as HTMLElement;
        const box = bar.getBoundingClientRect();
        const share = box.width > 0 ? (event.clientX - box.left) / box.width : 0;
        this.elapsed.set(Math.max(0, Math.min(1, share)) * this.session().durationSeconds);
    }

    /** Closes the modal. */
    @HostListener('document:keydown.escape')
    public close(): void {
        this.pause();
        this.closed.emit();
    }

    /** Moves the replay on by one tick and stops at the end. */
    private tick(): void {
        const next = this.elapsed() + IMPERSONATION_REPLAY_TICK_MS / 1000;
        if (next >= this.session().durationSeconds) {
            this.elapsed.set(this.session().durationSeconds);
            this.pause();
            return;
        }
        this.elapsed.set(next);
    }

    /** Pauses the replay. */
    private pause(): void {
        this.isPlaying.set(false);
        this.stopTimer();
    }

    /** Clears the replay timer. */
    private stopTimer(): void {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
    }
}
