# Widgets handoff

**Status:** Built with dummy data
**Design source:** Dashboard v2 mockup, Widgets module (catalog, Weather / News / Feed pages,
Create Widget wizard, dealer view) and the playlist Add Content picker's Widgets tab

## Screens and files

| Screen                          | Address                       | Component                                                 |
| ------------------------------- | ----------------------------- | --------------------------------------------------------- |
| Widgets catalog                 | `/widgets`                    | `src/app/features/widgets/`                               |
| Weather, News or Feed page      | `/widgets/:kind`              | `src/app/features/widgets/components/widget-feeds/`       |
| Create Widget (choose the type) | `/widgets/create`             | `src/app/features/widgets/components/create-widget/`      |
| Create a feed of one type       | `/widgets/create?type=:kind`  | same as above                                             |
| Edit a feed                     | `/widgets/feeds/:feedId/edit` | same as above                                             |
| Widgets tab of Add Content      | pop-up on a playlist          | `src/app/features/playlists/components/ui/select-assets/` |

`:kind` is `weather`, `news` or `feed`. Any other value goes back to `/widgets`.

- Interfaces: `src/app/core/services/widgets/widgets.interfaces.ts`
- Screen shapes: `src/app/features/widgets/interfaces/widgets.interfaces.ts`
- Service: `src/app/core/services/widgets/widgets.service.ts`
- Dummy data: `src/app/core/mocks/widgets.mock.ts`
- Template pictures: `public/assets/images/widget-templates/`

## Who can open it

| Role         | Access                                                            |
| ------------ | ----------------------------------------------------------------- |
| Super Admin  | Every feed of every dealer; picks the dealer when creating a feed |
| Dealer Admin | Only their own feeds; new feeds are always theirs                 |
| Dealer       | Same as Dealer Admin                                              |

Guard in `app.routes.ts`: `authGuard` only. `dealerRestrictionGuard` was removed from `/widgets`,
and Widgets is back in the dealer menu. See [navigation.md](./navigation.md).

What changes for a dealer: the catalog counts **Feeds** instead of **Dealers Assigned**, and the
Dealer column, Dealer line and dealer search are hidden on the feed pages.

## Calls

All **Proposed**. The server must limit a dealer to their own feeds; the dummy data does this from
the signed-in user.

| State    | Method and address                 | Request type                                               | Reply type            | Used for                                |
| -------- | ---------------------------------- | ---------------------------------------------------------- | --------------------- | --------------------------------------- |
| Proposed | `GET /api/widgets`                 | —                                                          | `ApiWidget[]`         | Catalog and the page header             |
| Proposed | `GET /api/widgets/templates`       | `filters` on `kind`                                        | `ApiWidgetTemplate[]` | Template step and template names        |
| Proposed | `GET /api/widgets/feeds`           | `filters` on `kind`, `dealerId`                            | `ApiWidgetFeed[]`     | Feed pages and the playlist Widgets tab |
| Proposed | `GET /api/widgets/feeds/:feedId`   | —                                                          | `ApiWidgetFeed`       | Edit a feed                             |
| Proposed | `POST /api/widgets/feeds`          | `CreateWidgetFeedDto`                                      | `ApiWidgetFeed`       | Save a new feed                         |
| Proposed | `PATCH /api/widgets/feeds/:feedId` | `UpdateWidgetFeedDto`                                      | `ApiWidgetFeed`       | Save an edited feed                     |
| Proposed | `POST /api/playlists/:id/contents` | `AssignContentsToPlaylistDto` with `contentType: "widget"` | existing reply        | Add a widget feed to a playlist         |

The last call exists. Only the `widget` content type is new (`AssignPlaylistContentItemDto` in
`src/app/core/dto/playlist.dto.ts`).

Filters use the shared format: `?filters={"kind":{"_eq":"weather"},"dealerId":{"_eq":"dealer-1"}}`.

### Examples

All values are made up.

`GET /api/widgets` (one item)

