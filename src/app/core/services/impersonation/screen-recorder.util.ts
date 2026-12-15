/** Local Imports */
import { Logger } from '@shared/utils';

/** Preferred recording mime type. Falls back to `vp8` if the browser refuses vp9. */
const PREFERRED_MIME = 'video/webm;codecs=vp9';

/** Fallback recording mime if the preferred type is unsupported. */
const FALLBACK_MIME = 'video/webm;codecs=vp8';

/**
 * Thin wrapper around `MediaRecorder` for capturing the current browser tab.
 *
 * @description
 * - Uses `getDisplayMedia({preferCurrentTab: true})` to request capture of the
 *   active tab so the admin does not see a screen/window picker.
 * - Collects chunks via `ondataavailable`.
 * - On `stop()` resolves the captured `Blob`.
 * - Caller is responsible for forwarding the blob to the backend.
 */
export class ScreenRecorder {
    private recorder: MediaRecorder | null = null;
    private stream: MediaStream | null = null;
    private chunks: BlobPart[] = [];
    private mimeType: string = PREFERRED_MIME;
    private stopResolver: ((blob: Blob) => void) | null = null;
    private cancelTokenStream = false;

    /**
     * Picks a mime type supported by the current browser.
     *
     * @returns Preferred or fallback mime, or `''` if neither is supported.
     */
    private pickMimeType(): string {
        if (typeof MediaRecorder === 'undefined') {
            return '';
        }
        if (MediaRecorder.isTypeSupported(PREFERRED_MIME)) {
            return PREFERRED_MIME;
        }
        if (MediaRecorder.isTypeSupported(FALLBACK_MIME)) {
            return FALLBACK_MIME;
        }
        return '';
    }

    /**
     * Requests display capture and starts the underlying MediaRecorder.
     *
     * @throws If the user denies the screen-share prompt or the browser lacks support.
     * @returns Resolves once recording has actually started.
     */
    public async start(): Promise<void> {
        if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
            throw new Error('Screen capture is not supported in this browser.');
        }
        if (typeof MediaRecorder === 'undefined') {
            throw new Error('MediaRecorder is not available in this browser.');
        }

        const mime = this.pickMimeType();
        if (!mime) {
            throw new Error('No supported recording mime type (vp9/vp8).');
        }
        this.mimeType = mime;

        const constraints: MediaStreamConstraints & { preferCurrentTab?: boolean } = {
            video: true,
            audio: false,
            preferCurrentTab: true,
        };

        try {
            this.stream = await navigator.mediaDevices.getDisplayMedia(constraints);
        } catch (err: unknown) {
            Logger.warn('ScreenRecorder', 'getDisplayMedia rejected', err);
            throw err;
        }

        this.chunks = [];
        this.cancelTokenStream = false;

        this.recorder = new MediaRecorder(this.stream, { mimeType: mime });

        this.recorder.ondataavailable = (event: BlobEvent) => {
            if (event.data && event.data.size > 0) {
                this.chunks.push(event.data);
            }
        };

        this.recorder.onstop = () => {
            const blob = new Blob(this.chunks, { type: this.mimeType });
            this.releaseStream();
            const resolver = this.stopResolver;
            this.stopResolver = null;
            this.recorder = null;
            if (resolver) {
                resolver(blob);
            }
        };

        // If the user ends the browser-level "Stop sharing" via the native bar,
        // the track ends — surface that as a stop event.
        this.stream.getVideoTracks().forEach((track) => {
            track.addEventListener('ended', () => {
                if (this.recorder && this.recorder.state !== 'inactive') {
                    this.recorder.stop();
                }
            });
        });

        this.recorder.start();
    }

    /**
     * Stops the recording and resolves with the assembled blob.
     *
     * @returns Resolves with the recorded `.webm` blob, or an empty blob if never started.
     */
    public stop(): Promise<Blob> {
        if (!this.recorder) {
            return Promise.resolve(new Blob([], { type: this.mimeType }));
        }

        return new Promise<Blob>((resolve) => {
            this.stopResolver = resolve;
            if (this.recorder && this.recorder.state !== 'inactive') {
                this.recorder.stop();
            } else {
                // Already stopped — assemble whatever we have and resolve.
                const blob = new Blob(this.chunks, { type: this.mimeType });
                this.releaseStream();
                this.stopResolver = null;
                this.recorder = null;
                resolve(blob);
            }
        });
    }

    /**
     * Stops all live tracks on the captured stream so the browser dismisses
     * the "Sharing this tab" toolbar.
     */
    private releaseStream(): void {
        if (this.stream && !this.cancelTokenStream) {
            this.stream.getTracks().forEach((t) => t.stop());
            this.cancelTokenStream = true;
        }
        this.stream = null;
    }
}
