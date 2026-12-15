/** Angular Imports */
import { computed, Directive, input } from '@angular/core';

/**
 * Explains why a control is disabled, on hover.
 *
 * @description
 * A disabled native button swallows hover events, so the message is put on the element that
 * wraps the control instead. The message only shows while {@link DisabledTooltipDirective.active}
 * is true, so an enabled control carries no tooltip. This is the one place that decides how a
 * disabled-state tooltip looks and behaves; restyle or swap the native `title` here and every
 * user follows.
 *
 * @example
 * ```html
 * <span [appDisabledTooltip]="'No license to export'" [disabledTooltipActive]="isEmpty()">
 *     <ntv-button [disabled]="isEmpty()">Export</ntv-button>
 * </span>
 * ```
 */
@Directive({
    selector: '[appDisabledTooltip]',
    standalone: true,
    host: {
        '[attr.title]': 'title()',
        '[attr.aria-disabled]': 'ariaDisabled()',
    },
})
export class DisabledTooltipDirective {
    /** Message shown on hover while the control is disabled. */
    public message = input<string | null | undefined>('', { alias: 'appDisabledTooltip' });

    /** Whether the control is disabled, and so whether the message shows. */
    public active = input<boolean>(false, { alias: 'disabledTooltipActive' });

    /** Text bound to the host's `title`, or null so the attribute is removed. */
    protected title = computed<string | null>(() =>
        this.active() && this.message() ? (this.message() as string) : null,
    );

    /** `aria-disabled` value for the host, or null when the control is enabled. */
    protected ariaDisabled = computed<string | null>(() => (this.active() ? 'true' : null));
}
