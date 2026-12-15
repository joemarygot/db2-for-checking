/** A ready-made demo screen a host can start from. */
export interface DemoScreenCategory {
    /** Stable id of the category. */
    id: string;
    /** Category name shown on the card. */
    name: string;
    /** Name of the layout template the demo applies. */
    templateName: string;
    /** Number of playlists the demo assigns (one per template zone). */
    playlistCount: number;
    /** Sentence describing the businesses the demo suits. */
    description: string;
    /** Total play time of the demo, in minutes. */
    durationMinutes: number;
    /** Number of content items the demo plays. */
    contentCount: number;
    /** Still image shown in the demo preview. */
    imageUrl: string;
}

/** Demo categories offered by "Use Demo Screen". */
export const DEMO_SCREEN_CATEGORIES: DemoScreenCategory[] = [
    {
        id: 'restaurant',
        name: 'Restaurant',
        templateName: 'Menu Board Wide',
        playlistCount: 4,
        description: 'Recommended for restaurants, cafes, bakeries, food trucks, and dining establishments.',
        durationMinutes: 30,
        contentCount: 10,
        imageUrl: 'https://picsum.photos/seed/demo-restaurant/640/360',
    },
    {
        id: 'healthcare',
        name: 'Healthcare',
        templateName: 'Main With Ticker',
        playlistCount: 3,
        description: 'Recommended for clinics, dental offices, pharmacies and waiting rooms.',
        durationMinutes: 25,
        contentCount: 8,
        imageUrl: 'https://picsum.photos/seed/demo-healthcare/640/360',
    },
    {
        id: 'entertainment',
        name: 'Entertainment',
        templateName: 'Main With Sidebar',
        playlistCount: 2,
        description: 'Recommended for bars, arcades, bowling alleys and event venues.',
        durationMinutes: 20,
        contentCount: 9,
        imageUrl: 'https://picsum.photos/seed/demo-entertainment/640/360',
    },
    {
        id: 'retail',
        name: 'Retail',
        templateName: 'Main With Ticker',
        playlistCount: 3,
        description: 'Recommended for stores, boutiques, grocery and convenience shops.',
        durationMinutes: 30,
        contentCount: 12,
        imageUrl: 'https://picsum.photos/seed/demo-retail/640/360',
    },
    {
        id: 'automotive',
        name: 'Automotive',
        templateName: 'Main With Sidebar',
        playlistCount: 2,
        description: 'Recommended for car washes, repair shops, dealerships and gas stations.',
        durationMinutes: 20,
        contentCount: 7,
        imageUrl: 'https://picsum.photos/seed/demo-automotive/640/360',
    },
    {
        id: 'real-estate',
        name: 'Real Estate',
        templateName: 'Quad Split',
        playlistCount: 4,
        description: 'Recommended for brokerages, leasing offices and property showrooms.',
        durationMinutes: 25,
        contentCount: 10,
        imageUrl: 'https://picsum.photos/seed/demo-real-estate/640/360',
    },
    {
        id: 'fitness',
        name: 'Fitness',
        templateName: 'NTV Standard Template',
        playlistCount: 1,
        description: 'Recommended for gyms, studios and sports clubs.',
        durationMinutes: 15,
        contentCount: 6,
        imageUrl: 'https://picsum.photos/seed/demo-fitness/640/360',
    },
    {
        id: 'education',
        name: 'Education',
        templateName: 'Quad Split',
        playlistCount: 4,
        description: 'Recommended for schools, tutoring centers and campuses.',
        durationMinutes: 30,
        contentCount: 11,
        imageUrl: 'https://picsum.photos/seed/demo-education/640/360',
    },
];
