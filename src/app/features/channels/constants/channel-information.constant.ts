/** Shared Imports */
import { ImageFileRejection, MAX_THUMBNAIL_SIZE_LABEL } from '@shared/utils';

/** Local Imports */
import { ChannelInformationToast, ThumbnailDropzoneAction } from '@features/channels/interfaces';

/** Name shown on the preview card until the user picks a thumbnail of their own */
export const DEFAULT_THUMBNAIL_NAME: string = 'Default Thumbnail';

/**
 * Shown in the preview card in place of the actual default thumbnail asset — display-only; the
 * channel itself still gets the real default thumbnail on submit.
 */
export const DEFAULT_THUMBNAIL_PREVIEW_PATH: string = '/ntv-main-logo.png';

/** Image MIME types the thumbnail picker and drop target accept */
export const ACCEPTED_THUMBNAIL_TYPES: string[] = ['image/png', 'image/jpeg', 'image/jpg'];

/** Message shown under the thumbnail drop target, per rejection reason */
export const THUMBNAIL_REJECTION_MESSAGES: Record<ImageFileRejection, string> = {
    'not-an-image': 'Selected content is invalid for a thumbnail. Upload a PNG or JPG image.',
    animated:
        'Selected content is invalid for a thumbnail. Animated images (GIF) are not supported.',
    'too-large': `Selected content is invalid for a thumbnail. Images must be ${MAX_THUMBNAIL_SIZE_LABEL} or smaller.`,
    'invalid-filename':
        "Selected content is invalid for a thumbnail. File names can't contain spaces — rename the file and try again.",
};

/** Action buttons rendered in the thumbnail drop target */
export const THUMBNAIL_DROPZONE_ACTIONS: ThumbnailDropzoneAction[] = [
    { key: 'upload', label: 'Upload', icon: 'upload', variant: 'outline' },
    { key: 'generate', label: 'Generate', icon: 'sparkles', variant: 'primary' },
];

/** Validation toasts rendered by the channel information step */
export const CHANNEL_INFORMATION_TOASTS: ChannelInformationToast[] = [
    {
        key: 'position',
        message: 'Position must be 2 or greater. Please enter a valid position.',
        duration: 5000,
    },
    {
        key: 'duplicateName',
        message: 'Channel name already exists. Please choose a different name.',
        duration: 5000,
    },
];
