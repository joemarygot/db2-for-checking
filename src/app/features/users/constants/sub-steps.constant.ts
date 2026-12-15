import type { StepperStep } from '../interfaces';

/**
 * Create new user step sub steps
 */
export const CREATE_TERRITORY_SUB_STEPS: StepperStep[] = [
    {
        id: 'cnu-st-1',
        label: 'Draw Territory',
        description: 'Draw your territory on the map',
    },
    {
        id: 'cnu-st-2',
        label: 'Name Territory and Confirm',
        description: 'Name your territory and confirm',
    },
];
