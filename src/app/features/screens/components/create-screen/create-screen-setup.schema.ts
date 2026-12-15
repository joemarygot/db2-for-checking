/** Angular Imports */
import { maxLength, required, schema, validate } from '@angular/forms/signals';

/** Local Imports */
import {
    CREATE_SCREEN_NAME_MAX_LENGTH,
    CREATE_SCREEN_TEXT_MAX_LENGTH,
} from '@features/screens/constants/create-screen.constants';
import { CreateScreenSetup } from '@features/screens/interfaces';

/**
 * Signal Forms schema for the Create Screen Setup step.
 *
 * @remarks
 * Screen Name (not just spaces), Screen Type, Dealer Business Name and a template are required
 * (UAC 3a–3b); the Description is optional. A demo screen isn't tied to a dealer, so Dealer is only
 * required while Tag as Demo is off. Proceed stays disabled until the form is valid (UAC 3c).
 */
export const createScreenSetupSchema = schema<CreateScreenSetup>((path) => {
    required(path.screenName, { message: 'Screen name is required' });
    // `required` accepts a name of only spaces, so a blank-looking name is caught here.
    validate(path.screenName, ({ value }) =>
        value() !== '' && value().trim() === ''
            ? { kind: 'required', message: 'Screen name is required' }
            : null,
    );
    maxLength(path.screenName, CREATE_SCREEN_NAME_MAX_LENGTH, {
        message: `Screen name must be at most ${CREATE_SCREEN_NAME_MAX_LENGTH} characters`,
    });

    maxLength(path.description, CREATE_SCREEN_TEXT_MAX_LENGTH, {
        message: `Description must be at most ${CREATE_SCREEN_TEXT_MAX_LENGTH} characters`,
    });

    required(path.screenType, { message: 'Screen type is required' });
    required(path.dealerId, {
        message: 'Dealer is required',
        when: ({ valueOf }) => !valueOf(path.isDemo),
    });
    required(path.templateId, { message: 'Select a template' });
});
