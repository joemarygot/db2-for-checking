/** Angular Imports */
import {
    Component,
    computed,
    DestroyRef,
    ElementRef,
    inject,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { EMPTY, forkJoin, merge, Observable, of, Subject, timer } from 'rxjs';
import { catchError, filter, map, switchMap, take, tap } from 'rxjs/operators';

/** Third Party Imports */
import { Input } from '@ntv360/component-pantry';

/** Core Imports */
import { CollectionCreationStateService, CollectionResponse, CollectionService } from '@core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import {
    COLLECTION_NAME_CHECK_DEBOUNCE_MS,
    COLLECTION_NAME_CHECK_MIN_MS,
    COLLECTION_NAME_MAX_LENGTH,
    NAME_CHECK_FAILED_MESSAGE,
    NameCheckOutcome,
} from '../../steps/collection-preview/collection-preview.constants';

/**
 * The Collection Name field of the Create Collection flow, with its live "is this name taken"
 * check. Mirrors the typed name into the creation draft.
 */
@Component({
    selector: 'app-collection-name-field',
    standalone: true,
    imports: [Input, ReactiveFormsModule],
    templateUrl: './collection-name-field.component.html',
    styleUrl: './collection-name-field.component.scss',
})
export class CollectionNameFieldComponent {
    /** Built-in destroy reference used to tear down subscriptions */
    private destroyRef = inject(DestroyRef);

    /** Service holding the Create Collection draft */
    private stateService = inject(CollectionCreationStateService);

    /** Service for collection API operations */
    private collectionService = inject(CollectionService);

    /** The field wrapper, scrolled into view when Next or Create finds a problem with the name */
    private nameFieldRef = viewChild<ElementRef<HTMLElement>>('nameField');

    /** Current collection name length, driving the max-character hint */
    protected collectionNameLength = signal<number>(0);

    /** Whether the typed collection name matches an existing collection */
    protected isDuplicateCollectionName = signal<boolean>(false);

    /**
     * Whether the typed collection name is still waiting on its uniqueness answer — from the
     * keystroke, through the debounce, until the answer for that text lands.
     */
    public isCheckingName = signal<boolean>(false);

    /** Whether the uniqueness request for the typed name has actually been sent, driving the "Checking…" hint */
    protected isNameLookupSent = signal<boolean>(false);

    /** Whether the typed name came back unused, driving the "Name is available" hint */
    protected isNameAvailable = signal<boolean>(false);

    /** Whether the empty name should be flagged as required (after Next or Create, or once cleared) */
    protected isNameRequiredError = signal<boolean>(false);

    /** Whether a check that a held Next or Create click was waiting on failed */
    protected isNameCheckFailedError = signal<boolean>(false);

    /**
     * Where the check for a name stands. Only ever describes the name in the field: typing resets
     * it, and a result for older text is dropped.
     */
    private nameCheck = signal<{
        name: string;
        status: 'pending' | 'available' | 'taken' | 'failed';
    } | null>(null);

    /** Each settled check, so a held click can pick up its result */
    private nameCheckSettled$ = new Subject<{
        name: string;
        status: 'available' | 'taken' | 'failed';
    }>();

    /** Each edit of the name, which cancels a held click */
    private nameEdited$ = new Subject<void>();

    /** Names to check right away, skipping the typing debounce — for a click with no answer yet */
    private checkNow$ = new Subject<string>();

    /**
     * The inline error beside the Collection Name label, or empty when there is none. Driven by
     * signals only: the app is zoneless, so the form's own error flags would not refresh it.
     */
    protected nameError = computed<string>(() => {
        if (this.collectionNameLength() >= COLLECTION_NAME_MAX_LENGTH)
            return 'Maximum 80 characters reached';
        if (this.isDuplicateCollectionName()) return 'Collection name already exists';
        if (this.isNameRequiredError()) return 'Collection name is required';
        if (this.isNameCheckFailedError()) return NAME_CHECK_FAILED_MESSAGE;
        return '';
    });

    /** Form holding the collection's name */
    protected collectionForm = new FormGroup({
        collectionName: new FormControl('', [
            Validators.required,
            Validators.maxLength(COLLECTION_NAME_MAX_LENGTH),
        ]),
    });

