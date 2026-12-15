import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { HostsService, LicensesService } from '@core';

import { CreateScreenContentsStore } from '../../create-screen-contents.store';
import { PublishStepComponent } from './publish.component';

/** One page of hosts in the paginated envelope. */
function hostsPage(names: string[]) {
    return {
        data: names.map((name, i) => ({ hostLocationId: `h-${i}`, hostLocationName: name })),
        meta: { pagination: { hasNextPage: false } },
    };
}

describe('PublishStepComponent', () => {
    let fixture: ComponentFixture<PublishStepComponent>;
    let hostsService: {
        getAll: ReturnType<typeof vi.fn>;
        getHostsByDealerId: ReturnType<typeof vi.fn>;
    };

    let templateContents: ReturnType<typeof vi.fn>;

    beforeEach(async () => {
        templateContents = vi.fn().mockReturnValue([]);
        hostsService = {
            getAll: vi.fn().mockReturnValue(of(hostsPage(['Any Dealer Host']))),
            getHostsByDealerId: vi.fn().mockReturnValue(of(hostsPage(['JSQA Host']))),
        };

        await TestBed.configureTestingModule({
            imports: [PublishStepComponent],
            providers: [
                provideZonelessChangeDetection(),
                { provide: HostsService, useValue: hostsService },
                { provide: LicensesService, useValue: {} },
                {
                    provide: CreateScreenContentsStore,
                    useValue: { contents: signal({}), templateContents },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(PublishStepComponent);
    });

    it('[NTV-680 AC5a] reloads the host list for the dealer picked after the step was created', async () => {
        // The step is created with the page, before a dealer is picked in Setup.
        fixture.componentRef.setInput('dealerId', '');
        await fixture.whenStable();
        expect(hostsService.getAll).toHaveBeenCalledTimes(1);

        fixture.componentRef.setInput('dealerId', 'dealer-1');
        await fixture.whenStable();

        expect(hostsService.getHostsByDealerId).toHaveBeenCalledWith(
            'dealer-1',
            expect.objectContaining({ page: 1 }),
        );
    });

    it('[NTV-680 AC5a] lists only the dealer hosts when a dealer is set from the start', async () => {
        fixture.componentRef.setInput('dealerId', 'dealer-1');
        await fixture.whenStable();

        expect(hostsService.getHostsByDealerId).toHaveBeenCalledWith(
            'dealer-1',
            expect.objectContaining({ page: 1 }),
        );
        expect(hostsService.getAll).not.toHaveBeenCalled();
    });

    it('[NTV-680 AC4b] previews each assigned playlist with its Blocks split into entries', () => {
        const entries = [
            { id: 'pc-1-0', title: 'Coffee', type: 'IMAGE', src: 'a' },
            { id: 'pc-1-1', title: 'Grill', type: 'VIDEO', src: 'b' },
        ];
        templateContents.mockImplementation((id: string) => (id === 'playlist-a' ? entries : []));
        fixture.componentRef.setInput('assignments', {
            main: { playlistId: 'playlist-a', playlistName: 'Morning' },
        });

        expect(fixture.componentInstance.availablePlaylists()).toEqual([
            { id: 'playlist-a', name: 'Morning', contents: entries },
        ]);
        expect(templateContents).toHaveBeenCalledWith('playlist-a');
    });
});
