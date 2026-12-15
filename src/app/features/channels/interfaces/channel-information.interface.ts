/** Keys for the thumbnail drop target's action buttons */
export type ThumbnailDropzoneActionKey = 'upload' | 'generate';

/** A button rendered in the thumbnail drop target */
export interface ThumbnailDropzoneAction {
    key: ThumbnailDropzoneActionKey;
    label: string;
    /** Icon id in the shared SVG sprite */
    icon: string;
    variant: 'outline' | 'primary';
}

/** Keys for the channel information step's validation toasts */
export type ChannelInformationToastKey = 'position' | 'duplicateName';

/** A validation toast rendered by the channel information step */
export interface ChannelInformationToast {
    key: ChannelInformationToastKey;
    message: string;
    /** Auto-dismiss delay in milliseconds */
    duration: number;
}
