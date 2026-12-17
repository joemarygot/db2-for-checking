/** Local Imports */
import { IconName } from '../../shared/icon/icon.constants';

/** One link in the side navigation. */
export interface UINavItem {
    /** Stable id. */
    id: string;
    /** Link label. */
    label: string;
    /** Link icon. */
    icon: IconName;
}

/** One business row in the Businesses Overview table. */
export interface UIBusiness {
    /** Stable id. */
    id: string;
    /** Business name. */
    name: string;
    /** Street address, city, state and ZIP. */
    location: string;
    /** Name of the franchisee or user who added the business. */
    createdBy: string;
    /** Number of proposals made for the business. */
    proposals: number;
}
