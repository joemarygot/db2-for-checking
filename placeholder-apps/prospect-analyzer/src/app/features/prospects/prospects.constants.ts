/** Local Imports */
import { UIProspect, UISortOption, UIStatCard, UIViewTab } from './prospects.interfaces';

/** Summary cards above the table. Dummy numbers. */
export const STAT_CARDS: UIStatCard[] = [
    {
        title: 'Total Prospects',
        description: 'All active businesses currently in your pipeline',
        value: 2327,
        icon: 'store',
        tone: 'blue',
        isActive: true,
    },
    {
        title: 'Hot Leads (Score < 5.0)',
        description: 'High-priority targets with critical online failures',
        value: 120,
        icon: 'alert',
        tone: 'red',
    },
    {
        title: 'Follow-Ups Due',
        description: 'All businesses under active discussion',
        value: 0,
        icon: 'clock',
        tone: 'orange',
    },
    {
        title: 'New Opportunities',
        description: 'Fresh, untouched leads ready for initial outreach',
        value: 231,
        icon: 'star',
        tone: 'pink',
    },
];

/** View tabs above the table. */
export const VIEW_TABS: UIViewTab[] = [
    { id: 'list', label: 'List', icon: 'list' },
    { id: 'grid', label: 'Grid', icon: 'grid' },
    { id: 'map', label: 'Map', icon: 'map' },
    { id: 'archive', label: 'Archive', icon: 'archive' },
];

/** Options of the Sort by menu. */
export const SORT_OPTIONS: UISortOption[] = [
    { id: 'searched', label: 'Searched date (newest)' },
    { id: 'analyzed', label: 'Last analyzed (newest)' },
    { id: 'total', label: 'Total score (lowest)' },
    { id: 'name', label: 'Business name (A–Z)' },
];

/** Column headings of the Business Found table. */
export const TABLE_COLUMNS: string[] = [
    '#',
    'Business Name',
    'Address (City)',
    'Google Rating',
    'Category',
    'GBP',
    'WEB',
    'SOC',
    'Total',
    'Status',
    'Searched Date',
    'Last Analyzed',
    'Action',
];

/** Made-up businesses for the placeholder table. */
export const DUMMY_PROSPECTS: UIProspect[] = [
    { id: 'p1', name: 'Hickory Lane Smokehouse', address: 'Ashburn, VA 20147', rating: 4.5, category: 'Barbecue restaurant', gbp: 5.5, web: 7.28, webDelta: 4.6, soc: 7, socDelta: -2.91, total: 6.59, totalDelta: 0.46, status: 'New', searchedAt: '2026-08-18T01:33:00', analyzedAt: '2026-10-05T05:14:00' },
    { id: 'p2', name: 'SAFFRON KEBAB HOUSE', address: 'Ashburn, VA 20147', rating: 4.4, category: 'Afghan restaurant', gbp: 4.56, web: 6.62, soc: 0.74, total: 3.97, status: 'New', searchedAt: '2026-08-18T01:32:00', analyzedAt: '2026-08-26T09:14:00' },
    { id: 'p3', name: 'The Copper Kettle Pub', address: 'Ashburn, VA 20147', rating: 4.6, category: 'Bar', gbp: 4.07, web: 8.5, soc: 7.6, total: 6.72, status: 'New', searchedAt: '2026-08-18T01:32:00', analyzedAt: '2026-08-26T09:11:00' },
    { id: 'p4', name: 'Casa Verde Taqueria & Bar', address: 'Ashburn, VA 20148', rating: 4.8, category: 'Mexican restaurant', gbp: 4.38, web: 7.75, soc: 3.45, total: 5.19, status: 'New', searchedAt: '2026-08-18T01:31:00', analyzedAt: '2026-09-17T04:03:00' },
    { id: 'p5', name: 'Patty Stack Burgers', address: 'Ashburn, VA 20147', rating: 4.4, category: 'Hamburger restaurant', gbp: 4.35, web: 7.8, soc: 0.5, total: 4.22, status: 'New', searchedAt: '2026-08-18T01:31:00', analyzedAt: '2026-09-25T02:25:00' },
    { id: 'p6', name: 'EL SOL AZTECA', address: 'Ashburn, VA 20148', rating: 4.2, category: 'Mexican restaurant', gbp: 4.01, web: 7.07, soc: 5.74, total: 5.61, status: 'Contacted', searchedAt: '2026-08-18T01:31:00', analyzedAt: '2026-09-25T02:28:00' },
    { id: 'p7', name: 'QuickFuel Station', tag: 'F.074NTV-FL', address: 'Leesburg', rating: 4, category: 'Gas Station', gbp: 3.07, web: 7.78, soc: 0.5, total: 3.78, status: 'New', searchedAt: '2026-07-27T03:33:00', analyzedAt: '2026-08-18T00:16:00' },
    { id: 'p8', name: 'Lone Star Community Bank', tag: 'TST-DLRabc', address: 'Austin, Texas', rating: 3.4, category: 'Bank', gbp: 2.63, web: 5.11, soc: 2.74, total: 3.49, totalDelta: -31.7, status: 'New', searchedAt: '2026-07-23T02:20:00', analyzedAt: '2026-07-23T04:33:00' },
    { id: 'p9', name: 'Bloom & Bean Café', address: 'Sterling, VA 20164', rating: 4.7, category: 'Coffee shop', gbp: 6.12, web: 8.04, webDelta: 1.2, soc: 6.3, total: 6.82, status: 'Follow-up', searchedAt: '2026-07-20T10:05:00', analyzedAt: '2026-09-02T08:41:00' },
    { id: 'p10', name: 'Northpoint Auto Care', address: 'Herndon, VA 20170', rating: 4.1, category: 'Auto repair shop', gbp: 3.88, web: 4.92, soc: 1.1, total: 3.3, status: 'New', searchedAt: '2026-07-19T14:22:00', analyzedAt: '2026-08-30T11:08:00' },
    { id: 'p11', name: 'Riverbend Family Dental', address: 'Leesburg, VA 20175', rating: 4.9, category: 'Dentist', gbp: 7.21, web: 8.66, soc: 4.05, total: 6.64, socDelta: 3.4, status: 'Contacted', searchedAt: '2026-07-15T09:47:00', analyzedAt: '2026-09-12T03:19:00' },
    { id: 'p12', name: 'Golden Wok Express', address: 'Reston, VA 20190', rating: 3.9, category: 'Chinese restaurant', gbp: 3.42, web: 2.95, soc: 0.5, total: 2.29, totalDelta: -12.4, status: 'New', searchedAt: '2026-07-11T18:02:00', analyzedAt: '2026-08-21T07:55:00' },
];
