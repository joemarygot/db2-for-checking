import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { AddContentStepsService, BlocksService, EnvironmentService, PlaylistsService } from '@core';
import { AuthService } from '@core/services/auth/auth.service';
import { of, Subject, throwError } from 'rxjs';
import type { Mock } from 'vitest';

import { SelectAssetsComponent } from '@features/playlists/components/ui';
import {
    PLAYLIST_CONTENT_LIST_COLUMNS,
    PLAYLIST_CONTENT_LIST_FULLSCREEN_ICONS,
} from '@features/playlists/constants';
import type {
    UiPlaylistBlockCard,
    UiPlaylistCard,
    UiPlaylistSingleCard,
} from '@features/playlists/interfaces';
import { Logger } from '@shared/utils';
import { PlaylistContentManagementComponent } from './playlist-content-management.component';

/** One item of a fixture Block. */
function blockItem(
    id: string,
    type: UiPlaylistSingleCard['type'],
    duration: number,
): UiPlaylistSingleCard {
    return {
        kind: 'single',
        id,
        contentId: id,
        position: 0,
        name: id,
        type,
        thumbnail: '',
        duration,
    };
}

/** A fixture Block made of a channel (2 columns) followed by `images` images (1 column each). */
function fixtureBlock(color: UiPlaylistBlockCard['color'], images: number): UiPlaylistBlockCard {
    const items = [
        blockItem(`${color}-channel`, 'channel', 150),
        ...Array.from({ length: images }, (_, i) => blockItem(`${color}-image-${i}`, 'image', 30)),
    ];
    return {
        kind: 'block',
        color,
        id: `block-${color}`,
        position: 0,
        name: `${color} Block`,
        totalDuration: items.reduce((sum, item) => sum + (item.duration ?? 0), 0),
        items,
    };
}

/**
 * Swap Content and Fullscreen fixes of the single playlist's Media Contents (NTV-485), kept apart
 * from the main spec so they can be run on their own.
 */
