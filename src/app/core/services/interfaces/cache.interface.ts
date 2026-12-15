import { ActivityLogsCacheType } from '../activity-logs/activity-logs.interfaces';
import { BusinessCategoryCacheType } from '../business-categories/business-categories.interfaces';
import { ChannelLibraryCacheType } from '../channels/channel-library.interfaces';
import { ChannelCacheType } from '../channels/channel.interfaces';
import { DealerAdminTabsCacheType } from '../dealer/dealer-admin-tabs.interfaces';
import { DealerCacheType } from '../dealer/dealer.interface';
import { DraftCacheType } from '../drafts/drafts.interfaces';
import { ApiHostLocation } from '../hosts/hosts.interfaces';
import { LicensesCacheType } from '../licenses/licenses.interfaces';
import { AssetStats, MediaLibraryCacheType } from '../media-library/media-library.interface';
import { ApiSinglePlaylist } from '../playlists/playlists.interface';
import {
    ApiScreenInfo,
    ScreenCacheType,
    ScreenListCacheType,
    ScreenTypeCacheType,
} from '../screens/screens.interfaces';
import { TemplateZoneCacheType } from '../template-zones/template-zones.interface';
import { TemplateCacheType } from '../templates/templates.interface';
import { UsersCacheType } from '../users/users.interface';
import { ApiGetAllResponse, ApiSingleResponse } from './pagination.interface';

/**
 * Union of all possible response types stored in the application's service-level caches.
 *
 * @description
 * This type acts as a central registry for all domain-specific cache unions
 * (Licenses, Dealers, Users, Hosts). It is used to constrain the `SharedService.getCached`
 * generic method, ensuring that only valid API response types are stored in the
 * centralized observable maps.
 */
export type DashboardCacheType =
    | LicensesCacheType
    | DealerCacheType
    | DealerAdminTabsCacheType
    | UsersCacheType
    | BusinessCategoryCacheType
    | DraftCacheType
    | ScreenTypeCacheType
    | ScreenCacheType
    | ScreenListCacheType
    | ApiSingleResponse<ApiScreenInfo>
    | ApiSingleResponse<ApiSinglePlaylist>
    | TemplateCacheType
    | TemplateZoneCacheType
    | ApiGetAllResponse<ApiHostLocation>
    | AssetStats
    | ChannelLibraryCacheType
    | ChannelCacheType
    | MediaLibraryCacheType
    | ActivityLogsCacheType;
