## Table Configs

field - the field name of the data object
header - the header name of the column
width - the width of the column
type - the type of the column (image, status, status-copy, badges, link, actions)
-image - the image url
-status - the status color set
-status-copy - the status color and copyable
-actions - the actions
-hasRedirect - the column has redirect
-copy - the column has copy icon

### Sample Table Configs

```typescript
export const LICENSE_COLUMNS: any[] = [
    { field: 'screenshot', header: 'Screenshot', width: '120px', type: 'image' },
    {
        field: 'displayStatus',
        header: 'Display Status',
        width: '150px',
        type: 'status',
        color: '#8DCB2C',
    },
    { field: 'licenseKey', header: 'License Key', width: '250px', type: 'copy' },
    { field: 'tags', header: 'Tags', width: '200px', type: 'badges' },
    { field: 'dealer', header: 'Dealer', width: '200px' },
    { field: 'host', header: 'Host', width: '200px', hasRedirect: true },
    { field: 'anydesk', header: 'Anydesk', width: '200px' },
    { field: 'alias', header: 'Alias', width: '150px' },
    { field: 'installationDate', header: 'Installation Date', width: '150px' },
    {
        field: 'actions',
        header: 'Actions',
        width: '150px',
        type: 'actions',
        actions: [
            { icon: 'export', name: 'export', color: '#8DCB2C' },
            { icon: 'screens', name: 'screens', color: '#8DCB2C' },
            { icon: 'delete', name: 'delete', color: '#8DCB2C' },
            { icon: 'chevron', name: 'details', color: '#8DCB2C' },
        ],
    },
];
```
