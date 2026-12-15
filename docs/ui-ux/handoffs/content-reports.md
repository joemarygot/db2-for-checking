# Content reports handoff

**Status:** Built with dummy data (proposed search and download changes)
**Design source:** Figma file "Media Library Page V2 (Copy)", the Playlist Reports frames with the
open date picker

Covers the report card at the bottom of two detail pages: **Playlist Reports** on a Media Library
item and **Channel Reports** on a Channel Library item. Both now have the same header: a search
bar, a date range picker and one **Generate Report** button.

## Screens and files

| Screen                                 | Address                | Component                                                             |
| -------------------------------------- | ---------------------- | --------------------------------------------------------------------- |
| Media Library item → Playlist Reports  | `/media-library/:id`   | `src/app/features/media-library/components/single-media-library/`     |
| Channel Library item → Channel Reports | `/channel-library/:id` | `src/app/features/channel-library/components/single-channel-content/` |

## Who can open it

| Role         | Access |
| ------------ | ------ |
| Super Admin  | Yes    |
| Dealer Admin | Yes    |
| Dealer       | Yes    |

Guard used in `app.routes.ts`: none on these routes. Checked in the browser as Super Admin only.

## Calls

| State    | Method and address                            | Request type                       | Reply type                                  | Used for                             |
| -------- | --------------------------------------------- | ---------------------------------- | ------------------------------------------- | ------------------------------------ |
| Existing | `GET /api/media-library/:id/reports`          | `ContentReportQueryParams`         | `ApiGetAllResponse<ApiContentReport>`       | Playlist Reports → Reports tab       |
| Existing | `GET /api/media-library/:id/playlists`        | `ContentReportQueryParams`         | `ApiGetAllResponse<ApiContentPlaylist>`     | Playlist Reports → In Playlist tab   |
| Existing | `GET /api/media-library/:id/playing-where`    | `ContentReportQueryParams`         | `ApiGetAllResponse<ApiContentPlayingWhere>` | Playlist Reports → Playing Where tab |
| Existing | `GET /api/media-library/:id/:segment/export`  | `ContentReportExportQueryParams`   | File (`HttpResponse<Blob>`)                 | Playlist Reports → Generate Report   |
| Existing | `GET /api/channel-library/:id/reports`        | `ChannelContentReportParams`       | `ApiChannelContentReport[]`                 | Channel Reports → Reports tab        |
| Proposed | `GET /api/channel-library/:id/reports/export` | `ChannelContentReportExportParams` | File (`HttpResponse<Blob>`)                 | Channel Reports → Generate Report    |
| Existing | `GET /api/channel-library/:id/channels`       | —                                  | `ApiContentChannel[]`                       | Channel Reports → In Channel tab     |

**Proposed changes to existing calls:**

- `search` on every list and export call above. Sent only when the search bar has text.
- On `GET /api/media-library/:id/:segment/export`, `startDate` and `endDate` are now optional. The
  In Playlist (`playlists`) and Playing Where (`play-where`) tabs have no date filter, so they
  export without them.

Interfaces: `src/app/core/services/media-library/media-library.interface.ts` and
`src/app/core/services/channels/channel-library.interfaces.ts`. `search` comes from
`BaseQueryParams` / `QueryParams`.

### Examples

Playlist Reports, Reports tab, with a search:

```text
GET /api/media-library/content-1/reports?page=1&limit=15&search=lobby&startDate=2026-01-01&endDate=2026-01-05
```

Playlist Reports, In Playlist tab download (no dates):

```text
GET /api/media-library/content-1/playlists/export?page=1&limit=10000&sortBy=createdAt&sortOrder=DESC&search=lobby&fileName=In%20Playlist%20Reports
```

Channel Reports download (proposed):

```text
GET /api/channel-library/content-1/reports/export?startDate=2026-01-01&endDate=2026-01-05&search=lobby&fileName=Channel%20Reports%202026-01-01%20to%202026-01-05
```

Reply: the file itself. The page saves it as `<fileName>.xlsx`.

## Field rules

