# Locator handoff

**Status:** Dealer and Super Admin views built with dummy data. Every call is **Proposed**.
**Design source:** Shared design canvas, "Super Admin · Locator" and "Dealer · Locator" artboards

## Screens and files

| Screen              | Address    | Component                                             |
| ------------------- | ---------- | ----------------------------------------------------- |
| Dealer Locator      | `/locator` | `src/app/features/locator/components/dealer-locator/` |
| Super Admin Locator | `/locator` | `src/app/features/locator/` (`LocatorComponent`)      |

Shared by both: `components/locator-territory-panel/` (Territory details, License Status, Hosts)
and `components/locator-host-popup/`. Types, constants and helpers sit in `interfaces/`,
`constants/`, `utils/` and `styles/` of the feature. Map pin icons: `public/assets/locator/`.

The old Admin Locator (icon sidebar, territory list and drawer, `LOCATOR_DATA`) was removed. The
shared `app-territory-map` is untouched because other pages still use it.

## Who can open it

| Role         | Access              |
| ------------ | ------------------- |
| Super Admin  | Super Admin Locator |
| Dealer Admin | Dealer Locator      |
| Dealer       | Dealer Locator      |

Guard used in `app.routes.ts`: `dealerViewGuard` picks the dealer route first.

## Calls

| State    | Method and address                       | Request type                    | Reply type                   | Used for                 |
| -------- | ---------------------------------------- | ------------------------------- | ---------------------------- | ------------------------ |
| Proposed | `GET /api/locator/my-territories`        | —                               | `ApiLocatorTerritory[]`      | Dealer view              |
| Proposed | `GET /api/locator/dealers`               | —                               | `ApiLocatorDealer[]`         | Admin dealer picker      |
| Proposed | `GET /api/locator/territories`           | —                               | `ApiLocatorAdminTerritory[]` | Admin map and lists      |
| Proposed | `POST /api/locator/territories`          | `CreateLocatorTerritoryDto`     | `ApiLocatorAdminTerritory`   | Add Territory (drawn)    |
| Proposed | `PATCH /api/locator/territories/:id`     | `UpdateLocatorTerritoryDto`     | `ApiLocatorAdminTerritory`   | Rename, edit, (un)assign |
| Proposed | `DELETE /api/locator/territories/:id`    | —                               | `string` (deleted id)        | Delete Territory         |
| Proposed | `POST /api/locator/territories/merge`    | `MergeLocatorTerritoriesDto`    | `ApiLocatorAdminTerritory`   | Merge                    |
| Proposed | `POST /api/locator/territories/unassign` | `UnassignLocatorTerritoriesDto` | `ApiLocatorAdminTerritory[]` | Unassign Selected        |

Interfaces: `src/app/core/services/locator/dealer-locator.interfaces.ts` and
`locator.interfaces.ts`. Services: `DealerLocatorService`, `LocatorService`. Every reply is wrapped
in `{ data }`. The admin view reloads dealers and territories after each change.

### Example territory (inside `data`, shortened)

```json
{
    "territoryId": "territory-gulf-coast",
    "name": "Gulf Coast",
    "kind": "merged",
    "dealerIds": ["locator-dealer-3", "locator-dealer-6"],
    "color": "#5B4BD6",
    "state": "Texas",
    "areaSquareKm": 512.3,
    "latitude": 29.69,
    "longitude": -94.49,
    "createdAt": "2025-01-15T00:00:00.000Z",
    "healthCheckedAt": "2026-01-15T09:00:00.000Z",
    "rings": [
        [
            [29.3, -94.72],
            [29.4, -94.8],
            [29.2, -94.9]
        ]
    ],
    "hosts": []
}
```

`hosts` has the same shape as in the dealer call (`ApiLocatorHost`).

### Example dealer

```json
{
    "dealerId": "locator-dealer-2",
    "name": "Alamo Screens",
    "initials": "AS",
    "logoUrl": "https://example.com/dealers/alamo-screens.png",
    "color": "#3D7BF7",
    "isActive": true,
    "hostCount": 9,
    "licenseCount": 28,
    "onlineCount": 22,
    "pendingCount": 2,
    "offlineCount": 3,
    "risk": "at-risk",
    "ageMonths": 14,
    "unassignedPercent": 22
}
```

## Behaviour

### Both views

- Territory panel order: Territory details (collapsed), License Status, Hosts.
- License Status counts **licenses**. Clicking a count narrows the **hosts**: Playing, Pending and
  Offline by pin state; Not installed by hosts with such a license. Click again to clear.
- Hosts search matches host name or license label. The Filter by dropdown is the app's shared
  filter dropdown, with multi-select Status (Playing, Pending, Offline, Not Installed, the License
  Status states) and Category, and a count badge. Search and filters also
  narrow the pins.
- Pin colour: inactive host grey; else red if any license is offline, amber if any is pending, else
  green.
- A pin or "navigate to area" centres the host, opens its pop-up and expands its row. Pop-up:
  photo, status, category, Operating Hours (open by default), address, coordinates with copy, View
  Host Details.
