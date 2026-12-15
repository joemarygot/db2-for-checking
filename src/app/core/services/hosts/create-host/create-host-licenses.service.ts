/** Angular Imports */
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/** Core Imports */
import { ApiLicense } from '../../licenses/licenses.interfaces';
import { LicensesService } from '../../licenses/licenses.service';

/** Shared Imports */
import { Logger } from '@shared/utils';

/** Local Imports */
import { CreateHostStateService } from './create-host-state.service';
import { LicenseEntry } from './create-host.interfaces';

/** Page size for the dealer-license picker's paged fetch. */
const DEALER_LICENSE_PAGE_SIZE = 30;

/**
 * `state` value marking a license that isn't installed at a host yet.
 *
 * @remarks
 * The picker filters on this — a license already serving another host can't be handed
 * to the one being created.
 */
const UNASSIGNED_LICENSE_STATE = 'unassigned';

/**
 * Pages the selected dealer's unassigned licenses into the Step 1 license picker.
 *
 * @description
 * Fetches 30 licenses at a time (`state=unassigned`, scoped to the dealer) and writes them
 * into the shared draft: page 1 replaces the dealer's slots, later pages append. The
 * picker's infinite scroll calls {@link loadMore} and reads {@link hasNextPage} to render
 * its trailing loader row.
 *
 * @remarks
 * Provided by `CreateHostComponent` alongside {@link CreateHostStateService} (which it
 * writes into), so each wizard visit starts with a clean pager.
 *
 * @example
 * this.licensePager.loadFirstPage(dealerId);
 */
@Injectable()
export class CreateHostLicensesService {
    private readonly _licensesService = inject(LicensesService);
    private readonly _state = inject(CreateHostStateService);
    private readonly _destroyRef = inject(DestroyRef);

    /** Dealer whose licenses are currently paged; empty when unset. */
    private _dealerId = '';

    /** Last loaded page (1-based); `0` before the first page lands. */
    private _page = 0;

    /** Guards against overlapping page fetches. */
    private _isFetching = false;

    /** Backing store for the more-pages flag. */
    private readonly _hasNextPage = signal<boolean>(false);

    /** Whether the API reports more license pages after the loaded ones. */
    public readonly hasNextPage = this._hasNextPage.asReadonly();

    /** Backing store for the first-page loading flag. */
    private readonly _isLoading = signal<boolean>(false);

    /** Whether the first page is in flight. */
    public readonly isLoading = this._isLoading.asReadonly();

    /** Backing store for the next-page loading flag. */
    private readonly _isLoadingMore = signal<boolean>(false);

    /** Whether a next-page fetch is in flight. */
    public readonly isLoadingMore = this._isLoadingMore.asReadonly();

    /**
     * Loads the dealer's first license page, replacing any previously loaded slots.
     *
     * @param dealerId - The selected dealer id; an empty id resets the pager instead.
     * @returns {void}
     */
    public loadFirstPage(dealerId: string): void {
        if (!dealerId) {
            this.reset();
            return;
        }

        this._dealerId = dealerId;
        this._page = 0;
        this._hasNextPage.set(false);
        this._isLoadingMore.set(false);
        this._isLoading.set(true);
        this.fetchPage(1, dealerId);
    }

    /**
     * Appends the next license page. No-op while a fetch is in flight, once the last page
     * has landed, or before a dealer is selected.
     *
     * @returns {void}
     */
    public loadMore(): void {
        if (this._isFetching || !this._hasNextPage() || !this._dealerId) return;

        this._isLoadingMore.set(true);
        this.fetchPage(this._page + 1, this._dealerId);
    }

    /**
     * Drops the paged licenses and every paging flag (e.g. when the dealer is cleared).
     *
     * @returns {void}
     */
    public reset(): void {
        this._dealerId = '';
        this._page = 0;
        this._isFetching = false;
        this._hasNextPage.set(false);
        this._isLoading.set(false);
        this._isLoadingMore.set(false);
        this._state.setDealerLicenses([]);
    }

    /**
     * Fetches one page of the dealer's unassigned licenses into the draft.
     *
     * @remarks
     * The dealer id is captured per request so a page that resolves after a dealer switch
     * is discarded instead of polluting the new dealer's list.
     *
     * @param page - 1-based page to fetch.
     * @param dealerId - The dealer the request was issued for.
     * @returns {void}
     */
    private fetchPage(page: number, dealerId: string): void {
        this._isFetching = true;

        this._licensesService
            .getAll({
                // Plain equality, not an `_eq` operator object — this serializes to
                // `filters={"state":"unassigned","ownerId":"<dealerId>"}`.
                filters: { state: UNASSIGNED_LICENSE_STATE, ownerId: dealerId },
                page,
                limit: DEALER_LICENSE_PAGE_SIZE,
            })
            .pipe(takeUntilDestroyed(this._destroyRef))
            .subscribe({
                next: (response) => {
                    this.finishFetch();
                    if (dealerId !== this._dealerId) return;

                    const licenses = (response.data ?? []).map((license) =>
                        this.toLicenseEntry(license),
                    );
                    if (page === 1) {
                        this._state.setDealerLicenses(licenses);
                    } else {
                        this._state.appendDealerLicenses(licenses);
                    }

                    this._page = page;
                    this._hasNextPage.set(response.meta?.pagination?.hasNextPage ?? false);
                },
                error: (error: unknown) => {
                    this.finishFetch();
                    Logger.error(
                        'CreateHostLicensesService',
                        'Failed to load dealer licenses:',
                        error,
                    );
                    if (dealerId !== this._dealerId) return;

                    // A failed first page leaves no list at all; a failed later page keeps
                    // what already loaded and just stops paging.
                    if (page === 1) this._state.setDealerLicenses([]);
                    this._hasNextPage.set(false);
                },
            });
    }

    /**
     * Clears the in-flight flags after a page resolves.
     *
     * @returns {void}
     */
    private finishFetch(): void {
        this._isFetching = false;
        this._isLoading.set(false);
        this._isLoadingMore.set(false);
    }

    /**
     * Maps a license record to a wizard license slot.
     *
     * @param license - The API license row.
     * @returns The mapped license entry.
     */
    private toLicenseEntry(license: ApiLicense): LicenseEntry {
        return {
            name: license.alias?.trim() || license.licenseKey || '',
            licenseId: license.licenseId ?? '',
        };
    }
}
