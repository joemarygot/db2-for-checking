# Administrative Tools handoff

**Status:** Built with dummy data. **Needs a security review before it is connected.**
**Design source:** Shared design repo, Main version, Administrative Tools

## Screens and files

| Screen                                                 | Address                          | Component                           |
| ------------------------------------------------------ | -------------------------------- | ----------------------------------- |
| Tools (Controls, XML Settings, Activity Codes, Cities) | `/tools`                         | `src/app/features/tools/`           |
| Global Settings                                        | pop-up, shared with Programmatic | `components/global-settings-modal/` |

- Interfaces: `src/app/core/services/admin-tools/admin-tools.interfaces.ts`
- Service: `src/app/core/services/admin-tools/admin-tools.service.ts`
- Dummy data: `src/app/core/mocks/admin-tools.mock.ts`

## Who can open it

Super Admin only.

## Security

These controls affect **every online player**. The real API must:

- check on the server that the caller is a Super Admin, for every call;
- record who ran each action or script, and when;
- never send the stored API key back to the browser.

## Calls

All **Proposed**.

| Method and address                       | Request type            | Reply type              | Used for           |
| ---------------------------------------- | ----------------------- | ----------------------- | ------------------ |
| `GET /api/tools/players`                 | —                       | `ApiPlayerSummary`      | Player counts      |
| `GET /api/tools/settings`                | —                       | `ApiGlobalSettings`     | Global Settings    |
| `PUT /api/tools/settings`                | `SaveGlobalSettingsDto` | `ApiGlobalSettings`     | Save settings      |
| `POST /api/tools/actions/:action`        | empty body              | `FleetActionResult`     | Admin actions      |
| `POST /api/tools/script`                 | `SendScriptDto`         | `SendScriptResult`      | Remote terminal    |
| `GET /api/tools/reference/:kind`         | —                       | `ApiReferenceItem[]`    | Lists              |
| `POST /api/tools/reference/:kind`        | `SaveReferenceDto`      | `ApiReferenceItem`      | Add                |
| `PUT /api/tools/reference/:kind/:itemId` | `SaveReferenceDto`      | `ApiReferenceItem`      | Edit               |
| `POST /api/tools/reference/:kind/delete` | `DeleteReferenceDto`    | `DeleteReferenceResult` | Delete one or many |

`:action` is `reboot-player`, `reboot-pi`, `renew-sockets` or `delete-screenshots`.
`:kind` is `xml`, `codes` or `cities`.

### Record fields by kind

| Kind     | Type                 | Fields                          |
| -------- | -------------------- | ------------------------------- |
| `xml`    | `XmlTagValues`       | `name`                          |
| `codes`  | `ActivityCodeValues` | `code`, `description`, `module` |
| `cities` | `CityValues`         | `city`, `state`, `region`       |

### Examples

`GET /api/tools/players`

```json
{ "total": 300, "online": 100, "inactive": 200 }
```

`PUT /api/tools/settings` (leave out `apiKey` to keep the stored key)

```json
{ "vistarNetworkId": "demo-network", "apiKey": "<new key>" }
```

Reply:

```json
{ "vistarNetworkId": "demo-network", "hasApiKey": true, "updatedAt": "2026-01-15T09:00:00.000Z" }
```

`POST /api/tools/actions/reboot-pi` replies `{ "action": "reboot-pi" }`.

`POST /api/tools/script`, with reply `{ "sent": true }`

```json
{ "script": "echo test" }
```

`POST /api/tools/reference/codes`

```json
{
    "values": {
        "code": "dealer_create_dealer",
        "description": "created a dealer",
        "module": "Dealer"
    }
}
```

Reply, also one item of the list:

```json
{
    "itemId": "codes-10",
    "values": {
        "code": "dealer_create_dealer",
        "description": "created a dealer",
        "module": "Dealer"
    },
    "createdAt": "2026-01-15T09:00:00.000Z"
}
```

`POST /api/tools/reference/codes/delete`, with reply `{ "deleted": 1 }`

```json
{ "itemIds": ["codes-10"] }
```

## Field rules

| Field             | Required | Limit                                                           | Notes                    |
| ----------------- | -------- | --------------------------------------------------------------- | ------------------------ |
| Reference fields  | All      | 80 characters for text fields                                   | Trimmed                  |
| `module`          | Yes      | `Advertiser`, `Dealer`, `Feed`, `Filler Feed`, `Filler Content` |                          |
| `state`, `region` | Yes      | Short fixed lists in `tools.constants.ts`                       | Should come from the API |
| `vistarNetworkId` | No       | None set                                                        |                          |
| `apiKey`          | No       | None set                                                        | Write-only               |
| `script`          | Yes      | None set                                                        |                          |

Duplicate codes, tags or cities are not checked.

## Behaviour

- Actions, scripts and deletes ask for confirmation.
- Cities can be edited and bulk deleted; there is no single-row delete.
- Search, filters and paging (10 rows) happen in the browser.

## Differences from the design

Sending a script asks for confirmation; the API key is masked and never shown again; success shows
a short message instead of a dialog.

## Dummy data only

Everything. **No request reaches a real device.**

## Not built and not tested

No tests written. Light mode was not checked.

## Questions for developers

1. Should fleet actions use the app's existing device-control service instead of new addresses?
2. Which actions need extra protection, such as typing a word to confirm?
3. How is a stored API key removed?
4. What length limits and duplicate rules apply?
