/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, of } from 'rxjs';

/** Core Imports */
import { UpdateAdvertiserDto } from '@core/services/advertisers/advertisers.interface';
import { AdvertisersService } from '@core/services/advertisers/advertisers.service';
import { ApiSingleResponse } from '../interfaces';

/** Shared Imports */
import { ToastService } from '@shared/components/toast/toast.service';

/** Local Imports */
import {
    ApiAdvertiserScrape,
    ApiWebsiteScrape,
    ScrapeAdvertiserDto,
    ScrapeWebsiteDto,
} from './advertiser-scrape.interfaces';

/** Reads uploaded ads for an advertiser's details and keeps running while the user moves around. */
@Injectable({ providedIn: 'root' })
export class AdvertiserScrapeService {
    private readonly _http = inject(HttpClient);
    private readonly _advertisersService = inject(AdvertisersService);
    private readonly _toastService = inject(ToastService);
    private readonly _baseUrl = '/api/content-ownership/scrape';

    /** Files being scraped now. */
    public readonly scanningIds = signal<ReadonlySet<string>>(new Set());

    /** Result whose changes the user is reviewing, or null. */
    public readonly reviewing = signal<ApiAdvertiserScrape | null>(null);

    /** Whether the reviewed changes are being saved. */
    public readonly isApplying = signal<boolean>(false);

    /** Id of the "still scraping" toast. */
    private _loadingToastId: string | null = null;

    /** Results collected while files are still being scraped. */
    private _results: ApiAdvertiserScrape[] = [];

    /**
     * Starts scraping uploaded files for an advertiser.
     *
     * @param contentIds - Files to read.
     * @param advertiser - Advertiser the files belong to.
     */
    public start(contentIds: string[], advertiser: { id: string; name: string }): void {
        if (!contentIds.length) return;
        this.scanningIds.update((ids) => new Set([...ids, ...contentIds]));
        this._loadingToastId ??= this._toastService.show({
            severity: 'info',
            title: 'Scraping advertiser details…',
            message: 'Reading the uploaded ads. This may take a moment.',
            durationMs: 0,
            loading: true,
        });

        this.scrape({ advertiserId: advertiser.id, contentIds }, advertiser.name).subscribe(
            (result) => {
                if (result) this._results.push(result);
                this.scanningIds.update((ids) => {
                    const next = new Set(ids);
                    contentIds.forEach((id) => next.delete(id));
                    return next;
                });
                if (this.scanningIds().size === 0) this.finish();
            },
        );
    }

    /**
     * Reads the details of a new advertiser from its website.
     *
     * @param website - Website address the user entered.
     * @returns The details found, or null when the read fails.
     */
    public scrapeWebsite(website: string): Observable<ApiWebsiteScrape | null> {
        const body: ScrapeWebsiteDto = { website };
        return this._http
            .post<ApiSingleResponse<ApiWebsiteScrape>>(`${this._baseUrl}-website`, body)
            .pipe(
                map((res) => res.data),
                catchError(() => of(null)),
            );
    }

    /**
     * Saves the reviewed changes to the advertiser.
     *
     * @param result - The reviewed scrape result.
     */
    public apply(result: ApiAdvertiserScrape): void {
        const body = Object.fromEntries(
            result.changes.map((change) => [change.field, change.after]),
        ) as UpdateAdvertiserDto;
        this.isApplying.set(true);

        this._advertisersService.update(result.advertiserId, body).subscribe({
            next: () => {
                this.isApplying.set(false);
                this.reviewing.set(null);
                this._toastService.success(
                    'The profile now matches the reviewed ads.',
                    `${result.advertiserName} details updated`,
                );
            },
            error: () => {
                this.isApplying.set(false);
                this._toastService.error(
                    'Please try again in a moment.',
                    'The changes could not be saved',
                );
            },
        });
    }

    /** Closes the review without saving. */
    public dismiss(): void {
        this.reviewing.set(null);
    }

    /**
     * Requests the scrape of some files.
     *
     * @param body - Advertiser and files.
     * @param name - Advertiser name for the fallback result.
     * @returns The result, or null when the request failed.
     */
    private scrape(
        body: ScrapeAdvertiserDto,
        name: string,
    ): Observable<ApiAdvertiserScrape | null> {
        return this._http.post<ApiSingleResponse<ApiAdvertiserScrape>>(this._baseUrl, body).pipe(
            map((res) => ({ ...res.data, advertiserName: res.data.advertiserName || name })),
            catchError(() => of(null)),
        );
    }

    /** Reports every collected result once nothing is being scraped. */
    private finish(): void {
        if (this._loadingToastId) this._toastService.dismiss(this._loadingToastId);
        this._loadingToastId = null;

        const grouped = new Map<string, ApiAdvertiserScrape>();
        for (const result of this._results) {
            const known = grouped.get(result.advertiserId);
            if (!known) {
                grouped.set(result.advertiserId, { ...result, changes: [...result.changes] });
                continue;
            }
            result.changes.forEach((change) => {
                if (!known.changes.some((item) => item.field === change.field)) {
                    known.changes.push(change);
                }
            });
        }
        const wasEmpty = this._results.length === 0;
        this._results = [];

        if (wasEmpty) {
            this._toastService.error(
                'Try uploading the ads again, or fill in the details manually.',
                'Advertiser details could not be scraped',
            );
            return;
        }
        grouped.forEach((result) => {
            if (!result.changes.length) {
                this._toastService.info(
                    'Their profile already matches these ads.',
                    `No changes detected for ${result.advertiserName}`,
                );
                return;
            }
            this._toastService.show({
                severity: 'info',
                title: `Changes detected for ${result.advertiserName}`,
                message: 'Review the new details before they are applied.',
                durationMs: 0,
                action: { label: 'View changes', handler: () => this.reviewing.set(result) },
            });
        });
    }
}
