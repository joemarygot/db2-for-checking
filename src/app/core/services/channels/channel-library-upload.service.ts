/** Angular Imports */
import { computed, effect, inject, Injectable, Signal, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, Subject } from 'rxjs';

/** Third Party Imports */
import { UploadFile } from '@ntv360/component-pantry';

/** Shared Imports */
import { getUploaderConfig } from '@shared/constants';
import { ChannelLibraryUploadStatus, UIChannelLibraryItem } from '@shared/interfaces';
import { normalizeFileType } from '@shared/utils';

/** Local Imports */
import { AuthUser } from '../auth/auth.interface';
import { AuthService } from '../auth/auth.service';
import { EnvironmentService } from '../environment/environment.service';
import { FilestackUploadService } from '../filestack/filestack.service';
import {
    CHANNEL_LIBRARY_ROUTE,
    SAVE_FAILED_MESSAGE,
    TRANSFER_FAILED_MESSAGE,
} from './channel-library-upload.constants';
import {
    ChannelLibraryBackgroundUpload,
    ChannelLibraryCancelledUpload,
    ChannelLibrarySavedUpload,
    ChannelLibraryUploadCard,
    ChannelLibraryUploaderView,
    ChannelLibraryUploadPhase,
    UploadTransferListener,
} from './channel-library-upload.interfaces';
import { CreateContentDto } from './channel-library.interfaces';
import { ChannelLibraryService } from './channel-library.service';

/** Steps after which nothing is uploading any more */
const FINISHED_PHASES: ReadonlySet<ChannelLibraryUploadPhase> = new Set([
    'done',
    'partial',
    'failed',
    'cancelled',
]);

/**
 * App-wide owner of the Channel Library uploader and its background uploads.
 *
 * @description
 * Holds the one upload session: whether the uploader is open, minimized to the corner card or
 * closed, and what the card says for each step. Runs the Filestack transfer and the
 * content-record save outside any page, so an upload keeps going after the uploader is minimized
 * or the user navigates. The open uploader mirrors the progress through an
 * {@link UploadTransferListener}.
 */
@Injectable({ providedIn: 'root' })
export class ChannelLibraryUploadService {
    /** Filestack client that runs each transfer */
    private readonly _filestackService = inject(FilestackUploadService);

    /** Channel Library API client that creates the content records */
    private readonly _channelLibraryService = inject(ChannelLibraryService);

    /** Signed-in user, recorded as the content's owner and creator */
    private readonly _authService = inject(AuthService);

    /** Runtime config, source of the Filestack upload settings */
    private readonly _env = inject(EnvironmentService);

    /** Opens the Channel Library from the corner card's View Files */
    private readonly _router = inject(Router);

    /** Background uploads by placeholder id, kept in step with {@link uploadItems} */
    private readonly _uploads = new Map<string, ChannelLibraryBackgroundUpload>();

    /** Aborts for every running Filestack transfer, so the reload warning can cancel them all */
    private readonly _transferAborts = new Set<() => void>();

    /** Emits each upload whose content record was just created */
    private readonly _saved$ = new Subject<ChannelLibrarySavedUpload>();

    /** Placeholder tiles for files uploading in the background, newest first */
    private readonly _uploadItems = signal<UIChannelLibraryItem[]>([]);

    /** Live upload percentage per placeholder id */
    private readonly _uploadProgress = signal<ReadonlyMap<string, number>>(new Map());

    /** Placeholders whose file reached Filestack and is being saved as content */
    private readonly _savingIds = signal<ReadonlySet<string>>(new Set());

    /** Where the uploader is */
    private readonly _view = signal<ChannelLibraryUploaderView>('none');

    /** Bumped for every new session, so the uploader is rebuilt empty */
    private readonly _sessionKey = signal<number>(0);

    /** Names of the files picked in the uploader but not uploaded yet */
    private readonly _selectedNames = signal<string[]>([]);

    /** Placeholder ids uploaded in this session */
    private readonly _batchIds = signal<ReadonlySet<string>>(new Set());

    /** Files of this session saved to the library */
    private readonly _completedCount = signal<number>(0);

    /** Set when the session's upload was cancelled after some files finished */
    private readonly _cancelled = signal<ChannelLibraryCancelledUpload | null>(null);

    /** When the session's upload finished, failed or was cancelled */
    private readonly _finishedAt = signal<Date | null>(null);

    /** Bumped when the corner card asks to close, so the uploader runs its close rules */
    private readonly _closeRequest = signal<number>(0);

