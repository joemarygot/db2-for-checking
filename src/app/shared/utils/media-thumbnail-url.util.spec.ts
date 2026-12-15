/** Local Imports */
import { toMediaThumbnailUrl } from './media-thumbnail-url.util';

describe('toMediaThumbnailUrl', () => {
    it('[E7] returns the url unchanged when it is empty', () => {
        expect(toMediaThumbnailUrl('')).toBe('');
    });

    it('[E8] returns a non-S3 url unchanged', () => {
        const url = 'https://example.com/photo.jpg';

        expect(toMediaThumbnailUrl(url)).toBe(url);
    });

    it('[E9] returns an S3 gif/svg url unchanged', () => {
        const gif = 'https://bucket.s3.amazonaws.com/path/photo.gif';
        const svg = 'https://bucket.s3.amazonaws.com/path/photo.svg';

        expect(toMediaThumbnailUrl(gif)).toBe(gif);
        expect(toMediaThumbnailUrl(svg)).toBe(svg);
    });

    it('[E10] points a matching S3 object url at the BFF thumbnail route', () => {
        const url = 'https://bucket.s3.amazonaws.com/path/photo.jpg';

        expect(toMediaThumbnailUrl(url)).toBe(
            `/api/media/thumbnail?src=${encodeURIComponent(url)}&w=400`,
        );
    });

    it('[E11] uses a custom width when one is passed', () => {
        const url = 'https://bucket.s3.amazonaws.com/path/photo.jpg';

        expect(toMediaThumbnailUrl(url, 800)).toBe(
            `/api/media/thumbnail?src=${encodeURIComponent(url)}&w=800`,
        );
    });
});