describe('PlaylistContentManagementComponent — Swap Content and Fullscreen', () => {
    let fixture: ComponentFixture<PlaylistContentManagementComponent>;

    /**
     * Lays Blocks around the loaded single card the way the grid tests expect: orange (5 columns)
     * and red (5 columns, so it wraps 3 then 2) first, the single card, then green and gray.
     */
    const seedBlocks = (): void => {
        const cmp = fixture.componentInstance as any;
        const cards: UiPlaylistCard[] = [
            fixtureBlock('orange', 3),
            fixtureBlock('red', 3),
            ...cmp.cards(),
            fixtureBlock('green', 3),
            fixtureBlock('gray', 5),
        ];
        cmp.cards.set(cards.map((card, index) => ({ ...card, position: index + 1 })));
    };

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [PlaylistContentManagementComponent],
            providers: [
                provideZonelessChangeDetection(),
                {
                    provide: AuthService,
                    useValue: { isRoleReady: signal(true), isDealerScoped: signal(true) },
                },
                {
                    provide: EnvironmentService,
                    useValue: { config: { filestack: { apiKey: 'test-key' } } },
                },
                {
                    provide: ActivatedRoute,
                    useValue: { snapshot: { paramMap: { get: () => 'playlist-1' } } },
                },
                {
                    provide: PlaylistsService,
                    useValue: {
                        getPlaylistContents: () =>
                            of({
                                data: {
                                    playlistContents: [
                                        {
                                            playlistContentId: 'pc-1',
                                            contentType: 'image',
                                            contents: [
                                                { title: 'Jungle Colors.jpeg', fileType: 'jpeg' },
                                            ],
                                        },
                                    ],
                                },
                                meta: { pagination: { totalCount: 1, hasNextPage: false } },
                            }),
                    },
                },
                {
                    provide: BlocksService,
                    useValue: {
                        getBlockById: (blockId: string) =>
                            of({
                                data: {
                                    blockId,
                                    blockName: 'Kitchen Block',
                                    totalContent: 4,
                                    totalDuration: 120,
                                },
                            }),
                        getBlockContents: () => of([]),
                        deleteBlockById: () => of({}),
                    },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(PlaylistContentManagementComponent);
        await fixture.whenStable();
        seedBlocks();
        await fixture.whenStable();
    });

    describe('Swap Content', () => {
        let swap: Mock;
        let target: UiPlaylistSingleCard;

        /** The asset picked in the Swap Content modal. */
        const asset = {
            id: 'asset-9',
            title: 'Space.jpg',
            type: 'IMAGE',
            thumbnail: 'space-thumb.jpg',
            src: 'space.jpg',
            duration: 15,
        } as any;

        const cmp = (): any => fixture.componentInstance;
        const byTestId = (id: string): HTMLElement | null =>
            (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`);
        const singleCard = (): UiPlaylistSingleCard =>
            cmp()
                .cards()
                .find((card: UiPlaylistCard) => card.kind === 'single');

        /** Opens Swap Content on the single card, without rendering the picker itself. */
        const pickForSwap = async (): Promise<void> => {
            cmp().swapTargetCard.set(target);
            cmp().onSwapContentSelected([asset]);
            await fixture.whenStable();
        };

        /** The picker's shared draft, where a pick is kept between modal opens. */
        const steps = (): AddContentStepsService => TestBed.inject(AddContentStepsService);

        /** Content ids in the draft the picker ticks when it opens. */
        const draftPicks = (): string[] =>
            (steps().getDraft().selectedContents?.selectedItems ?? []).map(
                (item) => item.contentId,
            );

        /** Ticks the asset in the picker's draft, the way the picker does when it is clicked. */
        const tickInPicker = (): void => {
            steps().updateDraft('selectedContents', {
                selectedItems: [
                    {
                        id: asset.id,
                        contentId: asset.id,
                        title: asset.title,
                        type: 'image',
                        thumbnail: asset.thumbnail,
                    } as any,
                ],
            });
        };

        /** Opens Swap Content on the single card from its 3-dot menu, rendering the picker. */
        const openSwapFromMenu = async (): Promise<void> => {
            cmp().menuCard.set(singleCard());
            cmp().onCardMenuSelect({ key: 'swap-content' }, { hide: () => undefined });
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();
        };

        /** Content ids ticked in the rendered picker. */
        const pickerTicks = (): string[] => {
            const picker = fixture.debugElement.query(By.directive(SelectAssetsComponent));
            return [...(picker.componentInstance as any).selectedIds()];
        };

        afterEach(() => steps().clearDraft());

        beforeEach(async () => {
            swap = vi.fn().mockName('swapPlaylistContent').mockReturnValue(of({}));
            (TestBed.inject(PlaylistsService) as any).swapPlaylistContent = swap;

            // The fixture row carries no media id; give it one to swap away from.
            cmp().cards.update((cards: UiPlaylistCard[]) =>
                cards.map((card) =>
                    card.kind === 'single'
                        ? { ...card, contentId: 'content-1', name: 'Jungle.jpeg' }
                        : card,
                ),
            );
            target = singleCard();
            await fixture.whenStable();
        });

        it('keeps the picker open after a pick, under the confirmation', async () => {
            cmp().showSwapContentModal.set(true);
            await pickForSwap();

            expect(cmp().showSwapContentModal()).toBe(true);
            expect(byTestId('single-playlist-swap-confirm-modal')).not.toBeNull();
        });

        it('keeps the confirm spinning and ignores Cancel while the swap is in flight', async () => {
            const response = new Subject<unknown>();
            swap.mockReturnValue(response);
            await pickForSwap();

            cmp().onConfirmSwap();
            cmp().onCancelSwap();
            cmp().onConfirmSwap();
            await fixture.whenStable();

            expect(cmp().isSwapping()).toBe(true);
            expect(byTestId('single-playlist-swap-confirm-modal')).not.toBeNull();
            expect(swap).toHaveBeenCalledTimes(1);
        });

        it('asks for confirmation instead of swapping straight away', async () => {
            await pickForSwap();

            expect(swap).not.toHaveBeenCalled();
            const confirm = byTestId('single-playlist-swap-confirm-modal');
            expect(confirm).not.toBeNull();
            expect(confirm?.textContent).toContain('Jungle.jpeg');
            expect(confirm?.textContent).toContain('Space.jpg');
        });

        it('cancels without swapping, back to the still-open picker', async () => {
            await pickForSwap();

            cmp().onCancelSwap();
            await fixture.whenStable();

            expect(swap).not.toHaveBeenCalled();
            expect(byTestId('single-playlist-swap-confirm-modal')).toBeNull();
            expect(cmp().swapTargetCard()).toBe(target);
            expect(singleCard().name).toBe('Jungle.jpeg');
        });

        it('swaps once confirmed, in place, and reports success', async () => {
            await pickForSwap();

            cmp().onConfirmSwap();
            await fixture.whenStable();

            expect(swap).toHaveBeenCalledTimes(1);

            expect(swap).toHaveBeenCalledWith('playlist-1', target.id, {
                contentId: 'asset-9',
            });
            expect(singleCard()).toEqual(
                expect.objectContaining({
                    id: target.id,
                    position: target.position,
                    contentId: 'asset-9',
                    name: 'Space.jpg',
                }),
            );
            expect(byTestId('single-playlist-swap-confirm-modal')).toBeNull();
            expect(cmp().showSwapContentModal()).toBe(false);
            expect(byTestId('single-playlist-swap-success-modal')).not.toBeNull();
        });

        it('explains a 409 instead of closing silently, and keeps the picker open', async () => {
            swap.mockReturnValue(
                throwError(() => new HttpErrorResponse({ status: 409, statusText: 'Conflict' })),
            );
            await pickForSwap();

            cmp().onConfirmSwap();
            await fixture.whenStable();

            const error = byTestId('single-playlist-swap-error-modal');
            expect(error).not.toBeNull();
            expect(error?.textContent).toContain('already the current content');
            expect(byTestId('single-playlist-swap-success-modal')).toBeNull();
            expect(cmp().swapTargetCard()).toBe(target);
            expect(singleCard().name).toBe('Jungle.jpeg');
        });

        it("shows the API's own message for any other failure", async () => {
            swap.mockReturnValue(
                throwError(
                    () =>
                        new HttpErrorResponse({
                            status: 400,
                            error: { message: 'Replacement asset not found' },
                        }),
                ),
            );
            await pickForSwap();

            cmp().onConfirmSwap();
            await fixture.whenStable();

            expect(byTestId('single-playlist-swap-error-modal')?.textContent).toContain(
                'Replacement asset not found',
            );
        });

        it('swaps only the targeted row, not another row playing the same media', async () => {
            const twin: UiPlaylistSingleCard = { ...target, id: 'pc-twin', name: 'Jungle twin' };
            cmp().cards.update((cards: UiPlaylistCard[]) => [...cards, twin]);
            await pickForSwap();

            cmp().onConfirmSwap();
            await fixture.whenStable();

            expect(swap).toHaveBeenCalledTimes(1);

            expect(swap).toHaveBeenCalledWith('playlist-1', target.id, {
                contentId: 'asset-9',
            });
            const byId = (id: string): UiPlaylistSingleCard =>
                cmp()
                    .cards()
                    .find((card: UiPlaylistCard) => card.id === id);
            expect(byId(target.id).contentId).toBe('asset-9');
            expect(byId('pc-twin')).toEqual(twin);
        });

        it('does not swap without a picked asset', async () => {
            cmp().swapTargetCard.set(target);
            cmp().onConfirmSwap();
            await fixture.whenStable();

            expect(swap).not.toHaveBeenCalled();
        });

        it('closes the error modal back to the picker for another try', async () => {
            swap.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
            await pickForSwap();
            cmp().onConfirmSwap();
            await fixture.whenStable();

            cmp().onSwapErrorModalClose();
            await fixture.whenStable();

            expect(byTestId('single-playlist-swap-error-modal')).toBeNull();
            expect(cmp().swapTargetCard()).toBe(target);
        });

        describe('picked asset between swaps', () => {
            it('clears the picked asset once a swap succeeds', async () => {
                tickInPicker();
                await pickForSwap();

                cmp().onConfirmSwap();
                await fixture.whenStable();

                expect(draftPicks()).toEqual([]);
                expect(cmp().pendingSwapAsset()).toBeNull();
            });

            it('opens the next Swap Content with nothing ticked after a successful swap', async () => {
                await openSwapFromMenu();
                tickInPicker();
                fixture.detectChanges();
                expect(pickerTicks()).toEqual(['asset-9']);

                await pickForSwap();
                cmp().onConfirmSwap();
                await fixture.whenStable();
                fixture.detectChanges();
                expect(fixture.debugElement.query(By.directive(SelectAssetsComponent))).toBeNull();

                await openSwapFromMenu();

                expect(pickerTicks()).toEqual([]);
                expect(cmp().pendingSwapAsset()).toBeNull();
            });

            it('keeps the pick after a failed swap, so the user can try again', async () => {
                swap.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
                cmp().showSwapContentModal.set(true);
                tickInPicker();
                await pickForSwap();

                cmp().onConfirmSwap();
                await fixture.whenStable();

                expect(draftPicks()).toEqual(['asset-9']);
                expect(cmp().showSwapContentModal()).toBe(true);
            });

            it('keeps the pick when the confirmation is cancelled', async () => {
                tickInPicker();
                await pickForSwap();

                cmp().onCancelSwap();
                await fixture.whenStable();

                expect(draftPicks()).toEqual(['asset-9']);
            });

            it('does not clear the pick while the swap is still in flight', async () => {
                swap.mockReturnValue(new Subject<unknown>());
                tickInPicker();
                await pickForSwap();

                cmp().onConfirmSwap();
                await fixture.whenStable();

                expect(draftPicks()).toEqual(['asset-9']);
            });
        });
    });

    describe('Fullscreen', () => {
        let updateSettings: Mock;

        const cmp = (): any => fixture.componentInstance;
        const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
        const byTestId = (id: string): HTMLElement | null =>
            host().querySelector(`[data-testid="${id}"]`);
        const singleCard = (): UiPlaylistSingleCard =>
            cmp()
                .cards()
                .find((card: UiPlaylistCard) => card.kind === 'single');
        const gridIcon = (): HTMLButtonElement | null =>
            host().querySelector(
                '[data-testid="single-playlist-card"] .thumbnail-item__name-icon--button',
            );
        const confirmText = (): string =>
            byTestId('single-playlist-fullscreen-confirm-modal')?.textContent ?? '';

        /** Puts the single card in the given Fullscreen state. */
        const setCardFullscreen = async (isFullscreen: boolean): Promise<void> => {
            cmp().cards.update((cards: UiPlaylistCard[]) =>
                cards.map((card) => (card.kind === 'single' ? { ...card, isFullscreen } : card)),
            );
            await fixture.whenStable();
        };

        /** Clicks the grid tile's fullscreen icon. */
        const clickGridIcon = async (): Promise<void> => {
            gridIcon()!.click();
            await fixture.whenStable();
        };

        /** Confirms the open Fullscreen confirmation. */
        const confirm = async (): Promise<void> => {
            cmp().onConfirmFullscreen();
            await fixture.whenStable();
        };

        beforeEach(async () => {
            updateSettings = vi
                .fn()
                .mockName('updatePlaylistContentSettings')
                .mockReturnValue(of({}));
            (TestBed.inject(PlaylistsService) as any).updatePlaylistContentSettings =
                updateSettings;
            await setCardFullscreen(false);
        });

        describe('grid tile icon', () => {
            it('draws the icon, following the card’s Fullscreen state', async () => {
                expect(gridIcon()).not.toBeNull();
                expect(gridIcon()!.title).toBe('Fullscreen off');

                await setCardFullscreen(true);

                expect(gridIcon()!.title).toBe('Fullscreen on');
            });

            it('asks to set Fullscreen when it is off, without calling the API yet', async () => {
                await clickGridIcon();

                expect(confirmText()).toContain('Set to Fullscreen?');
                expect(confirmText()).toContain('Set Fullscreen');
                expect(confirmText()).toContain(singleCard().name);
                expect(updateSettings).not.toHaveBeenCalled();
            });

            it('asks to unset Fullscreen when it is on', async () => {
                await setCardFullscreen(true);
                await clickGridIcon();

                expect(confirmText()).toContain('Unset Fullscreen?');
                expect(confirmText()).toContain('Unset Fullscreen');
                expect(updateSettings).not.toHaveBeenCalled();
            });
        });

        describe('confirming', () => {
            it('sets Fullscreen, then says so', async () => {
                await clickGridIcon();
                await confirm();

                expect(updateSettings).toHaveBeenCalledTimes(1);

                expect(updateSettings).toHaveBeenCalledWith('playlist-1', 'pc-1', {
                    isFullscreen: true,
                });
                expect(singleCard().isFullscreen).toBe(true);
                expect(byTestId('single-playlist-fullscreen-confirm-modal')).toBeNull();
                expect(byTestId('single-playlist-fullscreen-success-modal')?.textContent).toContain(
                    'Content is now set to fullscreen.',
                );
            });

            it('unsets Fullscreen, then says so', async () => {
                await setCardFullscreen(true);
                await clickGridIcon();
                await confirm();

                expect(updateSettings).toHaveBeenCalledTimes(1);

                expect(updateSettings).toHaveBeenCalledWith('playlist-1', 'pc-1', {
                    isFullscreen: false,
                });
                expect(singleCard().isFullscreen).toBe(false);
                expect(byTestId('single-playlist-fullscreen-success-modal')?.textContent).toContain(
                    'Content is no longer set to fullscreen.',
                );
            });

            it('cancels without calling the API or touching the card', async () => {
                await clickGridIcon();

                cmp().onCancelFullscreen();
                await fixture.whenStable();

                expect(updateSettings).not.toHaveBeenCalled();
                expect(byTestId('single-playlist-fullscreen-confirm-modal')).toBeNull();
                expect(singleCard().isFullscreen).toBe(false);
            });
        });

        describe('while the request is in flight', () => {
            let response: Subject<unknown>;

            beforeEach(async () => {
                response = new Subject<unknown>();
                updateSettings.mockReturnValue(response);
                await clickGridIcon();
                await confirm();
            });

            it('flips the card straight away and keeps the confirmation open, loading', () => {
                expect(singleCard().isFullscreen).toBe(true);
                expect(cmp().isTogglingFullscreen()).toBe(true);
                expect(byTestId('single-playlist-fullscreen-confirm-modal')).not.toBeNull();
                expect(confirmText()).toContain('Set to Fullscreen?');
            });

            it('ignores another icon click and a cancel', async () => {
                const queued = cmp().fullscreenTargetCard();

                cmp().onFullscreenIconClick({ ...singleCard(), id: 'pc-other' });
                cmp().onCancelFullscreen();
                await fixture.whenStable();

                expect(cmp().fullscreenTargetCard()).toBe(queued);
                expect(updateSettings).toHaveBeenCalledTimes(1);
            });

            it('puts the card back when the API fails, with no success modal', async () => {
                response.error(new HttpErrorResponse({ status: 500 }));
                await fixture.whenStable();

                expect(singleCard().isFullscreen).toBe(false);
                expect(cmp().isTogglingFullscreen()).toBe(false);
                expect(byTestId('single-playlist-fullscreen-confirm-modal')).toBeNull();
                expect(byTestId('single-playlist-fullscreen-success-modal')).toBeNull();
            });

            it('explains the failure in "Fullscreen Failed"', async () => {
                response.error(new HttpErrorResponse({ status: 500 }));
                await fixture.whenStable();

                const modal = byTestId('single-playlist-fullscreen-error-modal');
                expect(modal?.textContent).toContain('Fullscreen Failed');
                expect(modal?.textContent).toContain(
                    'An error occurred while setting the content to fullscreen.',
                );
            });
        });

        it('puts an already-fullscreen card back on when unsetting fails', async () => {
            updateSettings.mockReturnValue(
                throwError(() => new HttpErrorResponse({ status: 500 })),
            );
            await setCardFullscreen(true);
            await clickGridIcon();
            await confirm();

            expect(singleCard().isFullscreen).toBe(true);
            expect(byTestId('single-playlist-fullscreen-success-modal')).toBeNull();
            expect(byTestId('single-playlist-fullscreen-error-modal')?.textContent).toContain(
                'An error occurred while unsetting the content from fullscreen.',
            );
        });

        it("shows the API's own message when it sends one", async () => {
            updateSettings.mockReturnValue(
                throwError(
                    () =>
                        new HttpErrorResponse({
                            status: 400,
                            error: { message: 'Playlist content not found' },
                        }),
                ),
            );
            await clickGridIcon();
            await confirm();

            expect(byTestId('single-playlist-fullscreen-error-modal')?.textContent).toContain(
                'Playlist content not found',
            );
        });

        it('closes "Fullscreen Failed", leaving the card on its saved value', async () => {
            updateSettings.mockReturnValue(
                throwError(() => new HttpErrorResponse({ status: 500 })),
            );
            await clickGridIcon();
            await confirm();

            cmp().onFullscreenErrorModalClose();
            await fixture.whenStable();

            expect(byTestId('single-playlist-fullscreen-error-modal')).toBeNull();
            expect(singleCard().isFullscreen).toBe(false);
        });

        it('shows no "Fullscreen Failed" when the change saves', async () => {
            await clickGridIcon();
            await confirm();

            expect(byTestId('single-playlist-fullscreen-error-modal')).toBeNull();
        });

        it('is no longer an option of the 3-dot menu', () => {
            expect(
                cmp()
                    .menuOptions()
                    .map((option: { key: string }) => option.key),
            ).not.toContain('fullscreen');
        });

        describe('list view', () => {
            const listIcons = (): HTMLButtonElement[] =>
                Array.from(
                    host().querySelectorAll<HTMLButtonElement>(
                        '[data-testid="single-playlist-list-fullscreen"]',
                    ),
                );

            beforeEach(async () => {
                cmp().onViewModeChange('list');
                await fixture.whenStable();
            });

            it('names its columns from the list columns constant', () => {
                const headings = Array.from(
                    host().querySelectorAll('.list-table__row--head .list-table__cell'),
                )
                    .filter((cell) => !cell.classList.contains('list-table__cell--fixed'))
                    .map((cell) => cell.textContent?.trim());

                expect(headings).toEqual([...PLAYLIST_CONTENT_LIST_COLUMNS]);
            });

            it('puts the fullscreen icon beside the 3 dots of single rows only, not Blocks', () => {
                const singles = cmp()
                    .cards()
                    .filter((card: UiPlaylistCard) => card.kind === 'single');
                expect(listIcons().length).toBe(singles.length);

                const row = listIcons()[0].closest('[data-testid="single-playlist-list-row"]');
                expect(
                    row?.querySelector('[data-testid="single-playlist-list-actions"]'),
                ).not.toBeNull();
            });

            it('draws the sprite’s off icon, then its on icon once Fullscreen is set', async () => {
                const iconHref = (): string | null | undefined =>
                    listIcons()[0].querySelector('use')?.getAttribute('href');

                expect(iconHref()).toBe(
                    `assets/icons/icons-sprite.svg#${PLAYLIST_CONTENT_LIST_FULLSCREEN_ICONS.off}`,
                );
                expect(listIcons()[0].title).toBe('Fullscreen off');

                await setCardFullscreen(true);

                expect(iconHref()).toBe(
                    `assets/icons/icons-sprite.svg#${PLAYLIST_CONTENT_LIST_FULLSCREEN_ICONS.on}`,
                );
                expect(listIcons()[0].title).toBe('Fullscreen on');
            });

            it('asks for the same confirmation as the grid', async () => {
                listIcons()[0].click();
                await fixture.whenStable();

                expect(confirmText()).toContain('Set to Fullscreen?');
                expect(updateSettings).not.toHaveBeenCalled();
            });
        });
    });

    describe('list row highlight', () => {
        it('keeps a list row highlighted while its 3-dot menu is open', async () => {
            const cmp = fixture.componentInstance as any;
            cmp.onViewModeChange('list');
            await fixture.whenStable();

            const rows = (): HTMLElement[] =>
                Array.from(
                    (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
                        '[data-testid="single-playlist-list-row"]',
                    ),
                );
            const index = cmp.cards().findIndex((card: UiPlaylistCard) => card.kind === 'single');
            expect(rows()[index].classList).not.toContain('list-table__row--menu-open');

            cmp.menuCard.set(cmp.cards()[index]);
            cmp.isCardMenuOpen.set(true);
            await fixture.whenStable();

            expect(rows()[index].classList).toContain('list-table__row--menu-open');
            expect(
                rows().filter((row) => row.classList.contains('list-table__row--menu-open')).length,
            ).toBe(1);

            cmp.isCardMenuOpen.set(false);
            await fixture.whenStable();

            expect(rows()[index].classList).not.toContain('list-table__row--menu-open');
        });
    });
});
