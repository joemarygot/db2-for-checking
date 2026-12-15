/** Angular Imports */
import {
    AfterViewInit,
    Component,
    computed,
    effect,
    input,
    model,
    output,
    viewChild,
} from '@angular/core';

/** Third Party Imports */
import { FormValueControl, ValidationError } from '@angular/forms/signals';
import { Input } from '@ntv360/component-pantry';

/**
 * Signal-Forms adapter around the pantry `ntv-input`.
 *
 * @description
 * `ntv-input` is a legacy `ControlValueAccessor` and declares `maxLength` as
 * `InputSignal<number | null>`, which violates Signal Forms' `FormUiControl`
 * contract (`number | undefined`) — so `[formField]` cannot bind to `ntv-input`
 * directly. This adapter implements {@link FormValueControl} so callers bind it
 * with pure Signal Forms (`[formField]`), with no `FormsModule`/`ngModel`. The
 * value is bridged through the `ntv-input` CVA by hand. The size limit is exposed
 * as `charLimit` (not `maxLength`) so the Field directive never tries to bind the
 * incompatible `maxLength` input.
 *
 * @example
 * <app-input-field
 *     label="Business Name*"
 *     placeholder="Enter business name"
 *     [showCharCount]="true"
 *     [charLimit]="100"
 *     [formField]="hostForm.businessName" />
 */
@Component({
    selector: 'app-input-field',
    imports: [Input],
    templateUrl: './input-field.component.html',
    styleUrl: './input-field.component.scss',
})
export class InputFieldComponent implements FormValueControl<string>, AfterViewInit {
    /** Field value — kept in sync with the bound `FieldTree` by the Field directive. */
    public readonly value = model<string>('');

    /** Validation errors, auto-bound from the field state by the Field directive. */
    public readonly errors = input<readonly ValidationError.WithOptionalFieldTree[]>([]);

    /** Touched state, auto-bound from the field state by the Field directive. */
    public readonly touched = input(false);

    /** Emitted on blur so the Field directive marks the field touched. */
    public readonly touch = output<void>();

    /** Input type forwarded to `ntv-input`. */
    public readonly type = input<'text' | 'email' | 'number' | 'password'>('text');

    /**
     * Native browser autocomplete behavior forwarded to `ntv-input`.
     *
     * @remarks
     * Defaults to `false` to keep the previous opt-out-by-default behavior.
     * Pass a standard token (e.g. `'current-password'`, `'new-password'`,
     * `'email'`) so password managers and browser autofill can still assist
     * on fields where that is desirable.
     */
    public readonly nativeAutocomplete = input<string | boolean>(false);

    /** Floating label text. */
    public readonly label = input<string | null>(null);

    /** Placeholder text. */
    public readonly placeholder = input('');

    /** Character limit (forwarded to `ntv-input`'s `maxLength`; renamed to dodge the Field clash). */
    public readonly charLimit = input<number | null>(null);

    /** Whether to render the character counter. */
    public readonly showCharCount = input(false);

    /**
     * Restricts input to digits — anything else is stripped as it is typed or pasted.
     *
     * @remarks
     * Preferred over `type="number"`, which admits `e`, `+`, `-` and renders spinners.
     * Pair with {@link charLimit} to cap the digit count.
     */
    public readonly digitsOnly = input(false);

    /**
     * Whether the input is disabled (e.g. auto-filled fields).
     *
     * @remarks
     * Named `isDisabled` because the Signal Forms Field directive reserves the
     * `disabled` binding on `[formField]` hosts.
     */
    public readonly isDisabled = input(false);

    /** Reference to the wrapped `ntv-input` to drive its CVA directly. */
    private readonly control = viewChild(Input);

    /** Last value written to / read from the CVA, to avoid echoing edits back (cursor jumps). */
    private synced = '';

    /** Whether to show a "Maximum of N characters reached" message once {@link charLimit} is hit. */
    public readonly showLimitWarning = input(false);

    /** First error message once touched; else the limit warning when enabled and reached; else `null`. */
    protected readonly displayError = computed(() => {
        if (this.touched() && this.errors().length) {
            return this.errors()[0]?.message ?? 'This field is invalid';
        }

        const limit = this.charLimit();
        return this.showLimitWarning() && limit !== null && this.value().length >= limit
            ? `Maximum of ${limit} characters reached`
            : null;
    });

    constructor() {
        // Push field → control. Skip when the value originated from the control itself.
        effect(() => {
            const next = this.value();
            const ctrl = this.control();
            if (!ctrl || next === this.synced) return;
            this.synced = next;
            ctrl.writeValue(next);
        });
    }

    ngAfterViewInit(): void {
        const ctrl = this.control();
        if (!ctrl) return;
        ctrl.registerOnChange((next: string) => this.onChange(next));
        ctrl.registerOnTouched(() => this.touch.emit());
    }

    /** Control → field. Records the value so the sync effect does not write it back. */
    protected onChange(next: string): void {
        const accepted = this.digitsOnly() ? next.replace(/\D/g, '') : next;

        if (accepted !== next) {
            const ctrl = this.control();
            ctrl?.writeValue(accepted);
            // The element already shows the rejected character, and `ntv-input`'s
            // `[value]` binding won't repaint a signal that lands back on the value
            // Angular last rendered — so set the DOM directly too.
            const element = ctrl?.inputElement()?.nativeElement;
            if (element) element.value = accepted;
        }

        this.synced = accepted;
        this.value.set(accepted);
    }
}
