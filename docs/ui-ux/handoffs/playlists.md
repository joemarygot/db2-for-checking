# Playlists handoff

**Status:** Add Slot built on the screen only; nothing is saved. Push Status (UXUI-54) is built
against dummy data; its two calls are Proposed (see [Calls](#calls))
**Design source:** Design reference app, Main version, playlist detail page, signed in as Super
Admin (Add Slot); three design images of the Push Updates confirmation, the Push Status pop-up and
the page header (Push Status)

This handoff covers **Add Slot** (UXUI-35), **Push Updates / Push Status** (UXUI-54) and the
**Content Schedule** field (UXUI-48, see [Content Schedule](#content-schedule-uxui-48)) on the
single playlist page. The Jira ticket itself could not be opened when Push Status was built, so it
follows the three design images only. The rest of the page (Add Content, Blocks, Swap Content,
Settings) has not been documented here yet.

## Add Content: Widgets tab

The Add Content picker has a **Widgets** tab for single content. It lists the widget feeds of the
playlist's dealer and adds them as `widget` entries of `POST /api/playlists/:id/contents`
(**Proposed** content type). Screens, calls, examples and open questions are in
[widgets.md](./widgets.md).

- Tab constants: `ADD_CONTENT_WIDGETS_TAB_ID`, `WIDGET_FEED_ID_KEY`, `WIDGET_KIND_KEY` in
  `src/app/features/playlists/constants/add-content.constant.ts`
- Body: `buildContentEntries` in `src/app/shared/components/modals/add-content/add-content.utils.ts`
- Dummy data: `widgetRow` in `src/app/core/mocks/playlists.mock.ts` stores the widget as a media
  row built from the feed.
- **Filter by → Content Type → Widget** on the Media Contents tab sends
  `filters={"contentType":{"_eq":"widget"}}` to `GET /api/playlists/:id/contents` (**Proposed**:
  the API must accept `widget` as a content type). The dummy data matches rows built by
  `widgetRow`, and leaves them out of the Image and Video filters.

## Content Schedule (UXUI-48)

**Status:** Built with dummy data. Both calls are **Proposed**.
**Design source:** Design reference app, playlist detail page, Modify Content and Add Content
settings (the "Content Scheduling Flow").

The old **Schedule** tab (Default Play / Custom Schedule / Do Not Play, date range, play time,
24 Hours, Alternate weeks, Select Days, Live Preview) is gone. The **Basics** tab now ends with a
**Content Schedule** field wherever the form used to show the Schedule tab: Modify Content, Bulk
Modify, Create Playlist settings and Add Content settings. Play Where is unchanged.

### Files

- Field and New Schedule form:
  `src/app/features/playlists/components/ui/playlist-settings-content/`
- Dropdown: `src/app/features/playlists/components/ui/schedule-picker/`
- Schedule Preview card: `src/app/features/playlists/components/ui/schedule-preview/`
- Schedule rules (status, play window, summary text, next showing, calendar, mapping to the save
  shape): `src/app/features/playlists/utils/content-schedule.util.ts`
- Service and types: `src/app/core/services/content-schedules/`
- Dummy data: `src/app/core/mocks/content-schedules.mock.ts`

### Calls

| Call                          | Status       | Reply                                   |
| ----------------------------- | ------------ | --------------------------------------- |
| `GET /api/content-schedules`  | **Proposed** | `ApiGetAllResponse<ApiContentSchedule>` |
| `POST /api/content-schedules` | **Proposed** | `ApiSingleResponse<ApiContentSchedule>` |

Body of the POST: `CreateContentScheduleDto`. Types:

- `ContentScheduleRepeat`: `'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly'`
- `ApiContentSchedule`: `contentScheduleId`, `name`, `repeat`, `startDate` and `endDate`
  (`YYYY-MM-DD`), `startTime` and `endTime` (`HH:mm`, `24:00` means midnight at the end of the
  day), `createdAt`
- `CreateContentScheduleDto`: the same without `contentScheduleId` and `createdAt`

Example reply item:

```json
{
    "contentScheduleId": "sch-bh",
    "name": "Business Hours (Mon-Fri)",
    "repeat": "weekdays",
    "startDate": "2026-12-10",
    "endDate": "2026-12-10",
    "startTime": "09:00",
    "endTime": "17:00",
    "createdAt": "2026-12-10T00:00:00.000Z"
}
```

### Saving a content's schedule

The content save calls are **Existing** and keep their shape: picking a saved schedule is sent as
a custom schedule (`isCustomSchedule: true`) with its window written into `startDatetime`,
`endDatetime`, `startTime`, `endTime` and `daysOfWeek`:

| Repeat          | `daysOfWeek`              | `endDatetime`              |
| --------------- | ------------------------- | -------------------------- |
| Does not repeat | every day                 | end day at the end time    |
| Daily           | every day                 | five years after the start |
| Weekdays        | Mon–Fri                   | five years after the start |
| Weekly          | the start day's weekday   | five years after the start |
| Monthly         | every day (see questions) | five years after the start |

An end time of midnight (`24:00`) is sent as `23:59`, since the API only takes `00:00`–`23:59`.

**Proposed** optional fields, so a content can reopen on the schedule it was given:

- `repeat?: ContentScheduleRepeat` and `contentScheduleId?: string | null` on
  `AssignPlaylistContentScheduleDto`, `UpdatePlaylistContentScheduleDto` and
  `ApiPlaylistContentSettingsSchedule`
- Stored in the schedule row's `metadata` (`metadata.repeat`, `metadata.contentScheduleId`) next
  to `alternateWeeks`, as the dummy data does.

### Behaviour

- **Content Schedule dropdown** options, in order: No Schedule, Do Not Play, Custom schedule
  (only when the content already has a custom window that is not a saved schedule), then the saved
  schedules. It has a "Search schedules" box, a **+ New** action, a check on the picked option and
  "No schedule found" when the search matches nothing.
- No Schedule saves as Default Play; Do Not Play as before.
- Picking a saved schedule shows the **Schedule Preview** under the dropdown: a summary sentence,
  a two-week calendar from the Monday of the start week (days it plays show the start time) and
  "Next showing". The playing days are green while the schedule is active, orange before it
  starts and red once it has ended; today has a dark outline.
- A content with an older custom schedule (picked days, alternate weeks) opens on **Custom
  schedule**, previews it, and is saved back unchanged unless another option is picked.
- **+ New** opens the New Schedule form: Name * (60 characters), Start date and time, End date and
  time, Repeat. It opens on today, 9:00 AM to 5:00 PM, Does not repeat. Picking a start day after
  the end day moves the end day along.
- The preview shows while the end is after the start; otherwise "The end must be after the
  start." **Save Schedule** stays disabled until the name is filled and the end is after the start.
- Saving calls `POST /api/content-schedules`, adds the schedule to the top of the list, picks it,
  closes the form and shows the toast “Name” schedule saved. A failed save shows an error toast and
  keeps the form open. **Previous** closes the form without saving.
- Bulk Modify: when the contents have different schedules, the dropdown reads **Mixed** with a
  note, and the schedule is only sent once an option is picked.

### Differences from the design

- The design reference app keeps its saved schedules in the browser; here they come from the
  Proposed endpoint.
- A Monthly schedule cannot be expressed in the existing content schedule fields; until the API
  stores `repeat`, it is sent as every day within the window.
- Does not repeat across several days plays the daily window on each day, not one continuous
  block from the start time to the end time, because the existing fields only hold a daily window.

### Dummy data

Six saved schedules starting today (Weekend Promo starts next Saturday): Business Hours (Mon-Fri),
Weekend Promo, Breakfast Rush, Lunch Special, Happy Hour, Late Night. New schedules live until the
page reloads.

### Tested

- Unit tests: `content-schedule.util.spec.ts` (10) and `playlist-settings-content.component.spec.ts`
  (7) pass; the content settings modal and add-content utils specs still pass.
- Checked in the app (Modify Content, Super Admin): dropdown, picking a saved schedule, the preview,
  the New Schedule form, the Repeat list and saving.
- Not checked in the app: dark mode, Bulk Modify, Create Playlist and Add Content settings, small
  screens.

### Calendar tab

The single playlist page has a **Calendar** tab between Content Management and Screens
(`src/app/features/playlists/components/single-playlist/components/tabs/playlist-calendar/`). It
uses no new calls: it reads the playlist's contents with the **Existing**
`GET /api/playlists/:id/contents` (up to 500, in play order) and the saved schedule names with the
**Proposed** `GET /api/content-schedules`.

- Header: "Content Schedule", back and forward arrows, the week or month range (a date picker in
  Day view), "x of y playing now", the legend (Active, In Queue, Expired, No schedule, Now) and the
  Day / Week / Month switch. It opens on this week.
- Day and Week: one row per content in play order, with its thumbnail, name and a caption such as
  "Business Hours (Mon-Fri) · Mon–Fri, 9 AM – 5 PM". Each day is a 24-hour track; the content's
  window is a bar in its status colour, no schedule is a grey "All Day" track, and the Day view
  says "Not scheduled · skipped" or "Do Not Play · skipped" on days it does not play. Today is
  tinted, with a Now line that moves every minute. A content playing now has a green edge.
- Blocks: a block is one row in play order, marked with a purple "Block · n" tag (n is how many
  contents it holds), with the block's own schedule. The contents inside it are not listed as
  rows of their own. The Month pop-up tags a block "Block".
- Month: one-off and weekly contents are coloured chips on their days; daily, weekday, monthly and
  older custom schedules are counted as "n recurring", and contents with no schedule as
  "n all day". Clicking the count opens a pop-up listing them, grouped by start time. The pop-up
  moves with its day when the page scrolls, and closes once the day scrolls out of view.
- The schedule name comes from `metadata.contentScheduleId` (**Proposed**); a custom window
  without one is called "Custom".
- Differences from the design: the week starts on Sunday as in the design reference app, while
  the New Schedule preview starts on Monday, as the design does. The Day view's date reads
  "12 / 10 / 2026" (the component library's date picker format) where the reference app reads
  "Dec 10, 2026". Added on request and not in the reference app: the block tag, and the day
  pop-up following its day on scroll and lining up on the right near the edge (the reference
  app's pop-up stays fixed on screen).
- Tested: unit tests for the tab (6, two of them for blocks) and the schedule reading (3 more in
  the util spec); checked in the app on Week, Day, Month and the day pop-up, and a block
  row in Week and Day (a Do Not Play block only, since no seeded block has a time window).
  Not checked: dark mode, a Dealer sign-in, playlists with more than 500 contents.

### Questions for developers

1. Will the backend add saved schedules (`/api/content-schedules`), and should they belong to a
   dealer or be shared?
2. Can the content schedule store `repeat` and `contentScheduleId`, and should a Monthly repeat be
   supported by the player?
3. If a saved schedule is edited or deleted later, should the contents that use it follow?
4. Should the Calendar's week start on Sunday (design reference app) or Monday (Schedule Preview)?

## Screens and files

| Screen                      | Address          | Component                                                          |
| --------------------------- | ---------------- | ------------------------------------------------------------------ |
| Single playlist             | `/playlists/:id` | `src/app/features/playlists/components/single-playlist/`           |
| Media Contents (tab)        | same page        | `.../single-playlist/components/tabs/playlist-content-management/` |
| Add Slot                    | pop-up           | `src/app/features/playlists/components/ui/add-slot-modal/`         |
| Configure Slot (pick asset) | pop-up           | the shared `app-add-content` picker, opened from the tab           |
| Push Updates confirmation   | pop-up           | the shared `app-confirmation-modal`, opened from the page header   |
| Push Status                 | pop-up           | `src/app/features/playlists/components/ui/push-status-modal/`      |

- Card shape: `UiPlaylistSingleCard` in `src/app/features/playlists/interfaces/ui-playlist-card.interface.ts`
  (an empty slot has `isSlot: true`; a slot filled with an ad vendor has
  `programmatic: UiPlaylistProgrammaticFill`).
- Picker: `app-add-content`'s `showProgrammaticTab` input, forwarded to
  `src/app/features/playlists/components/ui/select-assets/`. Off everywhere except Configure Slot.
  Tab id `ADD_CONTENT_PROGRAMMATIC_TAB_ID` and metadata key `PROGRAMMATIC_VENDOR_ID_KEY` are in
  `src/app/features/playlists/constants/add-content.constant.ts`.
- Constants: `PLAYLIST_SLOT_MAX_COUNT` (10), `PLAYLIST_SLOT_DURATION_SECONDS` (20),
  `PLAYLIST_SLOT_NAME` and `SLOT_CARD_MENU_OPTIONS` in
  `src/app/features/playlists/constants/playlist.constant.ts`.
- Icons: `square-plus`, `code` and `message-ad` in `public/assets/icons/icons-sprite.svg`.
- Push Status types: `ApiPlaylistPushStatus`, `ApiPlaylistPushHost`, `ApiPlaylistPushLicense` and
  `ApiPlaylistPushLicenseStatus` in
  `src/app/core/services/playlists/playlist-screens/playlist-screens.interface.ts`; the retry body
  `RetryPlaylistPushDto` in `src/app/core/dto/playlist.dto.ts`; the calls `getPushStatus`,
  `retryPush` and `startPushUpdates` in `PlaylistScreensService`. Counting, filtering and wording
  are in `src/app/features/playlists/utils/push-status.util.ts`, and the status labels, filter chips
  and the 3-second refresh in `src/app/features/playlists/constants/push-status.constant.ts`.
- The shared confirmation modal gained a `notice` tone and a `disclaimerIcon` input for the offline
  warning.

## Who can open it

| Role         | Playlist page | Add Slot card | Push Updates and Push Status |
| ------------ | ------------- | ------------- | ---------------------------- |
| Super Admin  | Yes           | Yes           | Yes                          |
| Dealer Admin | Yes           | No            | Yes                          |
| Dealer       | Yes           | No            | Yes                          |

Guard used in `app.routes.ts`: `authGuard` (signed in) on the main layout. Add Slot is not offered in
the Content Type pop-up (`AuthService.isSuperAdmin`), not by a guard. **Hiding the button is not security:**
the server must refuse slot changes from other roles. Push Updates and Push Status follow the
page's own access: a dealer user is sent away from a playlist they do not own.

## Calls

Add Slot itself makes **no** call. Slots live only on the screen, the same as items added from the
sidebar library today. Push Updates sends only the playlist and its licenses, so it does not save
them either. Reloading the page drops every unsaved slot.

| State    | Method and address                                                  | Request type                                               | Reply type                   | Used for                                     |
| -------- | ------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------- | -------------------------------------------- |
| Existing | `GET /api/playlists/:playlistId/contents`                           | —                                                          | `ApiSinglePlaylist`          | Load the cards                               |
| Existing | `PATCH /api/playlists/:playlistId/contents/reorder`                 | `ReorderPlaylistContentsDto`                               | not typed (`unknown`)        | Quick Move of saved cards; slots are skipped |
| Existing | `GET /api/programmatic/vendors`                                     | —                                                          | `ApiVendor[]`                | Configure Slot's Programmatic Content tab    |
| Proposed | `POST /api/playlists/:playlistId/contents`                          | `AssignContentsToPlaylistDto` with a slot item (see below) | `ApiSinglePlaylist`          | Save new slots                               |
| Proposed | `PATCH /api/playlists/:playlistId/contents/:playlistContentId/swap` | `{ contentId }`                                            | not typed (`unknown`)        | Fill a saved slot with an asset              |
| Existing | `POST /api/device-control` (`updateContent`)                        | event key, license ids                                     | `DeviceControlTriggerResult` | Push Updates: send the update to licenses    |
| Proposed | `GET /api/playlists/:playlistId/push-status`                        | —                                                          | `ApiPlaylistPushStatus`      | Header summary and Push Status pop-up        |
| Proposed | `POST /api/playlists/:playlistId/push-status/retry`                 | `RetryPlaylistPushDto`                                     | `ApiPlaylistPushStatus`      | Retry failed licenses                        |

The two **Proposed** slot rows reuse existing addresses. They only work if the backend accepts an empty
slot, or a slot playing an ad vendor, as playlist content. That is not built: there is no slot or
vendor item type in `src/app/core/dto/playlist.dto.ts`, and no code sends one.

The two **Proposed** Push Status rows are new addresses. Push Updates itself is unchanged on the
wire: it still sends `updateContent` to the licenses through `POST /api/device-control`. What
changed is that the page no longer waits up to 90 seconds on the devices' WebSocket events for
the result: it returns once the request is dispatched, and Push Status shows how each license
gets on. It reads that from `GET .../push-status`, every 3 seconds while a license is pending or
updating. A license is a row of the status; the reply lists every license of the playlist's
screens, grouped by host, even before the first push (as `pending`).

`GET /api/programmatic/vendors` is the call the Programmatic page already uses
(`ProgrammaticService.getVendors`, interfaces in
`src/app/core/services/programmatic/programmatic.interfaces.ts`). The tab lists only vendors with
`isActive: true`; the search filters them by name in the browser, since the call is not paged.
It is backed by dummy data in this branch (`src/app/core/mocks/programmatic.mock.ts`).

### Examples

Proposed: save two slots at the start of a playlist (made-up values).

```json
{
    "contentIds": [
        { "contentType": "slot", "duration": 20, "sequence": 1 },
        { "contentType": "slot", "duration": 20, "sequence": 2 }
    ]
}
```

Proposed: fill a saved slot with an asset (`PATCH .../contents/pc-31/swap`).

```json
{ "contentId": "content-204" }
```

Proposed: fill a saved slot with an ad vendor instead. The field name is a suggestion.

```json
{ "programmaticVendorId": "vendor-7" }
```

Proposed: reply of `GET /api/playlists/playlist-1/push-status` (made-up values, trimmed to two
licenses).

```json
{
    "data": {
        "playlistId": "playlist-1",
        "lastPushedAt": "2026-10-26T15:00:00.000Z",
        "hosts": [
            {
                "hostLocationId": "host-1",
                "hostLocationName": "Example Cafe - Main St",
                "address": "100 Example Street, Springfield",
                "licenses": [
                    {
                        "licenseId": "license-1",
                        "licenseKey": "AAAA-0000-0001",
                        "licenseAlias": "Main St - Counter",
                        "screenId": "screen-1",
                        "screenName": "Counter Menu Board",
                        "status": "done",
                        "progress": null,
                        "message": "Up to date",
                        "updatedAt": "2026-10-26T15:02:00.000Z"
                    },
                    {
                        "licenseId": "license-2",
                        "licenseKey": "AAAA-0000-0002",
                        "licenseAlias": null,
                        "screenId": "screen-2",
                        "screenName": "Queue Line Screen",
                        "status": "updating",
                        "progress": 64,
                        "message": "Downloading update",
                        "updatedAt": "2026-10-26T15:01:00.000Z"
                    }
                ]
            }
        ]
    }
}
```

`status` is one of `pending`, `updating`, `done`, `offline`, `failed`. `progress` is only set while
`updating`.

Proposed: retry one failed license (`POST .../push-status/retry`). Leaving `licenseIds` out retries
every failed license. The reply is the same shape as above.

```json
{ "licenseIds": ["license-3"] }
```

## Field rules

| Field            | Required | Limit   | Unique | Notes                                                                        |
| ---------------- | -------- | ------- | ------ | ---------------------------------------------------------------------------- |
| Slots (Add Slot) | Yes      | 1 to 10 | —      | Whole numbers only; signs, decimals and `e` are blocked as you type or paste |
| Slot duration    | —        | 20 sec  | —      | Fixed; shown in the list view's Duration column                              |

## Behaviour

- **Add Slot card (UXUI-57):** a third card in the Content Type pop-up, beside Single Content and
  Block, drawn as a dashed square with a plus. Picking it and pressing Submit opens the Add Slot
  pop-up. Shown only to a Super Admin, and only on the Content Management tab. The pop-up widens
  from 500px to 740px to fit three cards. The separate Add Slot button in the page header is gone.
- **Add Slot pop-up:** the Slots field opens at 1 every time. The button reads "Add 1 Slot",
  "Add 3 Slots", and so on. Outside 1 to 10 (or empty), the field shows "Enter 1 to 10 slots." and
  the button reads "Add Slot" and is disabled. Enter confirms.
- **After confirming:** the slots go to the very start of the playlist, before everything else,
  and "All contents" goes up by the number added. A toast says "3 slots added · push updates to
  apply".
- **Grid view:** a slot is a plain card with a "+" square and "Slot". Its 3-dot menu (on hover)
  has Quick Move, Configure, then Remove.
- **List view:** "+" thumbnail, File Type **SLOT**, Duration 20 sec, Uploader "—". No checkbox and
  no fullscreen toggle.
- **Mark All / Bulk Modify / Bulk Delete** never include slots. Slots are also left out of the
  Settings pop-up's previous/next.
- **Quick Move:** works on a slot like any card. Moving only unsaved cards makes no call.
- **Configure:** opens the asset picker ("Configure Slot", button "Set as Slot Content", one pick) with
  three tabs: Assigned to Dealer, Floating Contents and **Programmatic Content**. A toast says
  `Slot set to "<name>" · push updates to apply` either way, and the card keeps the slot's
  position.
    - An **asset** turns the slot into an ordinary, still unsaved, image or video card. It keeps
      the slot's menu (Quick Move, Configure, Remove) instead of Swap Content and Settings.
    - **Configure on a filled slot** reopens the picker on the tab the pick came from (Assigned to
      Dealer, Floating Contents or Programmatic Content), with that pick already selected: under
      "Selected Assets" on a media tab, its radio checked on the Programmatic tab. Set as Slot
      Content is enabled straight away. An empty slot opens on the first tab with nothing picked.
      The tab travels in the picker's draft as `selectedContents.tabId` (`AddContentData`), and
      the card keeps its pick in `slotPick`.
    - An **ad network** keeps it a slot, now showing the network: a red SLOT tag, a chat icon in a
      white square on a light blue face, and "position name" in the footer (for example
      "1 Retail Vision"), still 20 sec. In the list it shows File Type **SLOT** with the chat
      icon. Like an empty slot it has no checkbox, fullscreen toggle or Settings, and keeps the
      Quick Move / Configure / Remove menu, so Configure can change the network or put an asset in.
- **Programmatic Content tab** (tab icon `</>`): one row per active network, with a chat icon,
  the name, the description underneath and a radio on the right; picking a row fills its radio.
  Inactive networks are hidden. The tab appears only in Configure Slot, not in Add Content or Swap
  Content.
- **Remove:** asks "Remove Slot" / "Are you sure you want to remove this empty slot from the
  playlist?", then drops the slot with no call and lowers "All contents" by one. Removing any
  unsaved card now lowers the count too (it did not before).
- **Errors (slots):** none. Nothing is sent, so nothing can fail.

### Schedule colours and legend

- **Legend:** the Media Contents header of the single playlist, left of "All contents (N)", lists Active (green), In Queue (orange), Expired (red), Do Not Play (a grey outlined dot with a diagonal slash) and Default Play (white, with an outlined dot). Hovering an item explains it.
- **Cards:** Active is a green name bar, In Queue orange and Expired red. Do Not Play keeps a clear name bar and its thumbnail is greyed out, faded and crossed by a thin grey diagonal slash. Default Play stays plain.
- **Blocks:** the frame follows the same colours. Default Play has a light grey frame on white with a clear header bar, and Do Not Play a grey frame with a clear header bar and greyed thumbnails. In a Do Not Play block, the channel is greyed the same way as the other contents: a faded thumbnail with no dark backdrop, and a light name bar instead of the grey one.
- **List view:** the strip down a row's left edge follows the same colours.
- **Filter by:** Content Schedule Status now reads All, Active, In Queue, Expired and Do Not Play ("Inactive" is gone). Picking one reloads the list from page 1 with a **Proposed** `scheduleStatus` filter (`filters[scheduleStatus][_eq]` = `active`, `in-queue`, `expired` or `do-not-play`) on the contents request; it combines with Content Type. The status is worked out from the schedule and today's date, so the API would have to do the same. The mock does it with the same rule as the colours.
- **Other screens:** the license content and assign-playlist screens keep their colours (Default Play grey, Expired and Do Not Play both red). Only the single playlist changed.

### Blocks: one channel

- **Rule:** every block holds exactly one channel. Add Content - Block and Modify Block both keep
  Next disabled until a channel is picked, and picking a second channel swaps out the first, in
  the same place in the play order.
- **Modify Block:** the channel cannot be removed, only swapped. Unticking it in Select Assets
  (in Current Channel or All Channels) does nothing, and on the Preview step the channel card has
  no remove button. Media can still be removed as before.
- **Add Content - Block:** while a new block is being made, the channel can still be unticked or
  removed, and Next stays disabled until one is picked again.
- **API:** no new call. The API should refuse a block save that has no channel or more than one.
  This is not confirmed yet (see Questions).

### Add Content and Modify Block: Preview step reorder

- **Drag to reorder:** on step 2 (Preview), each card can be dragged to a new place in the grid.
  The other cards slide aside, and a faded copy marks where it will land. The new order is the
  play order that gets saved, and it survives going back to Select Assets and forward again.
- **Applies to:** every wizard that uses the Preview step: Add Content, Add Content - Block and
  Modify Block. In Modify Block, a reorder counts as a change, so Save turns on.
- **Channel:** the channel card can be moved like any other card. Nothing says where a block's
  channel must sit (see Questions).
- **API:** no new call. The order goes out in the existing request, as the order of the items.

### Modify Content pop-up: stepping between contents

- **Where:** a "Previous content | Content 4 of 14 | Next content" bar on the right of the
  "Playlist Content Settings" heading row. The arrows that used to sit over the image are gone,
  because they made it look like a photo carousel.
- **Behaviour:** Previous and Next open the neighbouring content in the pop-up, with its own
  image, name, details and settings. "Content 4 of 14" counts the playlist's contents, including
  the ones inside Blocks, and leaves out slots. Previous is disabled on the first content and Next
  on the last. Both are disabled while a save is running.
- **Hidden when:** there is only one content, and in Bulk Modify.
- **Not addressed here:** QA reported that the Duration value is kept when stepping to another
  content. That has its own ticket and was not looked at or changed in this work.

### Modify Content pop-up: Content Details card

- **Layout:** the content name (with the open-original link) and a media-type tag sit on top of a
  two-column grid with four labelled cells: Uploaded by, Date uploaded, Duration and Size, each with
  a small icon. It replaces the old "Content Details" list of label/value rows.
- **Data:** no new fields. The card uses the same uploader, date, duration and size as before. A
  missing value shows an em dash.
- **Not shown:** the design reference has a description line and several category tags. Contents
  have neither field, so they are not drawn.

### Screens tab: licenses under each host

- **Grid view:** each host card shows its name and "n screens · n licenses". It opens to its screens, each with a checkbox, the screen name, an "n licenses" tag and the template, and under each screen its licenses: a checkbox, a status dot, the license alias, the full key and Online or Offline. Ticking a screen ticks all its licenses (a partial tick shows when only some are). The subtitle reads "Select screens or individual licenses."
- **Preview:** clicking a license row previews the screen that license is on. Ticking a license selects only that license, so Push Updates reaches just the ticked licenses.
- **List view:** the table is now "Assigned Licenses", one row per license. Columns: License (first, links to the license), Status (Active or Inactive), Screen Name, Dealer, Host, Type, Template, Created By. A screen with no license keeps one row with `—`. Ticking a row selects that license.
- **Data:** no new call. The grid reads the licenses nested under each host in `GET /playlists/:id/hosts`; the table reads those nested under each screen in `GET /playlists/:id/screens`, one row per license.
- **Not done:** Online and Offline are read from the license's `isActivated` flag; the API sends no live online state, so a real one would be **Proposed**. "Showing X of Y" is exact once every screen is loaded; before that it is an estimate, because the screens endpoint pages by screen, not by license. A real license-level endpoint would be **Proposed**. The License column and the grid show the full license key, not the alias. Search still matches screen names, host names and license aliases/keys as before. The Type and Template filters are still display-only. No spec covers the new rows.

### Push Updates and Push Status

- **Push Updates confirmation:** title "Push Updates to Licenses?". The message reads "You are about
  to push playlist updates to **7 licenses** across **3 hosts**. You can track each license in
  Push Status." The counts follow the ticked screens on the Screens tab, or every license of the
  playlist. When some of those licenses are offline, a boxed notice with a wifi-slash icon adds
  "**1 of 7 licenses are offline.** Offline screens will update when they reconnect." (the lead in
  red); with none offline the box is left out. Buttons: Cancel and Push Updates. The host count and
  the notice come from the push status; while it has not loaded, the message names only the
  licenses.
- **After confirming:** the update is dispatched, the confirmation closes and the Push Status
  pop-up opens straight away (there is no toast). If nothing could be sent, or some licenses were
  skipped, the old result pop-up opens instead ("Push Updates Not Sent" / "Partially Sent"). A
  failed request opens "Push Updates Failed".
- **Push Status closing itself:** a Push Status that a push opened closes by itself once no
  license is pending or updating, or after 30 seconds, whichever comes first. It stays open while
  any license has failed, so Retry is still there. It never closes by itself when opened with
  **View Push Status**, and closing it, or pressing Retry, cancels the countdown.
- **Header line:** under the buttons, right aligned: "Last pushed Oct 26, 2026, 3:00 PM" and a
  **View Push Status** link. There are no status counts in the header; they are only in the
  Push Status pop-up. The whole line is hidden until the playlist has been pushed. The status
  behind it refreshes every 3 seconds while a license is pending or updating.
- **Push Status pop-up:** title, "Last pushed ..." with the same counts, and a bar split by share
  of licenses (done green, updating blue, pending orange, offline grey, failed red). Below it the
  chips **All, Pending, Updating, Done, Offline, Failed**, each with its count, filter the table;
  **Retry All Failed (n)** sits on the right and is disabled with none failed. The table has
  Host Licenses, Screen Name, Push Status and Details, grouped by host. A host row shows a map icon, the
  name and address, its own "1 offline", "1 failed" and "n of N done", and a chevron that folds the
  host away. A license row shows its alias (or its key when it has no alias) with the key under it,
  the screen, a status badge, and what the device reported with "Updated 2:17:00 PM" (kept short,
  for example "Downloading update"), all in 12px. An updating license shows no percentage and no
  bar of its own; only the bar at the top of the pop-up shows progress. A failed license shows its message in red and a **Retry** button. The row's left
  stripe takes the status colour: done green, updating blue, pending orange, offline grey, failed
  red.
- **Retry:** Retry and Retry All Failed call `POST .../push-status/retry`; the pop-up and the
  header take the status the call returns, then keep refreshing while licenses update. Both are
  disabled while a retry is in flight; a failed retry shows an error toast.
- **Errors (push status):** if the status cannot be read, the header summary and the host count in
  the confirmation are left out, and the pop-up shows "This playlist has not been pushed yet."

## Differences from the design

- The reference's Modify Slot (named Configure here) has two steps (Swap Asset, then Settings). Here it is one step; the
  pick gets default settings.
- The Programmatic Content tab and the filled card were compared with the reference and match it,
  except: the reference tints some network icons red and one blue (the rule is not visible);
  here every icon is red. The reference's toast is the same text.
- The reference shows "Dealer" in the Uploader column for a slot; here it shows "—".
- The Slots field uses the shared number input's own up and down arrows, not the reference's
  custom ones.
- Push Status was built from three images, not from the Jira ticket. The design draws the stripe
  of a failed row green; here it follows the status (failed red) as requested. The
  offline notice wraps onto a second line in the 500px pop-up.
- The mock license keys are long ids, so they are cut short in the Host Licenses column; the design
  shows short keys such as `7F3A-92KD-11QX`.

## Dummy data only

- Every seeded block in `src/app/core/mocks/playlists.mock.ts` now starts with one channel from
  the media dummy data (Game Day Live, Morning Rush, and so on), followed by its media. Before
  this, the seeded blocks held media only, which broke the one-channel rule.
- Slots are never stored. Their ids (`slot-1`, `slot-2`, …) exist only in the browser.
- The 20-second slot duration is copied from the reference, not from a requirement.
- Playlist contents in `src/app/core/mocks/playlists.mock.ts` now carry a mix of schedules (default, active, in queue, expired and Do Not Play) so every colour shows on a playlist. The dates are worked out from today.
- Media library dummy data (`src/app/core/mocks/media.mock.ts`) was changed in the same branch.
  Media now belongs to the same six dealers as the dummy playlists, and six items are in no
  folder, so the sidebar's Assigned to Dealer and Floating Contents lists are not empty.
- Playlist dummy data (`src/app/core/mocks/playlists.mock.ts`) has six extra playlists each for
  the dealers the Dealer and Dealer Admin test users belong to, one of them with no contents.
  A dealer user sees only their own dealer's playlists (9 each; Super Admin sees all 26).
- Push status (`src/app/core/mocks/playlists.mock.ts`) is kept in the browser and is lost on
  reload. The licenses of the two dealers the Dealer and Dealer Admin users belong to start out
  pushed 20 minutes ago. A push through `POST /api/device-control` (`updateContent`) restarts the
  clock for its licenses: pending for 1.5 seconds, updating for 4.5 seconds with a growing
  percentage, then done. In every playlist the 3rd license fails, the 5th is offline (as is any
  license that is not activated), and a retry always succeeds. The address under a host is the
  dealer's address.
- The main Playlists page's "Push Updates to All Licenses" is unchanged: it still waits up to 90
  seconds for the devices' WebSocket events. This build has no WebSocket, so by the code it waits
  the full time; that was not tried.

## Not built and not tested

- Saving slots, and filling or removing a saved slot (no backend support; see Calls).
- Dragging a slot with the Reorder button was not checked in the browser.
- Checked in the browser as Super Admin (add, validation, menu, Configure with an asset and with a
  vendor, Remove, list view) and as Dealer (button hidden). Dealer Admin was not checked, nor
  searching on the Programmatic Content tab.
- Reopening Configure was checked in the browser for Programmatic Content and Floating Contents;
  Assigned to Dealer is covered by a unit test only.
- Push Status was checked in the browser as Super Admin on a playlist of the first dummy dealer:
  the header summary, View Push Status, the filter chips, the confirmation with its host count and
  offline notice, a push going from pending through done in about 8 seconds, and Retry All Failed.
  Not checked: Dealer and Dealer Admin, dark mode, narrow screens, folding a host in the browser
  (unit test only), the single-license Retry in the browser (unit test only), and a playlist that
  was never pushed in the browser (unit test only).
- Unit tests: the new tests pass (Add Slot pop-up 8, page 9 + 8 for Push Updates and Push Status,
  Media Contents slots 8, picker 7, Push Status pop-up 11, Push Status helpers 12, service 4 new).
  These fail with or without this change: 13 Block and Reorder tests in the Media Contents spec,
  4 in the content library spec and 1 in the shared tabs spec.
- `npx tsc --noEmit -p tsconfig.app.json`, `npx tsc --noEmit -p tsconfig.spec.json` and
  `npm run build` pass.

## Questions for developers

1. Should a slot be its own content type in the playlist (as proposed above), or stored some other
   way, for example as a placeholder content record?
2. What does a screen play for an empty slot after Push Updates: nothing, the default content, or
   should Push Updates be blocked until every slot is filled?
3. Is the slot duration always 20 seconds, or should Add Slot ask for it?
4. May only a Super Admin fill or remove a slot, or also the playlist's dealer?
5. Should unsaved cards (library items and slots) be saved by Push Updates or by a separate Save
   step? Today neither saves them.
6. The picker lists every active vendor from `/api/programmatic/vendors`. Should a dealer's
   playlist only be offered the networks that dealer may use?
7. What decides the red or blue icon tint of a network in the design?
8. Where should Push Status come from: a read model the page polls (as proposed, every 3
   seconds), or the device events it already receives over the WebSocket?
9. Is "offline" decided when the push is sent, or by the device's last check-in? Does an offline
   license move to Updating and Done by itself once it reconnects, and does Retry apply to it?
10. Does a retry resend to a license whose push is still pending or updating, or only to failed
    ones, as built here?
11. Should a push to only the ticked screens leave the other licenses' status as it was (as built
    in the dummy data), or reset it?
12. Does the API refuse a block save with no channel, or with more than one? The UI enforces
    one channel on create and keeps it from being removed in Modify Block, but nothing server-side
    is confirmed.
13. Must a block's channel play at a fixed place (for example first), or may it be dragged
    anywhere in the block on the Preview step, as built?
