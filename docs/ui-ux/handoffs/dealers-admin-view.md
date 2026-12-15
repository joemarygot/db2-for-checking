# Dealers admin view handoff

**Status:** Built with dummy data (proposed calls for Impersonate Log and Programmatic)
**Design source:** reference screenshot of the Dealers analytics panel and a screen recording of
a dealer's Impersonate Log, Programmatic and Territory tabs (shared in chat, not stored here)

Covers four parts of the Dealers section, as seen by an admin:

- the **Show Analytics** charts on the Dealers list
- the **Impersonate Log**, **Programmatic** and **Territory** tabs on a single dealer

## Screens and files

| Screen                   | Address                            | Component                                                         |
| ------------------------ | ---------------------------------- | ----------------------------------------------------------------- |
| Dealers → Show Analytics | `/dealers`                         | `src/app/features/dealers/components/dealer-analytics-chart/`     |
| Dealer → Impersonate Log | `/dealers/:id?tab=impersonate-log` | `src/app/features/dealers/components/dealer-impersonate-log-tab/` |
| Dealer → Programmatic    | `/dealers/:id?tab=programmatic`    | `src/app/features/dealers/components/dealer-programmatic-tab/`    |
| Dealer → Territory       | `/dealers/:id?tab=territory`       | `src/app/features/dealers/components/dealer-territory-tab/`       |

## Who can open it

| Role         | Access                                            |
| ------------ | ------------------------------------------------- |
| Super Admin  | Yes                                               |
| Dealer Admin | Not checked (route uses `dealerRestrictionGuard`) |
| Dealer       | Not checked (route uses `dealerRestrictionGuard`) |

Guard used in `app.routes.ts`: `dealerRestrictionGuard` on `dealers`. Checked in the browser as
Super Admin only.

## Calls

| State    | Method and address                                          | Request type                           | Reply type                                           | Used for                              |
| -------- | ----------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------- | ------------------------------------- |
| Existing | `GET /api/dealers/setup-progress-stats`                     | —                                      | `ApiSingleResponse<ApiDealerSetupProgressStat[]>`    | Dealer Setup Progress Overview        |
| Existing | `GET /api/dealers/risk-stats`                               | —                                      | `ApiSingleResponse<ApiDealerRiskStat[]>`             | Risk Status Overview                  |
| Proposed | `GET /api/dealers/:id/impersonation-logs`                   | `DealerImpersonationLogQueryParams`    | `ApiGetAllResponse<ApiDealerImpersonationLog>`       | Impersonate Log table and replay      |
| Proposed | `POST /api/dealers/:id/impersonation-logs`                  | `CreateDealerImpersonationLogDto`      | `ApiSingleResponse<ApiDealerImpersonationLog>`       | Log a session when it ends            |
| Proposed | `DELETE /api/dealers/:id/impersonation-logs/:logId`         | —                                      | Empty                                                | Delete one session                    |
| Proposed | `POST /api/dealers/:id/impersonation-logs/bulk-delete`      | `BulkDeleteDealerImpersonationLogsDto` | Empty                                                | Bulk Delete                           |
| Proposed | `GET /api/dealers/:id/programmatic`                         | —                                      | `ApiSingleResponse<ApiDealerProgrammaticProvider[]>` | Programmatic list                     |
| Proposed | `PATCH /api/dealers/:id/programmatic`                       | `UpdateDealerProgrammaticDto`          | `ApiSingleResponse<ApiDealerProgrammaticProvider[]>` | Every toggle                          |
| Existing | `GET /api/territories`, `GET /api/territory-geo-boundaries` | `filters` by owner / territory         | `ApiGetAllResponse<…>`                               | Territory General Information and map |
| Existing | `GET /api/hosts?dealerId=…`                                 | `BaseQueryParams`                      | `ApiGetAllResponse<ApiHostLocation>`                 | Territory host cards                  |
| Existing | `GET /api/hosts/:id/licenses`                               | `BaseQueryParams`                      | `ApiGetAllResponse<ApiLicense>`                      | Licenses inside an expanded host card |

Interfaces: `src/app/core/services/dealer/dealer-admin-tabs.interfaces.ts` (new) and
`src/app/core/services/dealer/dealer.interface.ts`. Service: `DealerAdminTabsService`
(`dealer-admin-tabs.service.ts`), kept apart from `DealerService`.

