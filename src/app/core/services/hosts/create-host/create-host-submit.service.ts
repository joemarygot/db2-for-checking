/** Angular Imports */
import { inject, Injectable, signal } from '@angular/core';
import {
    catchError,
    concatMap,
    EMPTY,
    filter,
    finalize,
    forkJoin,
    from,
    map,
    Observable,
    of,
    switchMap,
    tap,
    toArray,
} from 'rxjs';

/** Core Imports */
import { FilestackCancelToken, FilestackUploadService } from '../../filestack/filestack.service';
import { ApiContent } from '../../media-library/media-library.interface';
import { MediaLibraryService } from '../../media-library/media-library.service';
import { ApiHostLocation, CreateHostZoneContentDto } from '../hosts.interfaces';
import { HostsService } from '../hosts.service';

/** Shared Imports */
import { Logger } from '@shared/utils';

/** Local Imports */
import {
    buildCreateHostPayload,
    mergeZoneContents,
    toUploadedZoneContentDto,
    toZoneContentDto,
} from './create-host-payload.util';
import { LOCAL_PLAYLIST_ID_PREFIX } from './create-host.constants';
import {
    CreateHostPayloadInput,
    PendingUpload,
    ScreenSelectedContent,
} from './create-host.interfaces';

/**
 * Which leg of the submission is running.
 *
 * @remarks
 * `uploading` covers the Filestack + media-library writes, `creating` the `POST /api/hosts`
 * call that follows them. The wizard's progress modal reads this to pick its wording.
 */
export type CreateHostSubmitPhase = 'idle' | 'uploading' | 'creating';

/**
 * Where one deferred blob stands in the running submission.
 *
 * @remarks
 * `pending` is a blob whose transfer has not reported a byte yet — Filestack pushes every
 * file of a playlist at once, so rows move to `uploading` as soon as their first progress
 * event lands.
 */
export type UploadAssetStatus = 'pending' | 'uploading' | 'done';

/**
 * One row of the uploading modal's file list.
 */
export interface UploadAssetProgress {
    /** Pending-upload id — stable `track` key for the list. */
    id: string;
    /** File name the blob is being pushed under. */
    fileName: string;
    /** Size of the held blob, in bytes. */
    fileSize: number;
    /** Coarse media kind, mirrored from the pending upload. */
    type: 'IMAGE' | 'VIDEO';
    /** This file's own Filestack progress (0-100). */
    percent: number;
    /** Where the file stands, derived from {@link percent}. */
    status: UploadAssetStatus;
}

/**
 * The non-conflicting name a deferred blob is persisted under.
 */
export interface ResolvedUploadName {
    /** Media-library title, echoed back by `suggest-name` or bumped locally. */
    title: string;
    /** Matching file name — {@link title} carrying the held file's extension. */
    fileName: string;
}

/**
 * Everything a submission needs, taken from the wizard when Submit is clicked.
 */
export interface CreateHostSubmission {
    /** Every payload slice except the zone contents, which this service resolves itself. */
    payload: Omit<CreateHostPayloadInput, 'zoneContents'>;
    /** Deferred content blobs keyed by playlist id. */
    pendingUploads: Record<string, PendingUpload[]>;
    /** Media-library picks keyed by playlist id. */
    selectedContents: Record<string, ScreenSelectedContent[]>;
    /** Dealer the uploaded contents are assigned to. */
    dealerId: string;
    /** User id recorded as the uploaded contents' owner. */
    ownerId: string;
    /**
     * Called with the media-library row each blob was persisted as, right after it lands.
     *
     * @remarks
     * The caller owns the wizard state — this service can't reach it, since the state
     * service is provided per-wizard-component while this one is root-scoped. Writing the
     * row back is what lets a retry (uploads fine, `POST /api/hosts` rejected) skip the
     * files it already pushed.
     */
    onUploaded?: (playlistId: string, uploadId: string, content: ApiContent) => void;
}

