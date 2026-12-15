/** Fields consumed off a filestack-js upload result — the SDK itself types `client.upload()` as `Promise<any>` */
export interface FilestackUploadResult {
    url: string;
    handle?: string;
    key: string;
}

/** Cancel token passed to `client.upload()` — the SDK types this param as `any`; only `.cancel` is used here */
export interface FilestackCancelToken {
    cancel?: () => void;
}

/** Response body from the Filestack `video_convert` CDN endpoint */
export interface FilestackVideoConvertResponse {
    uuid?: string;
}

/** MIME types eligible for the client-side 720p downscale before upload */
export type SupportedUploadImageMime = 'image/png' | 'image/jpeg' | 'image/jpg';

/** The one Filestack SDK surface `uploadContentFile` needs — the SDK types `upload()` as `Promise<any>` */
export interface FilestackUploadClient {
    upload: (
        file: File,
        options: Record<string, unknown>,
        storeOptions: Record<string, unknown>,
        token: FilestackCancelToken,
    ) => Promise<unknown>;
}

/**
 * OS-style video properties read from container metadata, mirroring what Windows shows under
 * Details → Video. Null means the value could not be resolved from the container.
 */
export interface LocalVideoProperties {
    lengthSeconds: number | null;
    frameWidth: number | null;
    frameHeight: number | null;
    dataRateKbps: number | null;
    totalBitrateKbps: number | null;
    frameRate: number | null;
}
