import { isMockedUrl, resolveMock } from './mock-backend.handler';
import { createMockFilestackClient } from './mock-filestack';

describe('mock-backend handler', () => {
    it('mocks /api paths and known third-party hosts only', () => {
        expect(isMockedUrl('/api/licenses')).toBe(true);
        expect(isMockedUrl('https://api.timezonedb.com/v2.1/get-time-zone')).toBe(true);
        expect(isMockedUrl('https://picsum.photos/id/1/200/200')).toBe(false);
    });

    it('does not let the CDN route shadow /api routes', () => {
        const res = resolveMock('GET', '/api/licenses/stats', undefined);

        expect(res.matched).toBe(true);
        expect(res.body).not.toEqual(expect.objectContaining({ status: 'started' }));
    });

    it('answers Filestack CDN conversion and status calls', () => {
        const started = resolveMock(
            'GET',
            'https://cdn.filestackcontent.com/key/video_convert=preset:h264/handle',
            undefined,
        );
        const status = resolveMock(
            'GET',
            'https://cdn.filestackcontent.com/key/video_status=uuid:abc/handle',
            undefined,
        );

        expect(started.body).toEqual(expect.objectContaining({ status: 'started' }));
        expect(status.body).toEqual(expect.objectContaining({ status: 'completed' }));
    });

    it('simulates an upload with progress and a handle', async () => {
        const progress: number[] = [];
        const client = createMockFilestackClient();

        const result = (await client.upload(new File(['abc'], 'clip.png', { type: 'image/png' }), {
            onProgress: (evt: Record<string, unknown>) =>
                progress.push(evt['totalPercent'] as number),
        })) as Record<string, string>;

        expect(progress.at(-1)).toBe(100);
        expect(result['filename']).toBe('clip.png');
        expect(result['handle']).toBeTruthy();
    });
});
