/** Angular Imports */
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval } from 'rxjs';

/** Third Party Imports */
import { Modal } from '@ntv360/component-pantry';

/** Core Imports */
import { CreateHostSubmitService } from '@core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';
import { FileSizePipe } from '@shared/pipes';

/**
 * Blocking progress card shown while a host submission runs.
 *
 * @description
 * Covers both legs of the run: the deferred content blobs going up to Filestack, then the
 * `POST /api/hosts` call that follows them. The upload leg lists every file with its own
 * state and an aggregate bar; the create leg keeps the same card with an indeterminate
 * bar. Reads its state straight off the root-scoped {@link CreateHostSubmitService}, so
 * the wizard only has to decide when to mount it.
 *
 * @remarks
 * A run with nothing to upload — every content already in the media library, or a wizard
 * with no content at all — has no file rows and no figure worth reporting, so the card
 * falls back to a plain loader instead of the progress layout.
 *
 * @example
 * @if (isSubmitting()) { <app-submit-progress-modal /> }
 */
@Component({
    selector: 'app-submit-progress-modal',
    imports: [FileSizePipe, Modal],
    templateUrl: './submit-progress-modal.component.html',
    styleUrl: './submit-progress-modal.component.scss',
})
export class SubmitProgressModalComponent {
    /** Submission runner — source of every figure on the card. */
    private submitService = inject(CreateHostSubmitService);

    /** Teardown handle for the elapsed-time ticker. */
    private destroyRef = inject(DestroyRef);

    /** Path to the shared SVG icon sprite. */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** String-keyed lookup of sprite symbol ids. */
    protected icons = SVG_ICONS;

    /** Per-file rows of the upload leg. */
    protected uploadAssets = this.submitService.uploadAssets;

    /** Aggregate upload progress (0-100). */
    protected uploadPercent = this.submitService.uploadPercent;

    /** How many blobs have finished uploading. */
    protected uploadedCount = this.submitService.uploadedCount;

    /** How many blobs the run has to push. */
    protected totalUploads = this.submitService.totalUploads;

    /** Whether the upload leg is the one currently running. */
    protected isUploading = computed<boolean>(() => this.submitService.phase() === 'uploading');

    /**
     * Whether this run has blobs to push, and so earns the progress layout over the loader.
     *
     * @remarks
     * Read once at mount rather than tracked: the service zeroes its figures as the run
     * settles, and a card that swapped layouts on the way out would flash.
     */
    protected readonly hasUploads = this.submitService.totalUploads() > 0;

    /** Wall-clock seconds since the card mounted, ticked once a second. */
    private elapsedSeconds = signal<number>(0);

    /** When the run this card covers started. */
    private readonly startedAt = Date.now();

    /** Card heading — names the leg currently running. */
    protected title = computed<string>(() =>
        this.isUploading() ? 'Uploading assets' : 'Creating host',
    );

    /** Sub-heading — per-file counts on the upload leg, and the elapsed time on both. */
    protected meta = computed<string>(() => {
        const elapsed = this.elapsedLabel();
        if (!this.isUploading()) return `Finalizing the host · ${elapsed}`;
        return `${this.uploadedCount()} of ${this.totalUploads()} complete · ${elapsed}`;
    });

    /** Footer notice — names what the page has to stay open for. */
    protected hint = computed<string>(() =>
        this.isUploading()
            ? 'Keep this page open until the upload finishes.'
            : 'Keep this page open until the host is created.',
    );

    /** Elapsed time in the card's compact wording (`45 sec`, `2 min 5 sec`). */
    protected elapsedLabel = computed<string>(() => {
        const seconds = this.elapsedSeconds();
        if (seconds < 60) return `${seconds} sec`;

        const minutes = Math.floor(seconds / 60);
        const remainder = seconds % 60;
        return remainder ? `${minutes} min ${remainder} sec` : `${minutes} min`;
    });

    constructor() {
        // Elapsed time is only ever rendered by the progress layout.
        if (!this.hasUploads) return;

        interval(1000)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() =>
                this.elapsedSeconds.set(Math.round((Date.now() - this.startedAt) / 1000)),
            );
    }
}
