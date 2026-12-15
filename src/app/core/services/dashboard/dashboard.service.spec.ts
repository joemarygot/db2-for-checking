import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import type { MockedObject } from 'vitest';

import {
    ApiDashboardContents,
    ApiDashboardDealers,
    ApiDashboardGlobal,
    ApiDashboardHosts,
    ApiDashboardLicenses,
    ApiDashboardRaspi,
    ApiDashboardTopDealer,
    ApiDashboardUsers,
} from './dashboard.interfaces';
import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
    let service: DashboardService;
    let httpClientMock: MockedObject<HttpClient>;

    beforeEach(() => {
        const spy = {
            get: vi.fn().mockName('HttpClient.get'),
        };

        TestBed.configureTestingModule({
            providers: [DashboardService, { provide: HttpClient, useValue: spy }],
        });

        service = TestBed.inject(DashboardService);
        httpClientMock = TestBed.inject(HttpClient) as MockedObject<HttpClient>;
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    describe('getDealers', () => {
        it('should call GET /api/dashboard/dealers and return Observable<ApiDashboardDealers>', () => {
            const mockDealersData: ApiDashboardDealers = {
                totalDealers: { thisWeek: 12, lastWeek: 10, twoWeeksAgo: 8, overall: 42 },
                activeDealers: { thisWeek: 9, lastWeek: 7, twoWeeksAgo: 6, overall: 28 },
                inactiveDealers: { thisWeek: 3, lastWeek: 3, twoWeeksAgo: 2, overall: 14 },
            };

            httpClientMock.get.mockReturnValue(of(mockDealersData));

            service.getDealers().subscribe((result) => {
                expect(result).toEqual(mockDealersData);
            });

            expect(httpClientMock.get).toHaveBeenCalledWith('/api/dashboard/dealers');
            expect(httpClientMock.get).toHaveBeenCalledTimes(1);
        });
    });

    describe('getLicenses', () => {
        it('should call GET /api/dashboard/licenses and return Observable<ApiDashboardLicenses>', () => {
            const mockLicensesData: ApiDashboardLicenses = {
                totalLicenses: { thisWeek: 42, lastWeek: 31, twoWeeksAgo: 20, overall: 310 },
                totalAds: { thisWeek: 20, lastWeek: 15, twoWeeksAgo: 10, overall: 150 },
                totalMenu: { thisWeek: 15, lastWeek: 12, twoWeeksAgo: 8, overall: 120 },
                totalClosed: { thisWeek: 5, lastWeek: 3, twoWeeksAgo: 2, overall: 30 },
                totalUnassigned: { thisWeek: 2, lastWeek: 1, twoWeeksAgo: 0, overall: 10 },
                playerUi: {
                    appDescription: 'The application for NCompass TV Player Server',
                    currentVersion: '3.0.48',
                    dateCreated: '2024-05-21T01:23:26+00:00',
                    dateUpdated: null,
                },
                playerServer: {
                    appDescription: 'The player server for NCompassTV',
                    currentVersion: '2.9.43',
                    dateCreated: '2024-05-21T01:22:39+00:00',
                    dateUpdated: null,
                },
            };

            httpClientMock.get.mockReturnValue(of(mockLicensesData));

            service.getLicenses().subscribe((result) => {
                expect(result).toEqual(mockLicensesData);
            });

            expect(httpClientMock.get).toHaveBeenCalledWith('/api/dashboard/licenses');
            expect(httpClientMock.get).toHaveBeenCalledTimes(1);
        });
    });

    describe('getUsers', () => {
        it('should call GET /api/dashboard/users and return Observable<ApiDashboardUsers>', () => {
            const mockUsersData: ApiDashboardUsers = {
                all: { thisWeek: 20, lastWeek: 15, twoWeeksAgo: 10, overall: 150 },
                superAdmin: { thisWeek: 2, lastWeek: 1, twoWeeksAgo: 1, overall: 5 },
                dealer: { thisWeek: 5, lastWeek: 4, twoWeeksAgo: 3, overall: 20 },
                host: { thisWeek: 3, lastWeek: 2, twoWeeksAgo: 1, overall: 10 },
                advertiser: { thisWeek: 2, lastWeek: 1, twoWeeksAgo: 1, overall: 8 },
                subDealer: { thisWeek: 1, lastWeek: 1, twoWeeksAgo: 0, overall: 3 },
                dealerAdmin: { thisWeek: 2, lastWeek: 2, twoWeeksAgo: 1, overall: 6 },
                technicalSupport: { thisWeek: 1, lastWeek: 0, twoWeeksAgo: 0, overall: 2 },
            };

            httpClientMock.get.mockReturnValue(of(mockUsersData));

            service.getUsers().subscribe((result) => {
                expect(result).toEqual(mockUsersData);
            });

            expect(httpClientMock.get).toHaveBeenCalledWith('/api/dashboard/users');
            expect(httpClientMock.get).toHaveBeenCalledTimes(1);
        });
    });

    describe('getHosts', () => {
        it('should call GET /api/dashboard/hosts and return Observable<ApiDashboardHosts>', () => {
            const mockHostsData: ApiDashboardHosts = {
                totalHosts: { thisWeek: 100, lastWeek: 83, twoWeeksAgo: 55, overall: 200 },
                activeHosts: { thisWeek: 50, lastWeek: 42, twoWeeksAgo: 28, overall: 100 },
                inactiveHosts: { thisWeek: 10, lastWeek: 8, twoWeeksAgo: 6, overall: 20 },
            };

            httpClientMock.get.mockReturnValue(of(mockHostsData));

            service.getHosts().subscribe((result) => {
                expect(result).toEqual(mockHostsData);
            });

            expect(httpClientMock.get).toHaveBeenCalledWith('/api/dashboard/hosts');
            expect(httpClientMock.get).toHaveBeenCalledTimes(1);
        });
    });

    describe('getContents', () => {
        it('should call GET /api/dashboard/contents and return Observable<ApiDashboardContents>', () => {
            const mockContentsData: ApiDashboardContents = {
                totalContents: { thisWeek: 20, lastWeek: 15, twoWeeksAgo: 10, overall: 150 },
                totalImages: { thisWeek: 15, lastWeek: 12, twoWeeksAgo: 8, overall: 120 },
                totalVideos: { thisWeek: 5, lastWeek: 3, twoWeeksAgo: 2, overall: 30 },
            };

            httpClientMock.get.mockReturnValue(of(mockContentsData));

            service.getContents().subscribe((result) => {
                expect(result).toEqual(mockContentsData);
            });

            expect(httpClientMock.get).toHaveBeenCalledWith('/api/dashboard/contents');
            expect(httpClientMock.get).toHaveBeenCalledTimes(1);
        });
    });

    describe('getGlobal', () => {
        it('should call GET /api/dashboard/global and return Observable<ApiDashboardGlobal>', () => {
            const mockGlobalData: ApiDashboardGlobal = {
                dealers: {
                    totalDealers: { thisWeek: 12, lastWeek: 10, twoWeeksAgo: 8, overall: 42 },
                    activeDealers: { thisWeek: 9, lastWeek: 7, twoWeeksAgo: 6, overall: 28 },
                    inactiveDealers: { thisWeek: 3, lastWeek: 3, twoWeeksAgo: 2, overall: 14 },
                },
                advertisers: {
                    totalAdvertisers: { thisWeek: 6, lastWeek: 4, twoWeeksAgo: 3, overall: 25 },
                    activeAdvertisers: { thisWeek: 5, lastWeek: 3, twoWeeksAgo: 2, overall: 18 },
                    inactiveAdvertisers: { thisWeek: 1, lastWeek: 1, twoWeeksAgo: 1, overall: 7 },
                },
                licenses: {
                    totalLicenses: { thisWeek: 42, lastWeek: 31, twoWeeksAgo: 20, overall: 310 },
                    totalAds: { thisWeek: 20, lastWeek: 15, twoWeeksAgo: 10, overall: 150 },
                    totalMenu: { thisWeek: 15, lastWeek: 12, twoWeeksAgo: 8, overall: 120 },
                    totalClosed: { thisWeek: 5, lastWeek: 3, twoWeeksAgo: 2, overall: 30 },
                    totalUnassigned: { thisWeek: 2, lastWeek: 1, twoWeeksAgo: 0, overall: 10 },
                    playerUi: {
                        appDescription: 'The application for NCompass TV Player Server',
                        currentVersion: '3.0.48',
                        dateCreated: '2024-05-21T01:23:26+00:00',
                        dateUpdated: null,
                    },
                    playerServer: {
                        appDescription: 'The player server for NCompassTV',
                        currentVersion: '2.9.43',
                        dateCreated: '2024-05-21T01:22:39+00:00',
                        dateUpdated: null,
                    },
                },
                users: {
                    all: { thisWeek: 20, lastWeek: 15, twoWeeksAgo: 10, overall: 150 },
                    superAdmin: { thisWeek: 2, lastWeek: 1, twoWeeksAgo: 1, overall: 5 },
                    dealer: { thisWeek: 5, lastWeek: 4, twoWeeksAgo: 3, overall: 20 },
                    host: { thisWeek: 3, lastWeek: 2, twoWeeksAgo: 1, overall: 10 },
                    advertiser: { thisWeek: 2, lastWeek: 1, twoWeeksAgo: 1, overall: 8 },
                    subDealer: { thisWeek: 1, lastWeek: 1, twoWeeksAgo: 0, overall: 3 },
                    dealerAdmin: { thisWeek: 2, lastWeek: 2, twoWeeksAgo: 1, overall: 6 },
                    technicalSupport: { thisWeek: 1, lastWeek: 0, twoWeeksAgo: 0, overall: 2 },
                },
                hosts: {
                    totalHosts: { thisWeek: 100, lastWeek: 83, twoWeeksAgo: 55, overall: 200 },
                    activeHosts: { thisWeek: 50, lastWeek: 42, twoWeeksAgo: 28, overall: 100 },
                    inactiveHosts: { thisWeek: 10, lastWeek: 8, twoWeeksAgo: 6, overall: 20 },
                },
                contents: {
                    totalContents: { thisWeek: 20, lastWeek: 15, twoWeeksAgo: 10, overall: 150 },
                    totalImages: { thisWeek: 15, lastWeek: 12, twoWeeksAgo: 8, overall: 120 },
                    totalVideos: { thisWeek: 5, lastWeek: 3, twoWeeksAgo: 2, overall: 30 },
                },
                installations: {
                    overall: 80,
                    thisMonth: 6,
                    nextMonth: 4,
                    lastMonth: 9,
                    threeMonthsAgo: 7,
                },
            };

            httpClientMock.get.mockReturnValue(of(mockGlobalData));

            service.getGlobal().subscribe((result) => {
                expect(result).toEqual(mockGlobalData);
            });

            expect(httpClientMock.get).toHaveBeenCalledWith('/api/dashboard/global');
            expect(httpClientMock.get).toHaveBeenCalledTimes(1);
        });
    });

    describe('getTopDealers', () => {
        it('[NTV-760 AC2.1] calls GET /api/dashboard/top-dealers and unwraps the ranked rows', () => {
            const rows: ApiDashboardTopDealer[] = [
                {
                    rank: 1,
                    dealerName: 'Alpha',
                    activeLicenseCount: 6,
                    percentage: 60,
                    dealerId: 'd-1',
                },
                {
                    rank: 2,
                    dealerName: 'Bravo',
                    activeLicenseCount: 4,
                    percentage: 40,
                    dealerId: 'd-2',
                },
            ];
            let result: ApiDashboardTopDealer[] | undefined;

            httpClientMock.get.mockReturnValue(of({ data: rows }));

            service.getTopDealers().subscribe((value) => (result = value));

            expect(httpClientMock.get).toHaveBeenCalledWith('/api/dashboard/top-dealers');
            expect(httpClientMock.get).toHaveBeenCalledTimes(1);
            expect(result).toEqual(rows);
        });

        it('[E1] returns an empty list when the response has no data', () => {
            let result: ApiDashboardTopDealer[] | undefined;

            httpClientMock.get.mockReturnValue(of({}));

            service.getTopDealers().subscribe((value) => (result = value));

            expect(result).toEqual([]);
        });
    });
});
