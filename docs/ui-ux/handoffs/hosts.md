# Hosts handoff

**Status:** Hosts list and Host Details compared with the design and partly applied. Create Host not changed.
**Design source:** Super Admin Hosts export (list, Create Host, Host Details)

## Screens and files

| Screen       | Address         | Component                                  |
| ------------ | --------------- | ------------------------------------------ |
| Hosts        | `/hosts`        | `src/app/features/hosts/`                  |
| Create Host  | `/hosts/create` | `components/create-host/`                  |
| Host Details | `/hosts/:id`    | `components/single-host/`                  |
| Advertisers  | tab on details  | `components/single-host/tabs/advertisers/` |

- Interfaces: `src/app/core/services/hosts/hosts.interfaces.ts`, `src/app/features/hosts/interface/`
- Service: `src/app/core/services/hosts/hosts.service.ts`
- Dummy data: `src/app/core/mocks/people.mock.ts`

## What changed to match the design

- Hosts list: Active and Inactive legend beside the table title. Show Analytics is now a
  secondary button placed before Add Host Place.
- Host Details: License Data table has a status legend. New Advertisers tab after Content.
  Activity moved one position to the right. The Terminal and Programmatic tabs were removed.

- Host Details License tab: Filter by (Status and Type), a checkbox column, a hint and an
  Unassign button that unassigns the checked licenses. Assign License moved to the host header.
  Status sends the existing `licenseStatus` param (Online `online`, Offline `offline`, Pending
  Install `pending`, Ready for Pairing `unassigned`, Disabled `inactive`). Type sends
  `screen.screenTypeId`. The dummy host licenses call honours `licenseStatus`; Ready for Pairing
  and Disabled are best-guess mappings that the developers have not agreed.

- Create Host: Step 1 search map is now Leaflet with OpenStreetMap tiles (no Google key needed), with a pin per result, a highlighted pin for the chosen place and a name and address card. Step 2 Create Screen follows the reference build: a Use Demo Screen banner, a Screen Details card (name, optional description, type) with a Choose a Template grid, and an Assign Playlist step with a zone canvas (Background plus zones), a playlist picker with Generate Playlist, and a Playlist Contents panel. Use Demo Screen opens Choose Demo Screen (category grid and Demo Preview); Next applies the demo's template and one dealer playlist per zone, then goes straight to Set Installation Date. Demo categories, their template mapping and preview images are made-up data in `demo-screens.constant.ts`.

## Calls

| Method and address               | Request type | Reply type            | Used for                  | Status       |
| -------------------------------- | ------------ | --------------------- | ------------------------- | ------------ |
| `GET /api/hosts/:id/advertisers` | —            | `ApiHostAdvertiser[]` | Advertisers tab on a host | **Proposed** |
| `GET /api/dealers/:id/playlists` | `BaseQueryParams` | `ApiGetAllResponse<ApiPlaylist>` | Playlist picker on Assign Playlist, and the demo's zone playlists | Existing in the service; mock route added (returns the signed-in dealer's playlists) |

Reply item:

```json
{
    "advertiserId": "advertiser-1",
    "businessName": "Sample Coffee Co",
    "category": "Cafe",
    "city": "Tuscaloosa",
    "state": "AL",
    "isActive": true,
    "contentCount": 4,
    "createdAt": "2026-10-01T09:00:00.000Z"
}
```

The dummy handler builds this from the advertiser placements in the mock data. It is not a real
call.

## Differences from the design

- Create Host: not changed. The design is a 2-step, host-only form. The app has 4 steps (host,
  screen, installation date, review), requires a dealer, and uses a live Google map. The design
  has no dealer field.
- Create Host Step 2: Add Content and Upload Content stay disabled for a playlist that already exists, because only playlists created in the wizard are saved with their added content. The reference enables them for every playlist. The Add Content modal is the shared one and has no Filter by control. Playlist content tiles no longer colour their footer by schedule status. Template previews are drawn from the mock templates, so their names and layouts differ from the reference's nine templates.
- Host Details tabs: the design has License, Content and Advertisers. The app keeps Activity
  as well.
- Host Details license toolbar: the design shows separate Filter by, Assign License, Unassign and
  Export buttons. The app keeps its quick-action menu plus Assign License.
- Hosts list search: the design text mentions DMA Name and `#Tag`. The app keeps its current
  placeholder because the API does not search tags yet.
- Breadcrumb on Host Details reads "Host" in the app and "Hosts" in the design. It comes from
  shared layout code and was not changed.
- Advertisers tab table sits without the white card the design uses.

## Not tested

- Narrow window, dark theme, and the dealer roles on the new Advertisers tab.
- No unit tests were written for the Advertisers tab.

- Graph consistency: Top Hosts now uses the shared `app-leaderboard` card with no icon (same card as Advertisers Top Categories). Graph titles are 16px, descriptions 12px with a 4px gap, and graph filter dropdowns are 32px high, set globally in `styles.scss` for every `ntv-graph` and for `.chart-menus`. Data and endpoints are unchanged.