    /** Read-only placeholder tiles */
    public readonly uploadItems: Signal<UIChannelLibraryItem[]> = this._uploadItems.asReadonly();

    /** Read-only upload percentage per placeholder id */
    public readonly uploadProgress: Signal<ReadonlyMap<string, number>> =
        this._uploadProgress.asReadonly();

    /** Emits each upload whose content record was just created */
    public readonly saved$: Observable<ChannelLibrarySavedUpload> = this._saved$.asObservable();

    /** Where the uploader is: closed, open or minimized */
    public readonly view: Signal<ChannelLibraryUploaderView> = this._view.asReadonly();

    /** Changes for every new session */
    public readonly sessionKey: Signal<number> = this._sessionKey.asReadonly();

    /** Bumped when the corner card asks the uploader to close */
    public readonly closeRequest: Signal<number> = this._closeRequest.asReadonly();

    /** Placeholders still uploading */
    private readonly activeUploads = computed<UIChannelLibraryItem[]>(() =>
        this._uploadItems().filter((item) => item.uploadStatus === 'uploading'),
    );

    /** Whether any background upload is running */
    public readonly isUploading = computed<boolean>(() => this.activeUploads().length > 0);

    /** This session's placeholders still uploading or saving */
    private readonly batchActive = computed<UIChannelLibraryItem[]>(() =>
        this.activeUploads().filter((item) => this._batchIds().has(item.id)),
    );

    /** This session's placeholders that failed */
    private readonly batchFailed = computed<UIChannelLibraryItem[]>(() =>
        this._uploadItems().filter(
            (item) => item.uploadStatus === 'failed' && this._batchIds().has(item.id),
        ),
    );

    /** Current step of the session */
    public readonly phase = computed<ChannelLibraryUploadPhase>(() => {
        if (this._cancelled()) return 'cancelled';
        if (!this._batchIds().size) return this._selectedNames().length ? 'selected' : 'empty';

        const active = this.batchActive();
        if (active.length) {
            const saving = this._savingIds();
            return active.every((item) => saving.has(item.id)) ? 'saving' : 'uploading';
        }
        if (!this.batchFailed().length) return 'done';
        return this._completedCount() ? 'partial' : 'failed';
    });

    /** Whether this session still has files uploading or saving, retries included */
    public readonly isSessionBusy = computed<boolean>(() => this.batchActive().length > 0);

    /** Whether the uploader component should exist — closed sessions and cancelled ones drop it */
    public readonly isUploaderMounted = computed<boolean>(
        () => this._view() !== 'none' && this.phase() !== 'cancelled',
    );

    /** Batch progress 0–100, finished files counting as 100 */
    private readonly batchPercent = computed<number>(() => {
        const active = this.batchActive();
        const done = this._completedCount();
        const parts = active.length + done;
        if (!parts) return 0;
        const progress = this._uploadProgress();
        const sum = active.reduce((total, item) => total + (progress.get(item.id) ?? 0), 0);
        return Math.min(100, Math.floor((sum + done * 100) / parts));
    });

    /** What the corner card shows for the current step */
    public readonly card = computed<ChannelLibraryUploadCard>(() => this.buildCard(this.phase()));

    constructor() {
        effect(() => {
            const isFinished = FINISHED_PHASES.has(this.phase());
            untracked(() => {
                if (isFinished && !this._finishedAt()) this._finishedAt.set(new Date());
                if (!isFinished && this._finishedAt()) this._finishedAt.set(null);
            });
        });
    }

    /** Opens the uploader: the minimized one as it was, or a new one once the last upload is over */
    public openUploader(): void {
        const phase = this.phase();
        if (this._view() !== 'none' && phase !== 'done' && phase !== 'cancelled') {
            this._view.set('modal');
            return;
        }
        this.resetSession();
        this._view.set('modal');
    }

    /** Starts a fresh, empty uploader in place of the finished one */
    public startNewSession(): void {
        this.resetSession();
        this._view.set('modal');
    }

    /** Minimizes the open uploader to the corner card */
    public minimizeUploader(): void {
        if (this._view() === 'modal') this._view.set('dock');
    }

    /** Reopens the minimized uploader in the step it was left in, back on the Channel Library page */
    public restoreUploader(): void {
        if (this._view() !== 'dock' || !this.card().canRestore) return;
        this._view.set('modal');
        if (!this._router.url.startsWith(CHANNEL_LIBRARY_ROUTE)) {
            this._router.navigateByUrl(CHANNEL_LIBRARY_ROUTE);
        }
    }