/**
 * Runs a host submission: pushes the deferred blobs, then creates the host.
 *
 * @description
 * Owns the upload → create pipeline so the wizard component stays presentational, and
 * publishes live progress as signals for the wizard's uploading modal. The caller
 * subscribes to {@link submit} and stays on the page until it settles.
 *
 * @remarks
 * Uploads must finish before `POST /api/hosts` — the zone contents reference media-library
 * ids that only exist once each blob is persisted.
 *
 * @example
 * this.submitService.submit(submission).subscribe({ next: (host) => ..., error: (e) => ... });
 */
@Injectable({ providedIn: 'root' })
export class CreateHostSubmitService {
    private readonly _hostsService = inject(HostsService);
    private readonly _filestackService = inject(FilestackUploadService);
    private readonly _mediaLibraryService = inject(MediaLibraryService);

    /** Which leg of the submission is running. */
    private readonly _phase = signal<CreateHostSubmitPhase>('idle');

    /** Read-only view of {@link _phase}; `idle` means nothing is in flight. */
    public readonly phase = this._phase.asReadonly();

    /** Aggregate Filestack progress (0-100) across every blob in the running submission. */
    private readonly _uploadPercent = signal<number>(0);

    /** Read-only view of {@link _uploadPercent}. */
    public readonly uploadPercent = this._uploadPercent.asReadonly();

    /** How many blobs have finished uploading. */
    private readonly _uploadedCount = signal<number>(0);

    /** Read-only view of {@link _uploadedCount}. */
    public readonly uploadedCount = this._uploadedCount.asReadonly();

    /** How many blobs the running submission has to push. */
    private readonly _totalUploads = signal<number>(0);

    /** Read-only view of {@link _totalUploads}; `0` when there is nothing to upload. */
    public readonly totalUploads = this._totalUploads.asReadonly();

    /** Per-file progress rows for the running submission, in the order they are pushed. */
    private readonly _uploadAssets = signal<UploadAssetProgress[]>([]);

    /** Read-only view of {@link _uploadAssets}; empty when nothing is in flight. */
    public readonly uploadAssets = this._uploadAssets.asReadonly();

    /** Whether the running submission has been cancelled by the user. */
    private readonly _isCancelling = signal<boolean>(false);

    /** Read-only view of {@link _isCancelling} — drives the modal's cancel button state. */
    public readonly isCancelling = this._isCancelling.asReadonly();

    /** Cancel handles the Filestack SDK hangs on each in-flight upload of this submission. */
    private readonly cancelTokens: FilestackCancelToken[] = [];

    /**
     * Runs a submission and emits the created host.
     *
     * @remarks
     * Cold — nothing happens until subscribed. Progress lands on {@link phase},
     * {@link uploadPercent}, {@link uploadedCount}, {@link totalUploads} and
     * {@link uploadAssets} while it runs; all of them reset once it settles, either way.
     * Blobs already persisted by an earlier attempt are not counted — they are reused
     * rather than re-uploaded. A run stopped through {@link cancelUploads} completes
     * without emitting.
     *
     * @param submission - The wizard snapshot to submit.
     * @returns Observable of the created host.
     */
    public submit(submission: CreateHostSubmission): Observable<ApiHostLocation> {
        const pending = Object.values(submission.pendingUploads)
            .flat()
            .filter((upload) => !upload.uploadedContent);

        this.cancelTokens.length = 0;
        this._isCancelling.set(false);
        this._uploadAssets.set(
            pending.map((upload) => ({
                id: upload.id,
                fileName: upload.fileName,
                fileSize: upload.file.size,
                type: upload.type,
                percent: 0,
                status: 'pending',
            })),
        );
        this._totalUploads.set(pending.length);
        this._uploadedCount.set(0);
        this._uploadPercent.set(0);
        this._phase.set(pending.length ? 'uploading' : 'creating');

        return this.resolveUploadNames(submission).pipe(
            switchMap((names) => this.resolveZoneContents(submission, names)),
            // A cancel landing after the last byte still stops the run — the host must not be
            // created behind a user who asked to stop.
            filter(() => !this._isCancelling()),
            tap(() => this._phase.set('creating')),
            switchMap((zoneContents) =>
                this._hostsService.createHost(
                    buildCreateHostPayload({ ...submission.payload, zoneContents }),
                ),
            ),
            finalize(() => this.reset()),
        );
    }

