/** Angular Imports */
import { computed, DestroyRef, inject, Injectable, signal, untracked } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, map, Observable, tap } from 'rxjs';

/** Core Imports */
import { ApiAdvertiser } from '@core/services/advertisers/advertisers.interface';
import { AdvertisersService } from '@core/services/advertisers/advertisers.service';
import { ApiHostLocation } from '@core/services/hosts/hosts.interfaces';
import { HostsService } from '@core/services/hosts/hosts.service';
import {
    ApiContentOwnership,
    UpdateContentOwnershipDto,
} from '@core/services/media-ownership/media-ownership.interfaces';
import { MediaOwnershipService } from '@core/services/media-ownership/media-ownership.service';
import { ApiPlaylist } from '@core/services/playlists/playlists.interface';
import { PlaylistsService } from '@core/services/playlists/playlists.service';

/** Local Imports */
import {
    DealerOwnerFilter,
    DealerUploadJob,
    DealerUploadMode,
} from '../interfaces/dealer-media.interfaces';

/** Advertisers and hosts offered as owners. */
const OWNER_OPTION_LIMIT: number = 500;

/** Playlists offered in the upload. */
const PLAYLIST_LIMIT: number = 8;

/** Choices the upload and rename forms pick from. */
export interface DealerOwnerChoices {
    /** The dealer's advertisers. */
    advertisers: ApiAdvertiser[];
    /** The dealer's hosts. */
    hosts: ApiHostLocation[];
    /** Playlists files can be added to. */
    playlists: ApiPlaylist[];
}

/** State of the dealer's Media Library: who files are for, filters and background uploads. */
@Injectable()
export class DealerMediaStore {
    /** Ownership calls. */
    private ownershipService = inject(MediaOwnershipService);

    /** Advertiser list. */
    private advertisersService = inject(AdvertisersService);

    /** Host list. */
    private hostsService = inject(HostsService);

    /** Playlist list. */
    private playlistsService = inject(PlaylistsService);

    /** Ends requests with the page. */
    private destroyRef = inject(DestroyRef);

    /** Owner records by content id. */
    public ownership = signal<Record<string, ApiContentOwnership>>({});

    /** Background uploads by content id. */
    public jobs = signal<Record<string, DealerUploadJob>>({});

    /** Ids uploaded in this visit. */
    public newIds = signal<string[]>([]);

    /** Picked owner chip. */
    public ownerFilter = signal<DealerOwnerFilter>('all');

    /** Whether the unassigned-content banner was dismissed. */
    public isNudgeDismissed = signal<boolean>(false);

    /** Upload design in use. */
    public uploadMode = signal<DealerUploadMode>('step-by-step');

    /** Content id whose review was asked for. */
    public reviewId = signal<string | null>(null);

    /** Whether the owner choices are needed yet. */
    private areChoicesNeeded = signal<boolean>(false);

    /** Owner choices, loaded the first time they are needed. */
    private choicesResource = rxResource<DealerOwnerChoices, true | undefined>({
        params: () => (this.areChoicesNeeded() ? true : undefined),
        stream: () =>
            forkJoin({
                advertisers: this.advertisersService
                    .getAll({ page: 1, limit: OWNER_OPTION_LIMIT })
                    .pipe(map((response) => response.data)),
                hosts: this.hostsService
                    .getAll({ page: 1, limit: OWNER_OPTION_LIMIT })
                    .pipe(map((response) => response.data)),
                playlists: this.playlistsService
                    .getPlaylists({ page: 1, limit: PLAYLIST_LIMIT })
                    .pipe(map((response) => response.data)),
            }),
    });

    /** Owner choices; empty until loaded. */
    public choices = computed<DealerOwnerChoices>(() =>
        this.choicesResource.hasValue()
            ? this.choicesResource.value()
            : { advertisers: [], hosts: [], playlists: [] },
    );

    /** Unassigned files that play on a screen. */
    public unassignedPlaying = computed<number>(
        () =>
            Object.values(this.ownership()).filter(
                (item) => item.isPlaying && !item.advertiserName && !item.hostLocationId,
            ).length,
    );

    /** First background upload waiting for a decision. */
    public pendingReviewIds = computed<string[]>(() =>
        Object.entries(this.jobs())
            .filter(([, job]) => job.stage === 'review')
            .map(([id]) => id),
    );

    /** Starts loading advertisers, hosts and playlists. */
    public loadChoices(): void {
        this.areChoicesNeeded.set(true);
    }

    /**
     * Loads the owners of files not seen yet.
     *
     * @param contentIds - Ids on screen.
     */
    public track(contentIds: string[]): void {
        const known = untracked(this.ownership);
        const missing = contentIds.filter((id) => !known[id]);
        if (!missing.length) return;
        this.ownershipService
            .getOwnership(missing)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (records) =>
                    this.ownership.update((current) => ({
                        ...current,
                        ...Object.fromEntries(records.map((item) => [item.contentId, item])),
                    })),
                error: () => undefined,
            });
    }

    /**
     * Saves who a file is for.
     *
     * @param contentId - Content id.
     * @param body - New owner.
     * @returns The saved record.
     */
    public save(
        contentId: string,
        body: UpdateContentOwnershipDto,
    ): Observable<ApiContentOwnership> {
        return this.ownershipService
            .setOwnership(contentId, body)
            .pipe(
                tap((record) =>
                    this.ownership.update((current) => ({ ...current, [contentId]: record })),
                ),
            );
    }

    /**
     * Tests a file against the picked owner chip. New uploads always show.
     *
     * @param contentId - Content id.
     * @returns Whether to show the file.
     */
    public matches(contentId: string): boolean {
        const filter = this.ownerFilter();
        if (filter === 'all') return true;
        const record = this.ownership()[contentId];
        if (filter === 'advertiser') return !!record?.advertiserName;
        if (filter === 'host') return !record?.advertiserName && !!record?.hostLocationId;
        return !record?.advertiserName && !record?.hostLocationId;
    }

    /**
     * Stores or clears a background upload.
     *
     * @param contentId - Content id.
     * @param job - Progress, or null when it is finished.
     */
    public setJob(contentId: string, job: DealerUploadJob | null): void {
        this.jobs.update((current) => {
            const next = { ...current };
            if (job) next[contentId] = job;
            else delete next[contentId];
            return next;
        });
    }
}
