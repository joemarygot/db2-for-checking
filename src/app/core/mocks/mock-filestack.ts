/** Local Imports */
import { makeId } from './mock-backend.util';

/** Upload client surface the Filestack service calls. */
export interface MockFilestackClient {
    /** Simulates an upload with progress events and resolves a Filestack-shaped result. */
    upload: (
        file: File | Blob | string,
        options?: Record<string, unknown>,
        storeOptions?: Record<string, unknown>,
        token?: { cancel?: () => void },
    ) => Promise<unknown>;
}

/** Number of simulated progress steps per upload. */
const PROGRESS_STEPS = 5;

/** Delay between simulated progress steps in milliseconds. */
const PROGRESS_STEP_MS = 120;

/** Object URL of each mock upload, keyed by its storage key, so a stored S3 address can be shown. */
const MOCK_UPLOAD_URLS = new Map<string, string>();

/**
 * Swaps the made-up S3 address of a mock upload for the in-browser address of the uploaded file.
 *
 * @param url - A stored file address.
 * @returns The browser address of the upload when the key is known; otherwise the address unchanged.
 */
export function resolveMockUploadUrl(url: string): string {
    const key = url.split('.amazonaws.com/')[1];
    return (key && MOCK_UPLOAD_URLS.get(decodeURIComponent(key))) ?? url;
}

/**
 * Creates an in-memory stand-in for the Filestack SDK client.
 *
 * @returns A client whose uploads finish locally and return an object URL for the file.
 */
export function createMockFilestackClient(): MockFilestackClient {
    return {
        upload: (file, options, storeOptions, token) =>
            new Promise<unknown>((resolve, reject) => {
                let cancelled = false;
                const timers: ReturnType<typeof setTimeout>[] = [];
                if (token) {
                    token.cancel = (): void => {
                        cancelled = true;
                        timers.forEach(clearTimeout);
                        reject(new Error('Upload cancelled'));
                    };
                }

                const onProgress = options?.['onProgress'] as
                    ((evt: Record<string, unknown>) => void) | undefined;
                const blob: Blob = typeof file === 'string' ? new Blob([file]) : file;
                const name: string =
                    (storeOptions?.['filename'] as string | undefined) ??
                    (file instanceof File ? file.name : 'upload');

                for (let step = 1; step <= PROGRESS_STEPS; step++) {
                    timers.push(
                        setTimeout(() => {
                            if (cancelled) return;
                            onProgress?.({
                                bytesUploaded: (blob.size * step) / PROGRESS_STEPS,
                                totalBytes: blob.size,
                                totalPercent: (step / PROGRESS_STEPS) * 100,
                            });
                            if (step === PROGRESS_STEPS) {
                                const handle: string = makeId().replace(/-/g, '').slice(0, 20);
                                const url: string = URL.createObjectURL(blob);
                                const key: string = `${handle}_${name}`;
                                MOCK_UPLOAD_URLS.set(key, url);
                                resolve({
                                    url,
                                    handle,
                                    key,
                                    filename: name,
                                    name,
                                    size: blob.size,
                                    mimetype: blob.type,
                                    type: blob.type,
                                });
                            }
                        }, step * PROGRESS_STEP_MS),
                    );
                }
            }),
    };
}
