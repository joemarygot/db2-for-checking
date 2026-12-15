/** Angular Imports */
import { Directive, TemplateRef, inject, input } from '@angular/core';

/**
 * Marks an `<ng-template>` as the body of one Add Content picker tab.
 *
 * @description
 * The value is the `id` of the matching entry in `AddContentComponent.pickerTabs` — the modal
 * renders whichever template matches the active tab, so only that tab's body is instantiated.
 * A picker with no tabs projects its body through the modal's default slot instead.
 *
 * @example
 * <app-add-content source="custom" [pickerTabs]="pickerTabs">
 *     <ng-template appAddContentTab="channels">
 *         <app-channel-grid />
 *     </ng-template>
 *     <ng-template appAddContentTab="floating">
 *         <app-floating-grid />
 *     </ng-template>
 * </app-add-content>
 */
@Directive({
    selector: 'ng-template[appAddContentTab]',
    standalone: true,
})
export class AddContentTabDirective {
    /** Id of the picker tab this template fills */
    public tabId = input.required<string>({
        alias: 'appAddContentTab',
    });

    /** Template rendered while {@link tabId} is the active tab */
    public template = inject<TemplateRef<unknown>>(TemplateRef);
}