```json
{
    "widgetId": "widget-weather",
    "kind": "weather",
    "name": "Weather",
    "category": "Utility",
    "description": "Live local weather with an hourly and 7-day forecast.",
    "summary": "Current conditions or a multi-day forecast, in the template you pick.",
    "version": "2.4.0",
    "updatedAt": "2026-08-11T09:00:00.000Z",
    "dealerCount": 7,
    "feedCount": 10,
    "playlistCount": 4,
    "screenCount": 612,
    "isEnabled": true
}
```

`GET /api/widgets/templates?filters={"kind":{"_eq":"weather"}}` (one item)

```json
{
    "templateId": "forecast-outlook",
    "kind": "weather",
    "name": "Forecast Outlook",
    "theme": "light",
    "layout": "forecast",
    "imageUrl": "https://cdn.example.com/widget-templates/forecast-outlook.jpg",
    "previewUrl": "https://cdn.example.com/widget-templates/forecast-outlook.jpg"
}
```

`POST /api/widgets/feeds`, a generated Weather feed:

```json
{
    "kind": "weather",
    "title": "Lobby Forecast",
    "description": "5-day outlook for the lobby screens",
    "dealerId": "dealer-1",
    "source": "generated",
    "url": null,
    "templateId": "forecast-outlook",
    "weather": {
        "region": "US",
        "unit": "F",
        "zipCode": "33101",
        "days": 5,
        "location": null,
        "latitude": null,
        "longitude": null
    },
    "brand": { "type": "text", "logoUrl": null, "text": "Sample Motors" },
    "news": null,
    "feedType": null,
    "code": null
}
```

A generated News feed sends `"news": { "provider": "cnn", "results": 3, "transitionSeconds": 8,
"loopCycle": 9 }` and `"brand": null`. `provider` is **Proposed** and replaces the typed
`rssUrl`: one of `abc`, `bbc`, `cbs`, `cnn`, `espn`, `fox`, `google`, `mtv`,
`national-geographic`, `irish-times`. A Feed widget sends
`"source": null`, `"templateId": null`, a `feedType` (`filler`, `image`, `video`, `live` or
`widget`) and either `url` or, for `widget`, the pasted `code`. A Weather feed with `"source": "existing"`
sends only `url` and the template. A News feed with `"source": "existing"` sends only `url`,
with `"templateId": null`.

The reply is the saved feed: the request fields plus `feedId`, `dealerName`,
`thumbnailUrl`, `createdAt` and `updatedAt`.

`PATCH /api/widgets/feeds/wx-1002` sends the same body without `kind`. The type of a saved feed
cannot change.

`POST /api/playlists/playlist-1/contents`, adding two widget feeds:

```json
{
    "contentIds": [
        { "id": "wx-1002", "contentType": "widget", "duration": 20 },
        { "id": "nw-2001", "contentType": "widget", "duration": 20 }
    ],
    "isFullscreen": false
}
```

## Field rules

| Field                                            | Required                                                    | Limit                                        | Notes                                  |
| ------------------------------------------------ | ----------------------------------------------------------- | -------------------------------------------- | -------------------------------------- |
| `kind`                                           | Yes                                                         | `weather`, `news`, `feed`                    | Locked when editing                    |
| `title`                                          | Yes                                                         | 100 characters                               | Trimmed                                |
| `description`                                    | No                                                          | 500 characters                               | Trimmed                                |
| `dealerId`                                       | Yes for Super Admin                                         | —                                            | A dealer's own id is used for dealers  |
| `url`                                            | When `source` is `existing`, or a Feed that is not `widget` | Starts with `http://` or `https://`          |                                        |
| `weather.zipCode`                                | Yes for a generated Weather feed                            | —                                            | Postal code in Canada                  |
| `weather.days`                                   | Yes for a generated Weather feed                            | Whole number 1 to 5                          |                                        |
| `weather.location`, `latitude`, `longitude`      | No                                                          | —                                            | Canada only                            |
| `news.provider`                                  | Yes for a generated News feed                               | One of the 10 news sources                   | Proposed; replaces `news.rssUrl`       |
| `news.results`, `transitionSeconds`, `loopCycle` | Yes                                                         | 0 or more                                    | Start at 3, 8 and 9                    |
| `templateId`                                     | Yes for Weather and a generated News feed                   | One of the kind's templates                  | `null` for an existing News feed       |
| `brand`                                          | Yes for Weather                                             | Text up to 40 characters, or a logo          | The logo is sent as a data URL for now |
| `feedType`                                       | Yes for Feed                                                | `filler`, `image`, `video`, `live`, `widget` |                                        |
| `code`                                           | Yes when `feedType` is `widget`                             | —                                            | Runs in a sandboxed frame              |

