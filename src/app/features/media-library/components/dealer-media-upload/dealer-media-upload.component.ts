/** Angular Imports */
import { Component, computed, DestroyRef, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { delay, forkJoin, map, Observable, of, switchMap } from 'rxjs';

/** Third Party Imports */
import { Button, Checkbox, Dropdown, DropdownOption, Input, Modal } from '@ntv360/component-pantry';

/** Core Imports */
import { AuthService } from '@core';
import { UpdateAdvertiserDto } from '@core/services/advertisers/advertisers.interface';
import { AdvertisersService } from '@core/services/advertisers/advertisers.service';
import { MediaLibraryService } from '@core/services/media-library/media-library.service';
import {
    ApiAdReading,
    ApiAdReadingProfile,
} from '@core/services/media-ownership/media-ownership.interfaces';
import { MediaOwnershipService } from '@core/services/media-ownership/media-ownership.service';

/** Local Imports */
import {
    DEALER_MESSAGE_DURATION_MS,
    DEALER_PROGRESS_INTERVAL_MS,
    DEALER_READING_DELAY_MS,
    DEALER_SAMPLE_FILES,
    DEALER_STEP_SAMPLE_COUNT,
    DEALER_UPLOAD_ACCEPT,
    DEALER_UPLOAD_OWNERS,
    DEALER_UPLOAD_STEPS,
} from '../../constants/dealer-media.constants';
import {
    DealerNewAdvertiserValues,
    DealerProfileNotice,
    DealerUploadFile,
    DealerUploadJob,
    DealerUploadMessage,
    DealerUploadOwner,
} from '../../interfaces/dealer-media.interfaces';
import { DealerMediaStore } from '../../services/dealer-media.store';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Choice that creates an advertiser from the ad. */
const NEW_ADVERTISER = 'new';

/** Folder the uploaded files also go into. */
export interface DealerUploadFolder {
    /** Folder id. */
    id: string;
    /** Folder name. */
    name: string;
}

/** What was uploaded. */
export interface DealerUploadResult {
    /** New content ids. */
    contentIds: string[];
    /** Folder to place them in; null for none. */
    folderId: string | null;
}

/** The dealer's upload pop-ups, background progress, review and upload messages. */
@Component({
    selector: 'app-dealer-media-upload',
    standalone: true,
    imports: [ModalCloseComponent, Button, Checkbox, Dropdown, FormsModule, Input, Modal],
    templateUrl: './dealer-media-upload.component.html',
    styleUrl: './dealer-media-upload.component.scss',
})
export class DealerMediaUploadComponent {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Dealer media state. */
    protected store = inject(DealerMediaStore);

    /** Saves content records. */
    private mediaLibraryService = inject(MediaLibraryService);

    /** Creates and updates advertisers. */
    private advertisersService = inject(AdvertisersService);

    /** Reads ads. */
    private ownershipService = inject(MediaOwnershipService);

    /** Id of the signed-in dealer. */
    private authService = inject(AuthService);

    /** Ends requests and timers with the page. */
    private destroyRef = inject(DestroyRef);

    /** Emitted after files were saved. */
    public uploaded = output<DealerUploadResult>();

    /** Path of the shared icon sprite. */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** Steps of the step-by-step upload. */
    protected steps = DEALER_UPLOAD_STEPS;

    /** Owner choices. */
    protected owners = DEALER_UPLOAD_OWNERS;

    /** Accepted file types. */
    protected accept = DEALER_UPLOAD_ACCEPT;

    /** Whether the upload pop-up is open. */
    protected isOpen = signal<boolean>(false);

    /** Folder the files go into. */
    protected folder = signal<DealerUploadFolder | null>(null);

    /** Current step. */
    protected step = signal<number>(0);

    /** Files waiting to be uploaded. */
    protected files = signal<DealerUploadFile[]>([]);

    /** File shown in step two. */
    protected currentKey = signal<string>('');

    /** Whether one choice applies to every file. */
    protected isSameForAll = signal<boolean>(false);

    /** Ticked playlists. */
    protected playlistIds = signal<string[]>([]);

    /** Whether files are being dragged over the drop zone. */
    protected isDragging = signal<boolean>(false);

    /** Whether the upload is saving. */
    protected isSaving = signal<boolean>(false);

    /** Upload messages. */
    protected messages = signal<DealerUploadMessage[]>([]);

    /** Profile change made by an ad. */
    protected notice = signal<DealerProfileNotice | null>(null);

    /** Next key or message id. */
    private nextId = 0;

    /** Background progress timer. */
    private timer: ReturnType<typeof setInterval> | null = null;

    /** Ticks left before each processed file is read, by content id. */
    private waits = new Map<string, number>();

    /** Whether any file is still being read. */
    protected isReading = computed<boolean>(
        () =>
            this.store.uploadMode() === 'step-by-step' &&
            this.files().some((file) => !file.reading),
    );

    /** File shown in step two. */
    protected current = computed<DealerUploadFile | null>(
        () =>
            this.files().find((file) => file.key === this.currentKey()) ?? this.files()[0] ?? null,
    );

    /** Whether the primary button can be used. */
    protected canContinue = computed<boolean>(() => {
        if (!this.files().length || this.isSaving()) return false;
        if (this.store.uploadMode() === 'background') return true;
        if (this.step() === 0) return !this.isReading();
        return this.step() === 1 ? this.files().every((file) => this.isComplete(file)) : true;
    });

    /** Advertiser options, with "new" first when the ad shows a new business. */
    protected advertiserOptions = computed<DropdownOption[]>(() => {
        const reading = this.current()?.reading;
        const created =
            reading?.result === 'new'
                ? [{ label: `+ New: ${reading.businessName.value}`, value: NEW_ADVERTISER }]
                : [];
        return [
            ...created,
            ...this.store
                .choices()
                .advertisers.map((item) => ({
                    label: item.businessName,
                    value: item.advertiserId,
                }))
                .sort((a, b) => a.label.localeCompare(b.label)),
        ];
    });

    /** Host options. */
    protected hostOptions = computed<DropdownOption[]>(() =>
        this.store.choices().hosts.map((host) => ({
            label: host.hostLocationName,
            value: host.hostLocationId,
        })),
    );

    /** Values read from the current ad beside the matched profile. */
    protected comparison = computed(() => {
        const file = this.current();
        const reading = file?.reading;
        const profile = reading?.matchedAdvertiser;
        if (!file || !reading || !profile || file.advertiserId !== profile.advertiserId) return [];

        return (
            [
                ['Phone', 'phone'],
                ['Email', 'email'],
                ['Website', 'website'],
                ['Address', 'address'],
                ['Location', 'location'],
            ] as const
        ).map(([label, key]) => ({
            label,
            before: profile[key] || '—',
            after: reading[key].value || 'Not on the ad',
            willUpdate: !!reading[key].value && reading[key].value !== profile[key],
            confidence: reading[key].confidence,
        }));
    });

    /** Fields of the advertiser created from the ad. */
    protected newFields = computed(() => {
        const reading = this.current()?.reading;
        if (!reading) return [];
        return (
            [
                ['Name', 'businessName'],
                ['Category', 'category'],
                ['Phone', 'phone'],
                ['Email', 'email'],
                ['Website', 'website'],
                ['Address', 'address'],
                ['Location', 'location'],
            ] as const
        ).map(([label, key]) => ({ label, key, confidence: reading[key].confidence }));
    });

    /** Background progress banner. */
    protected progress = computed<string>(() => {
        const jobs = Object.values(this.store.jobs()).filter((job) => job.stage !== 'review');
        if (!jobs.length) return '';
        const isUploading = jobs.some((job) => job.stage === 'uploading');
        return isUploading
            ? `Uploading ${jobs.length} file${jobs.length === 1 ? '' : 's'}`
            : `Processing details · ${jobs.length} left`;
    });

    /** The upload being reviewed. */
    protected review = computed<{ id: string; job: DealerUploadJob } | null>(() => {
        const id = this.store.reviewId();
        const job = id ? this.store.jobs()[id] : undefined;
        return id && job?.stage === 'review' ? { id, job } : null;
    });

    /** Stops the progress timer with the page. */
    constructor() {
        this.destroyRef.onDestroy(() => this.stopTimer());
    }

    /**
     * Opens the upload.
     *
     * @param folder - Folder the files also go into.
     */
    public open(folder: DealerUploadFolder | null = null): void {
        this.store.loadChoices();
        this.folder.set(folder);
        this.step.set(0);
        this.files.set([]);
        this.currentKey.set('');
        this.isSameForAll.set(false);
        this.playlistIds.set([]);
        this.isOpen.set(true);
    }

    /** Closes the upload pop-up. */
    protected close(): void {
        this.isOpen.set(false);
    }

    /**
     * Adds files picked in the file dialog.
     *
     * @param event - Change of the file input.
     */
    protected onPick(event: Event): void {
        const input = event.target as HTMLInputElement;
        this.addOwnFiles(input.files);
        input.value = '';
    }

    /**
     * Adds dropped files.
     *
     * @param event - Drop event.
     */
    protected onDrop(event: DragEvent): void {
        event.preventDefault();
        this.isDragging.set(false);
        this.addOwnFiles(event.dataTransfer?.files ?? null);
    }

    /**
     * Marks the drop zone while files are over it.
     *
     * @param event - Drag event.
     */
    protected onDragOver(event: DragEvent): void {
        event.preventDefault();
        this.isDragging.set(true);
    }

    /** Adds the sample files. */
    protected addSamples(): void {
        const samples =
            this.store.uploadMode() === 'step-by-step'
                ? DEALER_SAMPLE_FILES.slice(0, DEALER_STEP_SAMPLE_COUNT)
                : DEALER_SAMPLE_FILES;
        this.add(samples);
    }

    /**
     * Removes a file from the list.
     *
     * @param key - File key.
     */
    protected remove(key: string): void {
        this.files.update((files) => files.filter((file) => file.key !== key));
    }

    /**
     * Formats a file's size and kind.
     *
     * @param file - File.
     * @returns For example `2.4 MB · Image`.
     */
    protected meta(file: DealerUploadFile): string {
        const megabytes = (file.sizeBytes / 1_048_576).toFixed(1);
        return `${megabytes} MB · ${file.kind === 'video' ? 'Video' : 'Image'}`;
    }

    /**
     * Describes what was read from a file.
     *
     * @param file - File.
     * @returns The tag text.
     */
    protected readingLabel(file: DealerUploadFile): string {
        if (!file.reading) return 'Reading…';
        if (file.reading.result === 'match') {
            return `Found: ${file.reading.matchedAdvertiser?.advertiserName}`;
        }
        return file.reading.result === 'new'
            ? `New business: ${file.reading.businessName.value}`
            : 'No business found';
    }

    /**
     * Whether a file's owner choice is complete.
     *
     * @param file - File.
     * @returns True when nothing is missing.
     */
    protected isComplete(file: DealerUploadFile): boolean {
        const needsAdvertiser = file.owner === 'advertiser' || file.owner === 'both';
        const needsHost = file.owner === 'host' || file.owner === 'both';
        return (!needsAdvertiser || !!file.advertiserId) && (!needsHost || !!file.hostLocationId);
    }

    /**
     * Describes a file's owner choice.
     *
     * @param file - File.
     * @returns The line under the file name.
     */
    protected ownerLabel(file: DealerUploadFile): string {
        if (!file.reading) return 'Reading…';
        if (file.owner === 'unassigned') return 'Unassigned';
        const advertiser =
            file.advertiserId === NEW_ADVERTISER
                ? `New: ${file.newAdvertiser.businessName}`
                : this.advertiserName(file.advertiserId);
        const host = this.hostName(file.hostLocationId);
        if (file.owner === 'host') return `Host: ${host ?? 'pick a host'}`;
        if (file.owner === 'both') {
            return `${advertiser ?? 'pick an advertiser'} · at ${host ?? 'pick a host'}`;
        }
        return advertiser ?? 'Pick an advertiser';
    }

    /**
     * Changes who the current file is for.
     *
     * @param changes - Owner, advertiser or host.
     */
    protected setOwner(
        changes: Partial<
            Pick<DealerUploadFile, 'owner' | 'advertiserId' | 'hostLocationId'> & {
                isDuplicateAnswered: boolean;
            }
        >,
    ): void {
        const current = this.current();
        if (!current) return;
        this.files.update((files) =>
            files.map((file) => (file.key === current.key ? { ...file, ...changes } : file)),
        );
        if (this.isSameForAll()) this.applyToAll();
    }

    /**
     * Picks the owner kind of the current file, keeping the suggestion it came with.
     *
     * @param owner - Owner kind.
     */
    protected pickOwner(owner: DealerUploadOwner): void {
        const file = this.current();
        if (!file) return;
        const usesAdvertiser = owner === 'advertiser' || owner === 'both';
        this.setOwner({
            owner,
            advertiserId: usesAdvertiser ? file.advertiserId || this.suggestion(file) : '',
        });
    }

    /** Uses the current file's choice for every file, or stops doing so. */
    protected toggleSameForAll(): void {
        this.isSameForAll.update((isSame) => !isSame);
        if (this.isSameForAll()) this.applyToAll();
    }

    /**
     * Edits a value of the advertiser to create.
     *
     * @param field - Field name.
     * @param value - New value.
     */
    protected setNewValue(field: keyof DealerNewAdvertiserValues, value: string): void {
        const current = this.current();
        if (!current) return;
        this.files.update((files) =>
            files.map((file) =>
                file.key === current.key
                    ? { ...file, newAdvertiser: { ...file.newAdvertiser, [field]: value } }
                    : file,
            ),
        );
    }

    /**
     * Ticks or unticks a playlist.
     *
     * @param playlistId - Playlist id.
     */
    protected togglePlaylist(playlistId: string): void {
        this.playlistIds.update((ids) =>
            ids.includes(playlistId) ? ids.filter((id) => id !== playlistId) : [...ids, playlistId],
        );
    }

    /** Goes back one step. */
    protected back(): void {
        this.step.update((step) => step - 1);
    }

    /** Leaves every file unassigned and moves to the playlists. */
    protected skipOwners(): void {
        this.files.update((files) =>
            files.map((file) => ({
                ...file,
                owner: 'unassigned',
                advertiserId: '',
                hostLocationId: '',
            })),
        );
        this.step.set(2);
    }

    /** Runs the primary button: next step, or upload. */
    protected proceed(): void {
        if (!this.canContinue()) return;
        if (this.store.uploadMode() === 'background') {
            this.uploadInBackground();
        } else if (this.step() < 2) {
            this.step.update((step) => step + 1);
            this.currentKey.set('');
        } else {
            this.uploadStepByStep();
        }
    }

    /** Uploads the files without adding them to playlists. */
    protected skipPlaylists(): void {
        this.playlistIds.set([]);
        this.uploadStepByStep();
    }

    /** Leaves the reviewed file unassigned. */
    protected leaveUnassigned(): void {
        const review = this.review();
        if (!review) return;
        this.finishReview(review.id, `${review.job.name} left unassigned`);
    }

    /** Links the reviewed file to the advertiser that may be the same business. */
    protected linkDuplicate(): void {
        const review = this.review();
        const duplicate = review?.job.reading?.duplicateOf;
        if (!review || !duplicate) return;
        this.assign(review.id, duplicate)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: () =>
                    this.finishReview(
                        review.id,
                        `${review.job.name} linked to ${duplicate.advertiserName}`,
                    ),
                error: () => this.reportFailure(),
            });
    }

    /** Creates a new advertiser from the reviewed ad. */
    protected createFromReview(): void {
        const review = this.review();
        const reading = review?.job.reading;
        if (!review || !reading) return;
        this.createAdvertiser(this.valuesOf(reading))
            .pipe(
                switchMap((advertiser) => this.assign(review.id, advertiser)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () =>
                    this.finishReview(
                        review.id,
                        `New advertiser created: ${reading.businessName.value}`,
                    ),
                error: () => this.reportFailure(),
            });
    }

    /**
     * Removes an upload message.
     *
     * @param id - Message id.
     */
    protected dismiss(id: number): void {
        this.messages.update((messages) => messages.filter((message) => message.id !== id));
    }

    /** Puts the phone number the ad replaced back on the advertiser. */
    protected restoreNotice(): void {
        const notice = this.notice();
        if (!notice) return;
        this.notice.set(null);
        this.restorePhone(notice.previous);
    }

    /**
     * Adds the dealer's own files.
     *
     * @param list - Picked or dropped files.
     */
    private addOwnFiles(list: FileList | null): void {
        this.add(
            Array.from(list ?? []).map((file) => ({
                name: file.name,
                kind: file.type.startsWith('video') ? ('video' as const) : ('image' as const),
                mimeType: file.type,
                sizeBytes: file.size,
                previewUrl: URL.createObjectURL(file),
            })),
        );
    }

    /**
     * Adds files to the list and, step by step, reads them.
     *
     * @param sources - File details.
     */
    private add(sources: typeof DEALER_SAMPLE_FILES): void {
        const added: DealerUploadFile[] = sources.map((source) => ({
            ...source,
            key: `file-${++this.nextId}`,
            reading: null,
            owner: 'unassigned',
            advertiserId: '',
            hostLocationId: '',
            newAdvertiser: {
                businessName: '',
                category: '',
                phone: '',
                email: '',
                website: '',
                address: '',
                location: '',
                socialLinks: [],
            },
            isDuplicateAnswered: false,
        }));
        if (!added.length) return;
        this.files.update((files) => [...files, ...added]);
        if (this.store.uploadMode() !== 'step-by-step') return;

        this.ownershipService
            .readAds({ fileNames: added.map((file) => file.name) })
            .pipe(delay(DEALER_READING_DELAY_MS), takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (readings) =>
                    this.files.update((files) =>
                        files.map((file) => {
                            const index = added.findIndex((item) => item.key === file.key);
                            return index < 0 ? file : this.withReading(file, readings[index]);
                        }),
                    ),
                error: () => this.reportFailure(),
            });
    }

    /**
     * Applies a reading to a file as the first owner suggestion.
     *
     * @param file - File.
     * @param reading - What was read.
     * @returns The updated file.
     */
    private withReading(file: DealerUploadFile, reading: ApiAdReading): DealerUploadFile {
        const next = { ...file, reading, newAdvertiser: this.valuesOf(reading) };
        const advertiserId = this.suggestion(next);
        return { ...next, advertiserId, owner: advertiserId ? 'advertiser' : 'unassigned' };
    }

    /**
     * Returns the advertiser choice an ad suggests.
     *
     * @param file - File.
     * @returns An advertiser id, `new`, or empty.
     */
    private suggestion(file: DealerUploadFile): string {
        if (file.reading?.result === 'match') {
            return file.reading.matchedAdvertiser?.advertiserId ?? '';
        }
        return file.reading?.result === 'new' ? NEW_ADVERTISER : '';
    }

    /** Copies the current file's choice to the others. */
    private applyToAll(): void {
        const current = this.current();
        if (!current) return;
        this.files.update((files) =>
            files.map((file) => ({
                ...file,
                owner: current.owner,
                hostLocationId: current.hostLocationId,
                advertiserId:
                    current.advertiserId === NEW_ADVERTISER
                        ? file.advertiserId
                        : current.advertiserId,
            })),
        );
    }

    /** Saves every file with the owner chosen in the pop-up. */
    private uploadStepByStep(): void {
        const files = this.files();
        const playlistIds = this.playlistIds();
        const folderId = this.folder()?.id ?? null;
        this.isSaving.set(true);

        forkJoin(
            files.map((file) =>
                this.saveContent(file).pipe(
                    switchMap((contentId) => this.saveOwner(contentId, file, playlistIds)),
                ),
            ),
        )
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (contentIds) => {
                    this.isSaving.set(false);
                    this.isOpen.set(false);
                    this.store.ownerFilter.set('all');
                    this.store.newIds.update((ids) => [...ids, ...contentIds]);
                    const created = files.filter(
                        (file) => file.advertiserId === NEW_ADVERTISER,
                    ).length;
                    const details = [
                        created
                            ? `${created} new advertiser${created === 1 ? '' : 's'} created`
                            : '',
                        playlistIds.length
                            ? `added to ${playlistIds.length} playlist${playlistIds.length === 1 ? '' : 's'}`
                            : '',
                    ]
                        .filter(Boolean)
                        .join(' · ');
                    this.post(
                        'success',
                        `${files.length} file${files.length === 1 ? '' : 's'} uploaded`,
                        details,
                    );
                    this.applyProfileChange(files);
                    this.uploaded.emit({ contentIds, folderId });
                },
                error: () => {
                    this.isSaving.set(false);
                    this.reportFailure();
                },
            });
    }

    /** Updates the first matched advertiser whose ad contains changed profile details. */
    private applyProfileChange(files: DealerUploadFile[]): void {
        const file = files.find((item) => {
            const profile = item.reading?.matchedAdvertiser;
            return !!profile && item.advertiserId === profile.advertiserId
                ? Object.keys(this.profileUpdates(item.reading!, profile)).length > 0
                : false;
        });
        const previous = file?.reading?.matchedAdvertiser;
        const reading = file?.reading;
        if (!previous || !reading) return;
        const updates = this.profileUpdates(reading, previous);

        this.advertisersService
            .update(previous.advertiserId, updates)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: () => {
                    if (updates.phone) this.notice.set({ previous, phone: updates.phone });
                },
                error: () => this.reportFailure(),
            });
    }

    /** Saves the files at once and reads them while the dealer keeps working. */
    private uploadInBackground(): void {
        const files = this.files();
        const folderId = this.folder()?.id ?? null;
        this.isSaving.set(true);

        forkJoin(files.map((file) => this.saveContent(file)))
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (contentIds) => {
                    this.isSaving.set(false);
                    this.isOpen.set(false);
                    this.store.ownerFilter.set('all');
                    this.store.newIds.update((ids) => [...ids, ...contentIds]);
                    contentIds.forEach((id, index) => {
                        this.waits.set(id, 5 + index * 3);
                        this.store.setJob(id, {
                            stage: 'uploading',
                            percent: 0,
                            name: files[index].name,
                            previewUrl: files[index].previewUrl,
                            reading: null,
                        });
                    });
                    this.startTimer();
                    this.uploaded.emit({ contentIds, folderId });
                },
                error: () => {
                    this.isSaving.set(false);
                    this.reportFailure();
                },
            });
    }

    /** Starts the background progress timer if it is not running. */
    private startTimer(): void {
        if (this.timer) return;
        this.timer = setInterval(() => this.tick(), DEALER_PROGRESS_INTERVAL_MS);
    }

    /** Stops the background progress timer. */
    private stopTimer(): void {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
    }

    /** Moves every background upload forward one step. */
    private tick(): void {
        let isBusy = false;
        Object.entries(this.store.jobs()).forEach(([id, job]) => {
            if (job.stage === 'uploading') {
                isBusy = true;
                const percent = Math.min(100, job.percent + 18);
                this.store.setJob(id, {
                    ...job,
                    percent,
                    stage: percent === 100 ? 'processing' : 'uploading',
                });
            } else if (job.stage === 'processing') {
                const left = this.waits.get(id);
                if (left === undefined) return;
                isBusy = true;
                if (left > 0) {
                    this.waits.set(id, left - 1);
                } else {
                    this.waits.delete(id);
                    this.readInBackground(id, job);
                }
            }
        });
        if (!isBusy) this.stopTimer();
    }

    /**
     * Reads an uploaded file and assigns it, or asks the dealer.
     *
     * @param contentId - Content id.
     * @param job - Its progress.
     */
    private readInBackground(contentId: string, job: DealerUploadJob): void {
        this.ownershipService
            .readAds({ fileNames: [job.name] })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: ([reading]) => this.settle(contentId, job, reading),
                error: () => {
                    this.store.setJob(contentId, null);
                    this.reportFailure();
                },
            });
    }

    /**
     * Acts on a background reading.
     *
     * @param contentId - Content id.
     * @param job - Its progress.
     * @param reading - What was read.
     */
    private settle(contentId: string, job: DealerUploadJob, reading: ApiAdReading): void {
        const match = reading.matchedAdvertiser;

        if (reading.result === 'new' && reading.duplicateOf) {
            this.store.setJob(contentId, { ...job, stage: 'review', reading });
            this.post(
                'warning',
                'Needs your review',
                `${job.name} may be ${reading.duplicateOf.advertiserName} (same phone)`,
                { label: 'Review', run: () => this.store.reviewId.set(contentId) },
            );
            return;
        }

        if (reading.result === 'none') {
            this.store.setJob(contentId, null);
            this.post('info', 'Left unassigned', `${job.name} has no business details on it`, {
                label: 'Show',
                run: () => this.store.ownerFilter.set('unassigned'),
            });
            return;
        }

        const owner$: Observable<Pick<ApiAdReadingProfile, 'advertiserId' | 'advertiserName'>> =
            match ? of(match) : this.createAdvertiser(this.valuesOf(reading));

        owner$
            .pipe(
                switchMap((owner) => this.assign(contentId, owner).pipe(map(() => owner))),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (owner) => {
                    this.store.setJob(contentId, null);
                    if (!match) {
                        this.post(
                            'success',
                            'New advertiser created',
                            `${owner.advertiserName} · from ${job.name}`,
                            {
                                label: 'Undo',
                                run: () => this.undoNew(contentId, owner.advertiserId),
                            },
                        );
                        return;
                    }
                    const updates = this.profileUpdates(reading, match);
                    const hasUpdates = Object.keys(updates).length > 0;
                    const isNewPhone = !!updates.phone;
                    if (hasUpdates) {
                        this.advertisersService
                            .update(match.advertiserId, updates)
                            .pipe(takeUntilDestroyed(this.destroyRef))
                            .subscribe({ error: () => this.reportFailure() });
                    }
                    this.post(
                        'success',
                        `Matched to ${match.advertiserName}`,
                        `${job.name}${hasUpdates ? ' · profile details updated' : ''}`,
                        isNewPhone
                            ? { label: 'Revert changes', run: () => this.restorePhone(match) }
                            : null,
                    );
                },
                error: () => {
                    this.store.setJob(contentId, null);
                    this.reportFailure();
                },
            });
    }

    /**
     * Saves a content record.
     *
     * @param file - File.
     * @returns The new content id.
     */
    private saveContent(file: DealerUploadFile): Observable<string> {
        return this.mediaLibraryService
            .uploadContent({
                title: file.name,
                ownerId: this.authService.getUserTraits()?.data?.userId ?? '',
                fileName: file.name,
                fileType: file.mimeType,
                fileSize: file.sizeBytes,
                url: file.previewUrl,
                thumbnail: file.previewUrl,
                duration: file.kind === 'video' ? 15 : 0,
                isProtected: false,
                isConverted: true,
                isChannel: false,
                contentAssignments: {},
            })
            .pipe(map((response) => response.data.contentId));
    }

    /**
     * Saves the owner chosen for a file, creating the advertiser first when asked.
     *
     * @param contentId - Content id.
     * @param file - File with the choice.
     * @param playlistIds - Playlists to add it to.
     * @returns The content id.
     */
    private saveOwner(
        contentId: string,
        file: DealerUploadFile,
        playlistIds: string[],
    ): Observable<string> {
        const usesAdvertiser = file.owner === 'advertiser' || file.owner === 'both';
        const usesHost = file.owner === 'host' || file.owner === 'both';
        const advertiser$: Observable<{
            advertiserId: string;
            advertiserName: string;
        } | null> = !usesAdvertiser
            ? of(null)
            : file.advertiserId === NEW_ADVERTISER
              ? this.createAdvertiser(file.newAdvertiser)
              : of({
                    advertiserId: file.advertiserId,
                    advertiserName: this.advertiserName(file.advertiserId) ?? '',
                });

        return advertiser$.pipe(
            switchMap((advertiser) =>
                this.store.save(contentId, {
                    advertiserId: advertiser?.advertiserId ?? null,
                    advertiserName: advertiser?.advertiserName ?? null,
                    hostLocationId: usesHost ? file.hostLocationId : null,
                    hostName: usesHost ? (this.hostName(file.hostLocationId) ?? null) : null,
                    playlistIds,
                }),
            ),
            map(() => contentId),
        );
    }

    /**
     * Assigns a file to an advertiser.
     *
     * @param contentId - Content id.
     * @param advertiser - Advertiser.
     * @returns Completion.
     */
    private assign(
        contentId: string,
        advertiser: { advertiserId: string; advertiserName: string },
    ): Observable<unknown> {
        return this.store.save(contentId, {
            advertiserId: advertiser.advertiserId,
            advertiserName: advertiser.advertiserName,
            hostLocationId: null,
            hostName: null,
        });
    }

    /**
     * Creates an advertiser from the values read from an ad.
     *
     * @param values - Business details.
     * @returns The new advertiser's id and name.
     */
    private createAdvertiser(
        values: DealerNewAdvertiserValues,
    ): Observable<{ advertiserId: string; advertiserName: string }> {
        const [city, state] = values.location.split(',').map((part) => part.trim());
        return this.advertisersService
            .create({
                ownerId: this.authService.getUserTraits()?.data?.userId ?? '',
                businessName: values.businessName,
                category: values.category,
                phone: values.phone,
                website: values.website,
                email: values.email,
                address: values.address,
                socialLinks: values.socialLinks,
                city,
                state,
            })
            .pipe(
                map((advertiser) => ({
                    advertiserId: advertiser.advertiserId,
                    advertiserName: advertiser.businessName,
                })),
            );
    }

    /**
     * Removes an advertiser created in the background and unassigns its file.
     *
     * @param contentId - Content id.
     * @param advertiserId - Advertiser to remove.
     */
    private undoNew(contentId: string, advertiserId: string): void {
        this.advertisersService
            .delete(advertiserId)
            .pipe(
                switchMap(() =>
                    this.store.save(contentId, {
                        advertiserId: null,
                        advertiserName: null,
                        hostLocationId: null,
                        hostName: null,
                    }),
                ),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () =>
                    this.post('info', 'New advertiser undone', 'The file is left unassigned.'),
                error: () => this.reportFailure(),
            });
    }

    /**
     * Restores an advertiser's previous phone number.
     *
     * @param previous - Profile before the change.
     */
    private restorePhone(previous: ApiAdReadingProfile): void {
        this.advertisersService
            .update(previous.advertiserId, { phone: previous.phone })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: () =>
                    this.post(
                        'info',
                        `${previous.advertiserName}’s phone reverted to ${previous.phone}`,
                        'Saved in the advertiser’s change history.',
                    ),
                error: () => this.reportFailure(),
            });
    }

    /**
     * Closes the review and reports the decision.
     *
     * @param contentId - Content id.
     * @param message - What happened.
     */
    private finishReview(contentId: string, message: string): void {
        this.store.setJob(contentId, null);
        this.store.reviewId.set(null);
        this.post('success', message);
    }

    /**
     * Shows an upload message for a while.
     *
     * @param kind - Colour.
     * @param title - Title.
     * @param text - Supporting line.
     * @param action - Button.
     */
    private post(
        kind: DealerUploadMessage['kind'],
        title: string,
        text = '',
        action: DealerUploadMessage['action'] = null,
    ): void {
        const id = ++this.nextId;
        this.messages.update((messages) => [
            { id, kind, title, text, action },
            ...messages.slice(0, 3),
        ]);
        setTimeout(() => this.dismiss(id), DEALER_MESSAGE_DURATION_MS);
    }

    /** Reports a failed upload step. */
    private reportFailure(): void {
        this.post('warning', 'That didn’t work', 'Please try again.');
    }

    /**
     * Turns a reading into editable advertiser values.
     *
     * @param reading - What was read.
     * @returns The values.
     */
    private valuesOf(reading: ApiAdReading): DealerNewAdvertiserValues {
        return {
            businessName: reading.businessName.value,
            category: reading.category.value,
            phone: reading.phone.value,
            email: reading.email.value,
            website: reading.website.value,
            address: reading.address.value,
            location: reading.location.value,
            socialLinks: reading.socialLinks.map((link) => link.value).filter(Boolean),
        };
    }

    /**
     * Builds non-empty profile changes explicitly read from an ad.
     *
     * @param reading - Values read from the ad.
     * @param profile - Existing advertiser values.
     * @returns Changed profile fields; absent ad values never clear saved values.
     */
    private profileUpdates(
        reading: ApiAdReading,
        profile: ApiAdReadingProfile,
    ): UpdateAdvertiserDto {
        const updates: UpdateAdvertiserDto = {};
        const setIfChanged = (
            field: 'phone' | 'email' | 'website' | 'address',
            value: string,
        ): void => {
            if (value && value !== profile[field]) updates[field] = value;
        };
        setIfChanged('phone', reading.phone.value);
        setIfChanged('email', reading.email.value);
        setIfChanged('website', reading.website.value);
        setIfChanged('address', reading.address.value);

        if (reading.location.value && reading.location.value !== profile.location) {
            const [city, state] = reading.location.value.split(',').map((part) => part.trim());
            if (city) updates.city = city;
            if (state) updates.state = state;
        }

        const socialLinks = [
            ...new Set([
                ...profile.socialLinks,
                ...reading.socialLinks.map((link) => link.value).filter(Boolean),
            ]),
        ];
        if (socialLinks.length !== profile.socialLinks.length) updates.socialLinks = socialLinks;
        return updates;
    }

    /**
     * Looks up an advertiser's name.
     *
     * @param advertiserId - Advertiser id.
     * @returns The name, or undefined.
     */
    private advertiserName(advertiserId: string): string | undefined {
        return (
            this.store.choices().advertisers.find((item) => item.advertiserId === advertiserId)
                ?.businessName ??
            this.files().find(
                (file) => file.reading?.matchedAdvertiser?.advertiserId === advertiserId,
            )?.reading?.matchedAdvertiser?.advertiserName
        );
    }

    /**
     * Looks up a host's name.
     *
     * @param hostLocationId - Host id.
     * @returns The name, or undefined.
     */
    private hostName(hostLocationId: string): string | undefined {
        return this.store.choices().hosts.find((host) => host.hostLocationId === hostLocationId)
            ?.hostLocationName;
    }
}
