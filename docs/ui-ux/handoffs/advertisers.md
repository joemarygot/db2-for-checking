# Advertisers handoff

**Status:** Dealer view built with dummy data. New fields and calls are **Proposed**
**Design source:** Shared design repo, advertiser module variation of the Advertisers list and profile

## Screens and files

| Screen           | Address            | Component                               |
| ---------------- | ------------------ | --------------------------------------- |
| Advertisers      | `/advertisers`     | `components/dealer-advertisers/`        |
| Single profile   | `/advertisers/:id` | `components/dealer-advertiser-profile/` |
| Verify / Modify  | pop-up             | `components/advertiser-form-modal/`     |
| Create profile   | 3-step flow        | `components/advertiser-website-wizard/` |
| Request analysis | pop-up             | `components/prospect-request-modal/`    |

All under `src/app/features/advertisers/`. The Super Admin still gets the earlier
`advertisers.component` and its create and single pages. Only its summary cards changed.

## Who can open it

| Role         | Access          |
| ------------ | --------------- |
| Super Admin  | Earlier screens |
| Dealer Admin | New screens     |
| Dealer       | New screens     |

Guard used in `app.routes.ts`: `dealerViewGuard`. For dealers `/advertisers/create` goes to the
list, where "Create Advertiser Profile" opens the create-from-website flow.

## Calls

| State    | Method and address                                    | Request type                   | Reply type             | Used for                                                                 |
| -------- | ----------------------------------------------------- | ------------------------------ | ---------------------- | ------------------------------------------------------------------------ |
| Existing | `GET /api/advertisers`                                | `BaseQueryParams`              | `ApiAdvertiser[]`      | List (new fields below)                                                  |
| Proposed | `GET /api/advertisers/:id/profile?from&to`            | `AdvertiserProfileParams`      | `ApiAdvertiserProfile` | Profile                                                                  |
| Proposed | `POST /api/advertisers`                               | `CreateAdvertiserDto`          | `ApiAdvertiser`        | Create (also from the Media Library AI Content Scan, with `brandColors`) |
| Proposed | `PATCH /api/advertisers/:id`                          | `UpdateAdvertiserDto`          | `ApiAdvertiser`        | Modify                                                                   |
| Proposed | `DELETE /api/advertisers/:id`                         | —                              | —                      | Delete                                                                   |
| Proposed | `POST /api/advertisers/:id/history/:changeId/restore` | —                              | —                      | Revert changes                                                           |
| Proposed | `POST /api/advertisers/:id/proof-report`              | `AdvertiserProofReportDto`     | —                      | Send Proof Report                                                        |
| Proposed | `POST /api/advertisers/:id/prospect-requests`         | `AdvertiserProspectRequestDto` | —                      | Email marketing                                                          |
| Proposed | `POST /api/content-ownership/scrape-website`          | `ScrapeWebsiteDto`             | `ApiWebsiteScrape`     | Read a new advertiser from its website                                   |

Interfaces: `src/app/core/services/advertisers/advertisers.interface.ts`.

### Proposed fields of `ApiAdvertiser`

`category`, `isActive`, `contentCount`, `activeContentCount`, `lastContentUpdatedAt`,
`locationCount`, `downLocationCount`, `monthlyPlays`, `dealEndDate`, `phone`, `email`, `website`,
`socialLinks`, `logoUrl`, `latitude` and `longitude`. All optional; a missing one shows as `—`, zero
or an ad-derived suggestion where applicable.

### Proposed profile fields

| Field                                      | Used for                                                                              |
| ------------------------------------------ | ------------------------------------------------------------------------------------- |
| `ApiAdvertiserProfile.lastAdReadAt`        | The date after the ad name in "Details updated from"                                  |
| `ApiAdvertiserProfile.previousPeriodPlays` | Plays in the prior comparison window, using the same elapsed time and play-log cutoff |
| `ApiAdvertiserContent.plays`               | Content view: plays of the file in the picked period                                  |
| `ApiAdvertiserContent.scheduled`           | Content view: scheduled plays and "Delivered"                                         |
| `ApiAdvertiserHostMatch.matchReason`       | Why a host is suggested for the advertiser                                            |

`isPlaying` should describe the host now. The dummy value still follows the picked period, so a past
month shows every host as playing in the table while the header still shows the current state.
`gapReason` is returned but no longer shown on screen.

### Examples