    /** Maximum length allowed for a collection name */
    protected readonly collectionNameMaxLength = COLLECTION_NAME_MAX_LENGTH;

    /** Path to the shared SVG icon sprite */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** Shared SVG icon map */
    protected icons = SVG_ICONS;

    constructor() {
        this.initializeFormFromState();
        this.setupFormValueChanges();
        this.setupDuplicateNameCheck();
    }

    /** Marks the field touched so it is outlined, flagging an empty name */
    public markFormTouched(): void {
        this.collectionForm.get('collectionName')?.markAsTouched();
        this.isNameRequiredError.set(this.currentName().length === 0);
    }

    /**
     * Scrolls the Collection Name field into view and focuses it, so an error shown under it is
     * seen even when the page has been scrolled.
     */
    public revealNameField(): void {
        const field = this.nameFieldRef()?.nativeElement;
        if (!field) return;

        field.scrollIntoView({ behavior: 'smooth', block: 'center' });
        field.querySelector('input')?.focus({ preventScroll: true });
    }

    /**
     * Checks whether the name can be used, waiting for an answer still in flight.
     *
     * @returns Observable emitting one {@link NameCheckOutcome}, then completing.
     */
    public checkNameForCreate(): Observable<NameCheckOutcome> {
        const nameControl = this.collectionForm.get('collectionName');
        const name = this.currentName();

        if (!name) {
            this.markFormTouched();
            this.revealNameField();
            return of('invalid');
        }

        if (name.length >= COLLECTION_NAME_MAX_LENGTH || nameControl?.hasError('maxlength')) {
            nameControl?.markAsTouched();
            this.revealNameField();
            return of('invalid');
        }

        const check = this.nameCheck();
        const isForName = check?.name === name;

        if (isForName && check.status === 'available') return of('available');
        if (isForName && check.status === 'taken') {
            this.revealNameField();
            return of('taken');
        }

        const outcome$: Observable<NameCheckOutcome> = merge(
            this.nameCheckSettled$.pipe(
                filter((result) => result.name === name),
                map((result): NameCheckOutcome => result.status),
            ),
            this.nameEdited$.pipe(map((): NameCheckOutcome => 'cancelled')),
        ).pipe(
            take(1),
            tap((outcome) => {
                if (outcome === 'taken') this.revealNameField();
                if (outcome === 'failed') this.isNameCheckFailedError.set(true);
            }),
        );

        // Nothing in flight for this name (none yet, or the last one failed): check it now.
        if (!(isForName && check.status === 'pending')) {
            return new Observable<NameCheckOutcome>((subscriber) => {
                const subscription = outcome$.subscribe(subscriber);
                this.checkNow$.next(name);
                return subscription;
            });
        }

        return outcome$;
    }

    /**
     * Shows the name as taken and brings the field into view — for when the create request
     * itself rejects the name, e.g. another user took it after the check passed.
     */
    public showNameTaken(): void {
        const name = this.currentName();
        if (!name) return;

        this.applyNameCheck(name, false);
        this.revealNameField();
    }

    /**
     * The trimmed name in the field.
     *
     * @returns The name, or an empty string.
     */
    private currentName(): string {
        return this.collectionForm.get('collectionName')?.value?.trim() ?? '';
    }

    /**
     * Asks the server whether a collection already uses `name`.
     *
     * @param name - The trimmed name to look up.
     * @returns Observable emitting `true` when free, `false` when taken, `null` when the lookup failed.
     */
    private lookupName(name: string): Observable<boolean | null> {
        return this.collectionService
            .getAllCollections({
                page: 1,
                limit: 1,
                filters: { collectionName: { _eq: name } },
            })
            .pipe(
                map((raw) => ((raw as { data?: CollectionResponse[] }).data ?? []).length === 0),
                catchError(() => of(null)),
            );
    }

