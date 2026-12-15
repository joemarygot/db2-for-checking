import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { authGuard, AuthService, canDeactivateGuard, guestGuard, superAdminOnlyGuard } from '@core';
import { BlockComponent, CheckSessionComponent, LoginComponent } from '@features/auth';

/** Local Imports */
import {
    ActivityLogsComponent,
    ChannelLibraryComponent,
    ChannelsComponent,
    ComingSoonComponent,
    CreateChannelComponent,
    CreateCollectionComponent,
    CreateHostComponent,
    CreatePlaylistComponent,
    CreateScreenComponent,
    CreateUserComponent,
    CreateWidgetComponent,
    DashboardComponent,
    DealerAdvertiserProfileComponent,
    DealerAdvertisersComponent,
    DealerLocatorComponent,
    DealersComponent,
    HostsComponent,
    InstallationsComponent,
    LicensesComponent,
    LocatorComponent,
    MediaLibraryComponent,
    PlaylistsComponent,
    ProfileSettingsComponent,
    ProgrammaticComponent,
    ScreensComponent,
    SingleChannelComponent,
    SingleChannelContentComponent,
    SingleDealerComponent,
    SingleHostComponent,
    SingleLicenseComponent,
    SingleMediaLibraryComponent,
    SinglePlaylistComponent,
    SingleScreenComponent,
    SingleTemplateComponent,
    SingleUserComponent,
    TagsComponent,
    TemplateEditorComponent,
    TemplatesComponent,
    ToolsComponent,
    UsersComponent,
    WidgetFeedsComponent,
    WidgetsComponent,
} from '@features';
import { MainLayoutComponent } from '@layouts/main-layout/main-layout.component';

/**
 * Matches a route only for Dealers and Dealer Admins, who get their own version of some pages.
 */
const dealerViewGuard = () => {
    const role = inject(AuthService).getUserTraits()?.data?.roleName;
    return role === 'Dealer' || role === 'Dealer Admin';
};

/**
 * Restriction guard to prevent Dealers and Dealer Admins from accessing users management.
 */
const dealerRestrictionGuard = () => {
    const role = inject(AuthService).getUserTraits()?.data?.roleName;
    return role === 'Dealer' || role === 'Dealer Admin'
        ? inject(Router).createUrlTree(['/dashboard'])
        : true;
};