    /**
     * Stops the running submission at the user's request.
     *
     * @remarks
     * Only the upload leg can be stopped — once `POST /api/hosts` is in flight the host may
     * already exist, so a cancel there would leave the wizard lying about the outcome.
     * Aborting the Filestack transfers unwinds the pipeline on its own: each cancelled
     * upload drops out of the chain, so {@link submit} completes without emitting and never
     * reaches the create call. Blobs that already landed keep their media-library rows and
     * are reused if the user submits again.
     *
     * @returns {void}
     */
    public cancelUploads(): void {
        if (this._phase() !== 'uploading' || this._isCancelling()) return;

        this._isCancelling.set(true);
        this.cancelTokens.forEach((token) => token.cancel?.());
    }

    /**
     * Resolves a non-conflicting title/file name for each blob about to be pushed,
     * keyed by pending-upload id.
     *
     * @remarks
     * Held blobs are invisible to `GET /api/media-library/suggest-name` (persisted
     * rows only), so this is the last check before names go live. Runs sequentially
     * against a local `taken` set to avoid parallel lookups returning duplicate
     * suggestions. Carried-over uploads from a failed attempt are skipped (already
     * have a row); a failed lookup keeps the held name rather than blocking submission.
     *
     * @param submission - The wizard snapshot being submitted.
     * @returns Observable of resolved names, keyed by pending-upload id.
     */
    private resolveUploadNames(
        submission: CreateHostSubmission,
    ): Observable<Map<string, ResolvedUploadName>> {
        const pending = Object.values(submission.pendingUploads)
            .flat()
            .filter((upload) => !upload.uploadedContent);

        const resolved = new Map<string, ResolvedUploadName>();
        if (!pending.length) return of(resolved);

        const taken = new Set<string>();

        return from(pending).pipe(
            concatMap((upload) =>
                this._mediaLibraryService.suggestName(upload.title, upload.fileType).pipe(
                    map((response) => response.suggestedTitle),
                    catchError((error: unknown) => {
                        Logger.warn(
                            'CreateHostSubmitService',
                            'suggest-name failed, keeping the held name:',
                            error,
                        );
                        return of(upload.title);
                    }),
                    tap((suggestedTitle) => {
                        const title = this.nextAvailableTitle(
                            suggestedTitle,
                            upload.fileType,
                            taken,
                        );
                        taken.add(this.toCollisionKey(title, upload.fileType));
                        resolved.set(upload.id, {
                            title,
                            fileName:
                                title === upload.title
                                    ? upload.fileName
                                    : this.withStem(upload.fileName, title),
                        });
                    }),
                ),
            ),
            toArray(),
            map(() => resolved),
        );
    }

    /**
     * Resolves a title to one no other blob in this submission has claimed, appending
     * `_1`, `_2`, … until it is free.
     *
     * @param title - The candidate title.
     * @param fileType - Mime type the title is claimed under.
     * @param taken - Collision keys already claimed by this submission.
     * @returns The candidate unchanged when it is free, otherwise the first free variant.
     */
    private nextAvailableTitle(
        title: string,
        fileType: string,
        taken: ReadonlySet<string>,
    ): string {
        if (!taken.has(this.toCollisionKey(title, fileType))) return title;

        const match = title.match(/^(.*?)(?:_(\d+))?$/);
        const base = match ? match[1] : title;
        let version = match && match[2] ? parseInt(match[2], 10) : 0;

        let resolved = '';
        while (!resolved) {
            version++;
            const trial = `${base}_${version}`;
            if (!taken.has(this.toCollisionKey(trial, fileType))) resolved = trial;
        }
        return resolved;
    }

    /**
     * Builds the key names collide on. The backend scopes its `suggest-name` lookup by
     * `title` **and** `fileType`, so one stem under two types is not a conflict.
     *
     * @param title - The title being claimed.
     * @param fileType - Mime type it is claimed under.
     * @returns Composite collision key.
     */
    private toCollisionKey(title: string, fileType: string): string {
        return `${title.trim().toLowerCase()}::${fileType.toLowerCase()}`;
    }