### Examples

Impersonate Log page:

```text
GET /api/dealers/00000001-0000-4000-8000-000000000001/impersonation-logs?page=1&limit=15&startDate=2026-11-24&endDate=2026-12-04&search=nora
```

```json
{
    "data": [
        {
            "impersonationLogId": "log-1",
            "dealerId": "00000001-0000-4000-8000-000000000001",
            "impersonatorName": "Alex Admin",
            "note": "Reset password for account recovery",
            "activity": "Logout",
            "startedAt": "2026-12-02T05:00:00.000Z",
            "endedAt": "2026-12-02T05:00:35.000Z",
            "durationSeconds": 35,
            "recordingUrl": null,
            "actions": [
                { "occurredAt": "2026-12-02T05:00:00.000Z", "description": "Opened Dashboard" }
            ]
        }
    ],
    "meta": {
        "pagination": {
            "totalCount": 1,
            "page": 1,
            "limit": 15,
            "totalPages": 1,
            "hasNextPage": false,
            "hasPreviousPage": false
        }
    }
}
```

Bulk delete:

```json
{ "impersonationLogIds": ["log-1", "log-2"] }
```

Programmatic switch (one host off):

```json
{ "enabled": false, "providerId": "provider-1", "hostId": "provider-1-host-2" }
```

Without `providerId` the switch applies to every provider and host (Toggle All); with only
`providerId` it applies to that provider and its hosts. The reply is the whole provider list.

## Field rules

| Field                  | Required | Limit | Unique | Notes                                                    |
| ---------------------- | -------- | ----- | ------ | -------------------------------------------------------- |
| Impersonate Log search | No       | —     | —      | Matches impersonator, note, activity and date.           |
| Impersonate Log dates  | Yes      | —     | —      | Opens on the last 11 days, today included.               |
| Programmatic search    | No       | —     | —      | Narrows in the browser; matches provider and host names. |

## Behaviour

**Show Analytics charts**

- Styled like the Advertiser Analytics card (same `ntv-graph`): two cards side by side from the
  `xl` breakpoint, stacked below it — **Dealer Setup Progress Overview** (line chart) and
  **Risk Status Overview** (bar chart). Each has a title (no subtitle), a legend and Month and year
  dropdowns on one row; smooth lines with a gradient fill, a dotted grid and a "Comparison"
  tooltip. There is no line/bar switch: each card keeps its own chart type.
- Setup Progress plots **Onboarding** (blue) and **Active** (green); Risk Status plots On Track
  (green), At Risk (orange) and High Risk (red).
- The legend of the line chart shows each series' total for the period on screen; the bar chart's
  legend shows names only. It is drawn by the card, not the
  graph: the graph's own legend adds up bars after lifting small ones to stay visible and would
  show totals like 222.95.
- Picking a month shows that month's four weeks; "Month" goes back to the whole year.
- The year dropdown offers this year and the three before; years the API has no data for plot
  zeros (the stats calls take no year yet).
- Both charts load the first time the panel opens, with a skeleton while loading.

