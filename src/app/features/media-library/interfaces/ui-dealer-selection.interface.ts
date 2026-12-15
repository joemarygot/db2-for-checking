export interface UiDealerSelection {
    /** `userId` is the dealer's `user.userId`; `value` stays its `clientInformation.ownerId` */
    selectedDealer: { label: string; value: string; userId?: string }[];
    selectedAdvertiser: { label: string; value: string }[];
    selectedHost: { label: string; value: string }[];
}

/** What uploaded content is assigned to: a host, an advertiser, or neither (Others). */
export type UploadAssignTo = 'host' | 'advertiser' | 'others';

/** One Assign To chip of the Upload Content pop-up. */
export interface UploadAssignToChip {
    /** Choice. */
    value: UploadAssignTo;
    /** Label. */
    label: string;
    /** Sprite icon id. */
    icon: string;
}
