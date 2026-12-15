# Dealers and Single Dealer handoff

**Status:** Built with dummy data. Uses **Proposed** advertiser fields and delete call
**Design source:** Shared design canvas, "Dealers" page (Dealers and Dealer Details artboards)

The Show Analytics charts and the Impersonate Log, Programmatic and Territory tabs are covered in
[dealers-admin-view.md](./dealers-admin-view.md).

## Screens and files

| Screen          | Address            | Component                                                     |
| --------------- | ------------------ | ------------------------------------------------------------- |
| Dealers         | `/dealers`         | `src/app/features/dealers/`                                   |
| Single Dealer   | `/dealers/:id`     | `src/app/features/dealers/components/single-dealer/`          |
| Advertisers tab | `?tab=advertisers` | `src/app/features/dealers/components/dealer-advertisers-tab/` |

## Who can open it

| Role         | Access                    |
| ------------ | ------------------------- |
| Super Admin  | Yes                       |
| Dealer Admin | No, sent to the Dashboard |
| Dealer       | No, sent to the Dashboard |

Guard used in `app.routes.ts`: `dealerRestrictionGuard`.

## What changed

| Before                                                | Now                                            |
| ----------------------------------------------------- | ---------------------------------------------- |
| Dealer Alias could not be clicked                     | Alias and Business Name both open the dealer   |
| Business Name opened a new browser tab                | Both open in the same tab                      |
| Single Dealer's license table was always empty        | The dummy backend answers the existing call    |
| No Advertisers tab                                    | Advertisers tab with search, export and delete |
| Impersonate button did nothing                        | Opens the existing confirmation pop-up         |
| The pop-up showed 0 active hosts and 0 licenses       | Shows the dealer's counts                      |
| Impersonate first, both buttons filled                | Modify (outline) first, then Impersonate       |
| Active tab was invisible in the dark theme (all tabs) | Active tab is light in the dark theme          |

## Calls

| State    | Method and address                 | Request type               | Reply type           | Used for        |
| -------- | ---------------------------------- | -------------------------- | -------------------- | --------------- |
| Existing | `GET /api/dealers/:id/licenses`    | `DealerLicenseQueryParams` | `ApiDealerLicense[]` | Licenses tab    |
| Existing | `GET /api/dealers/:id/advertisers` | `BaseQueryParams`          | `ApiAdvertiser[]`    | Advertisers tab |
| Proposed | `DELETE /api/advertisers/:id`      | —                          | —                    | Delete a row    |

The Advertisers tab shows two **Proposed** fields of `ApiAdvertiser`: `contentCount` (Total Assets)
and `category`; the status dot uses the proposed `isActive`. See
[advertisers.md](./advertisers.md).

## Behaviour

- Advertisers tab: newest first, 10 at a time, search by name or alias from the shared minimum
  length. Delete asks first. Export writes the rows on screen.
- The Single Dealer Modify modal uses one muted label color and one 14px bold label style for its
  pantry inputs, City autocomplete, disabled State/Region fields, Email and Password.

## Differences from the design

| Design                                      | Built                                   |
| ------------------------------------------- | --------------------------------------- |
| Tab named "Activity Logs"                   | Still "Activity", as the tests expect   |
| Advertisers tab has a "Filter by" button    | Search and Export only                  |
| Licenses "LAN" and "WiFi" show counts       | Still "—" (unchanged)                   |
| Dealers list and detail restyled throughout | Only the changes listed above were made |

## Dummy data only

A dealer's licenses are made from the shared sample players placed under that dealer's hosts, so
license ids repeat between dealers and names can differ from the Licenses page.

## Not built and not tested

- Unit tests were not run: the test browser is not installed.
- Checked in the browser as Super Admin: opening a dealer from the alias, the license rows, the
  Advertisers tab, deleting there and opening the impersonate pop-up. Exporting, searching and
  completing an impersonation were not checked.
- The summary cards do not refresh after a delete.
- The other tabs were not changed or re-checked.

## Questions for developers

1. Is "Activity" or "Activity Logs" the agreed tab name?
2. Can dealer advertisers return asset count, category and status?
