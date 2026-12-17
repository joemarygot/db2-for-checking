/** Local Imports */
import { UIBusiness, UINavItem } from './businesses.interfaces';

/** Links of the side navigation. */
export const NAV_ITEMS: UINavItem[] = [
    { id: 'business', label: 'Business', icon: 'users' },
    { id: 'franchisees', label: 'Franchisees', icon: 'store' },
    { id: 'proposals', label: 'Proposals', icon: 'file' },
    { id: 'services', label: 'Services', icon: 'cubes' },
    { id: 'templates', label: 'Templates', icon: 'layout' },
    { id: 'users', label: 'Users', icon: 'user' },
];

/** Total businesses in the account. Dummy value. */
export const TOTAL_BUSINESSES = 537;

/** Made-up businesses for the placeholder table. */
export const DUMMY_BUSINESSES: UIBusiness[] = [
    { id: 'b1', name: 'Ironclad Fitness Club', location: '1420 E Sunshine St, Springfield, MO 65804', createdBy: 'Riley Franchisee', proposals: 1 },
    { id: 'b2', name: 'Bright Path Family Dental', location: '2210 S Glenstone Ave, Springfield, MO 65804', createdBy: 'Riley Franchisee', proposals: 1 },
    { id: 'b3', name: 'Maple Grove Cosmetic Dentistry', location: '905 E Battlefield Rd, Springfield, MO 65807', createdBy: 'Riley Franchisee', proposals: 1 },
    { id: 'b4', name: 'Ozark Smiles Dental Studio', location: '3115 S National Ave, Springfield, MO 65807', createdBy: 'Riley Franchisee', proposals: 1 },
    { id: 'b5', name: 'Harbor Light Bakery', location: '812 S Charles St, Baltimore, MD 21230', createdBy: 'Jordan Lee', proposals: 1 },
    { id: 'b6', name: 'Lone Oak Print & Sign', location: '4410 Fredericksburg Rd, San Antonio, TX 78201', createdBy: 'Jordan Lee', proposals: 2 },
    { id: 'b7', name: 'Lone Oak Print Studio', location: '4410 Fredericksburg Rd, San Antonio, TX 78201', createdBy: 'Jordan Lee', proposals: 1 },
    { id: 'b8', name: 'Shine Auto Detailing', location: '1508 S Main St, Joplin, MO 64804', createdBy: 'Riley Franchisee', proposals: 2 },
    { id: 'b9', name: 'Cinnamon Swirl Café', location: '2611 Bardstown Rd, Louisville, KY 40205', createdBy: 'Jordan Lee', proposals: 1 },
    { id: 'b10', name: 'Crispy Corner', location: '7320 Culebra Rd, San Antonio, TX 78251', createdBy: 'Riley Franchisee', proposals: 1 },
    { id: 'b11', name: 'Crispy Corner Express', location: '7320 Culebra Rd, San Antonio, TX 78251', createdBy: 'Riley Franchisee', proposals: 1 },
    { id: 'b12', name: 'Summit Ridge Pet Clinic', location: '650 W Republic Rd, Springfield, MO 65807', createdBy: 'Morgan Patel', proposals: 3 },
    { id: 'b13', name: 'Bluebird Florist', location: '118 N Jefferson Ave, Springfield, MO 65806', createdBy: 'Morgan Patel', proposals: 0 },
    { id: 'b14', name: 'Copperline HVAC', location: '5502 Mapleridge Dr, Louisville, KY 40219', createdBy: 'Jordan Lee', proposals: 1 },
];