    /** Asks the uploader to close, confirming first when that would throw something away */
    public requestClose(): void {
        if (!this.isUploaderMounted()) {
            this.endSession();
            return;
        }
        this._closeRequest.update((count) => count + 1);
    }

    /** Records that the uploader closed; a cancelled upload keeps its card until dismissed */
    public onUploaderClosed(): void {
        if (this.phase() === 'cancelled') {
            this._view.set('dock');
            return;
        }
        this.endSession();
    }

    /**
     * Records the files picked in the uploader that haven't been uploaded yet.
     *
     * @param names - Their file names.
     */
    public reportSelection(names: string[]): void {
        this._selectedNames.set(names);
    }

    /**
     * Records an upload cancelled after some files finished, so the card can say how many stay.
     *
     * @param cancelled - Files kept and files in the batch.
     */
    public markCancelled(cancelled: ChannelLibraryCancelledUpload): void {
        this._cancelled.set(cancelled);
    }

    /** Forgets the finished batch while keeping the uploader, so files added next start a new one */
    public clearFinishedBatch(): void {
        this._batchIds.set(new Set());
        this._completedCount.set(0);
        this._cancelled.set(null);
        this._finishedAt.set(null);
    }

    /** Retries every file of this session that failed */
    public retryFailed(): void {
        this.batchFailed().forEach((item) => this.retry(item.id));
    }

    /**
     * Adds a placeholder per file and uploads them to Filestack in one batch.
     *
     * @param files - The files picked in the uploader, carrying their local blobs.
     * @param listener - The uploader mirroring the batch, if started from one.
     * @returns Cancels this batch and drops the tiles still uploading.
     */
    public startUploads(files: UploadFile[], listener?: UploadTransferListener): () => void {
        if (!files.length) return () => undefined;

        const placeholders = files.map((file): UIChannelLibraryItem => {
            const id = this.toPlaceholderId(file.id);
            const isVideo = file.mimeType.startsWith('video');
            const previewUrl = isVideo ? undefined : URL.createObjectURL(file.file);
            this._uploads.set(id, { file, previewUrl, listener });
            return {
                id,
                title: file.currentName,
                thumbnailUrl: previewUrl ?? '',
                mediaType: isVideo ? 'video' : 'image',
                uploadStatus: 'uploading',
            };
        });

        this._uploadItems.update((items) => [...placeholders, ...items]);
        this._batchIds.update((ids) => new Set([...ids, ...placeholders.map((item) => item.id)]));
        this._selectedNames.set([]);

        const abort = this.transfer(files);
        return () => {
            abort();
            placeholders
                .filter((item) => this.activeUploads().some((active) => active.id === item.id))
                .forEach((item) => this.remove(item.id));
        };
    }

    /**
     * Retries a failed upload from the step that failed — the save alone when Filestack has it.
     *
     * @param id - The placeholder id.
     */
    public retry(id: string): void {
        const upload = this._uploads.get(id);
        if (!upload) return;

        if (!this._batchIds().has(id)) upload.listener = undefined;
        this.setStatus(id, 'uploading');
        this.setProgress(id, upload.uploaded ? 100 : 0);

        if (upload.uploaded) {
            this.saveContent(id);
            return;
        }
        this.transfer([upload.file]);
    }

    /**
     * Cancels a placeholder's own transfer, if any, and drops its tile.
     *
     * @param id - The placeholder id.
     */
    public remove(id: string): void {
        this._uploads.get(id)?.cancel?.();
        this.release(id);
    }

    /** Aborts every running transfer and drops the tiles still uploading */
    public cancelAll(): void {
        this._transferAborts.forEach((abort) => abort());
        this._transferAborts.clear();
        this.activeUploads().forEach((item) => this.release(item.id));
    }

    /** Closes the uploader and forgets the session */
    private endSession(): void {
        this._view.set('none');
        this.resetSession();
    }

    /** Clears the session's selection, batch and result, and rebuilds the uploader */
    private resetSession(): void {
        this._selectedNames.set([]);
        this.clearFinishedBatch();
        this._sessionKey.update((key) => key + 1);
    }