**Next** stays disabled until the step is complete.

## Behaviour

- **Catalog:** three stat cards. **Total Widgets** shows enabled and disabled counts. **Used in
  Playlists** (sum of each widget's playlist count) and **Playing on Screens** (sum of screen
  counts) show Last Week and This Week trend chips. The shared **Filter by** dropdown picks one or more categories,
  search sits on the right, then the grid or list toggle. Cards are 300px wide, all shown at once,
  with "Showing N of N widgets" below. **Manage** opens the widget's page. **Create Widget** opens
  the wizard with no type chosen.
- **Widget page:** header with version, last update and number of templates (or feed types), then
  the feeds as a table or cards. The shared **Filter by** dropdown picks one or more types (Generated / Existing, or the Feed types), with chips in the toolbar, and
  search. 10 rows at a time with **Show More**. Column settings keep at least 3 columns.
- **Edit** (pencil) opens the wizard filled in. **Preview** (eye) opens the template picture or
  the feed URL in a new tab. Widget code opens in a sandboxed frame that cannot reach the app.
- **Wording:** the screens say "widget", not "feed", for the thing a user creates: Create a
  Weather Widget, Save Widget, Widget Created, Weather Widgets, Widget Title. "Feed" stays only
  where it means a real feed address or the Feed widget's content: Feed URL, Existing Feed URL,
  and Feed Type on the Feed widget. Code names (`feed`, `/widgets/feeds`) are unchanged.
- **Wizard:** Weather and a generated News feed have 4 steps (Widget Information, Widget Content,
  Template, Preview and Save). Feed and an existing-URL News feed have 3 (no Template); picking
  **Existing Feed URL** for News removes the Template step from the stepper. Opened from a widget page, the type is already picked. On the
  first step, Widget Type sits on the left and Widget Details (Widget Title, Widget Description, Select
  Dealer Business Name) on the right. Cancel and Next sit below, on the right.
- **Widget Content step (Weather, News):** a Source card (Generated Widget or Existing Feed URL, as
  radio buttons), then a card for the details. For Weather that is Location: Region, Unit, Zip
  Code and Days to Display (up to 5) in one row. The Live Preview sits on the right on a dark
  screen. For a generated Weather feed it runs the default weather template (Weather Template 2) in a sandboxed frame, drawn at 1920 × 1080 and scaled to fit. It follows Unit and Days to
  Display, until a template is picked in the Template step. From step 2 on, Back replaces Cancel.
