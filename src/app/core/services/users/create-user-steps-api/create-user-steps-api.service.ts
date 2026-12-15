import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { delay } from 'rxjs';

import { ApiDealers } from '@core';

/**
 * This api service is responsible in performing api calls for the create user steps flow
 */
@Injectable({
    providedIn: 'root',
})
export class CreateUserStepsApiService {
    /**
     * Get all dealers
     */
    public getDealers(): Observable<ApiDealers[]> {
        // it should return a list of dealers but based on the user role, idk how they'll work it out, either I'll do it in the frontend or they handle it in the backend
        return of([
            { dealerId: 'dealer1', dealerName: 'Dealer 1' },
            { dealerId: 'dealer2', dealerName: 'Dealer 2' },
            { dealerId: 'dealer3', dealerName: 'Dealer 3' },
        ]).pipe(delay(1000));
    }

    /**
     * Check email availability
     */
    public checkEmailAvailability(email: string): Observable<boolean> {
        return of(email !== 'test@example.com').pipe(delay(400));
    }
}
