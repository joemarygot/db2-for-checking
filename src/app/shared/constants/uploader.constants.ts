/** Core Imports */
import { ChannelLibraryUploadCardAction } from '@core/services/channels/channel-library-upload.interfaces';

/** Local Imports */
import {
    UploadToastLabels,
    UploaderCloseConfirmCopy,
    UploaderCloseConfirmMode,
} from '@shared/interfaces';

/** Copy for each uploader close confirmation; the background modes get their messages built per batch */
export const UPLOADER_CLOSE_CONFIRM_COPY: Readonly<
    Record<UploaderCloseConfirmMode, UploaderCloseConfirmCopy>
> = {
    discard: {
        title: 'Discard selected files?',
        message: "Closing the uploader will remove the files you've selected.",
        confirmText: 'Yes, discard',
        cancelText: 'Go back',
    },
    'cancel-upload': {
        title: 'Discard Unfinished Uploads',
        message: 'If you close now, unfinished uploads will be discarded.',
        confirmText: 'Discard uploads',
        cancelText: 'Keep uploading',
    },
    minimize: {
        title: 'Minimize uploader?',
        message: 'The upload window will close and your upload will continue in the background.',
        confirmText: 'Minimize',
        cancelText: 'Stay',
    },
    'discard-selected': {
        title: 'Discard Selected Files?',
        message: "The selected files haven't been uploaded.",
        confirmText: 'Discard Files',
        cancelText: 'Keep Files',
    },
    'discard-uploads': {
        title: 'Discard Unfinished Uploads?',
        message: 'Unfinished uploads will be discarded.',
        confirmText: 'Discard Uploads',
        cancelText: 'Keep Uploading',
    },
} as const;

/** Background uploader's footer labels, in place of the pantry's own */
export const BACKGROUND_UPLOADER_LABELS: Readonly<
    Record<'continue' | 'done' | 'cancel' | 'uploadMore', string>
> = {
    continue: 'Continue in Background',
    done: 'Done',
    cancel: 'Cancel',
    uploadMore: 'Upload More',
} as const;

/** Corner card button labels */
export const UPLOAD_TOAST_ACTION_LABELS: Readonly<Record<ChannelLibraryUploadCardAction, string>> =
    {
        cancel: 'Cancel Upload',
        retry: 'Retry',
    } as const;

/** Corner card copy */
export const UPLOAD_TOAST_LABELS: UploadToastLabels = {
    open: 'Open uploader',
    close: 'Close',
    status: 'Upload status',
} as const;

/** Max characters of a file's base name in close confirmation copy before it's truncated */
export const UPLOADER_CONFIRM_NAME_LIMIT: number = 32;

/** Circumference of the corner card's progress ring (r = 12) */
export const UPLOAD_TOAST_RING_CIRCUMFERENCE: number = 2 * Math.PI * 12;
