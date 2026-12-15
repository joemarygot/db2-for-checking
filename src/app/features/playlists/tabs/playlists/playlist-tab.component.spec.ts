/** Angular Imports */
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

/** Core imports */
import {
    ApiGetAllResponse,
    ApiPlaylist,
    AuthService,
    PlaylistScreensService,
    PlaylistsService,
    SocketService,
} from '@core';

/** Component imports */
import { PlaylistTabComponent } from './playlist-tab.component';

/** Local imports */
import { PLAYLIST_NO_LICENSES_TOOLTIP } from '@features/playlists/constants';
import { UiPlaylistTable } from '@features/playlists/interfaces';
import { TableAction } from '@shared/interfaces/table.interface';

describe('PlaylistTabComponent', () => {
    let component: PlaylistTabComponent;
    let fixture: ComponentFixture<PlaylistTabComponent>;
    let host: HTMLElement;

    const PUSH_UPDATES = 'Push Updates to All Licenses';

    const apiPlaylists: ApiPlaylist[] = [
        {
            playlistId: 'p-empty',
            playlistName: 'No Licenses',
            assignedLicenses: [],
            totalContent: 0,
        } as unknown as ApiPlaylist,
        {
            playlistId: 'p-assigned',
            playlistName: 'Has Licenses',
            assignedLicenses: ['l-1', 'l-2'],
            totalContent: 3,
        } as unknown as ApiPlaylist,
    ];

    const page: ApiGetAllResponse<ApiPlaylist> = {
        data: apiPlaylists,
        meta: {
            pagination: {
                totalCount: 2,
                page: 1,
                limit: 15,
                totalPages: 1,
                hasNextPage: false,
                hasPreviousPage: false,
            },
        },
    } as ApiGetAllResponse<ApiPlaylist>;

    const call = (name: string, ...args: unknown[]): unknown =>
        (component as unknown as Record<string, (...a: unknown[]) => unknown>)[name](...args);

    const read = <T>(name: string): T => (component as unknown as Record<string, () => T>)[name]();

    const rowById = (id: string): UiPlaylistTable =>
        read<UiPlaylistTable[]>('filteredPlaylistData').find((row) => row.id === id)!;

    const settle = async (): Promise<void> => {
        await fixture.whenStable();
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    };

    beforeEach(async () => {
        const playlistsService = {
            getPlaylists: vi.fn().mockName('PlaylistsService.getPlaylists'),
        };
        playlistsService.getPlaylists.mockReturnValue(of(page));

        const playlistScreens = {
            getTotalLicenseCount: vi.fn().mockName('PlaylistScreensService.getTotalLicenseCount'),
            pushUpdates: vi.fn().mockName('PlaylistScreensService.pushUpdates'),
        };
        playlistScreens.getTotalLicenseCount.mockReturnValue(of(2));

        await TestBed.configureTestingModule({
            imports: [PlaylistTabComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideHttpClient(),
                provideHttpClientTesting(),
                provideRouter([]),
                {
                    provide: ActivatedRoute,
                    useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
                },
                { provide: PlaylistsService, useValue: playlistsService },
                { provide: PlaylistScreensService, useValue: playlistScreens },
                {
                    provide: SocketService,
                    useValue: {
                        connect: vi.fn().mockName('SocketService.connect'),
                    },
                },
                { provide: AuthService, useValue: { user: signal(null) } },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(PlaylistTabComponent);
        component = fixture.componentInstance;
        host = fixture.nativeElement;
        fixture.detectChanges();
        await settle();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('Push Updates to All Licenses', () => {
        const pushAction = (): TableAction => {
            const columns = (
                component as unknown as Record<
                    string,
                    {
                        actions?: TableAction[];
                    }[]
                >
            )['tableColumns'];
            const actions = columns.find((column) => column.actions)?.actions ?? [];
            return actions.find((action) => action.name === PUSH_UPDATES)!;
        };

        it('is disabled on rows with no assigned licenses, with a tooltip', () => {
            expect(pushAction().disabledWhenEmpty).toBe('assignedLicenses');
            expect(pushAction().disabledTooltip).toBe(PLAYLIST_NO_LICENSES_TOOLTIP);
            expect(rowById('p-empty').assignedLicenses).toEqual([]);
            expect(rowById('p-assigned').assignedLicenses).toEqual(['l-1', 'l-2']);
        });

        it('renders it disabled with the tooltip only in the menu of the playlist with no licenses', async () => {
            const menus = host.querySelectorAll<HTMLButtonElement>('.table-actions > button');
            expect(menus.length).toBe(2);

            menus[0].click();
            await settle();

            const items = Array.from(
                document.querySelectorAll<HTMLElement>(`.action-item[name="${PUSH_UPDATES}"]`),
            );
            const disabled = items.filter((item) =>
                item.classList.contains('action-item--disabled'),
            );
            const enabled = items.filter(
                (item) => !item.classList.contains('action-item--disabled'),
            );

            expect(disabled.length).toBe(1);
            expect(disabled[0].getAttribute('title')).toBe(PLAYLIST_NO_LICENSES_TOOLTIP);
            expect(enabled.length).toBe(1);
            expect(enabled[0].getAttribute('title')).toBeNull();
        });

        it('does not open the confirmation for a playlist with no licenses', () => {
            call('onTableAction', { action: PUSH_UPDATES, row: rowById('p-empty') });

            expect(read<boolean>('showPushUpdatesModal')).toBe(false);
            expect(read<UiPlaylistTable | null>('selectedPlaylistToPushUpdates')).toBeNull();
        });

        it('opens the confirmation for a playlist with licenses', () => {
            call('onTableAction', { action: PUSH_UPDATES, row: rowById('p-assigned') });

            expect(read<boolean>('showPushUpdatesModal')).toBe(true);
            expect(read<UiPlaylistTable | null>('selectedPlaylistToPushUpdates')?.id).toBe(
                'p-assigned',
            );
        });
    });
});
