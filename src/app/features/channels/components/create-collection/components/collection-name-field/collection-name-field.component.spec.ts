import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { Input } from '@ntv360/component-pantry';

import { CollectionCreationStateService } from '@core';

import { CollectionNameFieldComponent } from './collection-name-field.component';

describe('CollectionNameFieldComponent', () => {
    let component: CollectionNameFieldComponent;
    let fixture: ComponentFixture<CollectionNameFieldComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [CollectionNameFieldComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideHttpClient(),
                provideHttpClientTesting(),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(CollectionNameFieldComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    afterEach(() => TestBed.inject(CollectionCreationStateService).resetAllStates());

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should mark the name as danger once the form is touched while empty', () => {
        component.markFormTouched();
        fixture.detectChanges();

        const input = fixture.debugElement.query(By.directive(Input)).componentInstance as Input;
        expect(input.variant()).toBe('danger');
    });

    it('mirrors the typed name into the creation draft', () => {
        component['collectionForm'].get('collectionName')?.setValue('Holiday Picks');

        expect(
            TestBed.inject(CollectionCreationStateService).collectionInformation().collectionName,
        ).toBe('Holiday Picks');
    });

    describe('duplicate-name check', () => {
        let httpMock: HttpTestingController;

        const checkingHint = (): HTMLElement | null =>
            (fixture.nativeElement as HTMLElement).querySelector(
                '[data-testid="collection-preview-name-checking"]',
            );
        const typeName = (name: string): void => {
            component['collectionForm'].get('collectionName')?.setValue(name);
            fixture.detectChanges();
        };
        /** Answers the pending name lookup, leaving any other requests alone. */
        const answerLookup = (data: unknown[]): void =>
            httpMock
                .match((req) => req.urlWithParams.includes('collectionName'))
                .forEach((req) => req.flush({ data }));

        beforeEach(() => {
            httpMock = TestBed.inject(HttpTestingController);
            fixture.detectChanges();

            // rxjs's debounce reads `Date.now()`, so the mock clock has to move the date as well.
            vi.useFakeTimers();
            vi.setSystemTime(new Date(2026, 0, 1));
        });

        afterEach(() => vi.useRealTimers());

        const availableHint = (): HTMLElement | null =>
            (fixture.nativeElement as HTMLElement).querySelector(
                '[data-testid="collection-preview-name-available"]',
            );
        /** Lookups for the name still waiting on an answer. */
        const pendingLookups = () =>
            httpMock.match((req) => req.urlWithParams.includes('collectionName'));
        /** Moves the clock and re-renders. */
        const tick = (ms: number): void => {
            vi.advanceTimersByTime(ms);
            fixture.detectChanges();
        };

        it('shows nothing while the user is typing', () => {
            typeName('Holi');
            tick(200);
            typeName('Holiday Picks');
            tick(399);

            expect(checkingHint()).toBeNull();
            expect(availableHint()).toBeNull();
            expect(pendingLookups().length, 'no request sent yet').toBe(0);
        });

        it('still blocks Create while the name waits on its check', () => {
            typeName('Holiday Picks');

            expect(component.isCheckingName()).toBe(true);
        });

        it('shows the checking message once the request is actually sent', () => {
            typeName('Holiday Picks');
            tick(400);

            expect(pendingLookups().length).toBe(1);
            expect(checkingHint()?.textContent).toContain('Checking if the name is available');
        });

        it('shows the checking message in gray, not red', () => {
            typeName('Holiday Picks');
            tick(400);

            const color = getComputedStyle(checkingHint() as HTMLElement).color;
            // primary-500 (#777F90), not the accent red.
            expect(color).toBe('rgb(119, 127, 144)');
        });

        it('keeps the message up for at least 500ms after the request is sent', () => {
            typeName('Holiday Picks');
            tick(400);
            answerLookup([]);

            tick(499);
            expect(checkingHint()).not.toBeNull();

            tick(1);
            expect(checkingHint()).toBeNull();
            expect(component.isCheckingName()).toBe(false);
        });

        it('shows "Name is available" with a check mark when no collection uses it', () => {
            typeName('Holiday Picks');
            tick(400);
            answerLookup([]);
            tick(500);

            expect(availableHint()?.textContent).toContain('Name is available');
            expect(availableHint()?.querySelector('svg use')?.getAttribute('href')).toContain(
                'check-circle',
            );
        });

        it('shows the duplicate error, not "Name is available", when the name is taken', () => {
            typeName('Holiday Picks');
            tick(400);
            answerLookup([{ collectionName: 'Holiday Picks' }]);
            tick(500);

            expect(availableHint()).toBeNull();
            expect(component['collectionForm'].get('collectionName')?.hasError('duplicate')).toBe(
                true,
            );
        });

        it('shows "Collection name already exists" inline under the field', () => {
            typeName('Holiday Picks');
            tick(400);
            answerLookup([{ collectionName: 'Holiday Picks' }]);
            tick(500);

            const error = (fixture.nativeElement as HTMLElement).querySelector(
                '[data-testid="collection-preview-name-error"]',
            );
            expect(error?.textContent?.trim()).toBe('Collection name already exists');
        });

        describe('message slot beside the label', () => {
            const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
            const labelRow = (): HTMLElement =>
                host().querySelector(
                    '[data-testid="collection-name-field-label-row"]',
                ) as HTMLElement;
            const errorEl = (): HTMLElement | null =>
                host().querySelector('[data-testid="collection-preview-name-error"]');
            /** Everything shown in the slot beside the label. */
            const slotMessages = (): string[] =>
                Array.from(labelRow().children)
                    .filter((child) => !child.matches('label'))
                    .map((child) => child.textContent?.trim() ?? '');

            it('shows the error beside the label, where "Checking…" and "Name is available" go', () => {
                typeName('Holiday Picks');
                tick(400);
                answerLookup([{ collectionName: 'Holiday Picks' }]);
                tick(500);

                expect(errorEl()?.parentElement).toBe(labelRow());
                expect(slotMessages()).toEqual(['Collection name already exists']);
            });

            it('no longer shows the error under the input', () => {
                typeName('Holiday Picks');
                tick(400);
                answerLookup([{ collectionName: 'Holiday Picks' }]);
                tick(500);

                const footer = host().querySelector('[data-testid="collection-name-field-footer"]');
                expect(
                    footer?.querySelector('[data-testid="collection-preview-name-error"]'),
                ).toBeNull();
                expect(footer?.textContent?.trim()).toBe('13/80');
            });

            it('shows the required error in the same slot once a touched name is cleared', () => {
                component['collectionForm'].get('collectionName')?.markAsTouched();
                typeName('Holiday Picks');
                typeName('');

                expect(slotMessages()).toEqual(['Collection name is required']);
            });

            it('shows the length limit in the same slot', () => {
                typeName('x'.repeat(80));

                expect(slotMessages()).toEqual(['Maximum 80 characters reached']);
            });

            it('swaps the error for "Checking…" once the edited name is being checked', () => {
                typeName('Holiday Picks');
                tick(400);
                answerLookup([{ collectionName: 'Holiday Picks' }]);
                tick(500);

                typeName('Holiday Picks 2');
                tick(400);

                expect(errorEl()).toBeNull();
                expect(slotMessages()).toEqual(['Checking if the name is available...']);
            });

            it('swaps "Name is available" for the error, never showing both', () => {
                typeName('Holiday Picks');
                tick(400);
                answerLookup([]);
                tick(500);
                expect(slotMessages()).toEqual(['Name is available']);

                typeName('Taken Name');
                tick(400);
                answerLookup([{ collectionName: 'Taken Name' }]);
                tick(500);

                expect(slotMessages()).toEqual(['Collection name already exists']);
            });
        });

        it('reuses the live answer on Create instead of asking again', () => {
            typeName('Holiday Picks');
            tick(400);
            answerLookup([]);
            tick(500);

            let outcome: string | undefined;
            component.checkNameForCreate().subscribe((result) => (outcome = result));

            expect(outcome).toBe('available');
            expect(pendingLookups().length).toBe(0);
        });

        it('hides "Name is available" as soon as the user types again', () => {
            typeName('Holiday Picks');
            tick(400);
            answerLookup([]);
            tick(500);

            typeName('Holiday Picks 2');

            expect(availableHint()).toBeNull();
            expect(checkingHint()).toBeNull();
        });

        it('ignores the answer for text that is no longer in the field', () => {
            typeName('Holiday Picks');
            tick(400);
            const [stale] = pendingLookups();

            typeName('Holiday Picks 2');
            expect(stale.cancelled, 'older request dropped').toBe(true);
            tick(400);
            answerLookup([]);
            tick(500);

            expect(availableHint()).not.toBeNull();
            expect(component['collectionForm'].get('collectionName')?.hasError('duplicate')).toBe(
                false,
            );
        });

        it('shows nothing when the lookup fails', () => {
            typeName('Holiday Picks');
            tick(400);
            pendingLookups().forEach((req) =>
                req.flush(null, { status: 500, statusText: 'Server Error' }),
            );
            tick(500);

            expect(checkingHint()).toBeNull();
            expect(availableHint()).toBeNull();
            expect(component.isCheckingName()).toBe(false);
        });

        it('shows nothing for an empty name', () => {
            typeName('Holiday Picks');
            typeName('  ');
            tick(400);

            expect(checkingHint()).toBeNull();
            expect(availableHint()).toBeNull();
        });
    });

    describe('collection name character counter', () => {
        const counter = (): HTMLElement | null =>
            (fixture.nativeElement as HTMLElement).querySelector(
                '[data-testid="collection-preview-name-counter"]',
            );
        const typeName = (name: string): void => {
            component['collectionForm'].get('collectionName')?.setValue(name);
            fixture.detectChanges();
        };

        beforeEach(() => fixture.detectChanges());

        it('shows the limit under the field before anything is typed', () => {
            expect(counter()?.textContent?.trim()).toBe('0/80');
        });

        it('counts the characters as the name is typed', () => {
            typeName('UI Police Chicken');

            expect(counter()?.textContent?.trim()).toBe('17/80');
            expect(counter()?.classList).not.toContain('collection-name-field__counter--limit');
        });

        it('turns red once the limit is reached', () => {
            typeName('x'.repeat(80));

            expect(counter()?.textContent?.trim()).toBe('80/80');
            expect(counter()?.classList).toContain('collection-name-field__counter--limit');
        });
    });
});