```json
{
    "ownerId": "dealer-1",
    "businessName": "Sample Bakery",
    "category": "Food",
    "city": "Austin",
    "state": "TX",
    "zip": "78701",
    "region": "SW",
    "email": "hello@example.com",
    "logoUrl": "data:image/png;base64,...",
    "website": "bakery.example.com",
    "phone": "(512) 555-0100",
    "socialLinks": ["instagram.com/sample-bakery", "facebook.com/sample-bakery"],
    "latitude": 30.2672,
    "longitude": -97.7431
}
```

```json
{
    "period": "this-month",
    "recipient": "owner@example.com",
    "includeLocations": true,
    "includeDays": true,
    "includeGaps": true
}
```

## Upload Media on the single page

"Upload Media" in the Content tab (and the content suggestion button) opens a pop-up to pick a Host. The Advertiser is the page's own, and there is no Dealer field. Skip uploads with no host. The uploader then saves each file with the advertiser (and the host, when picked) in `contentAssignments`, starts the same background scrape as the Media Library (loading toast, then no changes, or changes with View changes), and the file appears in the Content tab. In the mock, files saved for an advertiser are kept in memory for the session and added to its profile content; the dummy content shows the file name, not a real preview. Not checked: picking a host, Back, light theme.

## Field rules

| Field            | Required | Limit    | Notes                                     |
| ---------------- | -------- | -------- | ----------------------------------------- |
| Name             | Yes      | —        | Trimmed                                   |
| Category         | Yes      | List     | General Category fills from it            |
| Email            | No       | —        | Must look like an address                 |
| Website          | No       | —        | Must look like a web address              |
| Zipcode          | No       | 5 digits |                                           |
| State            | No       | List     | Region fills from it                      |
| Profile image    | No       | 5 MB     | Image files; dummy stores a data URL      |
| Social links     | No       | 5        | Valid unique URLs; empty ones are dropped |
| Latitude         | No       | -90–90   | Converted from text to a number           |
| Longitude        | No       | -180–180 | Converted from text to a number           |
| Report "Send to" | Yes      | —        | Needs an `@` and a dot                    |

Modify edits every field in the advertiser form. Google Business Profile and SEO are outside this
screen's data model because ordinary ad content cannot reliably provide or verify them.

## Behaviour

