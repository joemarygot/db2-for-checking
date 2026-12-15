/** Angular Imports */
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

/** Local Imports */
import { AppModule } from '@shared/interfaces/global.enum';
import { AuthService } from '../auth/auth.service';
import { ActivityLogInput } from './activity-logger.interfaces';
import { ActivityLoggerService } from './activity-logger.service';

describe('ActivityLoggerService', () => {
    let service: ActivityLoggerService;

    const input: ActivityLogInput = {
        module: AppModule.HOSTS,
        action: 'Assign',
        target: { type: 'Host', id: 'host-1', name: 'Pho Saigon' },
        changes: [{ field: 'Licenses', before: null, after: 'LIC-001' }],
    };

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                provideZonelessChangeDetection(),
                {
                    provide: AuthService,
                    useValue: {
                        user: () => ({
                            data: {
                                userId: 'u-1',
                                firstName: 'Mark',
                                lastName: 'Pandac',
                                roleName: 'Admin',
                            },
                        }),
                    },
                },
            ],
        });
        service = TestBed.inject(ActivityLoggerService);
    });

    it('keeps what the caller passed and stamps the signed-in user', () => {
        const entry = service.log(input);

        expect(entry).toMatchObject({
            ...input,
            actor: { userId: 'u-1', name: 'Mark Pandac', role: 'Admin' },
        });
    });

    it('stamps a unique id, the timezone and a device on every entry', () => {
        const first = service.log(input);
        const second = service.log(input);

        expect(first.logId).not.toBe(second.logId);
        expect(first.timezone).toBeTruthy();
        expect(first.device).toBeTruthy();
    });

    it('records the time with its UTC offset', () => {
        expect(service.log(input).occurredAt).toMatch(
            /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/,
        );
    });

    it('lists entries newest first', () => {
        service.log(input);
        const latest = service.log({ ...input, action: 'Unassign' });

        expect(service.entries()[0]).toBe(latest);
    });

    it('narrows entries by module and target', () => {
        service.log(input);
        service.log({
            ...input,
            module: AppModule.LICENSES,
            target: { type: 'License', id: 'lic-1', name: 'LIC-001' },
        });

        expect(service.getEntries({ module: AppModule.HOSTS }).length).toBe(1);
        expect(service.getEntries({ targetId: 'lic-1' }).length).toBe(1);
        expect(service.getEntries().length).toBe(2);
    });

    describe('extra tests', () => {
        let currentUser: unknown;

        const setUserAgent = (agent: string): void => {
            vi.spyOn(Navigator.prototype, 'userAgent', 'get').mockReturnValue(agent);
        };

        const setOffsetMinutes = (offset: number): void => {
            vi.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(offset);
        };

        beforeEach(() => {
            currentUser = {
                data: { userId: 'u-1', firstName: 'Mark', lastName: 'Pandac', roleName: 'Admin' },
            };
            TestBed.resetTestingModule();
            TestBed.configureTestingModule({
                providers: [
                    provideZonelessChangeDetection(),
                    { provide: AuthService, useValue: { user: () => currentUser } },
                ],
            });
            service = TestBed.inject(ActivityLoggerService);
        });

        afterEach(() => {
            vi.useRealTimers();
            vi.restoreAllMocks();
        });

        it('[E1] records an empty actor when nobody is signed in', () => {
            currentUser = null;

            expect(service.log(input).actor).toEqual({ userId: '', name: '', role: '' });
        });

        it('[E2] trims the name when the last name is missing', () => {
            currentUser = { data: { userId: 'u-2', firstName: 'Mark', roleName: 'Admin' } };

            expect(service.log(input).actor.name).toBe('Mark');
        });

        it('[E3] leaves the IP address null', () => {
            expect(service.log(input).ipAddress).toBeNull();
        });

        it('[E4] formats a negative UTC offset', () => {
            vi.useFakeTimers({ toFake: ['Date'] });
            vi.setSystemTime(new Date(2026, 10, 19, 11, 14, 57));
            setOffsetMinutes(300);

            expect(service.log(input).occurredAt).toBe('2026-11-19T11:14:57-05:00');
        });

        it('[E5] formats half-hour and zero UTC offsets', () => {
            vi.useFakeTimers({ toFake: ['Date'] });
            vi.setSystemTime(new Date(2026, 0, 5, 3, 4, 5));
            setOffsetMinutes(-330);
            expect(service.log(input).occurredAt).toBe('2026-01-05T03:04:05+05:30');

            setOffsetMinutes(0);
            expect(service.log(input).occurredAt).toBe('2026-01-05T03:04:05+00:00');
        });

        it('[E6] detects Edge before Chrome', () => {
            setUserAgent(
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0',
            );

            expect(service.log(input).device).toBe('Edge 142 on Windows');
        });

        it('[E7] detects Firefox and Safari with their systems', () => {
            setUserAgent('Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0');
            expect(service.log(input).device).toBe('Firefox 133 on Linux');

            setUserAgent(
                'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
            );
            expect(service.log(input).device).toBe('Safari 18 on macOS');

            setUserAgent(
                'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
            );
            expect(service.log(input).device).toBe('Safari 17 on iOS');
        });

        it('[E8] falls back to browser only, system only, or Unknown device', () => {
            setUserAgent('Chrome/142.0.0.0');
            expect(service.log(input).device).toBe('Chrome 142');

            setUserAgent('Mozilla/5.0 (Windows NT 10.0)');
            expect(service.log(input).device).toBe('Windows');

            setUserAgent('curl/8.0');
            expect(service.log(input).device).toBe('Unknown device');
        });

        it('[E9] combines module and target filters, and returns [] when nothing matches', () => {
            service.log(input);
            service.log({ ...input, target: { type: 'Host', id: 'host-2', name: 'Other' } });
            service.log({ ...input, module: AppModule.LICENSES });

            const both = service.getEntries({ module: AppModule.HOSTS, targetId: 'host-1' });

            expect(both.length).toBe(1);
            expect(both[0]).toMatchObject({ module: AppModule.HOSTS, target: { id: 'host-1' } });
            expect(service.getEntries({ module: AppModule.USERS })).toEqual([]);
        });
    });
});