    /**
     * Builds the corner card for a step.
     *
     * @param phase - The current step.
     * @returns The card's tone, text, progress and button.
     */
    private buildCard(phase: ChannelLibraryUploadPhase): ChannelLibraryUploadCard {
        const base: ChannelLibraryUploadCard = {
            phase,
            tone: 'idle',
            title: '',
            detail: '',
            percent: null,
            isIndeterminate: false,
            action: null,
            canRestore: true,
        };
        const total = this._batchIds().size;
        const done = this._completedCount();
        const failed = this.batchFailed();
        const finishedAt = this.formatTime(this._finishedAt());

        switch (phase) {
            case 'empty':
                return { ...base, title: 'Upload Content', detail: 'No files selected yet' };
            case 'selected':
                return {
                    ...base,
                    title: `${this.nFiles(this._selectedNames().length)} ready to upload`,
                    detail: 'Not uploaded yet. Open to review and upload.',
                };
            case 'uploading':
                return {
                    ...base,
                    tone: 'busy',
                    title: `Uploading ${this.nFiles(total)}`,
                    detail:
                        `${done} of ${total} done` +
                        (failed.length ? ` · ${failed.length} failed` : ''),
                    percent: this.batchPercent(),
                    action: 'cancel',
                };
            case 'saving':
                return {
                    ...base,
                    tone: 'busy',
                    title: `Adding ${this.nFiles(total - failed.length)} to Channel Library`,
                    detail: 'Upload finished. This only takes a moment.',
                    isIndeterminate: true,
                    action: 'cancel',
                };
            case 'done':
                return {
                    ...base,
                    tone: 'ok',
                    title: `${this.nFiles(total)} uploaded`,
                    detail: `Added to Channel Library at ${finishedAt}`,
                    canRestore: false,
                };
            case 'partial':
                return {
                    ...base,
                    tone: 'warn',
                    title: `${done} of ${this.nFiles(total)} uploaded`,
                    detail: this.failedDetail(failed),
                    action: 'retry',
                };
            case 'failed':
                return {
                    ...base,
                    tone: 'err',
                    title: 'Upload failed',
                    detail:
                        (total === 1
                            ? 'The file didn’t upload.'
                            : `None of the ${total} files uploaded.`) +
                        ' Check your connection, then retry.',
                    action: 'retry',
                };
            case 'cancelled': {
                const cancelled = this._cancelled();
                const kept = cancelled?.kept ?? 0;
                return {
                    ...base,
                    title: 'Upload cancelled',
                    detail:
                        `${kept} of ${this.nFiles(cancelled?.total ?? 0)} finished before you ` +
                        `cancelled. ${kept === 1 ? 'It stays' : 'They stay'} in your library.`,
                    canRestore: false,
                };
            }
        }
    }

    /**
     * Names the files that didn't upload, up to two.
     *
     * @param failed - The failed placeholders.
     * @returns The card's detail line.
     */
    private failedDetail(failed: UIChannelLibraryItem[]): string {
        if (failed.length === 1) return `${failed[0].title} didn’t upload.`;
        if (failed.length === 2) return `${failed[0].title} and ${failed[1].title} didn’t upload.`;
        return `${failed.length} files didn’t upload. Open to see which.`;
    }

    /**
     * Counts files with the right noun.
     *
     * @param count - Number of files.
     * @returns For example `1 file` or `4 files`.
     */
    private nFiles(count: number): string {
        return `${count} ${count === 1 ? 'file' : 'files'}`;
    }

    /**
     * Formats a finish time as `2:14 PM`.
     *
     * @param date - The time, or null.
     * @returns The formatted time, or an empty string.
     */
    private formatTime(date: Date | null): string {
        return date ? date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
    }

    /**
     * Uploads files to Filestack, then saves each finished one as content.
     *
     * @param files - The files to transfer, all already tracked in {@link _uploads}.
     * @returns Aborts the transfer.
     */
    private transfer(files: UploadFile[]): () => void {
        let isCancelled = false;
        let abortTransfer: (() => void) | undefined;
        const abort = (): void => {
            isCancelled = true;
            abortTransfer?.();
            this._transferAborts.delete(abort);
        };

        this._transferAborts.add(abort);
        // A lone file owns its transfer, so deleting its tile can abort it without touching others
        const single =
            files.length === 1 ? this._uploads.get(this.toPlaceholderId(files[0].id)) : null;
        if (single) single.cancel = abort;

        this._filestackService
            .uploadFiles(
                files,
                getUploaderConfig(this._env),
                (fileId, percent) => {
                    if (isCancelled) return;
                    const id = this.toPlaceholderId(fileId);
                    this.setProgress(id, percent);
                    this._uploads.get(id)?.listener?.onProgress(fileId, percent);
                },
                (fileId, url, s3Url, _uuid, _optimizeVideo, _handle, media) => {
                    const id = this.toPlaceholderId(fileId);
                    const upload = this._uploads.get(id);
                    if (isCancelled || !upload || !media) return;
                    upload.uploaded = { url: s3Url ?? url, media };
                    this.saveContent(id);
                },
                (fileId, error) => {
                    if (!isCancelled) this.fail(this.toPlaceholderId(fileId), error);
                },
                (cancelTransfer) => (abortTransfer = cancelTransfer),
            )
            .catch(() => {
                if (isCancelled) return;
                files.forEach((file) =>
                    this.fail(this.toPlaceholderId(file.id), TRANSFER_FAILED_MESSAGE),
                );
            })
            .finally(() => {
                this._transferAborts.delete(abort);
                if (single) single.cancel = undefined;
            });

        return abort;
    }

