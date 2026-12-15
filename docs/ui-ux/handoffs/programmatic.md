# Programmatic handoff

**Status:** Built with dummy data
**Design source:** Shared design repo, Main version, Programmatic ("Programmatic Page V2")

## Screens and files

| Screen                  | Address         | Component                                                  |
| ----------------------- | --------------- | ---------------------------------------------------------- |
| Vendors                 | `/programmatic` | `src/app/features/programmatic/`                           |
| Create or update vendor | pop-up          | `components/vendor-form-modal/`                            |
| Global Settings         | pop-up          | `src/app/features/tools/components/global-settings-modal/` |

- Interfaces: `src/app/core/services/programmatic/programmatic.interfaces.ts`
- Service: `src/app/core/services/programmatic/programmatic.service.ts`
- Dummy data: `src/app/core/mocks/programmatic.mock.ts`

## Who can open it

Super Admin only. Vendor changes affect every dealer host, so the server must check the role on
every call.

## Calls

All **Proposed**. Global Settings uses the two settings calls in
[administrative-tools.md](./administrative-tools.md), so both pages show the same values.

| Method and address                          | Request type         | Reply type            | Used for           |
| ------------------------------------------- | -------------------- | --------------------- | ------------------ |
| `GET /api/programmatic/vendors`             | —                    | `ApiVendor[]`         | Table and totals   |
| `POST /api/programmatic/vendors`            | `SaveVendorDto`      | `ApiVendor`           | Add Vendor         |
| `PUT /api/programmatic/vendors/:vendorId`   | `SaveVendorDto`      | `ApiVendor`           | Edit               |
| `PATCH /api/programmatic/vendors/:vendorId` | `SetVendorActiveDto` | `ApiVendor`           | On or off          |
| `POST /api/programmatic/vendors/delete`     | `DeleteVendorsDto`   | `DeleteVendorsResult` | Delete one or many |

### Examples

`POST /api/programmatic/vendors`

```json
{
    "name": "Skyline Ad Network",
    "vendorKey": "skylineAdNetwork",
    "description": "Programmatic ads",
    "apiUrl": "https://api.skyline.example.com/v1",
    "keyValues": [{ "key": "venue", "value": "retail" }]
}
```

Reply (the request plus these fields):

```json
{
    "vendorId": "vendor-15",
    "status": "Development",
    "isActive": true,
    "createdAt": "2026-01-15T09:00:00.000Z"
}
```

`PATCH /api/programmatic/vendors/vendor-15`

```json
{ "isActive": false }
```

`POST /api/programmatic/vendors/delete`, with reply `{ "deleted": 1 }`

```json
{ "vendorIds": ["vendor-15"] }
```

## Field rules

| Field         | Required | Limit                                  | Unique              | Notes                                                                    |
| ------------- | -------- | -------------------------------------- | ------------------- | ------------------------------------------------------------------------ |
| `name`        | Yes      | 80 characters                          | No                  | Trimmed                                                                  |
| `vendorKey`   | Yes      | 80 characters                          | Yes, ignoring case  | Trimmed                                                                  |
| `description` | No       | 500 characters                         | No                  |                                                                          |
| `apiUrl`      | Yes      | Full web address                       | No                  | The form accepts `http` and `https`, though its message asks for `https` |
| `keyValues`   | No       | None set                               | Keys, ignoring case | Empty rows are dropped. Not for secrets                                  |
| `status`      | —        | `Staging`, `Development`, `Production` | —                   | New vendors start in Development; the screen cannot change it            |

## Behaviour

- Turning a vendor on or off, and deleting, ask for confirmation.
- Search covers name, key and address. Status filter, paging (10 rows) and timezone display
  happen in the browser.

## Differences from the design

Made-up vendor names and `example.com` addresses; the address format is checked; the API key shows
only as saved or not set.

## Dummy data only

Vendors and settings.

## Not built and not tested

No tests written. Light mode was not checked.

## Questions for developers

1. Must `apiUrl` be `https` only?
2. Who changes a vendor's status, and where?
3. Is there an existing vendor service this should use?