    /**
     * Records the server's answer for `name` and shows it on the field: "Name is available", or
     * the inline "Collection name already exists" error.
     *
     * @param name - The name the answer is for.
     * @param available - Whether no collection uses it.
     */
    private applyNameCheck(name: string, available: boolean): void {
        this.nameCheck.set({ name, status: available ? 'available' : 'taken' });

        if (available) {
            this.isNameAvailable.set(true);
            return;
        }

        const nameControl = this.collectionForm.get('collectionName');
        this.isNameAvailable.set(false);
        this.isDuplicateCollectionName.set(true);
        nameControl?.setErrors({ ...(nameControl.errors ?? {}), duplicate: true });
        nameControl?.markAsTouched();
    }

    /** Strips a stale duplicate-name flag without disturbing the field's other errors */
    private clearDuplicateError(): void {
        this.isDuplicateCollectionName.set(false);

        const nameControl = this.collectionForm.get('collectionName');
        if (!nameControl?.hasError('duplicate')) return;

        const remainingErrors = { ...nameControl.errors };
        delete remainingErrors['duplicate'];

        nameControl.setErrors(Object.keys(remainingErrors).length > 0 ? remainingErrors : null);
    }

    /** Restores the saved draft name into the field */
    private initializeFormFromState(): void {
        const savedName = this.stateService.collectionInformation().collectionName ?? '';

        this.collectionForm.patchValue({ collectionName: savedName }, { emitEvent: false });
        this.collectionNameLength.set(savedName.length);
    }

    /** Mirrors every edit of the name back into the draft */
    private setupFormValueChanges(): void {
        this.collectionForm.valueChanges
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((values) => {
                const name = values.collectionName ?? '';
                this.collectionNameLength.set(name.length);
                this.stateService.updateCollectionInformation({ collectionName: name });
            });
    }

    /**
     * Checks the typed collection name against existing collections as the user pauses
     * typing, surfacing a duplicate error inline on the field instead of at submit time.
     */
    private setupDuplicateNameCheck(): void {
        const nameControl = this.collectionForm.get('collectionName');
        if (!nameControl) return;

        const isCheckable = (name: string): boolean =>
            name.length > 0 && name.length < COLLECTION_NAME_MAX_LENGTH;

        const typed$ = nameControl.valueChanges.pipe(
            map((value) => value?.trim() ?? ''),
            tap((name) => {
                this.nameEdited$.next();
                this.clearDuplicateError();
                this.isNameAvailable.set(false);
                this.isNameLookupSent.set(false);
                this.isNameCheckFailedError.set(false);
                // Clearing a name the user had touched flags it as required straight away.
                this.isNameRequiredError.set(name.length === 0 && nameControl.touched);
                this.nameCheck.set(isCheckable(name) ? { name, status: 'pending' } : null);
                this.isCheckingName.set(isCheckable(name));
            }),
            map((name) => ({ name, delayMs: COLLECTION_NAME_CHECK_DEBOUNCE_MS })),
        );

        const now$ = this.checkNow$.pipe(
            tap((name) => {
                this.isNameCheckFailedError.set(false);
                this.nameCheck.set({ name, status: 'pending' });
                this.isCheckingName.set(true);
            }),
            map((name) => ({ name, delayMs: 0 })),
        );

        merge(typed$, now$)
            .pipe(
                // A newer edit or check drops any wait or request still pending.
                switchMap(({ name, delayMs }) => {
                    if (!isCheckable(name)) return EMPTY;

                    return timer(delayMs).pipe(
                        tap(() => this.isNameLookupSent.set(true)),
                        switchMap(() =>
                            forkJoin([this.lookupName(name), timer(COLLECTION_NAME_CHECK_MIN_MS)]),
                        ),
                        map(([available]) => ({ name, available })),
                    );
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(({ name, available }) => {
                // Only a result for the name still in the field counts.
                if (name !== this.currentName()) return;

                this.isCheckingName.set(false);
                this.isNameLookupSent.set(false);

                if (available === null) {
                    this.nameCheck.set({ name, status: 'failed' });
                    this.nameCheckSettled$.next({ name, status: 'failed' });
                    return;
                }

                this.applyNameCheck(name, available);
                this.nameCheckSettled$.next({ name, status: available ? 'available' : 'taken' });
            });
    }
}
