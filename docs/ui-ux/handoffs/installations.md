# Installations handoff

**Status:** Built with dummy data. `GET /api/installations` and its `progress` field are **Proposed**; rescheduling reuses the existing license update.
**Design source:** Shared design canvas, "Super Admin · Installations" artboard, plus a screen recording of its behaviour

## Screens and files

| Screen        | Address          | Component                         |
| ------------- | ---------------- | --------------------------------- |
| Installations | `/installations` | `src/app/features/installations/` |

Parts: `components/installations-calendar/` (month grid), `components/installations-day-panel/`
(side panel of the selected day), `components/installations-license-modal/` (license preview and
reschedule) and `components/installations-progress-bar/` (the checklist bar used in the panel, list
and modal). Types, constants and helpers sit in `interfaces/`, `constants/` and `utils/`. The page
reuses `app-stats-card`, `app-table-toolbar`, `app-filter-dropdown`, `app-report-date-range-picker`,
`app-table` and `app-confirmation-modal`.

## Who can open it

| Role         | Access                                                       |
| ------------ | ------------------------------------------------------------ |
| Super Admin  | Yes, with Dealer Alias in the list, filter, search and cards |
| Dealer Admin | Yes, without Dealer Alias                                    |
| Dealer       | Yes, without Dealer Alias                                    |

Guard used in `app.routes.ts`: none on the route, as before.

## Calls

| State    | Method and address        | Request type                | Reply type          | Used for                                        |
| -------- | ------------------------- | --------------------------- | ------------------- | ----------------------------------------------- |
| Proposed | `GET /api/installations`  | —                           | `ApiInstallation[]` | Stats, calendar, list, filters, progress        |
| Existing | `PATCH /api/licenses/:id` | `RescheduleInstallationDto` | `ApiLicense`        | Reschedule a license (sends only `installDate`) |

`ApiInstallation.progress` (`ApiInstallationProgress`) is **Proposed**: a per-license summary of the
license's installation checklist (done and total tasks, and the same per section), so the page does
not have to load every checklist.

Interfaces: `src/app/core/services/installations/installations.interfaces.ts`
Service: `src/app/core/services/installations/installations.service.ts` (`getAll`, `reschedule`)
Mock: `src/app/core/mocks/installations.mock.ts`. It is built from the same sample licenses as the
Licenses pages (`devices.mock.ts`): each installation is a license with a host and an installation
date, and its progress is read from that license's checklists. A date or checklist change made on
either side shows on the other after a refetch.

### Examples

```json
{
    "id": "installation-528",
    "licenseId": "license-528",
    "licenseAlias": "License #528",
    "licenseKey": "46255007-6531-4917-ae6c-0a1b2c3d4e5f",
    "hostId": "install-host-16",
    "hostName": "Iron Works Gym",
    "hostAddress": "285 5th Ave N, Bessemer, AL 35466",
    "dealerAlias": "001-IBNLI",
    "playerStatus": "Not Paired",
    "installationDate": "2026-11-10T12:00:00.000Z",
    "requestDate": "2026-10-30T12:00:00.000Z",
    "progress": {
        "done": 6,
        "total": 15,
        "sections": [
            { "title": "Pre-Install TV", "done": 2, "total": 2 },
            { "title": "Pre-Install Player (Pi)", "done": 4, "total": 4 },
            { "title": "Pre-Install Host (Software)", "done": 0, "total": 6 },
            { "title": "Actual Install (Game Day)", "done": 0, "total": 3 }
        ]
    }
}
```

Reschedule request body:

```json
{ "installDate": "2026-12-15" }
```

## Field rules

| Field              | Required | Limit                                         | Unique | Notes                                             |
| ------------------ | -------- | --------------------------------------------- | ------ | ------------------------------------------------- |
| `installationDate` | Yes      | —                                             | No     | A row without a valid date is dropped by the page |
| `playerStatus`     | Yes      | `Not Paired`, `Online`, `Offline`, `Disabled` | No     | Anything but `Not Paired` counts as installed     |

## Behaviour

- **Status is worked out on the page**, not sent: installed when the player is not `Not Paired`;
  otherwise scheduled for today or later, overdue up to 30 days past the date, expired after that.
  The 30 days is an assumption read from the design's sample data; developers should confirm it.
- **Stats:** Scheduled, Overdue, This Month and Next Month, from every row the user can see
  (not narrowed by search or filters).
- **Calendar (default):** opens on this month with today selected. Each day shows up to two hosts
  as tags with a license count and "+N more Hosts"; a red "!" marks a day whose hidden hosts include
  an overdue one. Expired rows are not on the calendar. Previous, Next and Today move the month.
- **Day panel:** click a day for its licenses and hosts, grouped into one card per host and status.
  Each license row shows a thin checklist progress bar and percent (hover for "x of y tasks").
  A license row opens the license modal, the host name opens the host. The X closes the panel. The
  Licenses and Hosts counts sit on the right of their boxes. The arrows beside the X jump to the
  closest earlier or later day that has installations, moving the calendar to that month. The
  panel is as tall as the calendar and its cards scroll.
- **Expired Installations (N):** switches to the list with only the Expired status ticked and the
  date range and search cleared.
