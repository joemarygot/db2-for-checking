/**
 * Interface representing the territory state in the create territory step
 */
export interface TerritoryState {
    /** Array of lat/lng pairs representing the territory boundary */
    coordinates: number[][];
    /** Hex or HSL color string for the territory polygon */
    color: string;
    /** History of markers and their coordinates for undo functionality */
    undoedMarkers: { marker: unknown; latLang: unknown }[];
    /** Number of points that have been undone */
    undoPoints: number;
    /** Area of the territory in square units */
    area: number;
}

/**
 * Valid roles for the territory step
 */
export type TerritoryStepRole = 'dealer' | 'agent'; // This should ideally come from a shared type
