/** Local Imports */
import { IconName } from '../../shared/icon/icon.constants';

/** One link of the side navigation. */
export interface UINavItem {
    /** Page id. */
    id: string;
    /** Text of the link. */
    label: string;
    /** Icon before the text. */
    icon: IconName;
}

/** A titled group of side navigation links. */
export interface UINavSection {
    /** Heading of the group. */
    title: string;
    /** Links of the group. */
    items: UINavItem[];
}

/** The case study shown in the large card. */
export interface UIFeatured {
    /** Client name. */
    client: string;
    /** Agency that made the work. */
    agency: string;
    /** Industry tag. */
    industry: string;
    /** Big wordmark drawn in the picture. */
    wordmark: string;
    /** Smaller line under the wordmark. */
    tagline: string;
    /** Title of the case study. */
    title: string;
    /** One-line result. */
    summary: string;
    /** When it was published. */
    publishedAgo: string;
}

/** One row of the content status card. */
export interface UIStatusRow {
    /** Row heading. */
    label: string;
    /** Text under the heading. */
    note: string;
    /** Icon in the circle. */
    icon: IconName;
    /** Number at the right. */
    count: number;
}

/** A draft case study. */
export interface UIDraft {
    /** Draft id. */
    id: string;
    /** Working title. */
    title: string;
    /** Client the draft is for. */
    client: string;
    /** Steps of the five-step form that are done. */
    stepsDone: number;
    /** Relative time of the last change. */
    updatedAgo: string;
}

/** One quick action. */
export interface UIQuickAction {
    /** Action heading. */
    title: string;
    /** Text under the heading. */
    note: string;
    /** Icon in the box. */
    icon: IconName;
}

/** One entry of the activity feed. */
export interface UIActivity {
    /** Who made the change. */
    who: string;
    /** Their initials. */
    initials: string;
    /** What they did, e.g. "edited". */
    verb: string;
    /** Title of the case study. */
    target: string;
    /** Relative time. */
    when: string;
}
