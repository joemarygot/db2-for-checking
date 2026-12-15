/** Angular Imports */
import { NgTemplateOutlet } from '@angular/common';
import {
    Component,
    computed,
    DestroyRef,
    inject,
    input,
    OnInit,
    output,
    signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, concatMap, forkJoin, from, map, Observable, of } from 'rxjs';

/** Third Party Imports */
import { Button, Checkbox, Modal } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiAdvertiser } from '@core/services/advertisers/advertisers.interface';
import { AdvertisersService } from '@core/services/advertisers/advertisers.service';
import { ApiContentScan } from '@core/services/media-ownership/media-ownership.interfaces';
import { MediaOwnershipService } from '@core/services/media-ownership/media-ownership.service';

/** Shared Imports */
import { ToastService } from '@shared/components/toast/toast.service';

/** Local Imports */
import { CONTENT_SCAN_PAGE_SIZE } from '../../constants/upload-assign.constants';
import {
    ContentScanAssignment,
    ContentScanFile,
    ContentScanOutcome,
    ContentScanStatus,
    UiContentScanRow,
} from '../../interfaces/content-scan.interface';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** A detail line of a scanned business. */
interface ScanDetail {
    /** Sprite icon id. */
    icon: string;
    /** Label. */
    label: string;
    /** Value, or empty when not found. */
    value: string;
}

/**
 * AI Content Scan: reads every file uploaded as Others, one at a time, and offers to create each
 * business that is not an advertiser yet. Existing advertisers and hosts are assigned directly.
 */
@Component({
    selector: 'app-content-scan-modal',
    standalone: true,
    imports: [ModalCloseComponent, Button, Checkbox, Modal, NgTemplateOutlet],
    templateUrl: './content-scan-modal.component.html',
    styleUrl: './content-scan-modal.component.scss',
})
export class ContentScanModalComponent implements OnInit {
    private mediaOwnershipService = inject(MediaOwnershipService);
    private advertisersService = inject(AdvertisersService);
    private toastService = inject(ToastService);
    private destroyRef = inject(DestroyRef);

    /** Files to scan, in upload order. */
    public files = input.required<ContentScanFile[]>();

    /** Dealer the files are uploaded for. */
    public dealerId = input.required<string>();

    /** Emits the owner of each file and the advertisers created, once the pop-up closes. */
    public finished = output<ContentScanOutcome>();

    /** One row per file. */
    public rows = signal<UiContentScanRow[]>([]);

    /** Grid page, from 1. */
    public page = signal<number>(1);

    /** Rows whose preview image failed to load, by file id. */
    public brokenThumbs = signal<Set<string>>(new Set());

    /** Whether the ticked advertisers are being created. */
    public isCreating = signal<boolean>(false);

    /** Path of the SVG sprite. */
    public readonly spritePath = 'assets/icons/icons-sprite.svg';

    /** Whether more than one file is scanned, which shows the card grid. */
    public isGrid = computed<boolean>(() => this.rows().length > 1);

    /** Files scanned so far. */
    public doneCount = computed<number>(
        () => this.rows().filter((row) => row.state === 'done').length,
    );

    /** Whether the scan is still running. */
    public isRunning = computed<boolean>(() => this.doneCount() < this.rows().length);

    /** Scan progress, 0 to 100. */
    public percent = computed<number>(() =>
        this.rows().length ? Math.round((this.doneCount() / this.rows().length) * 100) : 0,
    );

    /** Text of the running badge. */
    public runningText = computed<string>(
        () =>
            `Analyzing ${Math.min(this.doneCount() + 1, this.rows().length)} of ${this.rows().length}…`,
    );

    /** Rows whose business is not an advertiser yet. */
    public newRows = computed<UiContentScanRow[]>(() =>
        this.rows().filter((row) => row.status === 'new'),
    );

    /** Whether every new business is ticked. */
    public allTicked = computed<boolean>(
        () => this.newRows().length > 0 && this.newRows().every((row) => row.ticked),
    );

    /** Whether some, but not all, new businesses are ticked. */
    public someTicked = computed<boolean>(
        () => !this.allTicked() && this.newRows().some((row) => row.ticked),
    );

    /** Number of grid pages. */
    public pageCount = computed<number>(() =>
        Math.max(1, Math.ceil(this.rows().length / CONTENT_SCAN_PAGE_SIZE)),
    );