- "Create Advertiser Profile" opens a 4-step flow (`advertiser-website-wizard`) straight away;
  there is no method choice. Stepper: **Enter Website** (one Website field; Proceed stays disabled
  until it looks like a domain, e.g. `example.com`, with or without `https://` and a path),
  **Scraping Advertiser Details** (loading state; Back returns to the Website field), **Verify
  Advertiser Details** (the existing advertiser form, filled with the details read from the website
  and editable; its buttons are Back and Proceed, and Proceed runs the form's usual checks) and
  **Review & Confirm** (a read-only summary: logo, name, category, general category, location,
  region, coordinates, email, phone, website and social links, with an em dash for empty fields).
  Nothing is saved until "Add Advertiser" on Review & Confirm, which uses `POST /api/advertisers`.
  If the scrape fails, the form opens with only the Website filled, so the dealer can type the rest.
  The scrape result is dummy data: the business name comes from the domain name and the other fields
  are fixed.
- "Enter details manually" on the Enter Website step skips the scrape and opens the same form
  empty (with the Website kept if a valid one was typed), for advertisers without a website. On this
  path the stepper shows three steps (Enter Website → Verify Advertiser Details → Review & Confirm);
  Scraping Advertiser Details is left out.
- Back on Verify Advertiser Details returns to Enter Website with the typed website kept; edits made
  in the form are dropped. Back on Review & Confirm returns to the form with every entered value
  kept. The × closes the flow from any step. If the save fails, the error toast shows and the
  dealer stays on Review & Confirm.
- The Create Advertiser Profile action uses the same XL shared action-button treatment as other
  list pages. The advertiser form follows the supplied sectioned layout: business
  details, with no heading or hint (a 112px square Business Logo tile sits left of Advertiser Name, Category and General
  Category, and stacks above them on narrow screens; click the tile to upload or replace, Remove
  clears it; it
  replaces the large round Profile Image block and still saves to `logoUrl`), location and
  contact/online fields. Social links can be added, edited or removed inline.
  Like the Single Dealer Modify modal, a tall form sizes to its content and the backdrop scrolls,
  so lower fields and dropdowns are not clipped by an inner modal viewport.
- The location grid follows the design hierarchy: Address spans the row; City and Region each span
  half a row; State, Zipcode, Latitude and Longitude use quarter-width fields on wide screens.
  "From state" sits beside the Region label. Narrow screens collapse the same fields responsively.
- Pantry input labels and the modal's dropdown/wrapper labels use the same 14px semibold type and
  20px line height, keeping adjacent field borders aligned.
- Category and State dropdowns fill their grid cells with no intrinsic minimum width, preventing
  their triggers from overlapping the adjacent General Category or Zipcode fields.
- Clicking an advertiser's name opens the single profile in a new browser tab; the list stays as it
  was. The dummy data lives in each tab, so a profile created, changed or deleted in the list tab
  does not show that way in the new tab. A real back end removes this.
- "Advertisers Not Playing" counts advertisers with at least one host not playing; "Hosts affected"
  adds up those hosts, so a host shared by two advertisers counts twice. It does not look at business
  hours or the date.
- Cards: Total Advertisers, Plays This Month and Advertisers Not Playing. Total shows the change in
  advertisers added: "Last Week" and "This Week", each against the seven days before, worked out
  **in the browser** from `createdAt` in rolling seven-day windows. There is no Ending Soon card or filter, on purpose. Plays This Month adds up each advertiser's monthly plays
  (the same figure as the "No. of Plays" column) in the browser, with the number of advertisers that
  have plays and the average per advertiser. It has no change against last month, because the list
  has no last-month figure. A Suggestions card was removed, and so was the table's Suggestions
  column; suggestions remain on the profile.
- Summary cards use the shared card as the Dealers and Hosts pages do: tinted icon, default sizing
  and the theme's status colours. The advertiser icon is `ads`. Row delete uses the `delete` icon.
- Super Admin cards: Total Advertisers (Active / Inactive), New Advertiser Registrations and Last
  Week, each weekly card with a change chip and its date range.
- Content tab cards have a second row counted in the browser: Videos / Images, Content listed / Not
  listed (in any playlist), and Playing / Not playing locations.
- Delivery tab: the Filter by panel is kept transparent until the shared popover applies its own
  class. Without this it showed for a moment while the page loaded.
- Suggestions are worked out **in the browser** from proposed list fields. The list no longer shows
  them as a column; they are separate Missing website, Missing social media, Missing address, No
  active content and Content may be stale checks, used by the profile. Content is stale after 90 days without an update, but only when at least one file
  remains active. Uneven host delivery, Google Business Profile and SEO are not suggestion checks.
  Renewal is not a suggestion.
- The list's table is titled "Advertisers". Its refresh button clears the search, filters and sort
  and loads the list again.
- List row actions use the shared table's icons, as on Hosts, with no "..." menu: stars (Request
  Prospect Analysis, greyed once requested), pencil (Edit) and trash (Delete).
