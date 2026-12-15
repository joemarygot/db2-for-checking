/** Angular Imports */
import { maxLength, required, schema } from '@angular/forms/signals';

/** Local Imports */
import {
    CREATE_SCREEN_NAME_MAX_LENGTH,
    CREATE_SCREEN_TEXT_MAX_LENGTH,
} from '@features/screens/constants';
import { CloneScreenDraft } from '@features/screens/interfaces';

/** Signal Forms schema of the Clone Screen modal: name, screen type, dealer and host are required. */
export const cloneScreenSchema = schema<CloneScreenDraft>((path) => {
    required(path.screenName, { message: 'Screen name is required' });
    maxLength(path.screenName, CREATE_SCREEN_NAME_MAX_LENGTH, {
        message: `Screen name must be at most ${CREATE_SCREEN_NAME_MAX_LENGTH} characters`,
    });

    maxLength(path.description, CREATE_SCREEN_TEXT_MAX_LENGTH, {
        message: `Description must be at most ${CREATE_SCREEN_TEXT_MAX_LENGTH} characters`,
    });

    required(path.screenTypeId, { message: 'Screen type is required' });
    required(path.dealerId, { message: 'Dealer is required' });
    required(path.hostId, { message: 'Host is required' });
});
