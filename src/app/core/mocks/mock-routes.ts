/** Local Imports */
import { APP_SWITCHER_MOCK_ROUTES } from './app-switcher.mock';
import { ADMIN_TOOLS_MOCK_ROUTES } from './admin-tools.mock';
import { ADVERTISER_SCRAPE_MOCK_ROUTES } from './advertiser-scrape.mock';
import { CHECKLIST_TEMPLATES_MOCK_ROUTES } from './checklist-templates.mock';
import { CONTENT_SCAN_MOCK_ROUTES } from './content-scan.mock';
import { CONTENT_SCHEDULES_MOCK_ROUTES } from './content-schedules.mock';
import { DEALER_ADMIN_TABS_MOCK_ROUTES } from './dealer-admin-tabs.mock';
import { DEALER_DASHBOARD_MOCK_ROUTES } from './dealer-dashboard.mock';
import { DEALER_LOCATOR_MOCK_ROUTES } from './dealer-locator.mock';
import { DEMO_SCREENS_MOCK_ROUTES } from './demo-screens.mock';
import { DEVICES_MOCK_ROUTES } from './devices.mock';
import { EXTERNAL_MOCK_ROUTES } from './external.mock';
import { INSTALLATIONS_MOCK_ROUTES } from './installations.mock';
import { MEDIA_OWNERSHIP_MOCK_ROUTES } from './media-ownership.mock';
import { MEDIA_MOCK_ROUTES } from './media.mock';
import { MISC_MOCK_ROUTES } from './misc.mock';
import { MockRoute } from './mock-backend.types';
import { PEOPLE_MOCK_ROUTES } from './people.mock';
import { PLAYLISTS_MOCK_ROUTES } from './playlists.mock';
import { PROGRAMMATIC_MOCK_ROUTES } from './programmatic.mock';
import { TAGS_MOCK_ROUTES } from './tags.mock';
import { WIDGETS_MOCK_ROUTES } from './widgets.mock';

/** Every mock route, in match order. Domain route arrays are spread in here. */
export const MOCK_ROUTES: MockRoute[] = [
    ...APP_SWITCHER_MOCK_ROUTES,
    ...ADMIN_TOOLS_MOCK_ROUTES,
    ...PROGRAMMATIC_MOCK_ROUTES,
    ...TAGS_MOCK_ROUTES,
    ...WIDGETS_MOCK_ROUTES,
    ...DEALER_DASHBOARD_MOCK_ROUTES,
    ...DEALER_ADMIN_TABS_MOCK_ROUTES,
    ...DEALER_LOCATOR_MOCK_ROUTES,
    ...ADVERTISER_SCRAPE_MOCK_ROUTES,
    ...CONTENT_SCAN_MOCK_ROUTES,
    ...CONTENT_SCHEDULES_MOCK_ROUTES,
    ...MEDIA_OWNERSHIP_MOCK_ROUTES,
    ...PEOPLE_MOCK_ROUTES,
    ...CHECKLIST_TEMPLATES_MOCK_ROUTES,
    ...DEMO_SCREENS_MOCK_ROUTES,
    ...DEVICES_MOCK_ROUTES,
    ...INSTALLATIONS_MOCK_ROUTES,
    ...PLAYLISTS_MOCK_ROUTES,
    ...MEDIA_MOCK_ROUTES,
    ...MISC_MOCK_ROUTES,
    ...EXTERNAL_MOCK_ROUTES,
];
