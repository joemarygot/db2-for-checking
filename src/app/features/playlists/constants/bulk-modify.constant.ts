/** Title of the Settings modal when it is opened by Bulk Modify */
export const BULK_MODIFY_MODAL_TITLE: string = 'Modify Contents';

/** Placeholder a bulk setting shows while its values differ across the selected items */
export const MIXED_PLACEHOLDER: string = 'Mixed';

/** Live Preview copy while a bulk selection's schedules differ */
export const MIXED_SCHEDULE_SUMMARY: string = 'The selected contents have different schedules.';

/** Note under the Duration field when every selected item is a video */
export const DURATION_LOCKED_NOTE: string = 'Duration applies to images only.';

/** Error shown in the modal when Bulk Modify's save fails */
export const BULK_MODIFY_SAVE_ERROR: string = 'Could not save the changes. Please try again.';

/** Most per-item settings requests Bulk Modify keeps in flight at once while it opens */
export const BULK_MODIFY_SETTINGS_CONCURRENCY: number = 5;