    /** Page numbers of the pager. */
    public pages = computed<number[]>(() =>
        Array.from({ length: this.pageCount() }, (_, index) => index + 1),
    );

    /** Rows on the current grid page. */
    public pagedRows = computed<UiContentScanRow[]>(() => {
        const start = (Math.min(this.page(), this.pageCount()) - 1) * CONTENT_SCAN_PAGE_SIZE;
        return this.rows().slice(start, start + CONTENT_SCAN_PAGE_SIZE);
    });

    /** Text beside the pager. */
    public pagerText = computed<string>(() => {
        const total = this.rows().length;
        const start = (Math.min(this.page(), this.pageCount()) - 1) * CONTENT_SCAN_PAGE_SIZE;
        return `Showing ${start + 1}–${Math.min(start + CONTENT_SCAN_PAGE_SIZE, total)} of ${total} contents`;
    });

    /** Label of the Upload button. */
    public uploadLabel = computed<string>(() => {
        if (this.isRunning()) return 'AI is analyzing…';
        return this.isCreating() ? 'Creating advertisers…' : 'Upload';
    });

    public ngOnInit(): void {
        this.rows.set(
            this.files().map((file, index) => ({
                key: file.key,
                fileName: file.fileName,
                thumbnailUrl: file.thumbnailUrl,
                isVideo: file.isVideo,
                state: index === 0 ? 'running' : 'waiting',
                result: null,
                status: 'none',
                ticked: false,
            })),
        );
        this.runScan();
    }

    /**
     * Marks a preview image as broken, so the placeholder shows instead.
     *
     * @param key - File id.
     */
    public onThumbError(key: string): void {
        this.brokenThumbs.update((keys) => new Set(keys).add(key));
    }

    /**
     * Lists the details of a scanned business.
     *
     * @param result - Scan result.
     * @returns Business name, phone, location and website.
     */
    public detailsOf(result: ApiContentScan): ScanDetail[] {
        return [
            { icon: 'id-card', label: 'Business Name', value: result.businessName },
            { icon: 'phone', label: 'Phone Number', value: result.phone },
            { icon: 'location-pin', label: 'Location', value: result.location },
            { icon: 'globe', label: 'Website', value: result.website },
        ];
    }

    /**
     * Lists the brand colours found in a scan.
     *
     * @param result - Scan result.
     * @returns The colours found, primary first.
     */
    public colorsOf(result: ApiContentScan): string[] {
        return [result.primaryColor, result.secondaryColor].filter(Boolean);
    }

    /**
     * Ticks or unticks a row. Ticking a new business ticks every file of that business.
     *
     * @param row - Row.
     * @param ticked - New state.
     */
    public toggle(row: UiContentScanRow, ticked: boolean): void {
        const name = comparable(row.result?.businessName);
        this.rows.update((rows) =>
            rows.map((item) => {
                const sameBusiness =
                    row.status === 'new' &&
                    item.status === 'new' &&
                    comparable(item.result?.businessName) === name;
                return item.key === row.key || sameBusiness ? { ...item, ticked } : item;
            }),
        );
    }

    /**
     * Ticks or unticks every new business, on every page.
     *
     * @param ticked - New state.
     */
    public toggleAll(ticked: boolean): void {
        this.rows.update((rows) =>
            rows.map((row) => (row.status === 'new' ? { ...row, ticked } : row)),
        );
    }

    /** Creates the ticked advertisers, then hands back every file's owner. */
    public upload(): void {
        this.finish(true);
    }

    /** Closes without creating advertisers; matches that are ticked are still assigned. */
    public close(): void {
        if (this.isRunning() || this.isCreating()) return;
        this.finish(false);
    }

