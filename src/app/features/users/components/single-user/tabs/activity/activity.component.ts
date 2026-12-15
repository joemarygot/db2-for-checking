/** Angular Imports */
import { DatePipe } from '@angular/common';
import { Component, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY } from 'rxjs';

/** Third Party Imports */
import { Button } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiUserActivity, UsersService } from '@core';

/** Shared Imports */
import { NtvTableCellDirective, TableComponent } from '@shared';
import { SVG_ICONS } from '@shared/constants';
import { withLoading } from '@shared/utils';

/** Local Imports */
import { SINGLE_USER_ACTIVITY_TABLE_COLUMNS } from '@features/users/constants';
import { SINGLE_USER_ICONS_SPRITE_PATH } from '../../single-user.constants';

@Component({
    selector: 'app-activity',
    imports: [Button, DatePipe, NtvTableCellDirective, TableComponent],
    templateUrl: './activity.component.html',
    styleUrl: './activity.component.scss',
})
export class ActivityComponent {
    /** Users API. */
    private readonly userService = inject(UsersService);

    /** Tears down subscriptions when the component is destroyed. */
    private readonly destroyRef = inject(DestroyRef);

    /** User whose activity is shown. */
    public readonly userId = input.required<string>();

    /** Columns of the activity table. */
    protected readonly tableColumns = SINGLE_USER_ACTIVITY_TABLE_COLUMNS;

    /** True while the activity is loading. */
    protected readonly isFetchingUserActivities = signal<boolean>(false);

    /** Activity rows shown in the table. */
    protected readonly userActivities = signal<ApiUserActivity[]>([]);

    /** Bumped to fetch the activity again. */
    private readonly refreshTrigger = signal<number>(0);

    /** Path to the shared SVG sprite. */
    protected readonly spritePath = SINGLE_USER_ICONS_SPRITE_PATH;

    /** Sprite icon ids. */
    protected readonly icons = SVG_ICONS;

    constructor() {
        effect(() => {
            const id = this.userId();
            this.refreshTrigger();
            this.userService
                .getActivities(id)
                .pipe(
                    withLoading(this.isFetchingUserActivities),
                    catchError(() => EMPTY),
                    takeUntilDestroyed(this.destroyRef),
                )
                .subscribe((response) => this.userActivities.set(response.data));
        });
    }

    /** Fetches the activity again. */
    protected onRefresh(): void {
        this.refreshTrigger.update((count) => count + 1);
    }
}
