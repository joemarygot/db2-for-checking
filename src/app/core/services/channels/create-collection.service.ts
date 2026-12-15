/** Angular Imports */
import { computed, Injectable, signal } from '@angular/core';

/** Local Imports */
import {
    CollectionCreationStepStateMap,
    CollectionInformationState,
    CollectionPreviewState,
    CollectionSubmissionPayload,
    DEFAULT_COLLECTION_INFORMATION_STATE,
    DEFAULT_COLLECTION_PREVIEW_STATE,
    DEFAULT_SELECT_CHANNELS_STATE,
    SelectChannelsState,
} from './create-collection.interface';

/**
 * @description Holds the Create Collection draft across its two steps.
 * @remarks State is intentionally in-memory only: the draft resets on reload, so nothing is
 * persisted to `localStorage`.
 * @example
 * ```ts
 * this.stateService.updateCollectionInformation({ collectionName: 'World Channels' });
 * ```
 */
@Injectable({ providedIn: 'root' })
export class CollectionCreationStateService {
    /** Draft state for every step of the flow */
    private readonly _draftState = signal<CollectionCreationStepStateMap>(this.buildDefaults());

    /** Collection information step state */
    public readonly collectionInformation = computed(
        () => this._draftState().collectionInformation,
    );

    /** Channel selection step state */
    public readonly selectChannels = computed(() => this._draftState().selectChannels);

    /** Collection preview step state */
    public readonly collectionPreview = computed(() => this._draftState().collectionPreview);

    /** The complete draft state */
    public readonly draftState = computed(() => this._draftState());

    /**
     * @description Merges a partial update into one step's state.
     * @param stepKey - The step to update.
     * @param stepData - The fields to merge into that step.
     * @returns void
     */
    public updateStepState<K extends keyof CollectionCreationStepStateMap>(
        stepKey: K,
        stepData: Partial<CollectionCreationStepStateMap[K]>,
    ): void {
        this._draftState.update((currentState) => ({
            ...currentState,
            [stepKey]: {
                ...currentState[stepKey],
                ...stepData,
            },
        }));
    }

    /**
     * @description Updates the collection information state.
     * @param data - Partial collection information to merge.
     * @returns void
     */
    public updateCollectionInformation(data: Partial<CollectionInformationState>): void {
        this.updateStepState('collectionInformation', data);
    }

    /**
     * @description Updates the channel selection state.
     * @param data - Partial selection data to merge.
     * @returns void
     */
    public updateSelectChannels(data: Partial<SelectChannelsState>): void {
        this.updateStepState('selectChannels', data);
    }

    /**
     * @description Updates the collection preview state.
     * @param data - Partial preview data to merge.
     * @returns void
     */
    public updateCollectionPreview(data: Partial<CollectionPreviewState>): void {
        this.updateStepState('collectionPreview', data);
    }

    /**
     * @description Resets every step back to its defaults.
     * @returns void
     */
    public resetAllStates(): void {
        this._draftState.set(this.buildDefaults());
    }

    /**
     * @description Resets one step back to its defaults.
     * @param stepKey - The step to reset.
     * @returns void
     */
    public resetStepState<K extends keyof CollectionCreationStepStateMap>(stepKey: K): void {
        const defaults = this.buildDefaults();

        this._draftState.update((currentState) => ({
            ...currentState,
            [stepKey]: defaults[stepKey],
        }));
    }

    /**
     * @description Flattens the draft into the fields needed to build a create payload.
     * @returns The collection name, position, and ordered channel ids.
     */
    public getSubmissionPayload(): CollectionSubmissionPayload {
        const { collectionInformation, selectChannels } = this._draftState();

        return {
            collectionName: collectionInformation.collectionName,
            position: collectionInformation.position ?? 1,
            channelIds: selectChannels.selectedIds,
        };
    }

    /**
     * @description Builds a fresh state map, copying each step's defaults.
     * @remarks The spreads matter: the `DEFAULT_*` objects are module-level singletons, so
     * handing them out directly would let one draft's edits leak into the next.
     * @returns A state map at its defaults.
     */
    private buildDefaults(): CollectionCreationStepStateMap {
        return {
            collectionInformation: { ...DEFAULT_COLLECTION_INFORMATION_STATE },
            selectChannels: { ...DEFAULT_SELECT_CHANNELS_STATE },
            collectionPreview: { ...DEFAULT_COLLECTION_PREVIEW_STATE },
        };
    }
}
