/** Angular Imports */
import { Component, inject, input, output, signal } from '@angular/core';
import { Router } from '@angular/router';

/** Shared Imports */
import { ToastService } from '@shared';

/** Local Imports */
import { LocatorHostRow, LocatorPoint } from '../../interfaces/locator.interfaces';
import { categoryIcon } from '../../utils/locator.utils';

/** Map pop-up of one host: photo, status, category, opening hours, address and coordinates. */
@Component({
    selector: 'app-locator-host-popup',
    standalone: true,
    templateUrl: './locator-host-popup.component.html',
    styleUrl: './locator-host-popup.component.scss',
    host: {
        '[style.left.px]': 'point().x',
        '[style.top.px]': 'point().y',
        '(click)': '$event.stopPropagation()',
    },
})
export class LocatorHostPopupComponent {
    /** Opens the host page. */
    private router = inject(Router);

    /** Success and error messages. */
    private toastService = inject(ToastService);

    /** Host shown. */
    public row = input.required<LocatorHostRow>();

    /** Position of the host's pin inside the map. */
    public point = input.required<LocatorPoint>();

    /** Emits when the pop-up is closed. */
    public closed = output<void>();

    /** Path of the shared icon sprite. */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Whether the opening hours are listed. */
    public isHoursOpen = signal<boolean>(true);

    /** Icon of the host's category. */
    public categoryIcon = categoryIcon;

    /** Copies the host's coordinates. */
    public copyCoordinates(): void {
        navigator.clipboard.writeText(this.row().coordinates).then(
            () => this.toastService.success('Coordinates copied'),
            () => this.toastService.error('The coordinates could not be copied'),
        );
    }

    /** Opens the host's page, or says that a sample host has none. */
    public openHostPage(): void {
        const id = this.row().host.hostLocationId;
        if (id) {
            void this.router.navigate(['/hosts', id]);
        } else {
            this.toastService.info('This sample host has no details page');
        }
    }
}
