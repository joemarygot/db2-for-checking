import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { FilestackUploadService } from './filestack.service';

describe('FilestackUploadService', () => {
    let service: FilestackUploadService;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting()],
        });
        service = TestBed.inject(FilestackUploadService);
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    describe('resizeThumbnailUrl', () => {
        const handle = 'AbCdEfGhIjKlMnOpQrSt';
        const resized = `https://cdn.filestackcontent.com/resize=width:400,fit:max/${handle}`;

        it('resizes a Filestack CDN url', () => {
            expect(service.resizeThumbnailUrl(`https://cdn.filestackcontent.com/${handle}`)).toBe(
                resized,
            );
        });

        it('sends an S3 object through the BFF thumbnail route', () => {
            const url = `https://bucket.s3.us-east-1.amazonaws.com/media/${handle}_photo.jpg`;
            expect(service.resizeThumbnailUrl(url)).toBe(
                `/api/media/thumbnail?src=${encodeURIComponent(url)}&w=400`,
            );
        });

        it('returns a gif unchanged', () => {
            const url = `https://cdn.filestackcontent.com/${handle}.gif`;
            expect(service.resizeThumbnailUrl(url)).toBe(url);
        });

        it('returns a url with no handle unchanged', () => {
            expect(service.resizeThumbnailUrl('https://example.com/photo.jpg')).toBe(
                'https://example.com/photo.jpg',
            );
        });

        it('returns an empty url unchanged', () => {
            expect(service.resizeThumbnailUrl('')).toBe('');
        });
    });
});
