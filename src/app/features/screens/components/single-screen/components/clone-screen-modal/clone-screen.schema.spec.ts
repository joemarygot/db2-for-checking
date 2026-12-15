/** Angular Imports */
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FieldTree, form } from '@angular/forms/signals';

/** Feature Imports */
import { CloneScreenDraft } from '@features/screens/interfaces';

/** Local Imports */
import { cloneScreenSchema } from './clone-screen.schema';

/** A clone draft filled in completely. */
const FILLED: CloneScreenDraft = {
    screenName: 'Lobby Screen (copy)',
    description: '',
    screenTypeId: 'type-1',
    dealerId: 'dealer-1',
    hostId: 'host-1',
    isDemo: false,
};

/** Builds the clone form over the given values. */
function cloneForm(values: Partial<CloneScreenDraft>): FieldTree<CloneScreenDraft> {
    return TestBed.runInInjectionContext(() =>
        form(signal<CloneScreenDraft>({ ...FILLED, ...values }), cloneScreenSchema),
    );
}

describe('cloneScreenSchema', () => {
    it('[E20] requires a dealer and a host, and is valid once both are filled', () => {
        expect(cloneForm({})().valid()).toBe(true);

        const missing = cloneForm({ dealerId: '', hostId: '' });
        expect(missing().valid()).toBe(false);
        expect(
            missing
                .dealerId()
                .errors()
                .map((error) => error.message),
        ).toEqual(['Dealer is required']);
        expect(
            missing
                .hostId()
                .errors()
                .map((error) => error.message),
        ).toEqual(['Host is required']);
    });
});
