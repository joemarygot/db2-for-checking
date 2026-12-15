# <Page name> handoff

**Status:** Not started · Built with dummy data · API agreed · Connected
**Design source:** <design repo version or Figma page name, no share links>

## Screens and files

| Screen | Address    | Component                   |
| ------ | ---------- | --------------------------- |
|        | `/example` | `src/app/features/example/` |

## Who can open it

| Role         | Access |
| ------------ | ------ |
| Super Admin  |        |
| Dealer Admin |        |
| Dealer       |        |

Guard used in `app.routes.ts`:

## Calls

Mark each **Existing** or **Proposed**.

| State    | Method and address | Request type | Reply type     | Used for       |
| -------- | ------------------ | ------------ | -------------- | -------------- |
| Proposed | `GET /api/example` | —            | `ApiExample[]` | Load the table |

Interfaces: `src/app/core/services/example/example.interfaces.ts`

### Examples

One request and reply per call, with made-up data.

```json
{ "name": "Example" }
```

## Field rules

| Field | Required | Limit | Unique | Notes |
| ----- | -------- | ----- | ------ | ----- |

## Behaviour

Confirmations, search, filters, sorting, paging, export, empty and error states.

## Differences from the design

## Dummy data only

What is invented and must be replaced.

## Not built and not tested

## Questions for developers