    /**
     * Creates the content record for an uploaded file and drops its placeholder.
     *
     * @param id - The placeholder id.
     */
    private saveContent(id: string): void {
        const upload = this._uploads.get(id);
        if (!upload?.uploaded) return;

        const { file, listener } = upload;
        const { url, media } = upload.uploaded;
        const userId = this._authService.getUserTraits<AuthUser>()?.data.userId ?? '';

        const dto: CreateContentDto = {
            title: file.currentName,
            description: '',
            fileName: file.extension ? `${file.currentName}.${file.extension}` : file.currentName,
            fileType: normalizeFileType(file.mimeType, file.extension),
            fileSize: file.size,
            url,
            thumbnail: media.thumbnail,
            ownerId: userId,
            createdBy: userId,
            isProtected: false,
            isConverted: media.isConverted,
            isChannel: true,
            metadata: media.metadata,
            ...(media.isVideo ? { duration: media.duration } : {}),
        };

        this.setSaving(id, true);
        this._channelLibraryService.createContent(dto).subscribe({
            next: (res) => {
                if (!this._uploads.has(id)) return;
                const isInBatch = this._batchIds().has(id);
                this.release(id);
                if (isInBatch) this._completedCount.update((count) => count + 1);
                listener?.onSaved(file.id, res.data.url);
                this._saved$.next({ content: res.data, media });
            },
            error: () => this.fail(id, SAVE_FAILED_MESSAGE),
        });
    }

    /**
     * Marks a placeholder failed and tells the uploader mirroring it, if any.
     *
     * @param id - The placeholder id.
     * @param error - The reason shown in the uploader.
     */
    private fail(id: string, error: string): void {
        const upload = this._uploads.get(id);
        if (!upload) return;
        this.setSaving(id, false);
        this.setStatus(id, 'failed');
        upload.listener?.onError(upload.file.id, error);
    }

    /**
     * Drops a placeholder's tile, progress and local preview.
     *
     * @param id - The placeholder id.
     */
    private release(id: string): void {
        const previewUrl = this._uploads.get(id)?.previewUrl;
        if (previewUrl) URL.revokeObjectURL(previewUrl);

        this._uploads.delete(id);
        this.setSaving(id, false);
        this._uploadItems.update((items) => items.filter((item) => item.id !== id));
        this._uploadProgress.update((current) => {
            const next = new Map(current);
            next.delete(id);
            return next;
        });
    }

    /**
     * Records whether a placeholder's file is being saved as content.
     *
     * @param id - The placeholder id.
     * @param isSaving - Whether the save is running.
     */
    private setSaving(id: string, isSaving: boolean): void {
        if (this._savingIds().has(id) === isSaving) return;
        this._savingIds.update((ids) => {
            const next = new Set(ids);
            if (isSaving) next.add(id);
            else next.delete(id);
            return next;
        });
    }

    /**
     * Sets a placeholder's upload status.
     *
     * @param id - The placeholder id.
     * @param status - The new status.
     */
    private setStatus(id: string, status: ChannelLibraryUploadStatus): void {
        if (!this._uploads.has(id)) return;
        this._uploadItems.update((items) =>
            items.map((item) => (item.id === id ? { ...item, uploadStatus: status } : item)),
        );
    }

    /**
     * Sets a placeholder's upload percentage.
     *
     * @param id - The placeholder id.
     * @param percent - Percentage uploaded, 0–100.
     */
    private setProgress(id: string, percent: number): void {
        if (!this._uploads.has(id)) return;
        this._uploadProgress.update((current) => new Map(current).set(id, percent));
    }

    /**
     * Maps an uploader file id to its placeholder tile id.
     *
     * @param fileId - The uploader's file id.
     * @returns The placeholder id.
     */
    private toPlaceholderId(fileId: string): string {
        return `upload-${fileId}`;
    }
}
