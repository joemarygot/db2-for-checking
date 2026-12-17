import { SVG_ICONS } from '@shared/constants';

/**
 * Interface for navbar menu items
 * @param label - Label of the menu item
 * @param iconKey - Key of the icon
 * @param active - Whether the menu item is active
 * @param route - Route of the menu item
 * @param iconSize - Size of the icon
 */
export interface NavbarSubItem {
    label: string;
    route?: string;
    externalUrl?: string;
}

export interface NavbarMenuItem {
    label: string;
    iconKey: keyof typeof SVG_ICONS;
    active: boolean;
    route?: string;
    externalUrl?: string;
    iconSize?: number;
    hasDropdown?: boolean;
    subItems?: NavbarSubItem[];
}

/** Navbar menu items; the demo build shows the Dashboard only. */
export const NAVBAR_MENU_ITEMS: NavbarMenuItem[] = [
    {
        label: 'Dashboard',
        iconKey: 'dashboard',
        active: false,
        route: '/dashboard',
    },
];

/** Menu entries Dealers and Dealer Admins do not see */
export const NAVBAR_DEALER_HIDDEN_SUB_ITEMS: string[] = [
    'Dealers',
    'Users',
    'Reports',
    'Templates',
    'Tools',
    'Programmatic',
];

/** Top-level menus Dealers and Dealer Admins do not see */
export const NAVBAR_DEALER_HIDDEN_MENUS: string[] = ['System'];