    /**
     * Swaps a file name's stem while keeping its extension.
     *
     * @param fileName - The held file name (sanitized stem + extension).
     * @param stem - The replacement stem.
     * @returns The file name rebuilt around `stem`.
     */
    private withStem(fileName: string, stem: string): string {
        const dot = fileName.lastIndexOf('.');
        return dot === -1 ? stem : `${stem}${fileName.slice(dot)}`;
    }

    /**
     * Records one blob's Filestack progress and recomputes the aggregate figures.
     *
     * @remarks
     * Held at 99% while the submission is in flight — the media-library writes and the
     * `POST /api/hosts` call still follow the last byte of the last upload, and a bar
     * parked on 100% while work continues reads as finished.
     *
     * @param uploadId - Id of the pending upload reporting progress.
     * @param percent - That file's completion percentage (0-100).
     * @returns {void}
     */
    private trackUploadProgress(uploadId: string, percent: number): void {
        const total = this._totalUploads();
        if (!total) return;

        const reported = Math.min(100, Math.max(0, Math.round(percent)));
        const assets = this._uploadAssets().map((asset): UploadAssetProgress => {
            if (asset.id !== uploadId) return asset;
            return {
                ...asset,
                percent: reported,
                status: reported >= 100 ? 'done' : 'uploading',
            };
        });

        this._uploadAssets.set(assets);

        const sum = assets.reduce((acc, asset) => acc + asset.percent, 0);
        this._uploadedCount.set(assets.filter((asset) => asset.percent >= 100).length);
        this._uploadPercent.set(Math.min(99, Math.round(sum / total)));
    }

    /**
     * Clears the progress state once a submission settles.
     *
     * @returns {void}
     */
    private reset(): void {
        this.cancelTokens.length = 0;
        this._isCancelling.set(false);
        this._uploadAssets.set([]);
        this._phase.set('idle');
        this._uploadPercent.set(0);
        this._uploadedCount.set(0);
        this._totalUploads.set(0);
    }

    /**
     * Resolves every zone's playlist contents, keyed by zone name.
     *
     * @remarks
     * Only a zone whose playlist was created inline in the wizard carries contents — an
     * already-persisted playlist owns its own, so its zone is left out. For a new playlist,
     * the media-library contents added via the Add Content modal come first, then the
     * deferred blobs, which are pushed to Filestack and the media library so they gain a
     * content id — or reused as-is when an earlier attempt already pushed them. The merged
     * list is de-duplicated by content id and renumbered.
     *
     * Resolution runs once per distinct playlist, not once per zone: the wizard holds
     * contents against the playlist, so a playlist assigned to several zones would
     * otherwise push each of its blobs once per zone and mint duplicate media-library rows.
     * The resolved list is then handed to every zone carrying that playlist.
     *
     * @param submission - The wizard snapshot being submitted.
     * @param names - Resolved non-conflicting names, keyed by pending-upload id.
     * @returns Observable of the per-zone content payload entries.
     */
    private resolveZoneContents(
        submission: CreateHostSubmission,
        names: ReadonlyMap<string, ResolvedUploadName>,
    ): Observable<Record<string, CreateHostZoneContentDto[]>> {
        const zones = submission.payload.screenDetails.zonePlaylists;
        const playlistIds = [
            ...new Set(
                zones
                    .map((zone) => zone.playlistId)
                    .filter((playlistId) => playlistId.startsWith(LOCAL_PLAYLIST_ID_PREFIX)),
            ),
        ];
        if (!playlistIds.length) return of({});

        const perPlaylist = playlistIds.map((playlistId) => {
            const added = submission.selectedContents[playlistId] ?? [];
            const uploads = submission.pendingUploads[playlistId] ?? [];
            const uploaded$ = uploads.length
                ? forkJoin(
                      uploads.map((upload) =>
                          this.uploadPendingContent(upload, submission, playlistId, names),
                      ),
                  )
                : of([] as ApiContent[]);

            return uploaded$.pipe(
                map((uploaded) => ({
                    playlistId,
                    contents: mergeZoneContents(
                        added.map((content, index) => toZoneContentDto(content, index + 1)),
                        uploaded.map((content, index) =>
                            toUploadedZoneContentDto(content, index + 1),
                        ),
                    ),
                })),
            );
        });

        return forkJoin(perPlaylist).pipe(
            map((results) => {
                const byPlaylist = new Map(
                    results.map((result) => [result.playlistId, result.contents]),
                );
                return Object.fromEntries(
                    zones
                        .filter((zone) => byPlaylist.has(zone.playlistId))
                        .map((zone) => [zone.zoneName, byPlaylist.get(zone.playlistId) ?? []]),
                );
            }),
        );
    }

