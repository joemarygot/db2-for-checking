import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import type { Mock } from 'vitest';

import { CollectionCreationStateService } from '@core';
import { SubNavbarService } from '@layouts/main-layout';
import { ConfirmationModalComponent } from '@shared';

import { CreateCollectionComponent } from './create-collection.component';
import { CREATE_COLLECTION_CONSTANTS } from './create-collection.constants';

describe('CreateCollectionComponent', () => {
    let component: CreateCollectionComponent;
    let fixture: ComponentFixture<CreateCollectionComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [CreateCollectionComponent],
            providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
        }).compileComponents();

        fixture = TestBed.createComponent(CreateCollectionComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('hides the breadcrumb bar while open, as Create Channel does, and brings it back on leave', () => {
        const subNavbar = TestBed.inject(SubNavbarService);
        component.ngOnInit();
        expect(subNavbar.hidden()).toBe(true);

        fixture.destroy();
        expect(subNavbar.hidden()).toBe(false);
    });

    it('renders its head on the page, not in the sub-navbar', () => {
        fixture.detectChanges();

        expect(
            (fixture.nativeElement as HTMLElement).querySelector(
                '[data-testid="create-collection-head"]',
            ),
        ).not.toBeNull();
        expect(TestBed.inject(SubNavbarService).content()).toBeNull();
    });

    it('should start on the collection information step', () => {
        expect(component['currentStep']()).toBe(0);
        expect(component.isFirstStep()).toBe(true);
    });

    describe('step validation', () => {
        let state: CollectionCreationStateService;

        const query = (id: string) =>
            fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement;
        const nextButton = (): HTMLButtonElement =>
            query('create-collection-btn').querySelector(
                'ntv-button:last-of-type button',
            ) as HTMLButtonElement;
        const toastText = (): string =>
            (fixture.nativeElement.querySelector('ntv-toast')?.textContent ?? '').trim();
        const clickNext = async (): Promise<void> => {
            nextButton().click();
            await fixture.whenStable();
        };
        const pickChannel = (): void => state.updateSelectChannels({ selectedIds: ['channel-1'] });
        const setInfo = (collectionName: string, position: number | null = 1): void =>
            state.updateCollectionInformation({ collectionName, position });

        beforeEach(() => {
            state = TestBed.inject(CollectionCreationStateService);
        });

        afterEach(() => state.resetAllStates());

        it('greys out Next before any channel is picked, as Create Channel does', () => {
            expect(nextButton().disabled).toBe(true);
        });

        it('stays put when the greyed Next is clicked without a channel', async () => {
            await clickNext();

            expect(component['currentStep']()).toBe(0);
        });

        it('toasts when the stepper is used to move on without a channel', () => {
            component['onStepClick']({ index: 1 } as never);
            fixture.detectChanges();

            expect(component['currentStep']()).toBe(0);
            expect(toastText()).toContain(CREATE_COLLECTION_CONSTANTS.NO_CHANNELS_MESSAGE);
        });

        it('toasts when the stepper is used to skip ahead without a channel', async () => {
            component['onStepClick']({ index: 1 } as never);
            await fixture.whenStable();

            expect(component['currentStep']()).toBe(0);
            expect(toastText()).toContain(CREATE_COLLECTION_CONSTANTS.NO_CHANNELS_MESSAGE);
        });

        it('labels the button Next on the first step and Create Collection on the last', async () => {
            const label = (): string =>
                (
                    query('create-collection-btn').querySelector('ntv-button:last-of-type')
                        ?.textContent ?? ''
                ).trim();

            expect(label()).toBe('Next');
            expect(query('create-collection-previous')).toBeNull();

            component['currentStep'].set(1);
            await fixture.whenStable();

            expect(label()).toBe('Create Collection');
            expect(query('create-collection-previous')).not.toBeNull();
        });

        it('names the last step "Review & Submit" in the stepper', () => {
            expect(component['steps'].map((step) => step.label)).toEqual([
                'Select Channels',
                'Review & Submit',
            ]);
        });

        describe('on the review step', () => {
            beforeEach(async () => {
                pickChannel();
                component['currentStep'].set(1);
                await fixture.whenStable();
            });

            it('greys out Submit without a name', () => {
                setInfo('');
                fixture.detectChanges();

                expect(nextButton().disabled).toBe(true);
            });

            it('greys out Submit when the position is below 1', () => {
                setInfo('Holiday Picks', 0);
                fixture.detectChanges();

                expect(nextButton().disabled).toBe(true);
            });

            it('toasts when a submit is attempted with a position below 1', () => {
                setInfo('Holiday Picks', 0);
                component['onNextStep']();
                fixture.detectChanges();

                expect(toastText()).toContain(CREATE_COLLECTION_CONSTANTS.INVALID_POSITION_MESSAGE);
            });

            it('goes back to the name step when the preview asks to edit the name', async () => {
                setInfo('Holiday Picks');
                component['collectionPreviewComponent']()!.editName.emit();
                await fixture.whenStable();

                expect(component['currentStep']()).toBe(0);
            });
        });

        describe('leaving the review step mid-reorder', () => {
            const tiles = [
                { id: 'channel-1', name: 'A', type: 'image' as const },
                { id: 'channel-2', name: 'B', type: 'image' as const },
            ];
            const preview = () => component['collectionPreviewComponent']()!;
            const modal = (): ConfirmationModalComponent | undefined =>
                fixture.debugElement.query(By.directive(ConfirmationModalComponent))
                    ?.componentInstance;
            /** Enters reorder mode and swaps the two tiles. */
            const moveATile = (): void => {
                preview().toggleReorder();
                preview()['onItemsReorder']([tiles[1], tiles[0]]);
                fixture.detectChanges();
            };

            beforeEach(async () => {
                state.updateSelectChannels({
                    selectedIds: ['channel-1', 'channel-2'],
                    selectedChannels: tiles as never,
                });
                // Submit checks the name before anything else.
                setInfo('My Collection');
                component['currentStep'].set(1);
                await fixture.whenStable();

                preview()['items'].set(tiles);
                preview()['isInitialLoading'].set(false);
                fixture.detectChanges();
            });

            it('goes back without asking when reorder mode was entered but nothing moved', () => {
                preview().toggleReorder();

                component['onPreviousStep']();
                fixture.detectChanges();

                expect(component['currentStep']()).toBe(0);
                expect(modal()).toBeUndefined();
            });

            it('asks first when going back with the tiles in a new order', () => {
                moveATile();

                component['onPreviousStep']();
                fixture.detectChanges();

                expect(component['currentStep']()).toBe(1);
                expect(modal()!.title()).toBe(CREATE_COLLECTION_CONSTANTS.UNSAVED_ORDER_TITLE);
            });

            it('asks first when the stepper is used to go back', () => {
                moveATile();

                component['onStepClick']({ index: 0 } as never);
                fixture.detectChanges();

                expect(component['currentStep']()).toBe(1);
                expect(modal()).toBeDefined();
            });

            it('asks first when the preview edit-name icon is used to go back', () => {
                moveATile();

                preview().editName.emit();
                fixture.detectChanges();

                expect(component['currentStep']()).toBe(1);
                expect(modal()).toBeDefined();
            });

            it('asks first when Submit is clicked, and creates nothing yet', () => {
                const submit = vi
                    .spyOn(component as any, 'onSubmit')
                    .mockImplementation(() => undefined);
                moveATile();

                component['onNextStep']();
                fixture.detectChanges();

                expect(submit).not.toHaveBeenCalled();
                expect(modal()).toBeDefined();
            });

            it('saves the order, then goes back, on Save Order', () => {
                moveATile();
                component['onPreviousStep']();

                component.onUnsavedOrderSave();
                fixture.detectChanges();

                expect(state.selectChannels().selectedIds).toEqual(['channel-2', 'channel-1']);
                expect(component['currentStep']()).toBe(0);
                expect(modal()).toBeUndefined();
            });

            it('drops the order, then goes back, on Discard', () => {
                moveATile();
                component['onPreviousStep']();

                component.onUnsavedOrderDiscard();
                fixture.detectChanges();

                expect(state.selectChannels().selectedIds).toEqual(['channel-1', 'channel-2']);
                expect(component['currentStep']()).toBe(0);
                expect(modal()).toBeUndefined();
            });

            it('carries on to create after Save Order when Submit was the click', () => {
                const submit = vi
                    .spyOn(component as any, 'onSubmit')
                    .mockImplementation(() => undefined);
                moveATile();
                component['onNextStep']();

                component.onUnsavedOrderSave();

                expect(state.selectChannels().selectedIds).toEqual(['channel-2', 'channel-1']);
                expect(submit).toHaveBeenCalledTimes(1);
            });

            it('stays on the step, still reordering, when the popup is dismissed', () => {
                moveATile();
                component['onPreviousStep']();

                component.onUnsavedOrderStay();
                fixture.detectChanges();

                expect(component['currentStep']()).toBe(1);
                expect(preview().isDraggable()).toBe(true);
                expect(preview().hasOrderChanged()).toBe(true);
                expect(modal()).toBeUndefined();
            });

            it('[E18] closes the Unsaved Order popup when the draft is thrown away', () => {
                moveATile();
                component['onPreviousStep']();
                fixture.detectChanges();
                expect(modal()).toBeDefined();

                component.discardDraft();
                fixture.detectChanges();

                expect(component['pendingReorderAction']()).toBeNull();
                expect(modal()).toBeUndefined();
            });
        });

        describe('Next, Submit and the Collection Name check', () => {
            let httpMock: HttpTestingController;
            let scrollSpy: Mock;

            /** The Collection Name field, which lives on the first step. */
            const nameField = () => component['collectionInformationComponent']()!.nameField()!;
            /** Types `name` into Collection Name, which starts the debounced check. */
            const typeName = (name: string): void => {
                nameField()['collectionForm'].get('collectionName')?.setValue(name);
                fixture.detectChanges();
            };
            /** Puts `name` in the field as if restored from the draft: no check has run for it. */
            const restoreName = (name: string): void => {
                nameField()
                    ['collectionForm'].get('collectionName')
                    ?.setValue(name, { emitEvent: false });
                nameField()['collectionNameLength'].set(name.length);
                setInfo(name);
                fixture.detectChanges();
            };
            const tick = (ms: number): void => {
                vi.advanceTimersByTime(ms);
                fixture.detectChanges();
            };
            const click = (): void => {
                nextButton().click();
                fixture.detectChanges();
            };
            const nameLookups = () =>
                httpMock.match(
                    (req) => req.method === 'GET' && req.urlWithParams.includes('collectionName'),
                );
            /** Answers every pending name lookup. */
            const answer = (data: unknown[]): void =>
                nameLookups().forEach((req) => req.flush({ data }));
            const failLookup = (): void =>
                nameLookups().forEach((req) =>
                    req.flush(null, { status: 500, statusText: 'Server Error' }),
                );
            /** Types a name and lets its check land with `data`. */
            const settleName = (name: string, data: unknown[]): void => {
                typeName(name);
                tick(400);
                answer(data);
                tick(500);
            };
            const spinner = (): HTMLElement | null => query('create-collection-create-spinner');
            /** The error shown under Collection Name, or empty when none is. */
            const fieldText = (): string =>
                (query('collection-preview-name-error')?.textContent ?? '').trim();
            const step = (): number => component['currentStep']();
            const modalOpen = (): boolean => component['showCreateModal']();

            beforeEach(() => {
                pickChannel();
                fixture.detectChanges();

                httpMock = TestBed.inject(HttpTestingController);
                scrollSpy = vi
                    .spyOn(Element.prototype, 'scrollIntoView')
                    .mockReturnValue(undefined);
                vi.useFakeTimers();
                vi.setSystemTime(new Date(2026, 0, 1));
            });

            afterEach(() => vi.useRealTimers());

            describe('General', () => {
                it('moves to the review step once a channel is picked and the name is free', () => {
                    settleName('Holiday Picks', []);

                    click();

                    expect(step()).toBe(1);
                    expect(toastText()).toBe('');
                });

                it('hides a validation toast still on screen once Next is clicked on a valid step', () => {
                    state.updateSelectChannels({ selectedIds: [] });
                    component['onStepClick']({ index: 1 } as never);
                    fixture.detectChanges();
                    expect(toastText()).toContain(CREATE_COLLECTION_CONSTANTS.NO_CHANNELS_MESSAGE);

                    pickChannel();
                    settleName('Holiday Picks', []);
                    click();

                    expect(step()).toBe(1);
                    expect(toastText()).toBe('');
                });

                it('keeps Next enabled the whole time, even while the name is checked', () => {
                    typeName('Holiday Picks');
                    expect(nextButton().disabled).toBe(false);

                    tick(400);
                    click();
                    expect(nextButton().disabled).toBe(false);
                });

                it('keeps the 400ms debounce while typing', () => {
                    typeName('Holiday Picks');
                    tick(399);
                    expect(nameLookups().length).toBe(0);

                    tick(1);
                    expect(nameLookups().length).toBe(1);
                });

                it('only applies a result if the field still holds the checked name', () => {
                    typeName('Holiday Picks');
                    tick(400);
                    const [stale] = nameLookups();

                    typeName('Holiday Picks 2');
                    expect(stale.cancelled).toBe(true);
                    tick(400);
                    answer([]);
                    tick(500);

                    click();
                    expect(step()).toBe(1);
                });
            });

            describe('when Next is clicked on the first step', () => {
                it('greys out Next while the name is empty', () => {
                    restoreName('');
                    fixture.detectChanges();

                    expect(nextButton().disabled).toBe(true);
                });

                it('flags an empty name under the field and sends no check', () => {
                    restoreName('');
                    component['onStepClick']({ index: 1 } as never);
                    fixture.detectChanges();
                    tick(1000);

                    expect(fieldText()).toContain('Collection name is required');
                    expect(toastText()).toBe('');
                    expect(nameLookups().length).toBe(0);
                    expect(step()).toBe(0);
                });

                it('moves on at once for a name that already passed', () => {
                    settleName('Holiday Picks', []);

                    click();

                    expect(step()).toBe(1);
                    expect(spinner()).toBeNull();
                    expect(nameLookups().length, 'no second check').toBe(0);
                });

                it('moves to the field, with no toast, for a name already found taken', () => {
                    settleName('Holiday Picks', [{ collectionName: 'Holiday Picks' }]);
                    scrollSpy.mockClear();

                    click();

                    expect(step()).toBe(0);
                    expect(toastText()).toBe('');
                    expect(fieldText()).toContain('Collection name already exists');
                    expect(scrollSpy.mock.contexts.at(-1)).toBe(query('collection-name-field'));
                    expect(document.activeElement).toBe(
                        query('collection-preview-name').querySelector('input'),
                    );
                });

                it('holds the click while still inside the 400ms debounce', () => {
                    typeName('Holiday Picks');
                    tick(200);

                    click();

                    expect(spinner()).not.toBeNull();
                    expect(step()).toBe(0);
                });

                it('holds the click while the check is running', () => {
                    typeName('Holiday Picks');
                    tick(400);

                    click();

                    expect(spinner()).not.toBeNull();
                    expect(step()).toBe(0);
                });

                it('also checks the name when the stepper is used to move on', () => {
                    settleName('Holiday Picks', [{ collectionName: 'Holiday Picks' }]);

                    component['onStepClick']({ index: 1 } as never);
                    fixture.detectChanges();

                    expect(step()).toBe(0);
                    expect(fieldText()).toContain('Collection name already exists');
                });
            });

            describe('while a click is held', () => {
                it('keeps Next the same width with the spinner on it', () => {
                    typeName('Holiday Picks');
                    const before = nextButton().getBoundingClientRect().width;

                    click();

                    expect(spinner()).not.toBeNull();
                    expect(nextButton().getBoundingClientRect().width).toBe(before);
                });

                it('ignores further clicks on Next', () => {
                    typeName('Holiday Picks');
                    tick(200);
                    click();
                    click();
                    click();
                    tick(200);

                    // `match` hands the requests over, so answer the ones it returned.
                    const lookups = nameLookups();
                    expect(lookups.length).toBe(1);
                    lookups.forEach((req) => req.flush({ data: [] }));
                    tick(500);
                    expect(step()).toBe(1);
                });

                it('cancels the held click when the name is edited', () => {
                    typeName('Holiday Picks');
                    tick(200);
                    click();

                    typeName('Holiday Picks 2');
                    expect(spinner(), 'spinner stopped').toBeNull();

                    tick(400);
                    answer([]);
                    tick(500);
                    expect(step(), 'user must click Next again').toBe(0);
                });
            });

            describe('when the check finishes for a held click', () => {
                it('moves on for an available name', () => {
                    typeName('Holiday Picks');
                    tick(400);
                    click();

                    answer([]);
                    tick(500);

                    expect(spinner()).toBeNull();
                    expect(step()).toBe(1);
                });

                it('shows the name-taken error by the field and moves to it', () => {
                    typeName('Holiday Picks');
                    tick(400);
                    click();

                    answer([{ collectionName: 'Holiday Picks' }]);
                    tick(500);

                    expect(spinner()).toBeNull();
                    expect(step()).toBe(0);
                    expect(fieldText()).toContain('Collection name already exists');
                    expect(scrollSpy).toHaveBeenCalled();
                });

                it('says it could not check the name when the check fails, and Next stays clickable', () => {
                    typeName('Holiday Picks');
                    tick(400);
                    click();

                    failLookup();
                    tick(500);

                    expect(spinner()).toBeNull();
                    expect(step()).toBe(0);
                    expect(fieldText()).toContain("Couldn't check the name. Try again.");
                    expect(nextButton().disabled).toBe(false);
                });

                it('checks again straight away when Next is clicked after a failure', () => {
                    typeName('Holiday Picks');
                    tick(400);
                    failLookup();
                    tick(500);

                    click();
                    tick(0);
                    // `match` hands the requests over, so answer the ones it returned.
                    const lookups = nameLookups();
                    expect(lookups.length).toBe(1);
                    lookups.forEach((req) => req.flush({ data: [] }));
                    tick(500);

                    expect(step()).toBe(1);
                });

                it('checks a name restored from the draft before moving on', () => {
                    restoreName('Holiday Picks');

                    click();
                    expect(spinner()).not.toBeNull();
                    tick(0);
                    answer([]);
                    tick(500);

                    expect(step()).toBe(1);
                });
            });

            describe('when Submit is clicked on the review step', () => {
                const toReview = (): void => {
                    component['currentStep'].set(1);
                    fixture.detectChanges();
                };

                it('opens the confirmation at once for a name that already passed', () => {
                    settleName('Holiday Picks', []);
                    toReview();

                    click();

                    expect(modalOpen()).toBe(true);
                    expect(spinner()).toBeNull();
                    expect(nameLookups().length, 'no second check').toBe(0);
                });

                it('sends the user back to the name field for a name found taken', () => {
                    settleName('Holiday Picks', [{ collectionName: 'Holiday Picks' }]);
                    toReview();

                    click();

                    expect(modalOpen()).toBe(false);
                    expect(step()).toBe(0);
                    expect(toastText()).toBe('');
                    expect(fieldText()).toContain('Collection name already exists');
                });

                it('sends the user back to the name field, with no toast, when the name is empty', () => {
                    restoreName('');
                    toReview();

                    component['onNextStep']();
                    fixture.detectChanges();

                    expect(modalOpen()).toBe(false);
                    expect(step()).toBe(0);
                    expect(toastText()).toBe('');
                    expect(fieldText()).toContain('Collection name is required');
                });
            });

            describe('creating', () => {
                const createRequests = () => httpMock.match((req) => req.method === 'POST');
                const submitName = (name: string): void => {
                    settleName(name, []);
                    component['currentStep'].set(1);
                    fixture.detectChanges();
                    click();
                };

                it('creates nothing until the user confirms in the popup', () => {
                    submitName('Holiday Picks');

                    expect(modalOpen()).toBe(true);
                    expect(createRequests().length).toBe(0);
                });

                it('shows the name-taken error when the create request rejects the name', () => {
                    submitName('Holiday Picks');
                    component.onCreateModalConfirm();
                    fixture.detectChanges();

                    createRequests().forEach((req) =>
                        req.flush(
                            { errors: ['Collection name already exists'] },
                            { status: 409, statusText: 'Conflict' },
                        ),
                    );
                    fixture.detectChanges();

                    expect(step()).toBe(0);
                    expect(fieldText()).toContain('Collection name already exists');
                    expect(toastText()).toBe('');
                    expect(component['showSuccessModal']()).toBe(false);
                });
            });
        });
    });

    describe('create confirmation', () => {
        let state: CollectionCreationStateService;

        /** Opens the confirmation for a draft named `name`. */
        const openFor = (name: string): void => {
            state.updateCollectionInformation({ collectionName: name, position: 1 });
            component['showCreateModal'].set(true);
            fixture.detectChanges();
        };
        const modal = (): ConfirmationModalComponent =>
            fixture.debugElement.query(By.directive(ConfirmationModalComponent))
                .componentInstance as ConfirmationModalComponent;
        const message = (): HTMLElement =>
            (fixture.nativeElement as HTMLElement).querySelector(
                '.confirmation-modal__message',
            ) as HTMLElement;

        beforeEach(() => (state = TestBed.inject(CollectionCreationStateService)));

        afterEach(() => state.resetAllStates());

        it('names the collection in bold', () => {
            openFor('UI Chicken V2');

            expect(message().textContent).toContain('UI Chicken V2');
            expect(message().querySelector('strong')?.textContent).toBe('UI Chicken V2');
        });

        it('shows a name with markup as plain text', () => {
            openFor('<img src=x onerror=alert(1)> & Co');

            expect(message().querySelector('strong')?.textContent).toBe(
                '<img src=x onerror=alert(1)> & Co',
            );
            expect(message().querySelector('img')).toBeNull();
        });

        it('wraps a long name instead of cutting it off', () => {
            openFor('x'.repeat(79));

            const style = getComputedStyle(message());
            expect(style.overflowWrap).toBe('anywhere');
            expect(style.textOverflow).not.toBe('ellipsis');
            expect(style.whiteSpace).not.toBe('nowrap');
        });

        it('only closes from Cancel or Create, not a click outside or Escape', () => {
            openFor('UI Chicken V2');

            expect(modal().closeOnBackdrop()).toBe(false);
            expect(modal().closeOnEscape()).toBe(false);
        });
    });

    describe('when the session ends with a draft open', () => {
        let state: CollectionCreationStateService;

        beforeEach(() => {
            state = TestBed.inject(CollectionCreationStateService);
            state.updateSelectChannels({ selectedIds: ['channel-1'] });
            state.updateCollectionInformation({ collectionName: 'UI Police Chicken', position: 1 });
        });

        afterEach(() => state.resetAllStates());

        it('throws the draft away without asking', () => {
            component.discardDraft();

            expect(component['showUnsavedModal']()).toBe(false);
            expect(component.canDeactivate(), 'nothing left to confirm').toBe(true);
        });

        it('closes an unsaved-changes popup already on screen', () => {
            void component.canDeactivate();
            expect(component['showUnsavedModal']()).toBe(true);

            component.discardDraft();

            expect(component['showUnsavedModal']()).toBe(false);
        });
    });

    it('should allow leaving while the draft is empty', () => {
        expect(component.canDeactivate()).toBe(true);
    });

    it('should show only the active step', () => {
        component['currentStep'].set(1);
        fixture.detectChanges();

        const query = (id: string) =>
            fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement;

        expect(query('step-collection-preview').classList).not.toContain('hidden');
        expect(query('step-collection-information').classList).toContain('hidden');
    });
});