**Impersonate (button on a dealer's page)**

- **Impersonate Account?** confirmation (500px, 20px padding and gaps, from the Deactivate
  License modal's layout): an 80px orange warning icon, a 24px bold centered title, "You are about
  to access this user's account through an impersonation session. This session will be logged.
  Are you sure you want to continue?" (14px), the acknowledgement checkbox (12px text), then Cancel
  and Impersonate (both 100 × 40, 4px corners). Impersonate stays grey until the box is ticked;
  the box clears each time the confirmation opens.
- While impersonating: a red border around the window and a 300px floating panel, bottom right by
  default and draggable by its timer card (the End button still just clicks). Both cards are
  translucent red glass (50% red, 2.5px blur, 12px corners). The timer card holds the green live
  dot, three 40px digit boxes (HH : MM : SS, colons drawn as two dots) and the End button, a
  white circle with a red outline and power icon inside a 50px ring. The **Impersonator
  Controls** card shows its title and a chevron; "Signed in as Dealer (alias)" appears as a
  tooltip on that header. Expanded, it
  takes session notes (Enter or + saves; a blank note is ignored and + stays off until something
  is typed) and lists Recent Actions, newest first: the login, every page opened and each note as
  `Added Note “…”` with a note icon.
- The end button opens **End Impersonate Session** (440px: warning icon and title, close X, the
  explanation, a grey Session Notes box holding the notes so far, a grey Cancel and a red End
  Session).
  End Session saves the session to the Impersonate Log (`POST …/impersonation-logs`), shows
  "Impersonation session ended — Logged in the Impersonate Log." and opens the dealer's
  Impersonate Log tab with the new row on top. Cancel keeps the session running.
- Unchanged: screen recording, the 30-minute limit and its warnings, the reload warning.

**Impersonate Log**

- Toolbar: date range picker, "Search Impersonator or Date", Bulk Delete (on once a row is
  ticked) and Export.
- Table: Impersonator, Note Description, Activity, Start Session, End Session, Duration and
  Actions (play, delete). 15 rows per page with Show More.
- Play opens the session window: the title is `<dealer alias>_Session_<start epoch>_<MM/DD/YY>`,
  a player with play, pause and a seekable progress bar, and **Session Details** (date, duration,
  start and end time, notes, recent actions).
- Delete and Bulk Delete ask first: "Delete Impersonate Log" with the impersonator and start time,
  or "Delete N Impersonate Logs". A toast confirms and the list reloads.
- Export writes the ticked rows, or all loaded rows when none is ticked.

**Programmatic**

- "Search Programmatic or Host", then the **Programmatic List** card with **Toggle All**.
- Each provider has a toggle and a chevron that shows its hosts, each with its own toggle.
- A provider toggle switches its hosts too; turning every host off turns the provider off; any
  host on keeps it on. Toggle All is on only while every provider is on.
- A switch shows straight away; if the save fails the list goes back and a toast says so.
- "Showing N of M items" under the card.

**Territory**

- The map (420 px tall, light green border) sits beside a 300 px side panel.
- **General Information**: Territory Name, State, Longitude, Latitude, Total Area and Created,
  with a link to the Locator.
- **Hosts (N)**: a card per host with an outline pin (green when active), status chip, address and
  "N License(s)". Expanding a card shows Category, Licenses, Operation Hours and coordinates.
- The empty message "This dealer has no territory yet." still shows for a dealer without one.

## Differences from the design

- The Impersonate Log search bar has no sparkle icon; the shared toolbar search has none.
- The delete warning in the recording shows only a Cancel button; the build has Cancel and Delete.
- The session player shows a drawn stand-in of the dealer's Screens page, not a real recording:
  there is no recording to play yet (`recordingUrl` is null).
- Setup Progress no longer plots New and Inactive; the reference shows only Onboarding and Active.
- The tab is still labelled "Activity", not "Activity Logs" as in the recording; it was not part
  of this request.
- The Territory State shows the code ("TX"), not the full name ("Alabama") as in the recording.

## Dummy data only

- Chart values: `SETUP_MONTHLY` and `RISK_MONTHLY` in `src/app/core/mocks/people.mock.ts`.
- Impersonation sessions and programmatic providers: `src/app/core/mocks/dealer-admin-tabs.mock.ts`.
  Every dealer gets the same ten sessions (last 10 days) and six providers with three hosts.
- Territories: `src/app/core/mocks/misc.mock.ts`. The seeds are now owned by the matching dealers
  (e.g. North Texas → Lone Star Signage) and drawn as an irregular outline instead of a square.
- `GET /api/hosts/:id/licenses` was missing from the mocks, so every expanded host card read
  "No licenses"; it now returns the host's licenses from the dealer's license rows.

## Not built and not tested

- No real recording playback.
- Checked in the browser as Super Admin, light and dark theme, at 1350 px wide. Not checked:
  other roles, narrow screens.
- Export was not opened in a spreadsheet app; the unit test covers the call.
- Known failing test, not from this work: `single-dealer.component.spec.ts` › "reads a multi-word
  tab like Impersonate Log" expects tab 3, but Impersonate Log is the fifth tab (index 4).

## Questions for developers

1. Can the impersonation-log calls above be added? Where would the recording live, and what does
   `recordingUrl` point to?
2. Which fields should the Impersonate Log search match?
3. Does `PATCH /api/dealers/:id/programmatic` fit, or should providers and hosts be saved apart?
4. Should a provider stay on while all its hosts are off?
5. Should the setup-progress and risk stats take a `year` so the year dropdown can offer past years?