| Field  | Required | Limit | Unique | Notes                                                   |
| ------ | -------- | ----- | ------ | ------------------------------------------------------- |
| Search | No       | —     | —      | Trimmed. Sent 300 ms after typing stops.                |
| Dates  | Per tab  | —     | —      | Both ends picked together. Earlier dates can be chosen. |

## Behaviour

**Shared by both cards**

- The date range picker is `app-report-date-range-picker` (`src/app/shared/components/`), built
  to the design: the trigger shows the window as "Oct 6, 2025 - Oct 16, 2025" with a chevron; the
  calendar opens on one month, highlights the picked window, counts the days and has an **Apply**
  button. The first click picks the start, the second the end, a third starts over. Closing
  without **Apply** drops the pick.
- **Apply** loads the tab straight away. There is no separate load button.
- **Generate Report** downloads the open tab as it is shown: same dates, same search. It is off
  while the tab has no rows, while it is loading, and on tabs with no download (History, In
  Channel).
- Search narrows the open tab only. Each tab keeps its own term, so switching tabs shows that
  tab's term (or an empty bar). The placeholder names what the open tab searches. A search with
  no matches shows "No Matching Results".
- Empty states share one look: a 32 px icon, a bold title and a short line under it, on a light
  grey panel.

**Playlist Reports (Media Library)**

| Tab           | Date filter | Loads                   | Search placeholder                 | Download |
| ------------- | ----------- | ----------------------- | ---------------------------------- | -------- |
| Reports       | Yes         | Once dates are picked   | Search hosts or playlists          | Yes      |
| In Playlist   | No          | When first opened       | Search playlists or businesses     | Yes      |
| Playing Where | No          | When first opened       | Search licenses, hosts or screens  | Yes      |
| History       | Yes         | Never (no endpoint yet) | Search playlists, actions or users | No       |

- Each dated tab keeps its own dates until the page reloads.
- Changing a tab's search reloads that tab only.
- "Show more" paging is unchanged: 15 rows per page.

**Channel Reports (Channel Library)**

| Tab        | Date filter | Loads                 | Search placeholder                   | Search narrows                        | Download |
| ---------- | ----------- | --------------------- | ------------------------------------ | ------------------------------------- | -------- |
| Reports    | Yes         | Once dates are picked | Search channels, playlists or blocks | Rows, on the server                   | Yes      |
| In Channel | No          | When the page opens   | Search channels                      | Cards by channel name, in the browser | No       |

- If the report fails, applying the dates again retries it.

## Differences from the design

- The search placeholder names what the open tab searches (see the tables above). The design's
  "Search Images, Videos or Widgets" looks copied from another screen. The design's sparkle icon
  inside the search bar is not built.
- The day count includes both ends: Oct 6 to Oct 16 reads "11 days selected". The design's
  example shows 10; counting both ends was the team's call.
- The picker has no way to clear a window, as in the design; a window can only be replaced.
- In the dark theme the search bar renders dark, not white as in the design. This comes from the
  shared search component.
- Channel Reports hides the date picker on the In Channel tab, to match Playlist Reports hiding it
  on tabs without dates. The request did not say this for Channel Reports.

## Dummy data only

- Every reply above comes from `src/app/core/mocks/media.mock.ts`.
- Both downloads return a small CSV file, saved with an `.xlsx` name.

## Not built and not tested

- History has no endpoint, so it never shows rows.
- **Generate Report** was not clicked in the browser, because it downloads a file. The unit tests
  cover the call and the save.
- Checked in the browser as Super Admin, in the dark theme, at desktop width. Not checked: other
  roles, the light theme, a narrow window.

## Questions for developers

1. Can the list and export calls take a `search` parameter? Which fields should it match?
2. Can `GET /api/media-library/:id/:segment/export` run without `startDate` and `endDate` for the
   `playlists` and `play-where` segments?
3. Can `GET /api/channel-library/:id/reports/export` be added, taking the same parameters as the
   report list?
4. Should Channel Reports' In Channel cards be searched on the server instead?
