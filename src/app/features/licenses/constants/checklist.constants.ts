import { TableColumn } from '@shared';

export const CHECKLIST_COLUMNS: TableColumn[] = [
    { field: 'title', header: 'Available Titles', type: 'status', color: '#8DCB2C' },
    {
        field: 'actions',
        header: 'Actions',
        width: '150px',
        type: 'actions',
        actions: [
            { icon: 'pencil-box', name: 'edit', color: '#8DCB2C' },
            { icon: 'delete', name: 'delete', color: '#E73535' },
        ],
    },
];

export const CHECKLIST_DATA: { title: string }[] = [
    {
        title: 'Pre-Install Host (Software)',
    },
    {
        title: 'Pre-Install Host (Software)',
    },
    {
        title: 'Pre-Install Host (Software)',
    },
];