    /**
     * Uploads one deferred blob to Filestack, then registers it in the media library.
     *
     * @remarks
     * Skipped entirely for an upload that already carries its media-library row — the
     * blob was pushed by an earlier attempt whose `POST /api/hosts` failed, and pushing
     * it again would only mint a duplicate content. Fresh rows are reported through
     * {@link CreateHostSubmission.onUploaded} so the next attempt sees them too.
     *
     * A cancelled run returns an observable that completes without a value, which collapses
     * the enclosing `forkJoin` the same way — the submission settles quietly instead of
     * surfacing the abort as a failed create.
     *
     * @param upload - The pending upload held in the submission snapshot.
     * @param submission - The submission, source of the dealer and owner ids.
     * @param playlistId - The playlist the upload belongs to, for the state write-back.
     * @param names - Resolved non-conflicting names, keyed by pending-upload id.
     * @returns Observable of the persisted media-library content.
     */
    private uploadPendingContent(
        upload: PendingUpload,
        submission: CreateHostSubmission,
        playlistId: string,
        names: ReadonlyMap<string, ResolvedUploadName>,
    ): Observable<ApiContent> {
        if (upload.uploadedContent) return of(upload.uploadedContent);
        if (this._isCancelling()) return EMPTY;

        const file = upload.file;
        // The resolved name also becomes the Filestack object name, so the S3 key stays in
        // step with the library row. Absent only if name resolution was skipped entirely.
        const { title, fileName } = names.get(upload.id) ?? {
            title: upload.title,
            fileName: upload.fileName,
        };

        const cancelToken: FilestackCancelToken = {};
        this.cancelTokens.push(cancelToken);

        return from(
            this._filestackService
                .uploadFile(
                    file,
                    fileName,
                    (percent) => this.trackUploadProgress(upload.id, percent),
                    cancelToken,
                )
                // Cancelling aborts every token at once, so each sibling transfer rejects too.
                // Resolving to `null` keeps those aborts off the error path entirely.
                .catch((error: unknown) => {
                    if (this._isCancelling()) return null;
                    throw error;
                }),
        ).pipe(
            switchMap((result) => {
                if (!result) return EMPTY;
                // Same poster/conversion and record fields every other upload path uses
                return from(
                    this._filestackService.processUploadedFile(file, {
                        handle: result.handle,
                        key: result.key,
                        url: result.s3Url,
                    }),
                ).pipe(map((media) => ({ s3Url: result.s3Url, media })));
            }),
            switchMap(({ s3Url, media }) =>
                this._mediaLibraryService.uploadContent({
                    title,
                    ownerId: submission.ownerId,
                    fileName,
                    fileType: upload.fileType,
                    fileSize: file.size,
                    url: s3Url,
                    thumbnail: media.thumbnail,
                    duration: media.duration,
                    isProtected: false,
                    isConverted: media.isConverted,
                    isChannel: false,
                    uuid: media.conversionUuid,
                    metadata: media.metadata,
                    contentAssignments: { dealerId: submission.dealerId },
                }),
            ),
            map((response) => response.data),
            tap((content) => submission.onUploaded?.(playlistId, upload.id, content)),
        );
    }
}
