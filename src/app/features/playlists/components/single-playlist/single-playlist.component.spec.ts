import type { MockedObject, MockInstance } from 'vitest';
/** Angular Imports */
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { CUSTOM_ELEMENTS_SCHEMA, provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { NEVER, Observable, of } from 'rxjs';

/** Core imports */
import {
    ApiPlaylistPushHost,
    ApiPlaylistPushLicense,
    ApiPlaylistPushLicenseStatus,
    ApiPlaylistPushStatus,
    ApiSinglePlaylist,
    ApiSingleResponse,
    AuthService,
    PlayerEventsSocketService,
    PlaylistScreensService,
    PlaylistsService,
} from '@core';

/** Component imports */
import {
    PlaylistCalendarComponent,
    PlaylistContentManagementComponent,
    PlaylistScreensComponent,
} from './components/tabs';
import { SinglePlaylistComponent } from './single-playlist.component';

/** Local imports */
import {
    PLAYLIST_NO_LICENSES_TOOLTIP,
    PUSH_STATUS_AUTO_CLOSE_MS,
} from '@features/playlists/constants';

describe('SinglePlaylistComponent', () => {
    let component: SinglePlaylistComponent;
    let fixture: ComponentFixture<SinglePlaylistComponent>;
    let host: HTMLElement;
    let playlistScreens: MockedObject<PlaylistScreensService>;

    /** Role switch for Add Slot, which only a Super Admin sees. */
    const isSuperAdmin = signal<boolean>(false);

    const PLAYLIST_ID = 'playlist-1';

    const playlist = {
        playlistId: PLAYLIST_ID,
        playlistName: 'Lobby Loop',
        description: '',
        ownerId: 'dealer-1',
        deletedAt: null,
        assignedLicenses: [],
        playlistContents: [],
    } as unknown as ApiSinglePlaylist;

    const pushLicense = (
        licenseId: string,
        status: ApiPlaylistPushLicenseStatus,
    ): ApiPlaylistPushLicense => ({
        licenseId,
        licenseKey: `key-${licenseId}`,
        licenseAlias: null,
        screenId: `screen-${licenseId}`,
        screenName: `Screen ${licenseId}`,
        status,
        progress: null,
        message: null,
        updatedAt: null,
    });

    const pushHost = (id: string, licenses: ApiPlaylistPushLicense[]): ApiPlaylistPushHost => ({
        hostLocationId: id,
        hostLocationName: `Host ${id}`,
        address: null,
        licenses,
    });

    /** Made-up latest push: 3 licenses over 2 hosts, one offline and one failed. */
    const pushStatus: ApiPlaylistPushStatus = {
        playlistId: PLAYLIST_ID,
        lastPushedAt: '2026-10-26T12:00:00.000Z',
        hosts: [
            pushHost('a', [pushLicense('1', 'done'), pushLicense('2', 'offline')]),
            pushHost('b', [pushLicense('3', 'failed')]),
        ],
    };

    const call = (name: string): void =>
        (component as unknown as Record<string, () => void>)[name]();

    const read = <T>(name: string): T => (component as unknown as Record<string, () => T>)[name]();

    const pushButton = (): HTMLElement =>
        host.querySelector('[data-testid="single-playlist-push-updates"]') as HTMLElement;

    const innerButton = (): HTMLButtonElement =>
        pushButton().querySelector('button') as HTMLButtonElement;

    const render = async (licenseCount$: Observable<number>): Promise<void> => {
        playlistScreens.getTotalLicenseCount.mockReturnValue(licenseCount$);
        fixture = TestBed.createComponent(SinglePlaylistComponent);
        component = fixture.componentInstance;
        host = fixture.nativeElement;
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    };

    beforeEach(async () => {
        isSuperAdmin.set(false);
        const playlistsService = {
            getPlaylistById: vi.fn().mockName('PlaylistsService.getPlaylistById'),
        };
        playlistsService.getPlaylistById.mockReturnValue(
            of({ data: playlist } as ApiSingleResponse<ApiSinglePlaylist>),
        );

        playlistScreens = {
            getTotalLicenseCount: vi.fn().mockName('PlaylistScreensService.getTotalLicenseCount'),
            pushUpdates: vi.fn().mockName('PlaylistScreensService.pushUpdates'),
            startPushUpdates: vi.fn().mockName('PlaylistScreensService.startPushUpdates'),
            getPushStatus: vi
                .fn()
                .mockName('PlaylistScreensService.getPushStatus')
                .mockReturnValue(of(pushStatus)),
            retryPush: vi.fn().mockName('PlaylistScreensService.retryPush'),
        } as unknown as MockedObject<PlaylistScreensService>;

        await TestBed.configureTestingModule({
            imports: [SinglePlaylistComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideHttpClient(),
                provideHttpClientTesting(),
                provideRouter([]),
                {
                    provide: ActivatedRoute,
                    useValue: { snapshot: { paramMap: convertToParamMap({ id: PLAYLIST_ID }) } },
                },
                { provide: PlaylistsService, useValue: playlistsService },
                { provide: PlaylistScreensService, useValue: playlistScreens },
                {
                    provide: PlayerEventsSocketService,
                    useValue: {
                        connect: vi.fn().mockName('PlayerEventsSocketService.connect'),
                    },
                },
                { provide: AuthService, useValue: { userTraits: signal(null), isSuperAdmin } },
            ],
        })
            .overrideComponent(SinglePlaylistComponent, {
                remove: {
                    imports: [
                        PlaylistCalendarComponent,
                        PlaylistContentManagementComponent,
                        PlaylistScreensComponent,
                    ],
                },
                add: { schemas: [CUSTOM_ELEMENTS_SCHEMA] },
            })
            .compileComponents();
    });

    it('should create', async () => {
        await render(of(2));

        expect(component).toBeTruthy();
    });

    describe('Push Updates', () => {
        it('is disabled with a tooltip when the playlist has no licenses', async () => {
            await render(of(0));

            expect(read<boolean>('isPushUpdatesDisabled')).toBe(true);
            expect(innerButton().disabled).toBe(true);
            expect(pushButton().getAttribute('title')).toBe(PLAYLIST_NO_LICENSES_TOOLTIP);
        });

        it('does not open the confirmation when the playlist has no licenses', async () => {
            await render(of(0));

            call('onOpenPushUpdates');
            fixture.detectChanges();

            expect(read<boolean>('isPushUpdatesOpen')).toBe(false);
            expect(
                host.querySelector('[data-testid="single-playlist-push-updates-modal"]'),
            ).toBeNull();
        });

        it('is enabled without a tooltip when the playlist has licenses', async () => {
            await render(of(2));

            expect(read<boolean>('isPushUpdatesDisabled')).toBe(false);
            expect(innerButton().disabled).toBe(false);
            expect(pushButton().getAttribute('title')).toBeNull();
        });

        it('opens the confirmation naming the license count when the playlist has licenses', async () => {
            await render(of(2));

            call('onOpenPushUpdates');
            fixture.detectChanges();

            expect(read<boolean>('isPushUpdatesOpen')).toBe(true);
            expect(read<string>('pushUpdatesMessage')).toContain('2 licenses');
        });

        it('stays enabled while the license count is still loading', () => {
            playlistScreens.getTotalLicenseCount.mockReturnValue(NEVER);
            fixture = TestBed.createComponent(SinglePlaylistComponent);
            component = fixture.componentInstance;
            host = fixture.nativeElement;
            fixture.detectChanges();

            expect(read<boolean>('isPushUpdatesDisabled')).toBe(false);
            expect(read<string | null>('pushUpdatesTooltip')).toBeNull();
        });

        it('names the hosts it reaches and warns about the offline licenses', async () => {
            await render(of(3));

            const message = read<string>('pushUpdatesMessage');
            expect(message).toContain('3 licenses');
            expect(message).toContain('2 hosts');
            expect(message).toContain('Push Status');
            expect(read<string>('pushOfflineNotice')).toContain('1 of 3 licenses are offline.');
        });

        it('leaves the offline warning out when every license is online', async () => {
            playlistScreens.getPushStatus.mockReturnValue(
                of({ ...pushStatus, hosts: [pushHost('a', [pushLicense('1', 'done')])] }),
            );
            await render(of(1));

            expect(read<string>('pushOfflineNotice')).toBe('');
        });

        it('dispatches the push and opens Push Status, without waiting for the devices', async () => {
            playlistScreens.startPushUpdates.mockReturnValue(
                of({
                    licenseCount: 3,
                    skipped: [],
                    pushedAt: '2026-10-26T12:00:00.000Z',
                    reqId: 'req-1',
                    failedCount: 0,
                    timedOut: false,
                }),
            );
            await render(of(3));
            playlistScreens.getPushStatus.mockClear();

            call('onOpenPushUpdates');
            call('onConfirmPushUpdates');
            await fixture.whenStable();
            fixture.detectChanges();

            expect(playlistScreens.startPushUpdates).toHaveBeenCalledWith({
                playlistId: PLAYLIST_ID,
                licenseIds: null,
                licenseCount: 3,
            });
            expect(playlistScreens.pushUpdates).not.toHaveBeenCalled();
            expect(read<boolean>('isPushUpdatesOpen')).toBe(false);
            expect(read<boolean>('showPushStatusModal')).toBe(true);
            expect(host.querySelector('app-push-status-modal')).toBeTruthy();
            expect(playlistScreens.getPushStatus).toHaveBeenCalledWith(PLAYLIST_ID);
        });

        it('explains a push that sent nothing instead of tracking it', async () => {
            playlistScreens.startPushUpdates.mockReturnValue(
                of({
                    licenseCount: 0,
                    skipped: [{ licenseId: 'l-1', reason: 'unsupported' }],
                    pushedAt: '2026-10-26T12:00:00.000Z',
                    reqId: null,
                    failedCount: 0,
                    timedOut: false,
                }),
            );
            await render(of(3));

            call('onConfirmPushUpdates');
            await fixture.whenStable();
            fixture.detectChanges();

            expect(
                host.querySelector('[data-testid="single-playlist-push-result-modal"]'),
            ).toBeTruthy();
            expect(read<boolean>('showPushStatusModal')).toBe(false);
        });
    });

    describe('Push Status closing itself after a push', () => {
        const settled: ApiPlaylistPushStatus = {
            ...pushStatus,
            hosts: [pushHost('a', [pushLicense('1', 'done'), pushLicense('2', 'offline')])],
        };

        const inProgress: ApiPlaylistPushStatus = {
            ...pushStatus,
            hosts: [pushHost('a', [pushLicense('1', 'done'), pushLicense('2', 'updating')])],
        };

        const isStatusOpen = (): boolean => read<boolean>('showPushStatusModal');

        const pushWith = async (status: ApiPlaylistPushStatus): Promise<void> => {
            playlistScreens.startPushUpdates.mockReturnValue(
                of({
                    licenseCount: 2,
                    skipped: [],
                    pushedAt: '2026-10-26T12:00:00.000Z',
                    reqId: 'req-1',
                    failedCount: 0,
                    timedOut: false,
                }),
            );
            await render(of(2));
            playlistScreens.getPushStatus.mockReturnValue(of(status));

            call('onOpenPushUpdates');
            call('onConfirmPushUpdates');
            await fixture.whenStable();
            fixture.detectChanges();
        };

        /**
         * The callback the page scheduled for the 30 second limit. Run by hand: faked timers stall
         * Angular's own stability checks, so the test captures it instead of waiting.
         */
        const limitCallback = (timeout: MockInstance<typeof setTimeout>): (() => void) => {
            const scheduled = timeout.mock.calls.find(([, ms]) => ms === PUSH_STATUS_AUTO_CLOSE_MS);
            expect(scheduled).toBeDefined();
            return scheduled?.[0] as () => void;
        };

        let timeout: MockInstance<typeof setTimeout>;

        beforeEach(() => {
            timeout = vi.spyOn(globalThis, 'setTimeout');
        });

        afterEach(() => {
            timeout.mockRestore();
        });

        it('closes once no license is pending or updating', async () => {
            await pushWith(settled);

            expect(isStatusOpen()).toBe(false);
        });

        it('stays open while a license is still updating', async () => {
            await pushWith(inProgress);

            expect(isStatusOpen()).toBe(true);
        });

        it('stays open when a license failed, so it can be retried', async () => {
            await pushWith(pushStatus);

            expect(isStatusOpen()).toBe(true);
        });

        it('closes after 30 seconds even if a license is still updating', async () => {
            await pushWith(inProgress);
            expect(isStatusOpen()).toBe(true);

            limitCallback(timeout)();
            fixture.detectChanges();

            expect(isStatusOpen()).toBe(false);
        });

        it('does not close on its own when opened from View Push Status', async () => {
            await render(of(2));
            playlistScreens.getPushStatus.mockReturnValue(of(settled));
            component['pushStatusResource'].reload();
            await fixture.whenStable();

            call('onOpenPushStatus');
            await fixture.whenStable();
            fixture.detectChanges();

            expect(isStatusOpen()).toBe(true);
        });

        it('stops counting down once it is closed by hand', async () => {
            await pushWith(inProgress);
            const stale = limitCallback(timeout);

            call('onClosePushStatus');
            call('onOpenPushStatus');
            stale();
            fixture.detectChanges();

            expect(isStatusOpen()).toBe(true);
        });
    });

    describe('Push Status', () => {
        const summary = (): HTMLElement | null =>
            host.querySelector('[data-testid="single-playlist-push-status"]');

        const viewButton = (): HTMLButtonElement =>
            host.querySelector(
                '[data-testid="single-playlist-view-push-status"]',
            ) as HTMLButtonElement;

        it('shows the date of the latest push and the link, without a count for each status', async () => {
            await render(of(3));

            expect(summary()?.textContent).toContain('Last pushed');
            expect(summary()?.textContent).toContain('View Push Status');
            expect(summary()?.textContent).not.toMatch(/done|offline|failed|updating|pending/);
        });

        it('stays out of the header until the playlist was pushed', async () => {
            playlistScreens.getPushStatus.mockReturnValue(
                of({ ...pushStatus, lastPushedAt: null }),
            );
            await render(of(3));

            expect(summary()).toBeNull();
        });

        it('opens the Push Status modal from the header, and closes it again', async () => {
            await render(of(3));
            expect(host.querySelector('[data-testid="push-status-modal"]')).toBeNull();

            viewButton().click();
            await fixture.whenStable();
            fixture.detectChanges();
            expect(host.querySelector('[data-testid="push-status-modal"]')).toBeTruthy();

            call('onClosePushStatus');
            fixture.detectChanges();
            expect(host.querySelector('[data-testid="push-status-modal"]')).toBeNull();
        });

        it('retries failed licenses and shows the status the retry returns', async () => {
            const retried: ApiPlaylistPushStatus = {
                ...pushStatus,
                hosts: [
                    pushHost('a', [pushLicense('1', 'done'), pushLicense('2', 'offline')]),
                    pushHost('b', [pushLicense('3', 'updating')]),
                ],
            };
            playlistScreens.retryPush.mockReturnValue(of(retried));
            await render(of(3));

            (component as unknown as { onRetryPush: (licenseIds: string[]) => void }).onRetryPush([
                '3',
            ]);
            fixture.detectChanges();

            expect(playlistScreens.retryPush).toHaveBeenCalledWith(PLAYLIST_ID, {
                licenseIds: ['3'],
            });
            expect(read<ApiPlaylistPushStatus>('pushStatus')).toEqual(retried);
        });
    });

    describe('Add Slot', () => {
        const optionValues = (): string[] =>
            read<{ value: string }[]>('contentTypeOptions').map((option) => option.value);

        it('is not offered in Content Type to anyone but a Super Admin', async () => {
            await render(of(2));

            expect(optionValues()).toEqual(['single', 'block']);
        });

        it('is offered in Content Type to a Super Admin on Content Management, but not on Screens', async () => {
            isSuperAdmin.set(true);
            await render(of(2));

            expect(optionValues()).toEqual(['single', 'block', 'slot']);

            (component as unknown as { onTabChange: (index: number) => void }).onTabChange(2);
            fixture.detectChanges();

            expect(optionValues()).toEqual(['single', 'block']);
        });

        it('has no separate Add Slot button in the header', async () => {
            isSuperAdmin.set(true);
            await render(of(2));

            expect(host.querySelector('[data-testid="single-playlist-add-slot"]')).toBeNull();
        });

        it('opens Add Slot, and not the Add Content wizard, when Add Slot is picked', async () => {
            isSuperAdmin.set(true);
            await render(of(2));
            (
                component as unknown as { showContentTypeModal: { set: (v: boolean) => void } }
            ).showContentTypeModal.set(true);

            (
                component as unknown as { onContentTypeConfirm: (value: string) => void }
            ).onContentTypeConfirm('slot');

            expect(read<boolean>('showContentTypeModal')).toBe(false);
            expect(read<boolean>('showAddSlotModal')).toBe(true);
            expect(read<boolean>('showAddContentModal')).toBe(false);
        });

        it('closes its modal once slots are confirmed', async () => {
            isSuperAdmin.set(true);
            await render(of(2));
            const modal = read<boolean>('showAddSlotModal');
            expect(modal).toBe(false);

            (
                component as unknown as { showAddSlotModal: { set: (v: boolean) => void } }
            ).showAddSlotModal.set(true);
            (component as unknown as { onAddSlots: (count: number) => void }).onAddSlots(2);

            expect(read<boolean>('showAddSlotModal')).toBe(false);
        });
    });

    describe('Add Slot', () => {
        const addSlotButton = (): HTMLElement | null =>
            host.querySelector('[data-testid="single-playlist-add-slot"]');

        it('is hidden from anyone but a Super Admin', async () => {
            await render(of(2));

            expect(addSlotButton()).toBeNull();
        });

        it('shows for a Super Admin on Content Management, but not on Screens', async () => {
            isSuperAdmin.set(true);
            await render(of(2));

            expect(addSlotButton()).toBeTruthy();

            (component as unknown as { onTabChange: (index: number) => void }).onTabChange(2);
            fixture.detectChanges();

            expect(addSlotButton()).toBeNull();
        });

        it('closes its modal once slots are confirmed', async () => {
            isSuperAdmin.set(true);
            await render(of(2));
            const modal = read<boolean>('showAddSlotModal');
            expect(modal).toBe(false);

            (
                component as unknown as { showAddSlotModal: { set: (v: boolean) => void } }
            ).showAddSlotModal.set(true);
            (component as unknown as { onAddSlots: (count: number) => void }).onAddSlots(2);

            expect(read<boolean>('showAddSlotModal')).toBe(false);
        });
    });
});
