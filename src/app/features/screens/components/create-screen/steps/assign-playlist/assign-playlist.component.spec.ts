import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EMPTY } from 'rxjs';

import { DealerService, PlaylistsService } from '@core';

import { CreateScreenContentsStore } from '../../create-screen-contents.store';
import { AssignPlaylistStepComponent } from './assign-playlist.component';

describe('AssignPlaylistStepComponent', () => {
    let templateContents: ReturnType<typeof vi.fn>;

    beforeEach(async () => {
        templateContents = vi.fn().mockReturnValue([]);

        await TestBed.configureTestingModule({
            imports: [AssignPlaylistStepComponent],
            providers: [
                provideZonelessChangeDetection(),
                { provide: DealerService, useValue: {} },
                {
                    provide: PlaylistsService,
                    useValue: {
                        getAll: vi.fn().mockReturnValue(EMPTY),
                        getPlaylistsByDealerId: vi.fn().mockReturnValue(EMPTY),
                    },
                },
                {
                    provide: CreateScreenContentsStore,
                    useValue: {
                        contents: signal({}),
                        templateContents,
                        load: vi.fn(),
                        reload: vi.fn(),
                        isReloading: signal(false),
                    },
                },
            ],
        })
            .overrideComponent(AssignPlaylistStepComponent, { set: { template: '' } })
            .compileComponents();
    });

    it('[NTV-680 E35] hands the editor each assigned playlist with its Blocks split into entries', () => {
        const entries = [
            { id: 'pc-1-0', title: 'Coffee', type: 'IMAGE', src: 'a' },
            { id: 'pc-1-1', title: 'Grill', type: 'VIDEO', src: 'b' },
        ];
        templateContents.mockImplementation((id: string) => (id === 'playlist-a' ? entries : []));

        const fixture = TestBed.createComponent(AssignPlaylistStepComponent);
        fixture.componentRef.setInput('assignments', {
            main: { playlistId: 'playlist-a', playlistName: 'Morning' },
            side: { playlistId: 'playlist-b', playlistName: 'Evening' },
        });

        expect(fixture.componentInstance.availablePlaylists()).toEqual([
            { id: 'playlist-a', name: 'Morning', contents: entries },
            { id: 'playlist-b', name: 'Evening', contents: [] },
        ]);
        expect(templateContents).toHaveBeenCalledWith('playlist-a');
        expect(templateContents).toHaveBeenCalledWith('playlist-b');
    });
});
