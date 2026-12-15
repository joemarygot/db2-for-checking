/** Local Imports */
import { UploadAssignToChip } from '../interfaces/ui-dealer-selection.interface';

/** Assign To chips of the Upload Content pop-up, in order. */
export const UPLOAD_ASSIGN_TO_CHIPS: UploadAssignToChip[] = [
    { value: 'host', label: 'Host', icon: 'map' },
    { value: 'advertiser', label: 'Advertiser', icon: 'tag' },
    { value: 'others', label: 'Others', icon: 'ellipsis' },
];

/** Files per page of the AI Content Scan grid. */
export const CONTENT_SCAN_PAGE_SIZE: number = 12;
