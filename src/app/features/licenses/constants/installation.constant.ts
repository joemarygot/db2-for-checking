import { TaskRowAction, TemplateAction } from '../components/interface/installations.interface';

/** Entity id every installation checklist definition is created under */
export const INSTALLATION_CHECKLIST_ENTITY_ID: number = 33;

/** Minimum time in milliseconds the loading skeleton stays on screen */
export const INSTALLATION_MIN_LOADING_MS: number = 2000;

/** Action buttons rendered on each installation checklist task row, in render order. */
export const TASK_ROW_ACTIONS: TaskRowAction[] = [
    { key: 'delete', className: 'delete-btn', icon: 'delete', testId: 'delete-btn' },
    { key: 'edit', className: 'edit-btn', icon: 'pencilBox', testId: 'edit-btn' },
];

/** Template action buttons in the installation sidebar footer, in render order. */
export const TEMPLATE_ACTIONS: TemplateAction[] = [
    {
        key: 'insert',
        label: 'Insert',
        variant: 'secondary',
        icon: 'plus',
        iconSize: { width: 12, height: 12 },
        testId: 'installation-insert-btn',
    },
    {
        key: 'saveAsNew',
        label: 'Save As New',
        variant: 'primary',
        icon: 'save',
        iconSize: { width: 14, height: 14 },
        testId: 'installation-save-as-new-btn',
    },
];