- Map buttons: zoom in, zoom out, fit all territories, reset.

### Dealer

- The map shows only the dealer's territories, outline only. With one territory it opens straight
  away; with several, clicking one opens its panel. Closing the panel returns to all territories.
- No territory menu, no dealer list.

### Super Admin

- **Territory Visibility** chips toggle Merged and Individual territories on the map.
- **Locator mode:** search dealers, pick several in the picker. The picker filter view has Status,
  Age, Unassigned, Hosts and Licenses chips, "Clear All" and "Show N Dealers". Picked dealers show
  as cards with Online, Pending and Offline counts. "navigate to area" opens the dealer's first
  territory. Clicking a territory opens the panel with pins.
- **Search dropdown (both modes):** opens on focus with a fade and slide. Header "Showing N Dealers"
  in Locator mode or "Showing N Territories" in Territory mode, with a filter icon. Rows have
  checkboxes (dealers in Locator mode, territories in Territory mode). Footer: Clear All and Apply.
  The two lists are linked: ticking a territory ticks and picks its dealers, and ticking a dealer ticks its territories. Clear All in either mode clears both. Unassigned territories have no dealer, so they keep their own tick.
  The filter view has a back arrow, chip groups and Clear All / Apply. Dealer groups: Status, Age,
  Unassigned, Hosts, Licenses. Territory groups: Type (Merged, Individual, plus Unassigned, which
  the design does not show), Hosts, Licenses.
- **Territory mode:** the switch shows "Shifting to Territory Mode" for about a second. The list
  shows territories of the dealers picked in Locator mode plus unassigned ones. Clicking picks one;
  Shift + Click adds to the selection and turns on the checklist. With two or more ticked, "Merge
  (n)" replaces "Add Territory".
- One picked territory: panel with the menu Rename, Edit Boundaries, Assign Dealer (Reassign Territory when it already has a dealer, in the same dealer list), Delete.
- Several picked: Selection panel with Combined totals, a warning when dealers differ, a Compare
  table and the menu Merge or Unassign Selected.
- **Merge Territory:** name, 14 colour swatches plus a rainbow swatch that opens the browser's colour
  picker (the design shows its own picker with hex and opacity, which is not built), and the
  territory outlines side by side. The colour is sent as a hex string.
- **Add Territory:** name and optional dealer, then a "No Dealer Assigned" warning if none, then
  draw on the map (click to add points, click the first point or Finish to close, Undo, Cancel). An
  overlap gives Modify, Clip Overlapping Areas (cuts the overlapping parts off and adds corners along the other territories' borders) or Keep.
  Then Review Territory Details and Save.
- **Edit Boundaries:** drag the white points, then Save Changes.
- Every change shows "Please Wait", then a success dialog. Escape closes dialogs, the pop-up and
  menus.

## Differences from the design

| Design                                             | Built                                                                                         |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| OpenStreetMap tiles                                | Google tiles, as the app's shared map uses                                                    |
| Sample territories in Alabama                      | Sample territories in Texas, to reuse the existing Austin hosts                               |
| DS Input, Select, Switch, Checkbox, Modal parts    | Plain inputs styled with locator tokens; `ntv-modal` and `app-confirmation-modal` for dialogs |
| Dealer card uses a profile thumbnail               | Proposed `logoUrl` picture; initials in the dealer colour when it is null                     |
| Territory mode shows only the selected dealers'    | Also shows unassigned territories, so Assign Dealer can be reached                            |
| Compare table has a "New 90d" column, stalled note | Not built: no "added" date in the data                                                        |
| Clip Overlapping Areas                             | Drops corners inside other territories; no true polygon clipping                              |
| Overlap check                                      | Corner-in-polygon test; edges that cross without a corner inside are missed                   |
| Mixed-dealer merge asks which dealer keeps it      | Merged territory keeps every dealer                                                           |
| Merged territory: admin-limited hosts              | Not applied; the call should return only visible hosts                                        |

## Dummy data only

All 26 dealers, their pictures (placeholder images from picsum.photos), territories, hosts, licenses, photos and opening hours. Dealer counts are worked out
from the hosts inside their territories. Only the first three Austin hosts have a host page; the
others say they have none. The mock store keeps changes until the page reloads. Admin edits also
show in the Dealer view, which reads the same store as `locator-dealer-1`.

## Not built and not tested

- `npm run build` passes. Not checked in the browser: the browser extension was not connected.
- Unit tests were not run: the Playwright test browser is not installed. `locator.component.spec.ts`
  was updated to mock `LocatorService`.
- `npm run inject:testid` was not run; test ids were added by hand.
- Narrow windows, dark mode and full keyboard use were not checked.

## Questions for developers

1. Can one call return territories with hosts and license states? How fresh must health be?
2. Which map provider and key should production use?
3. Who limits the hosts of a merged territory for each dealer?
4. Should overlap checks and clipping happen on the server, with real polygon maths?
5. When merging territories of different dealers, who keeps the result?
6. Where do dealer risk, age and unassigned share come from?
