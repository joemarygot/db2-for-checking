/** Angular Imports */
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FieldTree, form } from '@angular/forms/signals';

/** Feature Imports */
import { CreateScreenSetup } from '@features/screens/interfaces';

/** Local Imports */
import { createScreenSetupSchema } from './create-screen-setup.schema';

/** A Setup step filled in completely, for a non-demo screen. */
const FILLED: CreateScreenSetup = {
    screenName: 'Lobby Screen',
    description: '',
    screenType: 'type-1',
    dealerId: 'dealer-1',
    templateId: 'template-1',
    isDemo: false,
};

/** Builds the Setup form over the given values. */
function setupForm(values: Partial<CreateScreenSetup>): FieldTree<CreateScreenSetup> {
    return TestBed.runInInjectionContext(() =>
        form(signal<CreateScreenSetup>({ ...FILLED, ...values }), createScreenSetupSchema),
    );
}

/** The error messages a field shows. */
const messages = (field: FieldTree<unknown>): (string | undefined)[] =>
    field()
        .errors()
        .map((error) => error.message);

describe('createScreenSetupSchema', () => {
    it('[E18] requires a name, a screen type and a template, and caps the name at 90 characters', () => {
        expect(setupForm({})().valid()).toBe(true);

        const blank = setupForm({ screenName: '', screenType: '', templateId: '' });
        expect(blank().valid()).toBe(false);
        expect(messages(blank.screenName)).toEqual(['Screen name is required']);
        expect(messages(blank.screenType)).toEqual(['Screen type is required']);
        expect(messages(blank.templateId)).toEqual(['Select a template']);

        expect(setupForm({ screenName: 'a'.repeat(90) })().valid()).toBe(true);
        const long = setupForm({ screenName: 'a'.repeat(91) });
        expect(messages(long.screenName)).toEqual(['Screen name must be at most 90 characters']);
    });

    it('[NTV-680 AC3a] treats a name of only spaces as missing, so Proceed stays disabled', () => {
        const spaces = setupForm({ screenName: '   ' });
        expect(spaces().valid()).toBe(false);
        expect(messages(spaces.screenName)).toEqual(['Screen name is required']);

        expect(setupForm({ screenName: '  Lobby Screen  ' })().valid()).toBe(true);
    });

    it('[NTV-680 AC3c] keeps the form invalid for a tab-and-space name and valid once a real name is typed', () => {
        const model = signal<CreateScreenSetup>({ ...FILLED, screenName: ' \t ' });
        const setup = TestBed.runInInjectionContext(() => form(model, createScreenSetupSchema));
        expect(setup().valid()).toBe(false);

        model.update((value) => ({ ...value, screenName: ' Lobby ' }));
        expect(setup().valid()).toBe(true);
    });

    it('[NTV-680 E34] shows a single "required" error for an empty name', () => {
        const empty = setupForm({ screenName: '' });

        expect(messages(empty.screenName)).toEqual(['Screen name is required']);
    });

    it('[E19] requires a dealer unless the screen is a demo', () => {
        const noDealer = setupForm({ dealerId: '' });
        expect(noDealer().valid()).toBe(false);
        expect(messages(noDealer.dealerId)).toEqual(['Dealer is required']);

        expect(setupForm({ dealerId: '', isDemo: true })().valid()).toBe(true);
    });
});
