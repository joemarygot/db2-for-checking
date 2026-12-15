/** Defaults applied when building the create-collection payload. */
export const CREATE_COLLECTION_CONSTANTS = {
    /** Per-channel play duration in seconds */
    DEFAULT_DURATION: 30,
    /** Message shown by the success modal on a clean create */
    SUCCESS_MESSAGE: 'Your collection has been created successfully.',
    /** Message shown when the user advances without picking a channel */
    NO_CHANNELS_MESSAGE: 'Please select at least one channel first.',
    /** Message shown when the create request fails */
    CREATE_FAILED_MESSAGE: 'We could not create your collection. Please try again.',
    /** Message shown when the user submits without naming the collection */
    NO_NAME_MESSAGE: 'Collection Name is required. Please enter a valid name.',
    /** Message shown when the collection name reaches the length limit */
    NAME_TOO_LONG_MESSAGE: 'Collection Name must be less than 80 characters.',
    /** Message shown when the collection name is already taken */
    DUPLICATE_NAME_MESSAGE: 'Collection name already exists. Please enter a different name.',
    /** Message shown when the position is below the lowest allowed */
    INVALID_POSITION_MESSAGE: 'Position must be 1 or greater. Please enter a valid position.',
    /** Title of the popup asking what to do with a reorder that has not been saved */
    UNSAVED_ORDER_TITLE: 'Unsaved Order',
    /** Message of the popup asking what to do with a reorder that has not been saved */
    UNSAVED_ORDER_MESSAGE:
        "You've changed the order of the channels but haven't saved it. Save it before you continue, or discard the change?",
    /** Button that saves the order, then carries on */
    UNSAVED_ORDER_SAVE: 'Save Order',
    /** Button that drops the order change, then carries on */
    UNSAVED_ORDER_DISCARD: 'Discard',
    /** Position used when the draft never resolved one */
    DEFAULT_POSITION: 1,
} as const;

/** Validation bounds for the collection form. */
export const CREATE_COLLECTION_LIMITS = {
    /** Lowest position a new collection may take */
    MIN_POSITION: 1,
    /** Longest collection name the backend accepts */
    NAME_MAX_LENGTH: 80,
} as const;
