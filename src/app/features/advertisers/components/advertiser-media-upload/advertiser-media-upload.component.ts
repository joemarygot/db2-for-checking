/** Angular Imports */
import { Component, computed, inject, input, output, signal } from '@angular/core';

/** Third Party Imports */
import { Button, Modal, UploadFile } from '@ntv360/component-pantry';
import { catchError, EMPTY } from 'rxjs';

/** Core Imports */
import { AuthService, MediaLibraryService, ProcessedUpload } from '@core';
import { MediaLibraryUploadDto } from '@core/dto';
import { AdvertiserScrapeService } from '@core/services/advertiser-scrape/advertiser-scrape.service';
import { ApiSingleResponse } from '@core/services/interfaces';
import { ApiContent } from '@core/services/media-library/media-library.interface';

/** Shared Imports */
import { UploaderComponent } from '@shared/components/uploader/uploader.component';

/** Local Imports */
import { DealerSelectionBaseComponent } from '../../../media-library/ui/dealer-selection-base/dealer-selection-base.component';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Advertiser the uploaded ads belong to. */
export interface AdvertiserUploadTarget {
    /** Advertiser id. */
    id: string;
    /** Advertiser name. */
    name: string;
}

/** Upload Media from a single advertiser: optionally pick a host, upload, then read the ads. */
@Component({
    selector: 'app-advertiser-media-upload',
    standalone: true,
    imports: [ModalCloseComponent, Button, DealerSelectionBaseComponent, Modal, UploaderComponent],
    templateUrl: './advertiser-media-upload.component.html',
    styleUrl: './advertiser-media-upload.component.scss',
})
export class AdvertiserMediaUploadComponent {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Advertiser the ads are uploaded for. */
    public advertiser = input.required<AdvertiserUploadTarget>();
    /** Emitted after an ad is saved, so the page can list it. */
    public uploaded = output<void>();

    private authService = inject(AuthService);
    private mediaLibraryService = inject(MediaLibraryService);
    private scrape = inject(AdvertiserScrapeService);

    /** Whether the host pop-up is open. */
    protected showAssign = signal<boolean>(false);
    /** Whether the uploader is open. */
    protected showUploader = signal<boolean>(false);
    /** Host the ads are assigned to; empty when skipped. */
    protected selectedHost = signal<{ label: string; value: string }[]>([]);
    /** The signed-in dealer, which the host lookup is scoped to. */
    protected selectedDealer = signal<{ label: string; value: string }[]>(
        (() => {
            const traits = this.authService.getUserTraits()?.data;
            return traits?.userId ? [{ label: traits.firstName ?? '', value: traits.userId }] : [];
        })(),
    );
    /** Dealer whose library is checked for duplicate names. */
    protected dealerId = computed<string | null>(
        () => this.authService.getUserTraits()?.data?.userId ?? null,
    );
    /** Status text for the uploader footer. */
    protected scrapeStatus = computed<string>(() =>
        this.scrape.scanningIds().size
            ? `Scraping advertiser details for ${this.advertiser().name}…`
            : `Advertiser details for ${this.advertiser().name} will be read from these ads`,
    );
    /** Whether the footer status shows its spinner. */
    protected isScraping = computed<boolean>(() => this.scrape.scanningIds().size > 0);

    /** Opens the host pop-up. */
    public open(): void {
        this.selectedHost.set([]);
        this.showAssign.set(true);
    }

    /** Closes the host pop-up without uploading. */
    protected cancel(): void {
        this.showAssign.set(false);
    }

    /** Opens the uploader with the picked host. */
    protected proceed(): void {
        this.showAssign.set(false);
        this.showUploader.set(true);
    }

    /** Opens the uploader with no host. */
    protected skip(): void {
        this.selectedHost.set([]);
        this.proceed();
    }

    /**
     * Saves an uploaded file for the advertiser and starts reading its details.
     *
     * @param params - The uploaded file, its processed media fields and the uploader callback.
     */
    protected onUploadFile({
        file,
        media,
        cb,
    }: {
        file: UploadFile & { url: string; s3Url?: string };
        media: ProcessedUpload;
        cb: (fileId: string, url: string) => void;
    }): void {
        const url = file.s3Url ?? file.url;
        const advertiser = this.advertiser();
        const body: MediaLibraryUploadDto = {
            title: file.currentName,
            ownerId: this.dealerId() ?? '',
            fileName: file.currentName.toLowerCase().endsWith(file.extension.toLowerCase())
                ? file.currentName
                : `${file.currentName}.${file.extension}`,
            fileSize: file.size,
            fileType: file.mimeType,
            url,
            duration: media.duration,
            thumbnail: media.thumbnail,
            isConverted: media.isConverted,
            isProtected: false,
            uuid: media.conversionUuid,
            metadata: media.metadata,
            isChannel: false,
            contentAssignments: {
                hostLocationId: this.selectedHost()[0]?.value ?? null,
                dealerId: this.dealerId() ?? undefined,
                advertiserId: advertiser.id,
            },
        };

        this.mediaLibraryService
            .uploadContent(body)
            .pipe(catchError(() => EMPTY))
            .subscribe((res: ApiSingleResponse<ApiContent>) => {
                const contentId = res?.data?.contentId;
                if (contentId) this.scrape.start([contentId], advertiser);
                cb(file.id, url);
                this.uploaded.emit();
            });
    }
}
