import { Routes } from '@angular/router';
import { authGuard, guestGuard } from '@core';
import { BlockComponent, CheckSessionComponent, LoginComponent } from '@features/auth';

/** Local Imports */
import { DashboardComponent } from '@features/dashboard/dashboard.component';
import { MainLayoutComponent } from '@layouts/main-layout/main-layout.component';

/** Demo build: only sign-in and the dashboard; any other address goes back to the dashboard. */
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
        path: '',
        component: MainLayoutComponent,
        children: [
            { path: 'dashboard', component: DashboardComponent },
            { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
            { path: '**', redirectTo: 'dashboard' },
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