- **News Source (generated News feed):** instead of an RSS Feed URL field, a dropdown ("Select a
  news source") with ABC, BBC, CBS, CNN, ESPN, Fox, Google, MTV, National Geographic and The Irish
  Times. Each option, and the picked value, shows the source's logo at 20 × 20 px, from
  `public/assets/images/news-sources/<value>.svg` (the pantry dropdown's `icon`, given an `<img>` tag).
  **The logos are placeholders**: grey badges with the source's initials. Replace each file with the
  real logo, same file name; nothing else changes. Next needs one picked. Results, Transition (seconds) and Loop Cycle stay below. The card
  heading names the field, so the News Source and Feed URL fields have no label of their own. The
  summary shows **News Source**, and the News feed page shows the source name in place of the
  address.
- **Template step (Weather):** search on the left; layout (All, Current, Forecast) and theme (All
  themes, Light, Dark) as button groups on the right. Up to 5 cards a row, each with its name and
  a LIGHT or DARK tag; 9 per page with previous and next arrows. The Live Preview sits on the
  right with the **Brought to You By** card under it: Logo or Text radios. Logo shows an upload
  box (PNG, JPG or SVG; replace or remove); Text shows a text box. Next needs a template and a
  logo or text.
- The live preview shows the template with the brand (Weather) or a headline (News). For Feed it
  frames the URL or runs the pasted code in a sandboxed frame.
- After saving, a message offers **Back to {widget}** or **Create Another Widget**. Editing offers
  **Back** only.
- **Playlist Add Content:** a **Widgets** tab lists the playlist dealer's feeds with Widget Type
  chips (All, Weather, News, Feed) and their counts, search by title, and a WEATHER / NEWS / FEED
  tag on each tile. Picked feeds go through Preview and Settings like media and are sent as
  `widget` entries. The tab appears for single content only, not for blocks, Swap Content or
  Configure Slot.
- Search, filters and paging all happen in the browser.

## Differences from the design

- The page title bar shows two levels ("Widgets" then the page), not three.
- **Show More** instead of numbered pages on the feed pages. The template step does use numbered
  pages.
- The catalog shows every widget at once, with no paging. A larger catalog would need paging back.
- The Request tab and the old single-widget page (Dealers Using, Settings, Activity) were removed,
  because the final design no longer has them.
- The Weather logo is stored as a data URL. A real upload call is needed.

## Dummy data only

- Every widget, template, feed, dealer and count. Playlist and screen counts are fixed numbers.
- The forecast in the default weather template preview (`WEATHER_TEMPLATE_SAMPLE_DAYS`): fixed
  days and temperatures, not fetched for the zip code. A forecast call is still needed.
- The default weather template loads its background, banner and condition pictures from the
  company file storage, and fonts from Google Fonts. These links came with the supplied template.
  Check them before release; one folder name in them is a person's name.
- The week-on-week trend percentages on the catalog stat cards (`WIDGET_STAT_TRENDS`). No reply
  carries them yet; the stats reply needs `lastWeek` and `thisWeek` changes for playlists and
  screens.
- Addresses use `example.com`. Dealer names come from the shared people dummy data.
- In the dummy playlist, an added widget is stored as a media row built from the feed (title and
  thumbnail), since the playlist reply has no widget row yet.
- **Template pictures** were copied from the mockup. They show a third-party weather brand logo,
  a real-looking news website address and photos of people. Replace them with licensed or
  in-house pictures before release.

## Not built and not tested

- No tests written. The existing Add Content and picker tests could not be run on this machine
  (the test browser is not installed).
- `npm run inject:testid` could not run (its `glob` package is missing). Test ids were added by
  hand.
- Not checked in the browser: light and dark mode, small screens, the logo upload and the
  sandboxed previews.
- Enable or disable a widget, delete a feed, and per-widget dealer access are not built (not in
  the final design).
- How a widget row looks inside a playlist after it is added was not changed. It shows like an
  image.
- News Source dropdown: names only, no source logos. Not checked in the browser; no tests.

## Questions for developers

- News sources: which feed address does each of the 10 sources map to on the server, and can the
  list change without a release? Existing News feeds saved with an `rssUrl` need a migration.
- News source logos: who supplies the approved logo files, and may we show each brand's logo? If the
  list moves to the server, should the reply carry a `logoUrl` per source?

1. Should feeds be paged by the server? The pages load every feed of a kind at once.
2. How should the Weather logo be uploaded and stored?
3. What does the playlist reply return for a widget row, and how should the screen play it?
4. Can a widget feed go inside a block?
5. Where should widget code run on the screen, and who may paste it?
