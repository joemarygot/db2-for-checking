export interface FileUpload {
    advertiserid: string;
    classification: string;
    dealerid: string;
    filename: string;
    filesize: number;
    handle: string;
    hostid: string;
    isconverted?: number;
    uuid?: string;
    fileName?: string;
    createdBy?: string;
    dateCreated?: string;
    mimetype?: string;
}

export interface FileUploadResponse {
    success: boolean;
    url?: string;
    filename?: string;
    size?: number;
    type?: string;
    handle?: string;
    /**
     * Optional Filestack storage key (e.g. "2pu3SUNQsC7Cr2bAzH0q_Throttle.mp4").
     * Present when using the Filestack JS SDK directly.
     */
    key?: string;
    error?: string;
    /** When true, upload was paused (e.g. at 90% for deferred flow); actual upload continues on Submit. */
    paused?: boolean;
}

export interface FilestackUploadedFile {
    handle: string;
    filename: string;
    url: string;
    mimetype: string;
    size: number;
    key: string;
}

export interface FilestackMetadata {
    mimetype: string;
    uploaded: number;
    container: string;
    writeable: boolean;
    filename: string;
    location: string;
    key: string;
    path: string;
    size: number;
}
