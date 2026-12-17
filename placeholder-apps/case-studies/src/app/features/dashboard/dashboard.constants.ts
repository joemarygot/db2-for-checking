/** Local Imports */
import {
    UIActivity,
    UIDraft,
    UIFeatured,
    UINavSection,
    UIQuickAction,
    UIStatusRow,
} from './dashboard.interfaces';

/** Side navigation groups. */
export const NAV_SECTIONS: UINavSection[] = [
    {
        title: 'Workspace',
        items: [
            { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
            { id: 'case-studies', label: 'Case studies', icon: 'file' },
            { id: 'import', label: 'Import CSV', icon: 'upload' },
            { id: 'widget', label: 'Widget preview', icon: 'code' },
            { id: 'activity', label: 'Activity', icon: 'history' },
        ],
    },
    {
        title: 'PH admin',
        items: [
            { id: 'users', label: 'Users', icon: 'users' },
            { id: 'clients', label: 'Clients & lists', icon: 'tag' },
            { id: 'api-keys', label: 'API keys', icon: 'key' },
            { id: 'deleted', label: 'Deleted', icon: 'trash' },
        ],
    },
    {
        title: 'Preview',
        items: [
            { id: 'public', label: 'Public site', icon: 'globe' },
            { id: 'ui-states', label: 'UI states (dev)', icon: 'flask' },
        ],
    },
];

/** Latest published case study. Made-up client. */
export const FEATURED: UIFeatured = {
    client: 'Summit Performance and Recovery',
    agency: 'Northwind Digital',
    industry: 'Health and Fitness',
    wordmark: 'SUMMIT',
    tagline: 'Performance & Recovery',
    title: "Summit's Growth Powered by Data Driven GBP Enhancements",
    summary: 'Website clicks up 77% and profile interactions up 50%.',
    publishedAgo: 'just now',
};

/** Case studies counted in the dashboard. Made-up number. */
export const TOTAL_CASE_STUDIES = 60;

/** Rows of the content status card. Made-up counts. */
export const STATUS_ROWS: UIStatusRow[] = [
    { label: 'Live on websites', note: 'Published and public', icon: 'globe', count: 57 },
    { label: 'Published, private', note: 'Finished, hidden from sites', icon: 'lock', count: 0 },
    { label: 'Drafts', note: 'In progress', icon: 'pencil', count: 3 },
    { label: 'Unpublished edits', note: 'Waiting for Update live', icon: 'circleDot', count: 0 },
    { label: 'Deleted', note: 'Admins can restore', icon: 'trash', count: 1 },
];

/** Drafts in progress. Made-up data. */
export const DRAFTS: UIDraft[] = [
    {
        id: 'd1',
        title: 'Harbor Tires Doubles Calls in 90 Days',
        client: 'Harbor Tires',
        stepsDone: 3,
        updatedAgo: '2 hours ago',
    },
    {
        id: 'd2',
        title: 'Bayside Dental Fills Its Weekend Slots',
        client: 'Bayside Dental',
        stepsDone: 1,
        updatedAgo: 'yesterday',
    },
    {
        id: 'd3',
        title: 'Cedar Grill Grows Walk-ins with Screens',
        client: 'Cedar Grill',
        stepsDone: 4,
        updatedAgo: '3 days ago',
    },
];

/** Quick actions. */
export const QUICK_ACTIONS: UIQuickAction[] = [
    { title: 'New case study', note: 'Guided five-step form', icon: 'filePlus' },
    { title: 'Import CSV', note: 'Add several as private drafts', icon: 'upload' },
    { title: 'Widget preview', note: 'Embed code for Duda and WordPress', icon: 'code' },
];

/** Recent changes. Made-up people and titles. */
export const ACTIVITY: UIActivity[] = [
    { who: 'PH Admin', initials: 'PA', verb: 'created', target: 'NTV360', when: 'just now' },
    {
        who: 'PH Admin',
        initials: 'PA',
        verb: 'edited',
        target: 'Harbor Tires Gains New Customers',
        when: 'just now',
    },
    {
        who: 'Alex Morgan',
        initials: 'AM',
        verb: 'published',
        target: "Summit's Growth Powered by Data",
        when: '1 hour ago',
    },
];
