/** Local Imports */
import { UITemplate } from './library.interfaces';

/** Trades used as filters, in display order. */
export const TRADES = [
    'Cabinet',
    'Carpet and Flooring',
    'Electrician',
    'Gutters',
    'HVAC',
    'Pest Control',
    'Plumbing',
    'Roofing',
];

/** Templates in the library. Made-up data. */
export const TEMPLATES: UITemplate[] = [
    {
        id: 't01',
        name: 'Northwind HVAC',
        trade: 'HVAC',
        description: '',
        framework: 'Astro',
        headline: 'Fast, reliable heating & cooling',
        layout: 'promo',
        theme: 'forest',
    },
    {
        id: 't02',
        name: 'Summit Gutters',
        trade: 'Gutters',
        description:
            'A modern, professional website template designed for gutter installation and maintenance businesses.',
        framework: '',
        headline: 'Gutter installation & repair in Springfield',
        layout: 'split',
        theme: 'cream',
    },
    {
        id: 't03',
        name: 'Maple Floor Co.',
        trade: 'Carpet and Flooring',
        description:
            'A contemporary flooring template with a video hero, image-rich mega menu and warm ink-and-honey colours.',
        framework: '',
        headline: 'Free in-home measure',
        layout: 'photo',
        theme: 'navy',
    },
    {
        id: 't04',
        name: 'Oakline Cabinets',
        trade: 'Cabinet',
        description: 'Kitchen and bath cabinet refacing with a gallery-first home page.',
        framework: 'Next.js',
        headline: 'Keep your cabinets. Reach the back.',
        layout: 'photo',
        theme: 'slate',
    },
    {
        id: 't05',
        name: 'Clearflow Gutters',
        trade: 'Gutters',
        description: '',
        framework: '',
        headline: 'Seamless gutters, fitted in a day',
        layout: 'split',
        theme: 'white',
    },
    {
        id: 't06',
        name: 'Brightline Electric',
        trade: 'Electrician',
        description: 'Residential electrician template with an offer pop-up and service-area map.',
        framework: 'Astro',
        headline: '15% off your first service',
        layout: 'promo',
        theme: 'plum',
    },
    {
        id: 't07',
        name: 'Ridgecrest Roofing',
        trade: 'Roofing',
        description: 'Storm-damage roofing template with an instant quote form.',
        framework: '',
        headline: 'Roof replacement, done right',
        layout: 'split',
        theme: 'navy',
    },
    {
        id: 't08',
        name: 'Pipeworks Plumbing',
        trade: 'Plumbing',
        description: '24/7 emergency plumbing template with a sticky call bar.',
        framework: 'Next.js',
        headline: 'Leaks fixed today',
        layout: 'promo',
        theme: 'white',
    },
    {
        id: 't09',
        name: 'Greenleaf Pest',
        trade: 'Pest Control',
        description: '',
        framework: 'Astro',
        headline: 'Pest-free homes, guaranteed',
        layout: 'photo',
        theme: 'forest',
    },
];

/** Total shown in the title; the library holds more templates than this preview lists. */
export const TEMPLATE_TOTAL = 42;
