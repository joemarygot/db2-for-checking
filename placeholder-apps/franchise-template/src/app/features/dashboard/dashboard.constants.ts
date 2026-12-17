/** Local Imports */
import {
    UINavSection,
    UIQueueTile,
    UIRange,
    UIRangeOption,
    UIStatTile,
    UITicket,
    UITicketStatus,
    UITicketTab,
} from './dashboard.interfaces';

/** Side navigation groups. Badge counts are made up. */
export const NAV_SECTIONS: UINavSection[] = [
    {
        title: 'Management',
        items: [
            { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
            { id: 'invites', label: 'Invites', icon: 'send' },
            { id: 'templates', label: 'Templates', icon: 'layout' },
            { id: 'case-studies', label: 'Case Studies', icon: 'book' },
            { id: 'messages', label: 'Messages', icon: 'mail', badge: 48 },
            { id: 'announcements', label: 'Announcements', icon: 'megaphone', badge: 19 },
            { id: 'revisions', label: 'Revisions', icon: 'file' },
            { id: 'review-board', label: 'Review Board', icon: 'kanban' },
        ],
    },
    {
        title: 'Insights',
        items: [
            { id: 'reports', label: 'Reports', icon: 'chartBars' },
            { id: 'forms', label: 'Form Submissions', icon: 'inbox' },
        ],
    },
    {
        title: 'System',
        items: [
            { id: 'users', label: 'Users', icon: 'users' },
            { id: 'email-logs', label: 'Email Logs', icon: 'mail' },
            { id: 'email-templates', label: 'Email Templates', icon: 'mail' },
            { id: 'scribe', label: 'Scribe Guides', icon: 'listChecks' },
            { id: 'settings', label: 'Settings', icon: 'settings' },
            { id: 'guide', label: 'Guide', icon: 'book' },
        ],
    },
];

/** Buttons of the range picker. */
export const RANGES: UIRangeOption[] = [
    { id: '7d', label: 'Last 7 days', caption: 'Last 7 days' },
    { id: '14d', label: 'Last 14 days', caption: 'Last 14 days' },
    { id: '30d', label: 'Last 30 days', caption: 'Last 30 days' },
    { id: 'all', label: 'All time', caption: 'All time' },
];

/** Big coloured stat tiles. */
export const STAT_TILES: UIStatTile[] = [
    { id: 'total', label: 'Total tickets', note: '', icon: 'ticket', tone: 'navy' },
    { id: 'new', label: 'New submissions', note: 'Pending review', icon: 'inbox', tone: 'magenta' },
    { id: 'progress', label: 'In progress', note: 'Active builds', icon: 'clock', tone: 'red' },
    { id: 'completed', label: 'Completed', note: '', icon: 'checkCircle', tone: 'orange' },
];

/** Small dark stat tiles. */
export const QUEUE_TILES: UIQueueTile[] = [
    {
        id: 'assign',
        label: 'Needs assignment',
        note: 'Unassigned tickets waiting for an owner',
        icon: 'userPlus',
    },
    {
        id: 'inputs',
        label: 'Needs inputs',
        note: 'Tickets waiting on missing info, fixes, or revision work',
        icon: 'messageSquare',
    },
    {
        id: 'launch',
        label: 'Ready to launch',
        note: 'Approved work that is close to delivery',
        icon: 'rocket',
    },
];

/** Numbers of every tile per range. Made-up data. */
export const STATS_BY_RANGE: Record<UIRange, Record<string, number>> = {
    '7d': { total: 9, new: 0, progress: 2, completed: 6, assign: 0, inputs: 0, launch: 1 },
    '14d': { total: 22, new: 0, progress: 4, completed: 15, assign: 0, inputs: 0, launch: 1 },
    '30d': { total: 41, new: 3, progress: 7, completed: 27, assign: 1, inputs: 2, launch: 2 },
    all: { total: 143, new: 0, progress: 2, completed: 62, assign: 0, inputs: 0, launch: 1 },
};

/** Tabs of the tickets table. */
export const TICKET_TABS: UITicketTab[] = [
    { id: 'all', label: 'All', statuses: [] },
    { id: 'invited', label: 'Invited', statuses: ['invited'] },
    { id: 'new', label: 'New', statuses: ['new'] },
    { id: 'needs-info', label: 'Needs Info', statuses: ['needs-info'] },
    { id: 'in-progress', label: 'In Progress', statuses: ['in-progress', 'deploying'] },
    { id: 'client-review', label: 'Client Review', statuses: ['client-review'] },
    { id: 'live', label: 'Live', statuses: ['live'] },
];

/** Text of each status pill. */
export const STATUS_LABELS: Record<UITicketStatus, string> = {
    invited: 'Invited',
    new: 'New',
    'needs-info': 'Needs Info',
    'in-progress': 'In Progress',
    deploying: 'Deploying',
    'client-review': 'Client Review',
    live: 'Live',
};

/** Developers that can be assigned. Made-up names. */
export const DEVELOPERS = ['Riley', 'Morgan', 'Casey', 'Jamie'];

/** Tickets. Made-up clients and people. */
export const TICKETS: UITicket[] = [
    {
        id: 'k01',
        client: 'Brightpath Marketing LLC',
        contact: 'Sam Rivera',
        type: 'Dealer',
        status: 'deploying',
        template: 'Progressive Section Layout',
        developer: 'Riley',
        lastUpdate: '6 days ago',
    },
    {
        id: 'k02',
        client: 'Lumen Digital',
        contact: 'Dana Brooks',
        type: 'Dealer',
        status: 'in-progress',
        template: 'Progressive Section Layout',
        developer: 'Morgan',
        lastUpdate: 'about 1 month ago',
    },
    {
        id: 'k03',
        client: 'Harbor Home Services',
        contact: 'Chris Patel',
        type: 'Franchise',
        status: 'client-review',
        template: 'Classic Hero Layout',
        developer: 'Casey',
        lastUpdate: '2 days ago',
    },
    {
        id: 'k04',
        client: 'Peak Comfort Air',
        contact: 'Jordan Lee',
        type: 'Franchise',
        status: 'live',
        template: 'Service Grid Layout',
        developer: 'Jamie',
        lastUpdate: '3 weeks ago',
    },
    {
        id: 'k05',
        client: 'Cedar & Stone Remodeling',
        contact: 'Taylor Kim',
        type: 'Dealer',
        status: 'invited',
        template: 'Classic Hero Layout',
        developer: '',
        lastUpdate: '1 day ago',
    },
    {
        id: 'k06',
        client: 'Bluewater Pools',
        contact: 'Avery Chen',
        type: 'Franchise',
        status: 'live',
        template: 'Progressive Section Layout',
        developer: 'Riley',
        lastUpdate: '2 months ago',
    },
    {
        id: 'k07',
        client: 'Summit Pest Solutions',
        contact: 'Morgan Diaz',
        type: 'Dealer',
        status: 'client-review',
        template: 'Service Grid Layout',
        developer: 'Casey',
        lastUpdate: '5 days ago',
    },
    {
        id: 'k08',
        client: 'Northgate Roofing',
        contact: 'Jesse Wong',
        type: 'Franchise',
        status: 'invited',
        template: 'Classic Hero Layout',
        developer: '',
        lastUpdate: '4 days ago',
    },
];
