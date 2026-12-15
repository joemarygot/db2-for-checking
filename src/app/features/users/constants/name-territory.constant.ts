import { NameTerritoryLayout } from '../interfaces';

export const NAME_TERRITORY_LAYOUT: NameTerritoryLayout = {
    accordions: [],

    details: [
        {
            label: 'Assigned Dealer',
            field: 'assignedTo',
        },
        {
            label: 'State',
            field: 'state',
        },
        {
            label: 'Total Area',
            field: 'area',
            suffix: ' km²',
            format: 'area',
        },
        {
            label: 'Created',
            field: 'createdAt',
            format: 'date',
        },
    ],
} as const;