- **License modal:** shows the license name and key, host, scheduled date and installation status,
  then "Installation Progress" with a Not Started / In Progress / Completed badge, the overall
  percent and "x of y tasks done", and one row per checklist section (name, x/y, bar). Buttons:
  **Reschedule** (hidden for installed licenses) and **Go to License**, which opens
  `/licenses/:id?tab=installation`.
- **No checklist:** a license can have an installation date but no checklist (seven sample
  licenses are like this). Its day panel row reads "No installation checklist yet" in grey italic
  instead of a bar, and the list's Progress cell reads "No checklist". Clicking it opens the license
  modal with a dashed empty state, "No Installation Checklist Yet", that explains the license has a
  date but no checklist. The primary button then reads **Add Installation Checklist** and opens the
  license's Installation tab, where the checklist empty state (see the licenses handoff) lets the
  user add one.
- **Reschedule:** switches the modal to a date picker (past days not selectable). Reschedule stays
  off until a day other than the booked one is picked; picking the same day shows a hint. Back
  returns to the preview. Reschedule opens a "Reschedule License?" confirmation: "License #523 at
  Iron Works Gym will move from Wednesday, December 10, 2026 to Monday, December 15, 2026." Cancel
  returns to the date step with the date kept. Yes, Reschedule saves, closes the modal, switches to
  the calendar on the new day with the day panel open, and shows a "License rescheduled" toast. A
  failed save shows an error toast and returns to the date step.
- **List:** sortable columns (License Key, Host, Address, Dealer Alias, Installation, Progress,
  Player Status, Installation Date, Installation Request), status legend, coloured row rail by
  status. The status column is headed "Installation". Clicking a Progress bar opens the license
  modal. Installation Date has a pencil (not on installed licenses) that opens the modal straight
  on the reschedule step. Expired is a Status option only in the list; switching back to the
  calendar unticks it.
- **Upcoming chips (list only):** All, Next 3 days (scheduled, today to 3 days out), This week
  (scheduled, today to Saturday). One at a time. They sit in the table's title row,
  to the left of the refresh and column settings buttons. Picking a chip clears the date range;
  picking a date range sets the chips back to All; Clear All resets both.
- **Refresh (list only):** the table's own refresh button beside column settings clears the
  search, filters, date range, upcoming chip and column filters, and reloads the installations.
- **Filters:** Status, Player Status, Dealer Alias (admins, with its own search box), Installation
  Date range (list view only; switching to the calendar clears it), search on
  host and license key (and alias for admins). Chips show the active filters; Clear All clears the
  date range too.
- **Export:** shows an "Exporting N installations to Excel…" toast. No file is made.

## Differences from the design

- The stat card tiles are blue, red and green with the overlapping-calendars icon on Next Month,
  copied from the design's icon set into the app's icon sheet.
- The design's Filter by, range picker and toolbar are the app's existing components, so spacing and
  chip styling follow the rest of the app.
- Dealer Alias is also dropped for Dealer and Dealer Admin, as in the design's role rules.
- The list uses the table's own column settings and refresh buttons. Show More is not built
  because all rows load at once.
- The upcoming chips are placed over the table's title row by position, because the shared table
  has no slot for extra header content. On narrow screens they can overlap the status legend.
- The calendar is not keyboard-navigable beyond tabbing between days.
- Dark mode: the calendar, day panel, license pop-up, progress bars, view toggle and filter chips
  use the app's dark surface, border and text tokens (they were white before). The Scheduled,
  Installed and Due/Overdue tags use a 14% tint of their colour with lighter text. The design has
  light mode only for this page, so the dark colours were chosen by eye to match the other pages.

## Dummy data only

The installations are the sample licenses of the Licenses pages (49 licenses; the 4 without a
host are left out), with their hosts, dealers, players and checklists. Installation dates are
made up and set relative to today: unpaired licenses are spread from 45 days ago to 24 days ahead,
paired ones within the last 40 days. Dealer aliases (`001-IBNLI`, `BLU-WAVE`, `ATL-GRP`, `482-FL`)
are assigned one per sample dealer. Each license carries the four checklist sections (Pre-Install
TV, Pre-Install Player (Pi), Pre-Install Host (Software), Actual Install (Game Day)): complete for
paired licenses, partly done for unpaired ones, and never started on Game Day. Seven unpaired licenses have no checklist at all, on past and future days. Changes last until
the page is reloaded.

## Not built and not tested

- No visual check against the design in a browser, and no responsive check below desktop width.
  The license modal, chips and progress bars have no design file; they follow the Installation
  tab's progress card and the app's existing modals.
- Unit tests now run: the new progress, chip, modal and reschedule tests pass. One older test in
  `installations.util.spec.ts` ("marks up to 30 days late overdue and older expired") fails because
  its sample date is 31 days late, not 30. It was left as is for review.
- Excel export, dealer-name search of the hosts a dealer owns, and dealer-scoped data (the mock
  returns every host).

## Questions for developers

- Should `status` come from the API instead of being worked out on the page?
- Is 30 days the right point for Overdue to become Expired?
- Does the list need server paging, or are all rows loaded at once?
- Can `GET /api/installations` include the checklist summary (`progress`), or should the page read
  `/api/entity-checklists` per license?
- Should rescheduling be blocked for some statuses beyond installed (for example expired)?