- Latest GBP report is not shown.
- Generate Proof of Play Report: a primary button in the profile header for every role, with the
  ellipsis menu beside it. Clicking it opens a pop-up with a close (X) button: a Report period date
  range picker (never past today, empty at first), a checkbox "Add a play goal to this report" that
  reveals a Play goal field (whole number above zero) when ticked, then Cancel and a primary
  Generate Report button. Generate Report stays disabled until days are picked (and, when the goal
  box is ticked, a valid goal is typed). Generating then shows a loading toast (spinner, "Generating report for
  “<advertiser>”" and a short description) that stays until the report is ready, then a success
  toast with a **Preview Report** action. The button is disabled while a report is generating.
  Preview Report opens a pop-up with the four Letter-size pages of the PDF, following the
  "Proof of Play Report — PDF Design" artifact: Cover, At a glance, Where and when it played,
  What played. The report covers the picked days; when they are not one calendar month the cover and the
  comparison chart say "period" instead of naming months. There is no PDF download and no email
  yet; the pop-up is a prototype preview of what the PDF would hold. **Proposed** body of
  `POST /api/advertisers/:id/proof-report`: `from`, `to` (`YYYY-MM-DD`) and `goalPlays` (number, or null for no goal). **Proposed** reply
  `ApiAdvertiserProofReport`: report number, dates, plays, hours on screen, three months of plays,
  the play goal when one was asked for, plays per day, plays and hours per location (with city and state)
  and per ad. The mock builds it from the profile data and waits 3.5 seconds so the loading toast
  can be seen. Dummy or invented in the mock: the two months before the period (derived from the
  previous-period plays), the campaign dates shown beside a play goal (with the "Proposed data"
  tag, as in the design; the goal itself is what the user typed), hours on screen (plays times 15 seconds for an image, the file length
  for a video, 30 seconds when a video has none) and the account manager and contact placeholders.
  The report is generated from the profile's own mock data, so its figures match the profile.
  The dealer name on the report is the first location's dealer.
- There is no way to request an ad or an ad revision from these screens, on purpose.
- There is no "Ask NTV360 for help", on purpose.
- Prospect Analyzer: dealers cannot use it. A dealer who availed it (`hasProspectAnalyzer`) can
  "Request Prospect Analysis" from the list's stars icon, the profile menu or the Prospect
  suggestion, with an optional note. The back end should email marketing, who run the tool. After
  sending, the button is disabled and shows it was requested (`prospectRequestedAt`). Without the
  service, no request button shows. No results or progress come back to the dealer yet.
- The list and its export have no renewal end date column, on purpose. The list does not use the deal end date; it does not create a suggestion.
- List: loads up to 500, then searches, filters (Region, State, Category, Status, Playing) and sorts in the
  browser. Row bar: green playing, red not playing somewhere, grey no ads. Delete asks first.
- Profile header follows the Figma "Hosts Page V2" header frame. A 125px round profile image with a
  brand-coloured border (or initials) sits on the left. Next to it are the advertiser name, with the
  Active/Inactive chip, and on the right a primary Generate Proof of Play Report button and an ellipsis
  "more actions" button. The menu holds Edit (every role), then the role's other actions; Modify is no longer a header button. Below is a four-column
  row: Phone and Email, Location and Category, Website and Advertiser since, then Social Media and
  Tags. A divider and footer follow. Location is built directly from the advertiser form's Address, City,
  State and Zipcode values; it is not inferred from host delivery. In the footer, the latest
  ad-derived update is on the left and the playing-status indicator is on the right. With scheduled
  hosts it reads "Playing at N of N locations" (green) or "Not playing at N of M locations" (red);
  with none, the name has a "No ads playing" tag. It shows no start day and no missed-plays figure,
  on purpose. The title bar shows how long ago play logs arrived. Missing values show explicit muted
  states: "No ad-derived updates yet", "No delivery locations assigned", "No social media links
  provided" and "No tags assigned".
- Differences from the Figma frame: the design's footer text is placeholder, so the real footer
  content is used. The Active/Inactive chip and "No ads playing" tag are kept beside the name, which
  the frame does not show. Facebook, YouTube and Instagram chips use the frame's brand icons (saved in
  `public/assets/icons/social/`, as the icon sprite has none); other platforms show their initials. The frame's Request
  Analysis button is now a menu item instead of a header button. The frame's 8px chip text is
  followed as drawn and is small.
- The ellipsis menu has three items: Edit (pencil icon, opens the Modify pop-up), Request Analysis
  (sparkles icon, opens the Prospect Analysis request; only when the dealer has the Prospect
  service, greyed once requested) and Scan Suggestions (lightbulb icon). There is no separate
  Modify button.
- Scan Suggestions switches to the Suggestions tab and shows three skeleton cards with "Checking
  details, content and delivery…" for about 1.4 seconds, then the cards. The loading is **simulated**:
  the suggestions are already computed from the loaded profile, so no request is sent and no new
  endpoint is needed. If developers move the rules to the back end, this becomes a real call.
- The Suggestions tab no longer has an intro note above the cards.
- Social Media Links saved in Create or Modify appear as clickable platform chips. Recognized domains
  show Instagram, Facebook, TikTok, LinkedIn, YouTube or X; unknown domains show Social link. Links
  without a protocol open through `https://` in a new tab.
- Tags are display-only: there is no way to add or remove them from these screens, and the field
  (`tags`, a list of names) is **Proposed**. Developers should say whether it comes from the Tags
  page. Chip colours cycle through five fixed colours by position.
- The Delivery table title is "Plays by host" or "Plays by content", with no period: the date range
  above shows it.
- Delivery has Host and Content chips beside the table title. The shared table's header has no slot,
  so the component moves them there after each render; a change to the table's `.table-title` markup
  would leave them at the top of the card. Both share one toolbar: Filter by, the date range, a search box
  and Export (the shown rows). There is no month dropdown, on purpose. Host and Content use the same
  compact 400px table height so switching chips does not resize the table. Content lists each file's
  type, playlist count, plays, scheduled, delivered and status. Switching chips clears search,
  filters and sort and keeps the dates.