    /** Scans the files one at a time, so the progress is real. */
    private runScan(): void {
        from(this.files())
            .pipe(
                concatMap((file, index) =>
                    this.mediaOwnershipService
                        .scanContent({
                            dealerId: this.dealerId(),
                            fileName: file.fileName,
                            url: file.url,
                        })
                        .pipe(
                            catchError(() => of(null)),
                            map((result) => ({ index, result })),
                        ),
                ),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(({ index, result }) => {
                this.rows.update((rows) =>
                    rows.map((row, at) => {
                        if (at === index) return toDoneRow(row, result);
                        return at === index + 1 ? { ...row, state: 'running' } : row;
                    }),
                );
                if (!this.isRunning() && this.newRows().length === 0) this.finish(false);
            });
    }

    /**
     * Creates the ticked new businesses when asked, then emits every file's owner.
     *
     * @param create - Whether to create the ticked new businesses.
     */
    private finish(create: boolean): void {
        if (this.isCreating()) return;
        const toCreate = create ? uniqueBusinesses(this.newRows().filter((row) => row.ticked)) : [];
        if (!toCreate.length) {
            this.finished.emit({ assignments: this.assignmentsOf(new Map()), createdNames: [] });
            return;
        }

        this.isCreating.set(true);
        forkJoin(toCreate.map((result) => this.createAdvertiser(result)))
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((created) => {
                const byName = new Map<string, ApiAdvertiser>();
                created.forEach((advertiser) => {
                    if (advertiser) byName.set(comparable(advertiser.businessName), advertiser);
                });
                if (byName.size < toCreate.length) {
                    this.toastService.error(
                        'Some advertisers could not be created. Their content was uploaded as Others.',
                    );
                }
                this.isCreating.set(false);
                this.finished.emit({
                    assignments: this.assignmentsOf(byName),
                    createdNames: [...byName.values()].map((advertiser) => advertiser.businessName),
                });
            });
    }

    /**
     * Creates an advertiser from a scanned business.
     *
     * @param result - Scan result.
     * @returns The advertiser, or null when it could not be created.
     */
    private createAdvertiser(result: ApiContentScan): Observable<ApiAdvertiser | null> {
        return this.advertisersService
            .create({
                ownerId: this.dealerId(),
                businessName: result.businessName,
                category: result.category,
                address: result.location || undefined,
                phone: result.phone || undefined,
                website: result.website || undefined,
                logoUrl: result.logoUrl || undefined,
                brandColors: [result.primaryColor, result.secondaryColor].filter(Boolean),
            })
            .pipe(catchError(() => of(null)));
    }

    /**
     * Works out the owner of every file.
     *
     * @param created - Advertisers just created, by comparable business name.
     * @returns The owner of each file, by uploader file id.
     */
    private assignmentsOf(
        created: Map<string, ApiAdvertiser>,
    ): Record<string, ContentScanAssignment> {
        const assignments: Record<string, ContentScanAssignment> = {};
        this.rows().forEach((row) => {
            const result = row.result;
            let assignment: ContentScanAssignment = { advertiserId: null, hostLocationId: null };
            if (row.ticked && result && row.status === 'advertiser') {
                assignment = { advertiserId: result.matchedAdvertiserId, hostLocationId: null };
            } else if (row.ticked && result && row.status === 'host') {
                assignment = { advertiserId: null, hostLocationId: result.matchedHostLocationId };
            } else if (row.ticked && result && row.status === 'new') {
                const advertiser = created.get(comparable(result.businessName));
                assignment = {
                    advertiserId: advertiser?.advertiserId ?? null,
                    hostLocationId: null,
                };
            }
            assignments[row.key] = assignment;
        });
        return assignments;
    }
}

/**
 * Reduces a name to letters and digits for matching.
 *
 * @param value - Name.
 * @returns The comparable form.
 */
function comparable(value: string | null | undefined): string {
    return String(value ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
}

/**
 * Marks a row done with its result. Matches start ticked, so they are assigned unless unticked.
 *
 * @param row - Row.
 * @param result - Scan result, or null when the scan failed.
 * @returns The finished row.
 */
function toDoneRow(row: UiContentScanRow, result: ApiContentScan | null): UiContentScanRow {
    let status: ContentScanStatus = 'none';
    if (result?.kind === 'advertiser') status = result.matchedAdvertiserId ? 'advertiser' : 'new';
    if (result?.kind === 'host') status = result.matchedHostLocationId ? 'host' : 'unmatchedHost';
    return {
        ...row,
        state: 'done',
        result,
        status,
        ticked: status === 'advertiser' || status === 'host',
    };
}

/**
 * Keeps one result per business, so a business found in several files is created once.
 *
 * @param rows - Ticked new rows.
 * @returns One scan result per business.
 */
function uniqueBusinesses(rows: UiContentScanRow[]): ApiContentScan[] {
    const seen = new Map<string, ApiContentScan>();
    rows.forEach((row) => {
        const name = comparable(row.result?.businessName);
        if (row.result && name && !seen.has(name)) seen.set(name, row.result);
    });
    return [...seen.values()];
}
