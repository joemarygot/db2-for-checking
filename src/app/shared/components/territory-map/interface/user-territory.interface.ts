export interface TerritoryUser {
    id: number;
    name: string;
    color: string;
    territory: [number, number][];
    /** Arbitrary data passed as context to the consumer-defined popup template */
    popupData?: unknown;
}