- Delivery uses the pantry date-range picker's standard single-range trigger, matching the other
  table modules instead of using an advertiser-only chevron trigger. Clearing it resets the report
  to month-to-date.
- Delivery cards: Plays ("This advertiser’s ads" and the dates), Plays Trend (the signed percentage
  change plus current and previous totals) and Hosts (where their ads are playing, split between
  playing and not playing). Month-to-date compares with the same elapsed point of the
  previous month, including the same play-log cutoff; for example, Dec 1 at 10:00 AM compares with
  Nov 1 through 10:00 AM. A custom range compares with the preceding period of equal length.
  `previousPeriodPlays` is dummy data until the proposed profile API returns the comparison. Playlist
  membership is shown only on the Content tab to avoid repeating the same information. The host table
  shows no reason beside "Not playing". The Delivery tab has no Deal or "About these numbers" side
  cards; the table uses the full available width.
- Delivery: the plays card reads "Plays this month" for the month to date, else "Plays" with the
  dates. The table sorts in the browser, and its refresh button clears the sort and reloads the
  profile.
- In the dark theme the title bar's parent link and separator are now light, on every detail page.
- Sorting on the list, Plays by host and Change history is done in the browser by
  `sortTableRows`: empty cells stay last, and a profile table's sort clears when its tab is left.
- Every dealer Filter by behaves as on Hosts: a count on the button, a chip per selection with its
  own remove, and "Clear All". The list and Delivery get the chips from the shared table toolbar;
  Content uses `components/advertiser-filter-chips/`. The locations table's refresh also clears its
  filters. The list keeps its selections when it reloads.
