/** Angular Imports */
import { AbstractControl, AsyncValidatorFn, ValidationErrors } from '@angular/forms';

/** Core Imports */
import { ApiGetAllResponse, ApiUser, UsersService } from '@core';

import {
    catchError,
    distinctUntilChanged,
    first,
    map,
    Observable,
    of,
    switchMap,
    timer,
} from 'rxjs';

/**
 * Async email validator aligned with create-user input-information: search users by emailAddress,
 * excluding the dealer account currently being edited.
 *
 * @param usersService - Source of the emailAddress lookup
 * @param excludeUserId - Account being edited, so its own address never reads as taken
 * @param initialEmail - Address the form was hydrated with, when known. Leaving it untouched
 * short-circuits before both the lookup and `markAsTouched`, so simply opening the modal costs
 * no request and does not surface validation on a field the user has not been near.
 */
export function createDealerEditEmailAsyncValidator(
    usersService: UsersService,
    excludeUserId: () => string | undefined,
    initialEmail?: () => string,
): AsyncValidatorFn {
    return (control: AbstractControl): Observable<ValidationErrors | null> => {
        const email = String(control.value ?? '').trim();
        const original = String(initialEmail?.() ?? '').trim();
        if (original && email.toLowerCase() === original.toLowerCase()) {
            return of(null);
        }
        control.markAsTouched();
        if (!email) {
            return of(null);
        }
        if (control.errors?.['pattern']) {
            return of(null);
        }
        return timer(500).pipe(
            map(() => email),
            distinctUntilChanged(),
            switchMap((searchKey) =>
                usersService
                    .getAll({
                        page: 1,
                        pageSize: 15,
                        search: searchKey,
                        searchFields: 'emailAddress',
                    })
                    .pipe(
                        map((response: ApiGetAllResponse<ApiUser>) => {
                            const normalizedEmail = searchKey.toLowerCase();
                            const match = response.data.find(
                                (user) =>
                                    user.emailAddress?.trim().toLowerCase() === normalizedEmail,
                            );
                            if (!match) {
                                return null;
                            }
                            const excluded = excludeUserId();
                            if (excluded && match.userId === excluded) {
                                return null;
                            }
                            return { emailTaken: true };
                        }),
                        catchError(() => of(null)),
                    ),
            ),
            first(),
        );
    };
}
