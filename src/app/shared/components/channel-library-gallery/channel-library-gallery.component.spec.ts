/** Angular Imports */
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

/** Core/Shared Imports */
import { FilestackUploadService } from '@core';
import { AuthUser } from '@core/services/auth/auth.interface';
import { AuthService } from '@core/services/auth/auth.service';
import { ClientTypeName, UIChannelLibraryItem } from '@shared/interfaces';

/** Local Imports */
import { ChannelLibraryGalleryComponent } from './channel-library-gallery.component';

/**
 * Builds a gallery item with sensible defaults.
 *
 * @param overrides - Fields to replace on the default item.
 * @returns A complete gallery item.
 */
function buildItem(overrides: Partial<UIChannelLibraryItem> = {}): UIChannelLibraryItem {
    return {
        id: 'a',
        title: 'Alpha',
        thumbnailUrl: 'https://cdn.test/a.jpg',
        mediaType: 'image',
        duration: 10,
        ...overrides,
    };
}

describe('ChannelLibraryGalleryComponent', () => {
    let fixture: ComponentFixture<ChannelLibraryGalleryComponent>;
    let component: ChannelLibraryGalleryComponent;

    /**
     * Runs two change-detection passes, so effects that wait on the pantry gallery's view query
     * get to run once it has resolved.
     */
    function settle(): void {
        fixture.detectChanges();
        fixture.detectChanges();
    }

    /**
     * Reads the pantry gallery's own selection set.
     *
     * @returns The ids the pantry currently shows as selected.
     */
    function pantrySelection(): ReadonlySet<string> {
        return component.thumbnailGallery()!['selectedItems']();
    }

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ChannelLibraryGalleryComponent],
            providers: [
                { provide: AuthService, useValue: { userTraits: () => null } },
                {
                    provide: FilestackUploadService,
                    useValue: { getVideoConversionStatus: () => Promise.resolve(null) },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(ChannelLibraryGalleryComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('items', [
            buildItem({ id: 'a', title: 'Alpha' }),
            buildItem({ id: 'b', title: 'Beta', thumbnailUrl: 'https://cdn.test/b.jpg' }),
        ]);
    });

    describe('galleryItems', () => {
        it('maps each item into the pantry shape', () => {
            const mapped = component['galleryItems']();

            expect(mapped[0]).toEqual({
                id: 'a',
                name: 'Alpha',
                type: 'image',
                thumbnail: 'https://cdn.test/a.jpg',
                url: 'https://cdn.test/a.jpg',
                src: 'https://cdn.test/a.jpg',
                duration: '10',
            });
        });

        it('prefers the asset url over the thumbnail for url and src', () => {
            fixture.componentRef.setInput('items', [
                buildItem({ mediaType: 'video', url: 'https://cdn.test/a.mp4' }),
            ]);

            const [mapped] = component['galleryItems']();

            expect(mapped.url).toBe('https://cdn.test/a.mp4');
            expect(mapped.src).toBe('https://cdn.test/a.mp4');
            expect(mapped.thumbnail).toBe('https://cdn.test/a.jpg');
        });

        it('keeps the same list when a field the tiles do not show changes', () => {
            const before = component['galleryItems']();

            fixture.componentRef.setInput('items', [
                buildItem({ id: 'a', title: 'Alpha', isConverted: true, uuid: 'uuid-1' }),
                buildItem({ id: 'b', title: 'Beta', thumbnailUrl: 'https://cdn.test/b.jpg' }),
            ]);

            expect(component['galleryItems']()).toBe(before);
        });

        it('keeps the same list when the input is a new array with identical content', () => {
            const before = component['galleryItems']();

            fixture.componentRef.setInput('items', [
                buildItem({ id: 'a', title: 'Alpha' }),
                buildItem({ id: 'b', title: 'Beta', thumbnailUrl: 'https://cdn.test/b.jpg' }),
            ]);

            expect(component['galleryItems']()).toBe(before);
        });

        const changedCases: readonly (readonly [string, UIChannelLibraryItem[]])[] = [
            [
                'a title changes',
                [
                    buildItem({ id: 'a', title: 'Renamed' }),
                    buildItem({ id: 'b', title: 'Beta', thumbnailUrl: 'https://cdn.test/b.jpg' }),
                ],
            ],
            [
                'a thumbnail changes',
                [
                    buildItem({
                        id: 'a',
                        title: 'Alpha',
                        thumbnailUrl: 'https://cdn.test/new.jpg',
                    }),
                    buildItem({ id: 'b', title: 'Beta', thumbnailUrl: 'https://cdn.test/b.jpg' }),
                ],
            ],
            [
                'a duration changes',
                [
                    buildItem({ id: 'a', title: 'Alpha', duration: 30 }),
                    buildItem({ id: 'b', title: 'Beta', thumbnailUrl: 'https://cdn.test/b.jpg' }),
                ],
            ],
            [
                'the order changes',
                [
                    buildItem({ id: 'b', title: 'Beta', thumbnailUrl: 'https://cdn.test/b.jpg' }),
                    buildItem({ id: 'a', title: 'Alpha' }),
                ],
            ],
            ['an item is removed', [buildItem({ id: 'a', title: 'Alpha' })]],
        ];

        changedCases.forEach(([description, nextItems]) => {
            it(`gives a new list when ${description}`, () => {
                const before = component['galleryItems']();

                fixture.componentRef.setInput('items', nextItems);

                expect(component['galleryItems']()).not.toBe(before);
            });
        });
    });

    describe('selection sync', () => {
        it('copies the parent selection into the pantry gallery', () => {
            fixture.componentRef.setInput('selectedIds', new Set(['a']));
            settle();

            expect(pantrySelection()).toEqual(new Set(['a']));
        });

        it('leaves the pantry selection alone when the parent hands back an equal set', () => {
            fixture.componentRef.setInput('selectedIds', new Set(['a']));
            settle();
            const setSpy = vi.spyOn(component.thumbnailGallery()!['selectedItems'], 'set');

            fixture.componentRef.setInput('selectedIds', new Set(['a']));
            settle();

            expect(setSpy).not.toHaveBeenCalled();
        });

        it('updates the pantry selection when the parent selection differs', () => {
            fixture.componentRef.setInput('selectedIds', new Set(['a']));
            settle();
            const setSpy = vi.spyOn(component.thumbnailGallery()!['selectedItems'], 'set');

            fixture.componentRef.setInput('selectedIds', new Set(['a', 'b']));
            settle();

            expect(setSpy).toHaveBeenCalledTimes(1);
            expect(pantrySelection()).toEqual(new Set(['a', 'b']));
        });

        it('does not undo a toggle the pantry made before the parent has caught up', () => {
            fixture.componentRef.setInput('selectedIds', new Set(['a']));
            settle();

            component.thumbnailGallery()!['selectedItems'].set(new Set(['b']));
            settle();

            expect(pantrySelection()).toEqual(new Set(['b']));
        });
    });

    describe('isDealerScopedRole', () => {
        /**
         * Rebuilds the component with the given user traits, instead of the default `null` traits
         * from the top-level `beforeEach`.
         *
         * @param traits - The traits `authService.userTraits()` should return.
         */
        function createWithTraits(traits: AuthUser | null): ChannelLibraryGalleryComponent {
            TestBed.resetTestingModule();
            TestBed.configureTestingModule({
                imports: [ChannelLibraryGalleryComponent],
                providers: [
                    { provide: AuthService, useValue: { userTraits: signal(traits) } },
                    {
                        provide: FilestackUploadService,
                        useValue: { getVideoConversionStatus: () => Promise.resolve(null) },
                    },
                ],
            });
            const localFixture = TestBed.createComponent(ChannelLibraryGalleryComponent);
            localFixture.componentRef.setInput('items', []);

            return localFixture.componentInstance;
        }

        it('[E12] is true when the user traits clientTypeName is DEALER', () => {
            const dealer = createWithTraits({
                data: { clientTypeName: ClientTypeName.DEALER },
            } as AuthUser);

            expect(dealer.isDealerScopedRole()).toBe(true);
        });

        it('[E13] is false when the user traits are null', () => {
            const noTraits = createWithTraits(null);

            expect(noTraits.isDealerScopedRole()).toBe(false);
        });

        it('[E13] is false when the clientTypeName is not DEALER', () => {
            const nonDealer = createWithTraits({
                data: { clientTypeName: ClientTypeName.ADVERTISER },
            } as AuthUser);

            expect(nonDealer.isDealerScopedRole()).toBe(false);
        });
    });

    describe('skeleton grid', () => {
        it('renders skeleton tiles without stray attributes', () => {
            fixture.componentRef.setInput('items', []);
            fixture.componentRef.setInput('isLoading', true);
            fixture.detectChanges();

            const tiles: HTMLElement[] = Array.from(
                fixture.nativeElement.querySelectorAll('.channel-library-gallery__skeleton-tile'),
            );

            expect(tiles.length).toBeGreaterThan(0);
            tiles.forEach((tile) => expect(tile.hasAttribute('v')).toBe(false));
        });
    });

    describe('shownItemCount', () => {
        it('[NTV-309] never exceeds the reported total', () => {
            fixture.componentRef.setInput('displayTotalCount', '1');
            fixture.detectChanges();

            expect(component.shownItemCount()).toBe(1);
        });

        it('[NTV-309] shows every loaded item when the total is not given', () => {
            fixture.componentRef.setInput('displayTotalCount', '');
            fixture.detectChanges();

            expect(component.shownItemCount()).toBe(2);
        });

        it('[NTV-309] counts the loaded items when they are below the total', () => {
            fixture.componentRef.setInput('displayTotalCount', '128');
            fixture.detectChanges();

            expect(component.shownItemCount()).toBe(2);
        });
    });
});
