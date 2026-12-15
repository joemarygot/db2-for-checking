/**
 * Uploader close confirmation: discard files, cancel upload, or minimize — plus the background
 * uploader's discard-selected and discard-uploads, whose copy names the files.
 */
export type UploaderCloseConfirmMode =
    'discard' | 'cancel-upload' | 'minimize' | 'discard-selected' | 'discard-uploads';

/** Copy for one uploader close confirmation */
export interface UploaderCloseConfirmCopy {
    /** Modal heading */
    title: string;
    /** Modal body text */
    message: string;
    /** Confirm button label */
    confirmText: string;
    /** Cancel button label */
    cancelText: string;
}

/** Corner card copy */
export type UploadToastLabels = Readonly<Record<'open' | 'close' | 'status', string>>;

/** Files of an upload cancelled after some of them finished */
export interface UploaderCancelledBatch {
    /** Files that finished and stay in the library */
    kept: number;
    /** Files in the batch */
    total: number;
}