export const routes: Routes = [
    {
        path: 'login',
        component: LoginComponent,
        canMatch: [guestGuard],
    },
    {
        path: 'block',
        component: BlockComponent,
    },
    {
        path: 'users/create',
        component: CreateUserComponent,
        canMatch: [authGuard, dealerRestrictionGuard],
    },
    {
        path: 'hosts/create',
        component: CreateHostComponent,
        canMatch: [authGuard],
    },
    {
        path: '',
        component: MainLayoutComponent,
        children: [
            { path: 'dashboard', component: DashboardComponent },
            /** Own-account settings: outside `/users` so dealer guards on user management never apply. */
            { path: 'profile-settings', component: ProfileSettingsComponent },
            {
                path: 'dealers',
                canMatch: [dealerRestrictionGuard],
                children: [
                    { path: '', component: DealersComponent },
                    { path: ':id', component: SingleDealerComponent },
                ],
            },
            {
                path: 'licenses',
                children: [
                    { path: '', component: LicensesComponent },
                    { path: ':id', component: SingleLicenseComponent },
                ],
            },
            {
                path: 'hosts',
                children: [
                    { path: '', component: HostsComponent },
                    { path: ':id', component: SingleHostComponent },
                ],
            },
            {
                path: 'screens',
                children: [
                    { path: '', component: ScreensComponent },
                    {
                        path: 'create',
                        component: CreateScreenComponent,
                        canMatch: [dealerRestrictionGuard],
                        canDeactivate: [canDeactivateGuard],
                    },
                    { path: ':id', component: SingleScreenComponent },
                ],
            },
            {
                path: 'advertisers',
                children: [
                    { path: '', component: DealerAdvertisersComponent },
                    { path: 'create', redirectTo: '', pathMatch: 'full' },
                    { path: ':id', component: DealerAdvertiserProfileComponent },
                ],
            },
            {
                path: 'locator',
                component: DealerLocatorComponent,
                canMatch: [dealerViewGuard],
            },
            {
                path: 'locator',
                component: LocatorComponent,
            },
            {
                path: 'installations',
                component: InstallationsComponent,
            },
            {
                path: 'tags',
                component: TagsComponent,
                canMatch: [authGuard],
            },
            {
                path: 'widgets',
                canMatch: [authGuard],
                children: [
                    { path: '', component: WidgetsComponent },
                    { path: 'create', component: CreateWidgetComponent },
                    { path: 'feeds/:feedId/edit', component: CreateWidgetComponent },
                    { path: ':kind', component: WidgetFeedsComponent },
                ],
            },
            {
                path: 'reports',
                component: ComingSoonComponent,
                canMatch: [authGuard, dealerRestrictionGuard],
            },
            {
                path: 'tools',
                component: ToolsComponent,
                canMatch: [authGuard, dealerRestrictionGuard, superAdminOnlyGuard],
            },
            {
                path: 'programmatic',
                component: ProgrammaticComponent,
                canMatch: [authGuard, dealerRestrictionGuard, superAdminOnlyGuard],
            },
            {
                path: 'activity-logs',
                component: ActivityLogsComponent,
            },
            {
                path: 'templates',
                canMatch: [dealerRestrictionGuard],
                children: [
                    { path: '', component: TemplatesComponent },
                    {
                        path: 'create',
                        component: TemplateEditorComponent,
                        canDeactivate: [canDeactivateGuard],
                    },
                    { path: ':id', component: SingleTemplateComponent },
                ],
            },
            {
                path: 'channel-library',
                children: [
                    { path: '', component: ChannelLibraryComponent },
                    { path: ':id', component: SingleChannelContentComponent },
                ],
            },
            {
                path: 'channels',
                children: [
                    { path: '', component: ChannelsComponent },
                    /**
                     * The real create-channel wizard, so it carries `dealerRestrictionGuard`
                     * directly — the guard could not be applied while this was a `redirectTo`
                     * stub, since Angular rejects combining the two (NG04014).
                     */
                    {
                        path: 'create-channel',
                        component: CreateChannelComponent,
                        canMatch: [dealerRestrictionGuard],
                        canDeactivate: [canDeactivateGuard],
                    },
                    {
                        path: 'create-collection',
                        component: CreateCollectionComponent,
                        canMatch: [dealerRestrictionGuard],
                        canDeactivate: [canDeactivateGuard],
                    },
                    { path: ':id', component: SingleChannelComponent },
                ],
            },
            {
                path: 'media-library',
                children: [
                    {
                        path: '',
                        component: MediaLibraryComponent,
                    },
                    {
                        path: ':id',
                        component: SingleMediaLibraryComponent,
                    },
                ],
            },
            {
                path: 'users',
                children: [
                    {
                        path: 'profile-settings',
                        redirectTo: '/profile-settings',
                        pathMatch: 'full',
                    },
                    {
                        path: '',
                        component: UsersComponent,
                        canMatch: [dealerRestrictionGuard],
                    },
                    {
                        path: ':id',
                        component: SingleUserComponent,
                        canMatch: [superAdminOnlyGuard],
                    },
                ],
            },
            {
                path: 'playlists',
                children: [
                    {
                        path: '',
                        component: PlaylistsComponent,
                    },
                    {
                        path: 'create',
                        component: CreatePlaylistComponent,
                        data: { overflowHidden: true },
                    },
                    {
                        path: ':id',
                        component: SinglePlaylistComponent,
                    },
                ],
            },
            { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
        ],
        canMatch: [authGuard],
    },
    {
        path: '',
        component: LoginComponent,
        canMatch: [guestGuard],
    },
    {
        path: '',
        component: CheckSessionComponent,
        pathMatch: 'full',
    },
    {
        path: '**',
        component: CheckSessionComponent,
    },
];