- Content tab grid uses the same `ntv-thumbnail-item` component as the Super Admin advertiser page
  (type tag, name, preview icon), with the playing status as its info tag. Clicking one opens its
  overview. The Super Admin page's favourite and menu options are not shown, since the Dealer
  profile has no actions for them. The grid and the list scroll inside the Advertiser Contents card
  (the card's height is capped at the screen height minus 22rem), so the title, Filter by, Upload
  Media and search stay in view.
- Content tab: from 1280px wide, Content Overview stays in view while the library scrolls, and scrolls
  inside itself when taller than the screen. Narrower, it sits below the library. All files load at
  once; there is no paging. Its third summary card is Screens (screens scheduled to show their ads,
  split between screens at playing and affected hosts), moved from Delivery in exchange for Hosts.
- Profile tabs: Delivery (plays by location with host or content, date range and filters), Content
  (grid or list with an overview panel), Suggestions, History.
- Suggestions are rule checks, not AI, so the cards use a lightbulb icon. The ad-details card is
  based on website and social signals that can be found in ad content. It offers the existing
  Prospect Analysis request when the dealer has the service, and a "View details" link at the bottom
  right that opens a small dialog listing what was and was not found. Google Business Profile, SEO
  and uneven host delivery are deliberately excluded. Missing address, no active content and stale
  content each receive their own evidence-based card. Cards use a compact equal-height desktop
  layout, with actions anchored at the bottom. Each card has one action that leads to the place that
  fixes it: Add Address opens the Modify pop-up scrolled to, and focused on, the Address field;
  Upload Content (no active content, stale content) switches to the Content tab and opens the Upload
  Media pop-up; View Hosts (Host suggestion) opens a dialog listing compatible nearby hosts with
  their match reason and distance. Upload Content does not pre-select the advertiser in the upload
  flow yet. The Host suggestion card has no separate link and no Build a proposal action. Existing
  hosts and a host with the same business name are excluded.
- "Revert changes" (profile header and Change history) shows the number now and before. Confirming
  puts the earlier number back, adds a "before → after" row marked "Reverted by you", opens the
  History tab and makes the header name the ad update before it. Only one step, the phone number, can be reverted.

## Differences from the design

| Design                                 | Built                   |
| -------------------------------------- | ----------------------- |
| One variation switch and guided tours  | Not brought over        |
| "about N plays missed" in the alert    | Left out on request     |
| Variation tools (spacing overlay)      | Not brought over        |
| Upload Media opens with the owner set  | Opens the Media Library |
| Playlist and block rows open that item | Open the Playlists list |
| Refresh button beside each table       | Plays by host only      |
| Prototype table                        | The app's shared table  |

## Dummy data only

All new fields, play figures, content, host matches and history. The Super Admin card counts are
fixed numbers (`ADVERTISERS_STATS_SUMMARY`) and no call is proposed for them yet. The dummy dealer sees every
dealer's advertisers; the real call must return only their own.

Content counts run from 0 to 100 so long libraries can be reviewed: the first, second, third, sixth,
seventh and ninth dummy advertisers hold 100, 75, 50, 35, 20 and 10 files.

Dummy advertisers intentionally vary website and social coverage: some have both, some only one and
some neither. Social examples use Instagram, Facebook, TikTok, LinkedIn and YouTube. The values are
made up and exist only to review the Suggestions states.

Other samples intentionally omit addresses, have zero playlist-scheduled files, keep active content
older than 90 days, or deliver about 98% at one host and 58–72% at others. These values demonstrate
the four additional Suggestions states; they are not production detection thresholds or real play
logs.

Some dummy advertisers are placed at their own list of hosts (2 to 12, `ADVERTISER_HOST_SEEDS`),
including other dealers' hosts so that longer tables can be reviewed. A real back end should only
return hosts the dealer may place ads at.

Dummy host suggestions use a fixed advertiser-category-to-host-category compatibility map, then
exclude hosts already showing the advertiser and take the first three matches. Distances and match
reasons are made up. Real audience compatibility and distance must come from the back end.

Dummy plays use one rate, 100 scheduled per screen per day, over the days of the picked period up
to today. The list's "No. of Plays" is the same month-to-date figure the profile shows, and a file's
7-day plays come from the same rate. Early in a month the figures are therefore small.

## Not built and not tested

- Generate Proof of Play Report: the toast flow and the four-page preview compile and build, but were not checked in the browser, so spacing, fonts and page breaks against the design are unverified. Reports with no scheduled locations or no ads were not checked. The preview is not a real PDF: there is no download, print or email.
- Create from Website: builds, but was not checked in the browser. The website check is a loose
  pattern, not a lookup; the real scrape's failure messages and timeouts are not designed yet.
- Proposal
  Builder is deliberately not offered from host suggestions; a later proposal flow should start
  only after verified service gaps exist.
- Checked in the browser: list, create, Modify pop-up (opened), delete, proof report,
  restore, profile tabs and content overview, and the ellipsis menu with Scan Suggestions (Dealer
  role, desktop). Opening Edit and Request Analysis from the menu, and the light theme, were not
  re-checked. Saving a Modify, filters, search, export, narrow
  windows, loading error states and the redesigned Suggestions tab were not checked. A focused
  suggestion utility spec was added, but it could not run because the configured Playwright
  Chromium executable is not installed. Both TypeScript configurations and the production build
  were checked after this change.
- The Business Logo picker stores a browser data URL in the mock record. It does not upload the file
  to permanent storage.
- In the dark theme the pop-ups stay white and some shared controls on them are dim. In the
  Delivery tab's Filter by panel the group names are barely readable.

## Questions for developers

1. Can the list return the proposed fields, and page, search and sort on the server?
2. Where do play logs, gap reasons and "details read from an ad" come from?
3. Should Prospect signals and host suggestions be worked out by the server?
4. Should the Super Admin get these screens too?

## Admin view (Super Admin and Admin)

Every role now uses the same list and profile pages. Admins get these extras (all **Proposed**, mock data only):

- **List**: cards are Total Advertisers (Active and Inactive counts), Advertisers Not Playing and New Advertiser Registered (this week against last week, like Hosts). Counts come from the loaded advertisers. An **Assigned Dealer** column (name, region, "+N more") sits before Date Created, with a Dealer filter and dealer-name search.
- **Create and Modify**: an "Assigned Dealer" single-select (required on create). Each advertiser has exactly one dealer. `CreateAdvertiserDto.dealerId` and `UpdateAdvertiserDto.dealerId` are new (a single id, not a list); the owner is assigned when empty.
- **Profile**: "Assigned Dealer" item in the "..." menu opens a dialog showing the one dealer and its region. Delivery Host table has a Dealer column. The Content chip table has Host and Dealer columns beside Type. Filter by gets a searchable Dealer group on the Host chip, searchable Dealer and Host groups on the Content chip, and the same two groups on the Content tab.
- **New fields**: `ApiAdvertiser.dealer` (one `ApiAdvertiserDealer`, or null when none is assigned), `ApiAdvertiserPlayLocation.dealerId/dealerName`, `ApiAdvertiserContent.locations`.
- **Not done or not verified**: the old static admin pages are unrouted but still in the repo; saving the dealer from the Modify pop-up was not re-tested after the last change.

## Show Analytics (all roles)

On the Delivery tab only, a **Show Analytics** button at the right of the tab row opens a Play count chart under the cards. **Proposed**: `ApiAdvertiserProfile.dailyPlays` (`{ date, plays }[]`, oldest first). The mock spreads the period total over the days, so the numbers are dummy data. The chart has its own menus: a Month menu ("Month" shows the whole year by month; picking a month shows that month by week) and Bar / Line chart. A year menu picks the days it covers (this year to begin with). It reads the profile reply again for those dates, so it does not follow the Delivery date picker.

## Analytics panel: ad plays vs threshold (all roles)

- **Show Analytics** sits before Create Advertiser Profile in the title bar, styled like the Hosts and Dealers pages. Every role sees it now:
    - **Super Admin and Admin**: every advertiser, with a **Dealer** menu ("All dealers" or one dealer).
    - **Dealer and Dealer Admin**: only their own advertisers; no Dealer menu. The page sends the signed-in dealer's id, and the server must force it for dealer roles.
- Left: **Ad Plays vs Threshold**, one `ntv-graph` line chart (`LineWithLegend`, straight lines). No bar chart.
    - Two series: **Actual plays** and **Threshold** (expected plays).
    - Menus: Dealer (admins), Month, Year. Opens on the current month, one point per day, so a shortfall shows before the dealer's monthly report. "Month" shows the whole year, one point per month. Periods after today are left out.
    - Hover uses the graph's default tooltip.
- Right: **Top Categories**: the shared leaderboard card (`app-leaderboard`, same as Top Hosts) listing up to 10 categories, ranked, each with the number of advertisers and a percentage bar showing its share of all advertisers (bar width equals the percentage). No icon in the heading.
- How the threshold is worked out (no one types a target in):
    - Per screen per day: `floor(Host open seconds that weekday ÷ playlist loop seconds)`. Closed = 0.
    - An advertiser's threshold: the sum over every screen its ads play on. Dealer and network thresholds: the sum over their advertisers.
    - Delivery % = actual plays ÷ threshold. An advertiser is "under" when it gets less than 90% of its own threshold.
    - Example: café open 7am–9pm (50,400 s), loop of 12 × 15 s ads (180 s) → 280 plays a day per screen.
    - Count only days the ad is scheduled; use that day's playlist; offline time still counts in the threshold.
- **Proposed** endpoint `GET /api/advertisers/analytics?year=&month=&dealerId=` (`month` 0 to 11, optional; `dealerId` optional) returns `ApiAdvertiserAnalytics`:
    - `points: [{ label, threshold, plays }]` (`ApiPlaysThresholdPoint`): per day of the month, or per month of the year.
    - `summary: { advertiserCount, threshold, plays, deliveryPercent, underDeliveredCount }` (`ApiPlaysThresholdSummary`).
    - `categories: [{ generalCategory, advertiserCount, sharePercent }]` (`ApiCategoryShare`), most advertisers first.
    - Query type: `AdvertiserAnalyticsQueryParams`. This replaces the earlier proposed reply (`growth`, `topAdvertisers`, `plays`, `categories` by plays) and the View menu trial.
- Needs from the developers: play logs per advertiser per day, each Host's business hours (exists), the screens at each Host (exists) and each screen's playlist loop length (content durations exist; the daily total is new).
- Dummy data: the mock uses each seeded Host's real mock business hours and license count (capped at 4), a made-up loop length of 120–240 s per Host, and a made-up delivery rate of 60–100% per advertiser. Categories are the mock advertisers' own categories (not mapped to general categories), top 10 by advertiser count; the field is still named `generalCategory`.
- Dark mode: the chart card and the Top Categories card use the app's dark surface and border colours, with white names and shares and grey counts. The chart's legend names are set to the primary text colour (the chart library draws them navy, which disappeared on the dark card). The design has light mode only for this panel, so the dark colours were chosen by eye. Checked in the browser for Super Admin and Dealer.
- Not tested: narrow widths, unit tests.
