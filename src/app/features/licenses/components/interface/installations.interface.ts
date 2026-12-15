import { ApiChecklistTemplate } from '@core/services/checklist-templates/checklist-templates.interfaces';
import { SVG_ICONS } from '@shared/constants';

/** A single task inside an installation section, with who added it and when. */
export interface ChecklistTaskItem {
    /** The label for each task item */
    label: string;
    /** Whether the task is completed or not */
    completed: boolean;
    /** User id of the person who added the task */
    createdBy?: string;
    /** Display name of the person who added the task */
    createdByName?: string;
    /** ISO timestamp of when the task was added */
    createdAt?: string;
}

/** Options available from a section's "..." menu. */
export type SectionMenuAction = 'duplicate' | 'save-template' | 'move-up' | 'move-down' | 'delete';

/** One entry in a section's "..." menu. */
export interface SectionMenuOption {
    /** Action emitted when the option is picked */
    action: SectionMenuAction;
    /** Text shown for the option */
    label: string;
    /** Sprite icon id */
    icon: string;
    /** Shows a divider above the option */
    dividerBefore?: boolean;
    /** Styles the option as destructive */
    danger?: boolean;
}

export interface CombinedChecklist {
    entityChecklistId: string;
    title: string;
    items: ChecklistTaskItem[];
    progress: number;
    /** Number of items already completed */
    completedCount: number;
    isExpanded: boolean;
}

/** Overall completion of a license's installation checklist. */
export interface InstallationProgress {
    /** Number of tasks across every section */
    total: number;
    /** Number of completed tasks across every section */
    done: number;
    /** Completed share of all tasks, rounded to a whole percent */
    percent: number;
    /** Label shown in the Installation Progress badge */
    status: 'Not Started' | 'In Progress' | 'Completed';
}

/**
 * A per-task action button rendered on each installation checklist row.
 */
export interface TaskRowAction {
    /** Stable key used for tracking and for picking the click handler. */
    key: 'delete' | 'edit';

    /** CSS class applied to the button. */
    className: string;

    /** Sprite icon key from SVG_ICONS. */
    icon: keyof typeof SVG_ICONS;

    /** Value of the button's data-testid attribute. */
    testId: string;
}

/**
 * A disabled template action button in the installation sidebar footer.
 */
export interface TemplateAction {
    /** Stable key used for tracking. */
    key: 'insert' | 'saveAsNew';

    /** Button label. */
    label: string;

    /** Button variant. */
    variant: 'primary' | 'secondary';

    /** Sprite icon key from SVG_ICONS. */
    icon: keyof typeof SVG_ICONS;

    /** Icon width and height in pixels. */
    iconSize: { width: number; height: number };

    /** Value of the button's data-testid attribute. */
    testId: string;
}

/** Payload emitted when a template is inserted from the Insert modal. */
export interface InsertTemplateEvent {
    /** Template to insert. */
    template: ApiChecklistTemplate;
    /** Whether the template replaces the current checklist. */
    replace: boolean;
}

/** Payload emitted when a template is renamed in the Manage modal. */
export interface RenameTemplateEvent {
    /** Id of the template. */
    templateId: string;
    /** New name. */
    name: string;
}

/** Filter chips of the Manage templates modal. */
export type ManageTemplateFilter = 'all' | 'shared' | 'mine' | 'never-used';
