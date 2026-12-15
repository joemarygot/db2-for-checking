/** Angular Imports */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { NEVER, of } from 'rxjs';

/** Core Imports */
import {
    DealerService,
    EnvironmentService,
    HostsService,
    ScreensService,
    TimezoneService,
    UsersService,
} from '@core';

/** Component imports */
import { SingleHostComponent } from './single-host.component';

describe('SingleHostComponent license search (end to end)', () => {
    let fixture: ComponentFixture<SingleHostComponent>;
    let http: HttpTestingController;

    const HOST_ID = 'host-1';

    const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

    const licenseRequests = (): string[] =>
        http
            .match((request) => request.url === '/api/licenses')
            .map((request) => request.request.urlWithParams);

    beforeEach(async () => {
        const hostsService = {
            getHostById: vi.fn().mockName('HostsService.getHostById'),
            getStatsById: vi.fn().mockName('HostsService.getStatsById'),
        };
        hostsService.getHostById.mockReturnValue(NEVER);
        hostsService.getStatsById.mockReturnValue(NEVER);

        const screensService = {
            getScreenTypes: vi.fn().mockName('ScreensService.getScreenTypes'),
        };
        screensService.getScreenTypes.mockReturnValue(of([]));

        await TestBed.configureTestingModule({
            imports: [SingleHostComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideHttpClient(),
                provideHttpClientTesting(),
                provideRouter([]),
                {
                    provide: ActivatedRoute,
                    useValue: { snapshot: { paramMap: convertToParamMap({ id: HOST_ID }) } },
                },
                {
                    provide: EnvironmentService,
                    useValue: { config: { filestack: { apiKey: 'test-key' } } },
                },
                { provide: HostsService, useValue: hostsService },
                { provide: ScreensService, useValue: screensService },
                { provide: DealerService, useValue: {} },
                { provide: UsersService, useValue: {} },
                { provide: TimezoneService, useValue: {} },
            ],
        }).compileComponents();

        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(SingleHostComponent);
        fixture.detectChanges();
        await fixture.whenStable();
    });

    /** Collects every license request sent within the given window. */
    const collectRequests = async (windowMs: number): Promise<string[]> => {
        const sent: string[] = [];
        for (let elapsed = 0; elapsed < windowMs; elapsed += 50) {
            await wait(50);
            fixture.detectChanges();
            sent.push(...licenseRequests());
        }
        return sent;
    };

    it('loads the host licenses without waiting on a search debounce', async () => {
        const sent = await collectRequests(300);

        expect(sent.length).toBe(1);
        expect(sent[0]).not.toContain('search=');
        expect(sent[0]).toContain('page=1&limit=10');
    });

    it('requests the host licenses filtered by the typed text', async () => {
        await collectRequests(300);

        const input = fixture.nativeElement.querySelector(
            'ntv-searchbar input',
        ) as HTMLInputElement;
        input.value = 'KEY-1';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        const sent = await collectRequests(1000);

        expect(sent.length).toBe(1);
        expect(sent[0]).toContain('search=KEY-1');
        expect(sent[0]).toContain('searchFields=licenseKey,alias');
        expect(sent[0]).toContain('page=1&limit=10');
        expect(decodeURIComponent(sent[0])).toContain(`"hostLocationId":{"_eq":"${HOST_ID}"}`);
    });
});
