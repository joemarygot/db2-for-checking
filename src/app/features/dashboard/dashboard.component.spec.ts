/** Angular Imports */
import { CUSTOM_ELEMENTS_SCHEMA, provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

/** Third Party Imports */
import { EMPTY, of, Subject, throwError } from 'rxjs';

/** Core Imports */
import {
    AuthService,
    DashboardService,
    DealerService,
    HostsService,
    LicensesService,
    MediaLibraryService,
    UsersService,
} from '@core';
import { ApiDashboardTopDealer } from '@core/services/dashboard/dashboard.interfaces';

/** Shared Imports */
import { Logger } from '@shared/utils';

/** Local Imports */
import { ActivityLogsService } from '@core/services/activity-logs/activity-logs.service';
import { DashboardComponent } from './dashboard.component';

describe('DashboardComponent', () => {
    let component: DashboardComponent;
    let fixture: ComponentFixture<DashboardComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [DashboardComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(DashboardComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});

describe('DashboardComponent — Top Dealers card', () => {
    let fixture: ComponentFixture<DashboardComponent>;
    let component: DashboardComponent;
    let host: HTMLElement;
    let routerMock: { navigate: ReturnType<typeof vi.fn> };
    let dashboardServiceMock: {
        getGlobal: ReturnType<typeof vi.fn>;
        getRaspi: ReturnType<typeof vi.fn>;
        getGraph: ReturnType<typeof vi.fn>;
        getTopDealers: ReturnType<typeof vi.fn>;
    };

    /** Accent (NTV Orange) main token, `#D10334`. */
    const ACCENT_MAIN_RGB: string = 'rgb(209, 3, 52)';

    /** Success main token, `#3ADB30` (Figma percentage/arrow green). */
    const SUCCESS_MAIN_RGB: string = 'rgb(58, 219, 48)';

    /** Legacy green brand colours the card used before this ticket. */
    const GREEN_RGBS: string[] = ['rgb(141, 203, 44)', 'rgb(242, 249, 235)'];

    const adminTraits = {
        data: {
            userId: 'u-1',
            firstName: 'Ada',
            lastName: 'Admin',
            roleCode: 'super_admin',
            roleName: 'Super Admin',
            clientTypeName: 'Admin',
        },
    };

    /**
     * Builds a ranked row as returned by `GET /api/dashboard/top-dealers`.
     */
    const dealer = (
        rank: number,
        name: string,
        activeLicenseCount: number,
        percentage: number,
        dealerId?: string,
    ): ApiDashboardTopDealer => ({
        rank,
        dealerName: name,
        activeLicenseCount,
        percentage,
        dealerId,
    });

    const query = (testId: string): HTMLElement | null =>
        host.querySelector(`[data-testid="${testId}"]`);

    const queryAll = (testId: string): HTMLElement[] =>
        Array.from(host.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`));

    const rowText = (row: HTMLElement, selector: string): string =>
        row.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

    const render = async (dealers: ApiDashboardTopDealer[]): Promise<void> => {
        dashboardServiceMock.getTopDealers.mockReturnValue(of(dealers));

        fixture = TestBed.createComponent(DashboardComponent);
        component = fixture.componentInstance;
        host = fixture.nativeElement;
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    };

    beforeEach(async () => {
        routerMock = { navigate: vi.fn().mockResolvedValue(true) };
        dashboardServiceMock = {
            getGlobal: vi.fn().mockReturnValue(EMPTY),
            getRaspi: vi.fn().mockReturnValue(of({ data: [] })),
            getGraph: vi.fn().mockReturnValue(EMPTY),
            getTopDealers: vi.fn(),
        };

        await TestBed.configureTestingModule({
            imports: [DashboardComponent],
            providers: [
                provideZonelessChangeDetection(),
                { provide: Router, useValue: routerMock },
                { provide: AuthService, useValue: { userTraits: signal(adminTraits) } },
                { provide: DealerService, useValue: { clearCache: vi.fn() } },
                { provide: DashboardService, useValue: dashboardServiceMock },
                { provide: HostsService, useValue: { clearCache: vi.fn() } },
                { provide: LicensesService, useValue: { clearCache: vi.fn() } },
                { provide: UsersService, useValue: { clearCache: vi.fn() } },
                {
                    provide: ActivityLogsService,
                    useValue: { getFeed: vi.fn().mockReturnValue(EMPTY) },
                },
                {
                    provide: MediaLibraryService,
                    useValue: { getContents: vi.fn().mockReturnValue(EMPTY) },
                },
            ],
        })
            .overrideComponent(DashboardComponent, {
                set: { imports: [], schemas: [CUSTOM_ELEMENTS_SCHEMA] },
            })
            .compileComponents();
    });

    it('[NTV-760 AC1.1] renders the Top Dealers card for an admin', async () => {
        await render([dealer(1, 'Alpha', 5, 100)]);

        expect(query('top-dealers-card')).not.toBeNull();
    });

    it('[NTV-760 AC1.2] titles the card "Top Dealers"', async () => {
        await render([dealer(1, 'Alpha', 5, 100)]);

        expect(query('top-dealers-card')?.querySelector('h3')?.textContent?.trim()).toBe(
            'Top Dealers',
        );
    });

    it('loads the card from GET /api/dashboard/top-dealers', async () => {
        await render([dealer(1, 'Alpha', 5, 100)]);

        expect(dashboardServiceMock.getTopDealers).toHaveBeenCalledTimes(1);
    });

    it("[NTV-760 AC2.1] maps each dealer's API percentage to a 0–1 share", async () => {
        await render([
            dealer(1, 'Bravo', 50, 50),
            dealer(2, 'Alpha', 30, 30),
            dealer(3, 'Charlie', 20, 20),
        ]);

        const shares = Object.fromEntries(component.topDealers().map((d) => [d.name, d.share]));
        expect(shares['Bravo']).toBeCloseTo(0.5);
        expect(shares['Alpha']).toBeCloseTo(0.3);
        expect(shares['Charlie']).toBeCloseTo(0.2);
    });

    it('[NTV-760 AC2.4] lists dealers in the order the API ranks them', async () => {
        await render([
            dealer(1, 'Bravo', 9, 47.4),
            dealer(2, 'Delta', 6, 31.6),
            dealer(3, 'Alpha', 3, 15.8),
            dealer(4, 'Charlie', 1, 5.2),
        ]);

        expect(
            queryAll('top-dealers-item').map((row) => rowText(row, '.top-dealers__item-name')),
        ).toEqual(['1 Bravo', '2 Delta', '3 Alpha', '4 Charlie']);
    });

    it('[NTV-760 AC3.1] lists only the top 10 of 12 dealers', async () => {
        const dealers = Array.from({ length: 12 }, (_, i) =>
            dealer(i + 1, `Dealer ${i + 1}`, 12 - i, 12 - i),
        );
        await render(dealers);

        const names = queryAll('top-dealers-item').map((row) =>
            rowText(row, '.top-dealers__item-name'),
        );
        expect(names.length).toBe(10);
        expect(names[0]).toBe('1 Dealer 1');
        expect(names[9]).toBe('10 Dealer 10');
    });

    it('shows rank, name, percentage and a button per row', async () => {
        await render([dealer(1, 'Alpha', 1200, 95.27), dealer(2, 'Bravo', 40, 4.73)]);

        const rows = queryAll('top-dealers-item');
        expect(rows.length).toBe(2);

        expect(rowText(rows[0], '.top-dealers__item-rank')).toBe('1');
        expect(rowText(rows[0], '.top-dealers__item-name')).toContain('Alpha');
        expect(rowText(rows[0], '.top-dealers__item-percentage')).toBe(
            `${(95.27).toLocaleString()}%`,
        );
        expect(
            rows[0].querySelector('button[data-testid="top-dealers-item-button"]'),
        ).not.toBeNull();

        expect(rowText(rows[1], '.top-dealers__item-rank')).toBe('2');
        expect(rowText(rows[1], '.top-dealers__item-name')).toContain('Bravo');
        expect(rowText(rows[1], '.top-dealers__item-percentage')).toBe(
            `${(4.73).toLocaleString()}%`,
        );
        expect(
            rows[1].querySelector('button[data-testid="top-dealers-item-button"]'),
        ).not.toBeNull();
    });

    it('[NTV-760 AC3.2] shows rank, name, active license count and a button per row', async () => {
        await render([dealer(1, 'Alpha', 1200, 95.27, 'd-1'), dealer(2, 'Bravo', 60, 4.73, 'd-2')]);

        const rows = queryAll('top-dealers-item');
        expect(rows.length).toBe(2);

        const expected: Array<{ rank: string; name: string; count: number }> = [
            { rank: '1', name: 'Alpha', count: 1200 },
            { rank: '2', name: 'Bravo', count: 60 },
        ];
        expected.forEach(({ rank, name, count }, i) => {
            const text = rows[i].textContent?.replace(/\s+/g, ' ') ?? '';
            expect(rowText(rows[i], '.top-dealers__item-rank')).toBe(rank);
            expect(rowText(rows[i], '.top-dealers__item-name')).toContain(name);
            expect(text).toMatch(new RegExp(`\\b(${count}|${count.toLocaleString()})\\b`));
            expect(
                rows[i].querySelector('button[data-testid="top-dealers-item-button"]'),
            ).not.toBeNull();
        });
    });

    it('[NTV-760 AC3.4] lists only the 3 dealers the API returns, ranked 1–3', async () => {
        await render([
            dealer(1, 'Bravo', 6, 60),
            dealer(2, 'Alpha', 3, 30),
            dealer(3, 'Charlie', 1, 10),
        ]);

        expect(
            queryAll('top-dealers-item').map((row) => rowText(row, '.top-dealers__item-name')),
        ).toEqual(['1 Bravo', '2 Alpha', '3 Charlie']);
        expect(query('top-dealers-empty')).toBeNull();
    });

    it('[NTV-760 AC3.3] has no Show More control', async () => {
        const dealers = Array.from({ length: 12 }, (_, i) =>
            dealer(i + 1, `Dealer ${i + 1}`, 12 - i, 12 - i),
        );
        await render(dealers);

        const card = query('top-dealers-card') as HTMLElement;
        const controls = Array.from(card.querySelectorAll('button, a, ntv-button'));
        expect(controls.some((el) => /show\s*more/i.test(el.textContent ?? ''))).toBe(false);
        expect(card.textContent ?? '').not.toMatch(/show\s*more/i);
        expect(queryAll('top-dealers-item-button').length).toBe(10);
    });

    it('[NTV-760 AC4.1] navigates to /dealers/:ownerId on button click', async () => {
        await render([
            dealer(1, 'Alpha', 9, 75, 'owner-alpha'),
            dealer(2, 'Bravo', 3, 25, 'owner-bravo'),
        ]);

        queryAll('top-dealers-item-button')[1].click();

        expect(routerMock.navigate).toHaveBeenCalledTimes(1);
        expect(routerMock.navigate).toHaveBeenCalledWith(['/dealers', 'owner-bravo']);
    });

    it('disables the row button when the API omits the dealer id', async () => {
        await render([dealer(1, 'Alpha', 9, 100)]);

        const button = queryAll('top-dealers-item-button')[0] as HTMLButtonElement;
        expect(button.disabled).toBe(true);

        button.click();
        expect(routerMock.navigate).not.toHaveBeenCalled();
    });

    it('matches Figma colours: success-green percentage and arrow', async () => {
        await render([dealer(1, 'Alpha', 9, 100, 'owner-alpha')]);

        const row = queryAll('top-dealers-item')[0];
        const colourOf = (el: Element | null): string =>
            el ? getComputedStyle(el).color : 'missing';

        expect(colourOf(row.querySelector('.top-dealers__item-percentage'))).toBe(SUCCESS_MAIN_RGB);
        expect(colourOf(row.querySelector('.top-dealers__item-button'))).toBe(SUCCESS_MAIN_RGB);
    });

    it('[NTV-760 AC5.2] no element in the card renders the old green brand colour', async () => {
        await render([dealer(1, 'Alpha', 9, 75), dealer(2, 'Bravo', 3, 25)]);

        const card = query('top-dealers-card') as HTMLElement;
        const elements = [card, ...Array.from(card.querySelectorAll('*'))];
        const greenHits = elements.flatMap((el) => {
            const style = getComputedStyle(el);
            const painted = [
                style.color,
                style.backgroundColor,
                style.borderTopColor,
                style.borderBottomColor,
                style.fill,
            ];
            return painted
                .filter((value) => GREEN_RGBS.some((green) => value.includes(green)))
                .map((value) => `${el.getAttribute('class') || el.tagName}: ${value}`);
        });

        expect(greenHits).toEqual([]);
    });

    it('[E2] does not load top dealers for a non-admin user and keeps the list empty', async () => {
        TestBed.overrideProvider(AuthService, {
            useValue: {
                userTraits: signal({
                    data: {
                        ...adminTraits.data,
                        roleCode: 'dealer',
                        roleName: 'Dealer',
                        clientTypeName: 'Dealer',
                    },
                }),
            },
        });

        await render([dealer(1, 'Alpha', 5, 100, 'd-1')]);

        expect(dashboardServiceMock.getTopDealers).not.toHaveBeenCalled();
        expect(component.topDealers()).toEqual([]);
    });

    it('[E3] logs the error and shows the empty message when the API fails', async () => {
        const loggerSpy = vi.spyOn(Logger, 'error').mockImplementation(() => undefined);
        const failure: Error = new Error('boom');
        dashboardServiceMock.getTopDealers.mockReturnValue(throwError(() => failure));

        fixture = TestBed.createComponent(DashboardComponent);
        component = fixture.componentInstance;
        host = fixture.nativeElement;
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();

        expect(loggerSpy).toHaveBeenCalledWith(
            'DashboardComponent',
            'Error loading top dealers:',
            failure,
        );
        expect(component.topDealers()).toEqual([]);
        expect(query('top-dealers-empty')?.textContent?.trim()).toBe(
            'No dealers with active licenses',
        );
        expect(query('top-dealers-list')).toBeNull();
        loggerSpy.mockRestore();
    });

    it('[E4] shows the empty message and no list when the API returns no dealers', async () => {
        await render([]);

        expect(query('top-dealers-empty')?.textContent?.trim()).toBe(
            'No dealers with active licenses',
        );
        expect(query('top-dealers-list')).toBeNull();
        expect(queryAll('top-dealers-item').length).toBe(0);
    });

    it('[E5] shows 5 skeleton rows and no list or empty message while loading', async () => {
        const pending: Subject<ApiDashboardTopDealer[]> = new Subject<ApiDashboardTopDealer[]>();
        dashboardServiceMock.getTopDealers.mockReturnValue(pending.asObservable());

        fixture = TestBed.createComponent(DashboardComponent);
        component = fixture.componentInstance;
        host = fixture.nativeElement;
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();

        const content = query('top-dealers-content') as HTMLElement;
        expect(content.querySelectorAll('ntv-skeleton').length).toBe(5);
        expect(query('top-dealers-list')).toBeNull();
        expect(query('top-dealers-empty')).toBeNull();

        pending.next([dealer(1, 'Alpha', 5, 100, 'd-1')]);
        pending.complete();
        await fixture.whenStable();
        fixture.detectChanges();

        expect(content.querySelectorAll('ntv-skeleton').length).toBe(0);
        expect(queryAll('top-dealers-item').length).toBe(1);
    });

    it('[E6] maps a blank name to "—" and a missing count or percentage to 0', async () => {
        await render([{ rank: 1, dealerName: '' } as ApiDashboardTopDealer]);

        expect(component.topDealers()).toEqual([
            { dealerId: null, name: '—', activeLicenses: 0, share: 0 },
        ]);
    });

    it('[E7] rounds the percentage to at most 2 decimal places', async () => {
        await render([dealer(1, 'Alpha', 1, 33.3333, 'd-1')]);

        expect(rowText(queryAll('top-dealers-item')[0], '.top-dealers__item-percentage')).toBe(
            `${(33.33).toLocaleString()}%`,
        );
    });

    it('[E8] does not navigate when onTopDealerClick is called with a null id', async () => {
        await render([dealer(1, 'Alpha', 5, 100, 'd-1')]);

        component.onTopDealerClick(null);

        expect(routerMock.navigate).not.toHaveBeenCalled();
    });
});

describe('DashboardComponent — Top Dealers card (NTV-512)', () => {
    let fixture: ComponentFixture<DashboardComponent>;
    let component: DashboardComponent;
    let host: HTMLElement;
    let routerMock: { navigate: ReturnType<typeof vi.fn> };
    let getTopDealers: ReturnType<typeof vi.fn>;

    /** Accent main token, `#D10334`. */
    const ACCENT_MAIN_RGB: string = 'rgb(209, 3, 52)';

    /** Legacy green brand colours, `#8DCB2C` and `#F2F9EB`. */
    const LEGACY_GREEN_RGBS: string[] = ['rgb(141, 203, 44)', 'rgb(242, 249, 235)'];

    /** Signed-in super admin, the only role that sees the card. */
    const ADMIN_TRAITS: { data: Record<string, string> } = {
        data: {
            userId: 'u-1',
            firstName: 'Ada',
            lastName: 'Admin',
            roleCode: 'super_admin',
            roleName: 'Super Admin',
            clientTypeName: 'Admin',
        },
    };

    /** Same user, signed in as a dealer. */
    const DEALER_TRAITS: { data: Record<string, string> } = {
        data: {
            ...ADMIN_TRAITS.data,
            roleCode: 'dealer',
            roleName: 'Dealer',
            clientTypeName: 'Dealer',
        },
    };

    const dealer = (
        rank: number,
        dealerName: string,
        activeLicenseCount: number,
        percentage: number,
        dealerId?: string,
    ): ApiDashboardTopDealer => ({ rank, dealerName, activeLicenseCount, percentage, dealerId });

    const twelveDealers = (): ApiDashboardTopDealer[] =>
        Array.from({ length: 12 }, (_, i: number) =>
            dealer(i + 1, `Dealer ${i + 1}`, 12 - i, 12 - i, `d-${i + 1}`),
        );

    const query = (testId: string): HTMLElement | null =>
        host.querySelector(`[data-testid="${testId}"]`);

    const queryAll = (testId: string): HTMLElement[] =>
        Array.from(host.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`));

    const rowText = (row: HTMLElement, selector: string): string =>
        row.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

    const rowNames = (): string[] =>
        queryAll('top-dealers-item').map((row: HTMLElement) =>
            rowText(row, '.top-dealers__item-name'),
        );

    const configure = async (traits: { data: Record<string, string> }): Promise<void> => {
        await TestBed.configureTestingModule({
            imports: [DashboardComponent],
            providers: [
                provideZonelessChangeDetection(),
                { provide: Router, useValue: routerMock },
                {
                    provide: AuthService,
                    useValue: {
                        userTraits: signal(traits),
                        isRoleReady: signal(true),
                        isDealerScoped: signal(false),
                    },
                },
                { provide: DealerService, useValue: { clearCache: vi.fn() } },
                {
                    provide: DashboardService,
                    useValue: {
                        getGlobal: vi.fn().mockReturnValue(EMPTY),
                        getRaspi: vi.fn().mockReturnValue(of({ data: [] })),
                        getGraph: vi.fn().mockReturnValue(EMPTY),
                        getTopDealers,
                    },
                },
                { provide: HostsService, useValue: { clearCache: vi.fn() } },
                { provide: LicensesService, useValue: { clearCache: vi.fn() } },
                { provide: UsersService, useValue: { clearCache: vi.fn() } },
                {
                    provide: ActivityLogsService,
                    useValue: { getFeed: vi.fn().mockReturnValue(EMPTY) },
                },
                {
                    provide: MediaLibraryService,
                    useValue: { getContents: vi.fn().mockReturnValue(EMPTY) },
                },
            ],
        })
            .overrideComponent(DashboardComponent, {
                set: { imports: [], schemas: [CUSTOM_ELEMENTS_SCHEMA] },
            })
            .compileComponents();
    };

    const create = async (): Promise<void> => {
        fixture = TestBed.createComponent(DashboardComponent);
        component = fixture.componentInstance;
        host = fixture.nativeElement;
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    };

    const render = async (dealers: ApiDashboardTopDealer[]): Promise<void> => {
        getTopDealers.mockReturnValue(of(dealers));
        await create();
    };

    beforeEach(() => {
        routerMock = { navigate: vi.fn().mockResolvedValue(true) };
        getTopDealers = vi.fn();
    });

    describe('as an admin', () => {
        beforeEach(async () => {
            await configure(ADMIN_TRAITS);
        });

        it('[NTV-512 AC1.1] renders the Top Dealers card for an admin', async () => {
            await render([dealer(1, 'Alpha', 5, 100, 'd-1')]);

            expect(query('top-dealers-card')).not.toBeNull();
        });

        it('[NTV-512 AC1.2] titles the card "Top Dealers"', async () => {
            await render([dealer(1, 'Alpha', 5, 100, 'd-1')]);

            const title: Element | null =
                query('top-dealers-card')?.querySelector('.top-dealers__title') ?? null;
            expect(title?.textContent?.trim()).toBe('Top Dealers');
        });

        it("[NTV-512 AC2.1] shows each dealer's API percentage as its share", async () => {
            await render([dealer(1, 'Bravo', 9, 47.4, 'd-1'), dealer(2, 'Alpha', 10, 52.6, 'd-2')]);

            const percentages: string[] = queryAll('top-dealers-item').map((row: HTMLElement) =>
                rowText(row, '.top-dealers__item-percentage'),
            );
            expect(component.topDealers().map((row) => row.share)).toEqual([0.474, 0.526]);
            expect(percentages).toEqual([
                `${(47.4).toLocaleString()}%`,
                `${(52.6).toLocaleString()}%`,
            ]);
        });

        it('[NTV-512 AC2.4] keeps the API ranking order, numbered 1–n', async () => {
            await render([
                dealer(1, 'Bravo', 9, 47.4, 'd-1'),
                dealer(2, 'Delta', 6, 31.6, 'd-2'),
                dealer(3, 'Alpha', 3, 15.8, 'd-3'),
                dealer(4, 'Charlie', 1, 5.2, 'd-4'),
            ]);

            expect(rowNames()).toEqual(['1 Bravo', '2 Delta', '3 Alpha', '4 Charlie']);
        });

        it('[NTV-512 AC3.1] lists only the top 10 of 12 dealers', async () => {
            await render(twelveDealers());

            const names: string[] = rowNames();
            expect(names.length).toBe(10);
            expect(names[0]).toBe('1 Dealer 1');
            expect(names[9]).toBe('10 Dealer 10');
        });

        it('[NTV-512 AC3.2] shows rank, name, active license count and a button per row', async () => {
            await render([
                dealer(1, 'Alpha', 1200, 95.27, 'd-1'),
                dealer(2, 'Bravo', 60, 4.73, 'd-2'),
            ]);

            const rows: HTMLElement[] = queryAll('top-dealers-item');
            const expected: Array<{ rank: string; name: string; count: number }> = [
                { rank: '1', name: 'Alpha', count: 1200 },
                { rank: '2', name: 'Bravo', count: 60 },
            ];

            expect(rows.length).toBe(2);
            expected.forEach(({ rank, name, count }, i: number) => {
                const text: string = rows[i].textContent?.replace(/\s+/g, ' ') ?? '';
                expect(rowText(rows[i], '.top-dealers__item-rank')).toBe(rank);
                expect(rowText(rows[i], '.top-dealers__item-name')).toContain(name);
                expect(text).toMatch(new RegExp(`\\b(${count}|${count.toLocaleString()})\\b`));
                expect(
                    rows[i].querySelector('[data-testid="top-dealers-item-button"]'),
                ).not.toBeNull();
            });
        });

        it('[NTV-512 AC3.3] has no Show More control', async () => {
            await render(twelveDealers());

            const card: HTMLElement = query('top-dealers-card') as HTMLElement;
            expect(card.textContent ?? '').not.toMatch(/show\s*more/i);
            expect(queryAll('top-dealers-item-button').length).toBe(10);
        });

        it('[NTV-512 AC3.4] lists only the 3 dealers returned, ranked 1–3', async () => {
            await render([
                dealer(1, 'Bravo', 6, 60, 'd-1'),
                dealer(2, 'Alpha', 3, 30, 'd-2'),
                dealer(3, 'Charlie', 1, 10, 'd-3'),
            ]);

            expect(rowNames()).toEqual(['1 Bravo', '2 Alpha', '3 Charlie']);
            expect(query('top-dealers-empty')).toBeNull();
        });

        it('[NTV-512 AC3.4b] hides a dealer with 0 active licenses', async () => {
            await render([dealer(1, 'Bravo', 6, 100, 'd-1'), dealer(2, 'Zero', 0, 0, 'd-2')]);

            expect(rowNames()).toEqual(['1 Bravo']);
        });

        it('[NTV-512 AC4.1] navigates to /dealers/:dealerId on button click', async () => {
            await render([
                dealer(1, 'Alpha', 9, 75, 'owner-alpha'),
                dealer(2, 'Bravo', 3, 25, 'owner-bravo'),
            ]);

            queryAll('top-dealers-item-button')[1].click();

            expect(routerMock.navigate).toHaveBeenCalledTimes(1);
            expect(routerMock.navigate).toHaveBeenCalledWith(['/dealers', 'owner-bravo']);
        });

        it('[NTV-512 AC5.2] no element renders the legacy green #8DCB2C / #F2F9EB', async () => {
            await render([dealer(1, 'Alpha', 9, 75, 'd-1'), dealer(2, 'Bravo', 3, 25, 'd-2')]);

            const card: HTMLElement = query('top-dealers-card') as HTMLElement;
            const elements: Element[] = [card, ...Array.from(card.querySelectorAll('*'))];
            const greenHits: string[] = elements.flatMap((el: Element) => {
                const style: CSSStyleDeclaration = getComputedStyle(el);
                const painted: string[] = [
                    style.color,
                    style.backgroundColor,
                    style.borderTopColor,
                    style.borderBottomColor,
                    style.fill,
                ];
                return painted
                    .filter((value: string) =>
                        LEGACY_GREEN_RGBS.some((green: string) => value.includes(green)),
                    )
                    .map((value: string) => `${el.getAttribute('class') || el.tagName}: ${value}`);
            });

            expect(greenHits).toEqual([]);
        });

        it('[NTV-512 AC5.1b] percentage and arrow button use the accent colour', async () => {
            await render([dealer(1, 'Alpha', 9, 100, 'd-1')]);

            const row: HTMLElement = queryAll('top-dealers-item')[0];
            const percentage: Element | null = row.querySelector('.top-dealers__item-percentage');
            const button: Element | null = row.querySelector(
                '[data-testid="top-dealers-item-button"]',
            );
            expect(percentage).not.toBeNull();
            expect(button).not.toBeNull();

            expect(getComputedStyle(percentage as Element).color).toBe(ACCENT_MAIN_RGB);
            expect(getComputedStyle(button as Element).color).toBe(ACCENT_MAIN_RGB);
        });

        it('[NTV-512 AC5.2b] no element renders success green #3ADB30', async () => {
            await render([dealer(1, 'Alpha', 9, 75, 'd-1'), dealer(2, 'Bravo', 3, 25, 'd-2')]);

            const successGreen: string = 'rgb(58, 219, 48)';
            const card: HTMLElement = query('top-dealers-card') as HTMLElement;
            const elements: Element[] = [card, ...Array.from(card.querySelectorAll('*'))];
            const greenHits: string[] = elements.flatMap((el: Element) => {
                const style: CSSStyleDeclaration = getComputedStyle(el);
                return [
                    style.color,
                    style.backgroundColor,
                    style.borderTopColor,
                    style.borderBottomColor,
                    style.fill,
                ]
                    .filter((value: string) => value.includes(successGreen))
                    .map((value: string) => `${el.getAttribute('class') || el.tagName}: ${value}`);
            });

            expect(greenHits).toEqual([]);
        });

        it('[NTV-512 E2] logs the error and shows "No dealers with active licenses" when the API fails', async () => {
            const loggerSpy = vi.spyOn(Logger, 'error').mockImplementation(() => undefined);
            const failure: Error = new Error('boom');
            getTopDealers.mockReturnValue(throwError(() => failure));

            await create();

            expect(loggerSpy).toHaveBeenCalledWith(
                'DashboardComponent',
                'Error loading top dealers:',
                failure,
            );
            expect(query('top-dealers-empty')?.textContent?.trim()).toBe(
                'No dealers with active licenses',
            );
            expect(query('top-dealers-list')).toBeNull();
            loggerSpy.mockRestore();
        });

        it('[NTV-512 E3] shows the empty message and no list for zero dealers', async () => {
            await render([]);

            expect(query('top-dealers-empty')?.textContent?.trim()).toBe(
                'No dealers with active licenses',
            );
            expect(query('top-dealers-list')).toBeNull();
        });

        it('[NTV-512 E4] shows 5 skeleton rows while loading', async () => {
            const pending: Subject<ApiDashboardTopDealer[]> = new Subject<
                ApiDashboardTopDealer[]
            >();
            getTopDealers.mockReturnValue(pending.asObservable());

            await create();

            const content: HTMLElement = query('top-dealers-content') as HTMLElement;
            expect(content.querySelectorAll('ntv-skeleton').length).toBe(5);
            expect(query('top-dealers-list')).toBeNull();
            expect(query('top-dealers-empty')).toBeNull();
        });

        it('[NTV-512 E5] maps a blank name to "—" and a missing percentage to 0%', async () => {
            await render([{ rank: 1, dealerName: '', dealerId: 'd-1' } as ApiDashboardTopDealer]);

            const row: HTMLElement = queryAll('top-dealers-item')[0];
            expect(rowText(row, '.top-dealers__item-name')).toBe('1 —');
            expect(rowText(row, '.top-dealers__item-percentage')).toBe('0%');
        });

        it('[NTV-512 E6] rounds the percentage to at most 2 decimals', async () => {
            await render([dealer(1, 'Alpha', 1, 33.3333, 'd-1')]);

            expect(rowText(queryAll('top-dealers-item')[0], '.top-dealers__item-percentage')).toBe(
                `${(33.33).toLocaleString()}%`,
            );
        });

        it('[NTV-512 E7] disables the row button and does not navigate when the dealer id is missing', async () => {
            await render([dealer(1, 'Alpha', 9, 100)]);

            const button: HTMLButtonElement = queryAll(
                'top-dealers-item-button',
            )[0] as HTMLButtonElement;
            expect(button.disabled).toBe(true);

            button.click();
            component.onTopDealerClick(null);
            expect(routerMock.navigate).not.toHaveBeenCalled();
        });
    });

    describe('as a dealer', () => {
        beforeEach(async () => {
            await configure(DEALER_TRAITS);
        });

        it('[NTV-512 E1] does not call the API for a non-admin and keeps the list empty', async () => {
            await render([dealer(1, 'Alpha', 5, 100, 'd-1')]);

            expect(getTopDealers).not.toHaveBeenCalled();
            expect(component.topDealers()).toEqual([]);
        });
    });
});
