/** Local Imports */
import {
    DealerOwnerFilter,
    DealerUploadFile,
    DealerUploadMode,
    DealerUploadOwner,
} from '../interfaces/dealer-media.interfaces';

/** Owner chips, in order. */
export const DEALER_OWNER_FILTERS: { key: DealerOwnerFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'advertiser', label: 'Advertiser ads' },
    { key: 'host', label: 'Host content' },
    { key: 'unassigned', label: 'Unassigned' },
];

/** Upload designs offered while both are being compared. */
export const DEALER_UPLOAD_MODES: { key: DealerUploadMode; label: string }[] = [
    { key: 'step-by-step', label: 'V1 · Step by step' },
    { key: 'background', label: 'V2 · Background' },
];

/** Steps of the step-by-step upload. */
export const DEALER_UPLOAD_STEPS: { title: string; hint: string }[] = [
    { title: 'Add files', hint: 'Add images and videos. We read each ad to suggest who it’s for.' },
    {
        title: 'Who is it for?',
        hint: 'Check who each file is for. Suggestions come from what’s on the ad.',
    },
    {
        title: 'Add to playlists',
        hint: 'Optional: add the files to playlists so they start playing.',
    },
];

/** Owner choices of the step-by-step upload. */
export const DEALER_UPLOAD_OWNERS: { key: DealerUploadOwner; label: string }[] = [
    { key: 'advertiser', label: 'Advertiser' },
    { key: 'host', label: 'Host' },
    { key: 'both', label: 'Both' },
    { key: 'unassigned', label: 'Unassigned' },
];

/** File types the dealer upload accepts. */
export const DEALER_UPLOAD_ACCEPT: string = 'image/png,image/jpeg,video/mp4,video/webm';

/** Sample files that show how reading an ad works. */
export const DEALER_SAMPLE_FILES: Pick<
    DealerUploadFile,
    'name' | 'kind' | 'mimeType' | 'sizeBytes' | 'previewUrl'
>[] = [
    {
        name: 'Summer_Membership_Promo.jpg',
        kind: 'image',
        mimeType: 'image/jpeg',
        sizeBytes: 2_516_582,
        previewUrl: 'https://picsum.photos/seed/sample-membership/640/360',
    },
    {
        name: 'Rooftop_Savings_15s.mp4',
        kind: 'video',
        mimeType: 'video/mp4',
        sizeBytes: 19_503_514,
        previewUrl: 'https://picsum.photos/seed/sample-rooftop/640/360',
    },
    {
        name: 'Sunset_Loop.mp4',
        kind: 'video',
        mimeType: 'video/mp4',
        sizeBytes: 9_542_042,
        previewUrl: 'https://picsum.photos/seed/sample-sunset/640/360',
    },
    {
        name: 'Riverside_Bakery_Opening.jpg',
        kind: 'image',
        mimeType: 'image/jpeg',
        sizeBytes: 3_355_443,
        previewUrl: 'https://picsum.photos/seed/sample-bakery/640/360',
    },
];

/** Sample files added in the step-by-step upload; the background one also gets the fourth. */
export const DEALER_STEP_SAMPLE_COUNT: number = 3;

/** Time the step-by-step upload shows "Reading…", in milliseconds. */
export const DEALER_READING_DELAY_MS: number = 1400;

/** Interval of the background progress, in milliseconds. */
export const DEALER_PROGRESS_INTERVAL_MS: number = 300;

/** How long an upload message stays, in milliseconds. */
export const DEALER_MESSAGE_DURATION_MS: number = 8000;
