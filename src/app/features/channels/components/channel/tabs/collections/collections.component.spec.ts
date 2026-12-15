/** Angular Imports */
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EMPTY, of, Subject, throwError } from 'rxjs';
import type { MockedObject } from 'vitest';

/** Core Imports */
import {
    ChannelLibraryService,
    ChannelService,
    CollectionService,
    EnvironmentService,
} from '@core';
import { UsersService } from '@core/services/users/users.service';

/** Local Imports */
import { CollectionsComponent } from './collections.component';
import { HERO_MAX_CONTENTS } from './collections.constants';

/** An empty paginated envelope, matching whatever list endpoint reads it. */
function emptyPage(): unknown {
    return { data: [], meta: { pagination: { totalCount: 0, hasNextPage: false } } };
}

describe('CollectionsComponent', () => {
    let fixture: ComponentFixture<CollectionsComponent>;
    let component: CollectionsComponent;
    let channelLibraryService: MockedObject<ChannelLibraryService>;

    beforeEach(async () => {
        channelLibraryService = {
            getHeroContents: vi.fn().mockReturnValue(of(emptyPage())),
            setHeroContents: vi.fn().mockReturnValue(of(undefined)),
            clearCache: vi.fn(),
        } as unknown as MockedObject<ChannelLibraryService>;

        const collectionService = {
            getAllCollections: vi.fn().mockReturnValue(of(emptyPage())),
            getCollectionChannels: vi.fn().mockReturnValue(of(emptyPage())),
        } as unknown as CollectionService;

        const channelService = {
            getGenres: vi.fn().mockReturnValue(of([])),
        } as unknown as ChannelService;

        // Logic-only: the hero carousel / collections grid are not under test here.
        TestBed.overrideComponent(CollectionsComponent, { set: { template: '', imports: [] } });

        await TestBed.configureTestingModule({
            imports: [CollectionsComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideRouter([]),
                { provide: ChannelLibraryService, useValue: channelLibraryService },
                { provide: CollectionService, useValue: collectionService },
                { provide: ChannelService, useValue: channelService },
                { provide: UsersService, useValue: {} },
                { provide: EnvironmentService, useValue: { config: {} } },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(CollectionsComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        channelLibraryService.setHeroContents.mockClear();
        channelLibraryService.clearCache.mockClear();
        channelLibraryService.getHeroContents.mockClear();
    });

    describe('confirmHeroChange', () => {
        it('[NTV-549 AC3.6] saves the picks in order, closes the modal and refreshes the hero', () => {
            component.showEditHero.set(true);

            component.confirmHeroChange(['b', 'a']);

            expect(channelLibraryService.setHeroContents).toHaveBeenCalledExactlyOnceWith([
                'b',
                'a',
            ]);
            expect(component.showEditHero()).toBe(false);
            expect(component.isSavingHero()).toBe(false);
            expect(channelLibraryService.clearCache).toHaveBeenCalledTimes(1);
            expect(channelLibraryService.getHeroContents).toHaveBeenCalledTimes(1);
        });

        it('[NTV-549 E7] ignores an empty selection', () => {
            component.confirmHeroChange([]);
            expect(channelLibraryService.setHeroContents).not.toHaveBeenCalled();
        });

        it('[NTV-549 E7] ignores a selection over the hero max', () => {
            const tooMany = Array.from({ length: HERO_MAX_CONTENTS + 1 }, (_, i) => `c${i}`);
            component.confirmHeroChange(tooMany);
            expect(channelLibraryService.setHeroContents).not.toHaveBeenCalled();
        });

        it('[NTV-549 E7] accepts a selection under the old exactly-5 requirement', () => {
            component.confirmHeroChange(['a']);
            expect(channelLibraryService.setHeroContents).toHaveBeenCalledExactlyOnceWith(['a']);
        });

        it('[NTV-549 E7] ignores a second save while the first is still in flight', () => {
            channelLibraryService.setHeroContents.mockReturnValue(new Subject());
            component.confirmHeroChange(['a']);
            component.confirmHeroChange(['a']);

            expect(component.isSavingHero()).toBe(true);
            expect(channelLibraryService.setHeroContents).toHaveBeenCalledTimes(1);
        });

        it('[NTV-549 E8] closes the modal and shows the hero error, with no success modal, on failure', () => {
            channelLibraryService.setHeroContents.mockReturnValue(
                throwError(() => new Error('save failed')),
            );
            component.showEditHero.set(true);

            component.confirmHeroChange(['a']);

            expect(component.showEditHero()).toBe(false);
            expect(component.heroError()).not.toBeNull();
            expect(component.successModal()).toBeNull();
            expect(component.isSavingHero()).toBe(false);
            expect(channelLibraryService.clearCache).not.toHaveBeenCalled();
        });
    });
});
