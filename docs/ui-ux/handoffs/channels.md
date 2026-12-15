# Channel Manager handoff

**Status:** Hero Contents, the Collections grid and the selected-collection details panel redesigned on screen (UXUI-56). Both list views follow the shared table look (see "Not built and not tested"). No new endpoint.
**Design source:** the dealer-view prototype, Channel Manager, Collections tab (compact redesign).

This handoff covers the **Collections** tab and the consistency pass across the Channel and Collections tabs (UXUI-69). It will grow as the other parts of the redesign land.

## Screens and files

| Screen                 | Address     | Component                                                        |
| ---------------------- | ----------- | ---------------------------------------------------------------- |
| Channel Manager, tab 2 | `/channels` | `src/app/features/channels/components/channel/tabs/collections/` |

## Calls

| Status   | Call                                                                               | Type                                    | Change                             |
| -------- | ---------------------------------------------------------------------------------- | --------------------------------------- | ---------------------------------- |
| Proposed | `GET /api/channels`, `GET /api/channels/:id`, `POST /api/channels/channel-gallery` | `ApiChannelDetail`, `ApiChannelSummary` | new optional field `createdByName` |

`createdByName` is the display name of the user who created the channel. The channel list shows it in the Uploader column, and the channel overview shows it as Created by. Without it the screen shows "—" for a bare user id. Example: `"createdBy": "3f2b…", "createdByName": "Alex Morgan"`.

Otherwise no new calls. Removing a hero slide uses the existing hero save (`POST /api/channel-library/hero` with the remaining content ids). The grid reads the same collection list the accordion rows read (`GET /api/collections`), and Edit, Delete and the reorder keep their existing calls.

For Dealer and Dealer Admin, removing a channel calls `DELETE /api/channels/:id/users/:userId` (the signed-in user's id). The grid already used this call; the list view now uses it too. Every other role still calls `DELETE /api/channels/:id`. Whether the backend has the per-user call is listed under Questions for developers.

## Behaviour

### Dealer and Dealer Admin: view and remove only

Dealers add channels to their Channel page from the Showcase, so in Channel Manager they can see and remove a channel but not change it.

- **Channel tab:** no Create Channel, no edit on tiles or list rows. Each tile and list row keeps a delete button that opens "Remove Channel?" ("This removes the channel from your Channel page. You can add it again from the Showcase.", button "Remove"). It takes the channel off that dealer's page only.
- **Remove Channel? lists the affected blocks:** when the confirmation opens it reads the channel's Playing Where reply (`GET /api/channels/:id/playing-where`, **Existing** call, no new endpoint) and lists each block that plays the channel with its playlist and screen count, e.g. "Main Block (Lobby Loop, 2 screens)". Dealer sees its own branch (the first dealer in the reply); Dealer Admin sees every dealer's blocks with the dealer name in front. Up to five blocks are named, the rest read "and N more". While loading it says "Checking which blocks use it…"; with no blocks, "It is not used in any block."; if the call fails, "Could not check which blocks use it." The Remove button works in every state. Same message in tile and list views.
- **Single channel page:** view only. Hidden: Add Content, Reorder, Mark All, Bulk Delete, the edit pencil on the channel card, Change Thumbnail, the per-content delete and duration edit on tiles and list rows, and the selection checkboxes. Filter by, Search, the grid/list toggle, the preview and Playing Where stay.
- **Playing Where:** Dealer Admin sees all five columns, starting with Dealers. Dealer does not see the Dealers column; the four columns (Playlists, Blocks, Hosts, Licenses) fill the row and show the branch of the first dealer in the reply. The backend should return only the signed-in dealer's own branch for Dealer (see Questions for developers).
- **Collections tab and Create pages:** unchanged; already hidden and blocked for these roles.
- Super Admin and Admin see no change.

### Hero Contents

- **Layout:** the five hover-expanding panels are replaced by a large slide on the left and the slides listed on the right. The header reads "Hero Contents (N/5 slides)". The card is shorter than before, so the collections start higher on the page.
- **Layout (Figma "Hero Contents" container):** the header has Edit Hero and Reorder as outlined buttons and Preview as the solid default button, each with a leading icon. Below it, a 500px slide sits beside the slide list, 16px apart.
- **Slide:** the playing slide fades into the next. A still image holds for 20 seconds, as before, and a video plays to its end and then moves on.
- **List:** each row has a thumbnail, the title, a "Main slide" tag on the first, the time the slide holds ("20 sec" for a still image, the video's length for a video, shown as "3:32" from a minute up) and a grey line along its bottom. The line fills red while the row plays, from the timer for an image and from the video's progress for a video. The playing row is shaded with a bolder title. Clicking a row shows that slide. The duration comes from the content's `duration` field, assumed to be in seconds; the Figma frame shows dummy values.
- **Remove:** each row has an x on hover that takes the slide out of the hero and saves the rest straight away, with no success pop-up. The last slide has no x, because the hero needs at least one.
- **Add:** free slides show as "Add slide" rows, and clicking one opens Edit Hero.
- **Reorder:** rows show a grip and are dragged up or down. The save button reads Save Order and asks to confirm as before.

### Grid view: collection cards

- **Layout (Figma "Collections" container):** a card per collection, 14px apart, six columns on wide screens (fewer on narrower ones). This replaces the accordion rows with a channel carousel inside each one. The Reorder button is the same grey outlined button with a 14px grip as on the Channel tab.
- **Card:** the same thumbnail tile the Channel tab draws for a channel (the component library's `ntv-thumbnail-item`, same size, label and stats row), so the two tabs match. It follows the Figma card as far as that tile allows. The picture is the first channel's, the tag reads "N channels", and the stats row shows the running time and the content count. Edit and delete are the tile's own hover buttons. The blue channel tag, 13px name and clock line of the Figma card are drawn in the tile's own style, not the frame's.
- **Running time:** the list reply has no collection total and embeds only the first page of channels. The tile adds up the channel durations, in the Channel tab's format, only when the reply carries every channel of that collection. Otherwise the stats row shows the content count alone. A collection total from the API would remove this gap.
- **Position badge:** a shown collection carries its showcase position as a small white number over the top-left corner of the picture. A hidden collection shows a grey "Hidden" pill there instead, and its picture is faded to half.
- **Selecting:** clicking a card opens it in the details panel and outlines the card in red. Clicking the selected card again clears the selection.
- **Reorder:** each card swaps its badge for a Position box, and cards can be dragged. While a card is dragged, the grid previews it before the card under the pointer on that card's left half, after it on the right half, as the playlist's Reorder does. Typing a position slides the card to its new spot, and an invalid position still opens the Invalid Position pop-up. Both ways build the same unsaved order, which Save commits. Edit and delete are hidden while reordering.
- **Show / Hide:** the switch is no longer on the grid. It stays in the list view and in the details panel.
- **Loading:** six tile placeholders.

### Channels of a collection

A collection's channels are no longer shown in its grid card. They are listed in the details panel, where clicking one opens its overview, as before.

### Details panel: selected collection

- **Header (Figma "Sidebar - Collection details"):** the name in 20px bold, the creator and date below it. On the right, the Show switch reads "Shown" or "Hidden", then plain pencil and trash icons instead of the boxed buttons.
- **Totals:** Total Channels and Total Contents in one light grey strip with a hairline between them.
- **Channels:** the heading reads "Channels in this collection (N)". Reorder (red outline, grip icon) and Add Channel sit side by side in two equal halves. Each channel row shows the thumbnail, the name and the content count. The genre tags are no longer on these rows; they stay in the channel overview.
- **Reorder (Figma reorder state):** the search box hides, the buttons become Cancel and Save Order, and each row gains a grip and a position box. A blue note at the bottom reads "Drag a channel, or type a new position, then press Save Order." Save Order stays greyed until the order changes.
- **Footer:** "Showing N of M channels" sits at the bottom of the panel, with Show More when there are more.

## Consistency pass: Channel and Collections tabs (UXUI-69)

- **Menu:** "Channel" in the top menu stays highlighted on the Collections tab (the address carries `?tab=collections`).
- **Grid / list toggle:** one shared look on the Channel tab, the Collections tab and the channel overview's Contents tab: grey track, the active button filled, same icons, same hover. Dark mode uses the theme toggle colours.
- **Reorder:** every Reorder button is the grey outlined button with a grip icon, and every save button reads "Save Order" (hero, collections, collection channels, channel contents).
- **Channel list:** names, genres and uploader names keep their own capitals. The Collections list column reads "Collection Name" instead of "File Name".
- **Create Collection:** hides the breadcrumb bar and uses the same page width and padding as Create Channel, and its stepper sits in a bordered card. Its channel grid fills the width without cutting the last column and hides the duration. Create Channel keeps its own header, title ("Channel Information") and page width. Borders, padding, title and label sizes, input borders the greyed Next button, 6px thumbnail corners, card headers (4px title-to-subtitle gap, primary-600 subtitle), 12px tile gaps, the gallery scroll bar and the last button style (label only, no arrow) match Create Channel. Tiles do not zoom on hover. Create Channel now also shows a counter under Channel Name (N/80), and its Genre label uses the same bold style as the other field labels. The page layout itself follows the Figma frames; see the next section.
- **Channel Details modal:** genre tags use each genre's own colour, as in the Create Channel step.
- **Drag placeholder:** dragging a card leaves a dashed accent outline the size of the card in every reorderable grid.

## Create Collection (Figma "Channel Page V2", Create Collection frames)

Address `/channels/create-collection`. Two steps: **Select Channels** and **Review & Submit**. Subtitle: "Simply enter the collection details to get started" (same wording as Create Channel).

**Calls (all Existing, unchanged):** the name check is `GET /api/collections/channels` with `filters.collectionName._eq` and `limit: 1` (free when no row comes back); the position is reserved with `GET /api/collections/channels` sorted by `position` descending; the create is `POST /api/collections` with the name, the position and the channel ids in order.

### Step 1: Select Channels

- **Layout:** the Channels card (title, subtitle, a 300px "Search Channel" box, the channel grid) on the left, and a **Collection Details** card on the right.
- **Collection Details:** "Collection Name*" (required, up to 80 characters, with a counter), then "Selected Channel (N)".
- **Name check:** moved here from step 2, with the same rules. After a short pause in typing, the field shows "Checking if the name is available...", then "Name is available" or "Collection name already exists" under it.
- **Selected Channel list:** one row per picked channel, in the order picked: thumbnail, name, running time and content count, and an x that takes it out of the selection (the grid tile unticks too). With none picked, a dashed box reads "No channels selected yet. Click a channel card to add it."
- **Next:** greyed out until at least one channel is picked and a name is typed, as on Create Channel; once enabled, it also waits for the name to come back free. Next shows a spinner while the name check finishes. A missing, too long or taken name is shown beside the field label, not in a toast.

### Step 2: Review & Submit

- **Header:** the collection name (18px bold), a pencil icon that goes back to step 1 with the name field focused, and "N channels selected". Subtitle unchanged. The Reorder button reads "Reorder Channels" (as Create Channel uses "Reorder Contents"); Cancel and Save Order are unchanged.
- **Side panel:** the selected channel's picture (280px tall, cropped to fill), then the details card (name, link, genres, description, Created by, Date created, Channel Duration, Channel Size).
- **Removed:** the Collection Name field (now on step 1) and the Collection Position field. The position is still reserved automatically (the next free slot), just not shown.
- **Buttons:** Previous is grey with a back chevron; the last button reads **Create Collection** (no arrow, like **Create Channel**) and opens the "Create Collection?" confirmation. If the name was taken in the meantime, the page goes back to step 1 and shows the error under the field.

## Differences from the design

- **Minutes and card styling:** minutes show only when every channel of the collection is in the list reply (see Running time above). The card keeps the Channel tab's tile rather than the Figma card's custom styling, so both tabs share one component.

### Genre tags in dark mode

Every genre tag in the Channel module (list view, channel tiles and their "Tags (N)" pop-up, the channel card, Collections, Edit Hero, Channel Details and the Create steps) shows the genre colour as a see-through tint with brightened text, instead of a solid pastel fill. Channel tiles (Channel tab, and the Select Channels and Review & Submit steps of Create Collection) get their colours from a stylesheet each page builds from its loaded channels, because the shared dark-mode tile styles force tile tags to grey. The detail panels in Create Channel (Channel Information and Channel Preview) and in Create Collection (Review & Submit) pass each genre's colour to the tag directly for the same reason; before, those tags showed grey in dark mode. Light mode is unchanged.

### Typed text and titles in dark mode

- Text typed into the Channel Manager form fields is white in dark mode. Before, the field's own style made it take the light-mode navy or grey, so it could not be read. Fixed in Create Channel (Channel Name, Description), Edit Channel (Channel Name, Description), Edit Collection (Collection Name) and the content duration field on the channel page. Create Collection's Collection Name was already readable.
- The Edit Collection title is white in dark mode, like the Edit Channel title (it was orange). The close button still turns orange on hover.

### Selection checkboxes and thumbnail tags

- Every selectable thumbnail uses the same checkbox: a 20px white box with a grey outline in the top-left corner, filled with the accent colour and a white tick when selected, in light and dark mode. The tile's tags hide while the box shows. Create Collection step 1 was 14px; Edit Hero had a dark box in the top-right corner.
- Edit Hero's VIDEO / IMAGE tags match the shared thumbnail (same dark background, fully round, same red). Its genre tag sits on the photo, so in dark mode it has a solid dark base tinted with the genre colour instead of a see-through tint. Its tags still sit 4px higher than on the shared thumbnail, to line up with its checkbox.
- Dark mode: fixed two style rules that never applied: the selected-only colour on Edit Hero checkboxes and names (every checkbox showed orange), and the divider between stats in the Collections details panel (kept its light colour).

### Channel name in Create Channel preview

- Step 3 (Channel Preview) shows the channel name exactly as typed. Before, it lowercased everything after the first letter ("Sample Channel" showed as "Sample channel"), unlike every other place in the module.

## Dummy data only

- Channels made in the app (Create Channel) now keep a working thumbnail in the mock. The mock upload stores the file in the browser; the mock channel endpoints swap its made-up storage address for that in-browser copy. Before, a new channel showed an empty tile in Create Collection and a broken image on its own page. The new channel's creator also resolves to the signed-in Super Admin's seeded name (it showed "—"). Both are mock-only; the real backend returns a real file address and user. Mock data lives in memory, so channels made in the app disappear on page reload.
- Every mock channel and content record names the made-up creator "Alex Morgan".
- There are 14 made-up collections, so the Collections tab's "Show More..." appears after the first 10. Staff Picks, After Hours, Weekend Lineup and Road Trip Radio hold 11 to 14 channels, so their details panel also shows "Show More...".
- Playing Where: every channel except each third one plays for 3 to 6 made-up dealers (Stadium Sounds shows 4). Each dealer has one or two playlists, blocks and hosts, with two or three screens per host. The mock does not limit the tree to the signed-in dealer.
- The mocks served `/api/genres` twice with different ids; the duplicate in the people mock is removed, so channel genres and the Channel Details genre field now resolve.

## Consistency audit fixes (UXUI-69)

- **Durations:** every running time in the module uses the Channel Library tile format: "0:21 secs" under a minute, "1:30 min" for one minute, "7:11 mins" above it and "1:05:02 mins" past an hour. This covers the channel list, the channel page header and details, the Collections cards, list and details panel, Hero Contents, Edit Hero, the Channel and Collection previews and Create Collection. Empty values show "—". Not changed: the "03:32" label on content tiles inside a channel (it comes from the shared Channel Library gallery, which other pages also use) and the time codes drawn on media.
- **"Showing …" footers:** all read "Showing N of M <things>": channels on the Channel tab, contents on the channel page (grid and list) and in Edit Hero, collections on the Collections tab, channels in Create Collection. The channel page list view now has the same footer and Show More as the grid. The shared channel galleries gained an optional label for this; other pages keep "items".
- **Search boxes:** the Collections details panel and Create Collection step 1 read "Search Channels", like the Channel tab.
- **Create Collection:** the list heading reads "Selected Channels".
- **Button heights:** the Hero Contents buttons (Edit Hero, Reorder, Preview) are 40px like the page header buttons, up from 36px. On the channel page, Mark All is 42px like Filter by and Bulk Delete beside it (it was 40px because the filled button has no border).
- **Playing Where, dark mode:** only the picked row is orange. The other rows are grey, as in light mode.
- **Spec change:** two tests tagged NTV-549 E9 expected the old "01:05" style for collection durations. They now expect the shared format. If NTV-549 still requires that style, the durations decision above needs to be confirmed with its owner.

## Not built and not tested

- **Edit Channel tests:** 8 to 11 thumbnail upload tests in the Edit Channel modal spec fail, and the count changes between runs. They fail the same way without this branch's style change, so they were already failing; they need their own fix.
- **Dark-mode checks:** the genre tag colours, typed text and Edit Collection title were checked by eye and by reading the computed colours in the running app, not by unit tests.
- **Hero Contents:** removing a slide and the "Add slide" rows were not tried in the running app, because the mock hero is full. The slide change and reorder were checked by eye and the existing specs pass, but no spec covers the new markup.
- **Hero Contents:** Edit Hero has no Preview step like the prototype's; that modal is unchanged.
- **List views:** both list tables follow the shared table used by Hosts, Dealers, Playlists and the other modules. The Channel tab list is that shared table with column dividers on and the filter icon on Channel Name removed (the toolbar Filter by and Search stay). The Collections list keeps its own table, because the shared one cannot drag rows to reorder, but now uses the shared look: navy bold 12px headers, 14 x 15px cell padding, regular-weight names and the light grey row hover. Both keep the column header in view while the rows scroll; the Collections header also has a line under it so rows pass under it cleanly. The channel overview (clicking a channel in the details panel) keeps its old look.
- **Code clean-up not done:** some Channel Manager files still have Logger and console calls, comments in templates and styles, hard-coded colours and old JSDoc tags. Logger calls remain in the Collections tab, the channel overview and the shared channel gallery, even though this work touched them.
- No unit test covers the card template. The existing spec replaces the template with an empty one, and the cards need the full pantry component set. The change was checked by type-check, the existing specs and the running app only.

## Create Collection: differences from the design

- The grid keeps the shared channel tile: genre tags only show when the channel has a genre with colours, and the step 2 tiles keep their small duration label.
- The Selected Channel list (rows with an x) is not drawn in the frames; only its empty state is. The row layout was made up to match the collection details panel's channel rows.
- The design has no Reorder on step 2; it was kept.
- `getAllCollections` still returns an untyped reply (`Observable<unknown>`); this was not changed here.

## Still inconsistent (needs a design decision)

- Toolbars are laid out differently on the Channel tab, the Collections tab and the channel page (deferred).
- Page titles differ between the tabs and the channel page (deferred).
- The list table headers use different backgrounds (deferred).
- File-type tags on content are drawn three different ways (not done yet).
- Dates are written in more than one format (not done yet).
- The Channel tab is not wrapped in a titled card as the Collections tab is.
- The Channel tab search box is wider (about 500px) than the other searches (300px).
- Long collection names are cut short next to the channels tag on the cards (not done yet).
- The Hide confirmation button uses a different red from the other destructive buttons.
- The "Main slide" tag stays red in dark mode, where the accent is orange.
- **Reorder animation:** on Create Collection step 2, the other tiles slide into place while a tile is dragged. On Create Channel step 3 they jump. Create Channel uses the Channel Library gallery, which lacks the slide animation that the channel gallery has. Adding it would also change reordering on the Channel Library page. Not done yet.

## Needed in other modules (not changed here)

This branch only changes the Channel module. These were found while making it consistent and are left for their own tickets.

- **Media Library, All Folders pop-up:** its Sort by button shows the filter icon. Every other Sort by (Channel tab, Channel Library) shows the up/down arrows. Fix: use the up/down arrow icon on that button.
- **Channel Library gallery reorder animation:** see "Reorder animation" above. The fix belongs to the shared Channel Library gallery, so it also changes the Channel Library page.
- **Shared table header:** the Channel tab list follows the shared table used by Hosts, Dealers, Playlists and other modules. That header is 48px on pages whose headers carry icons and 44px on pages without them, and only some pages turn on column dividers. A single default would need a decision for all modules.

- **Removed channel placeholder (Playlists / blocks):** after a dealer removes a channel, each block that played it should show a placeholder in the channel's place ("Channel removed", greyed, with Replace and Remove actions) instead of dropping it silently. That keeps the block's order and timing readable and shows the dealer what to fix. This belongs to the block editor, so it is not built here; it depends on question 5.

## Questions for developers

1. Can the collection list return a total running time per collection, so the card can show minutes as the design does?
2. Can the channel list, channel detail and channel gallery replies carry `createdByName` (or a nested creator object)?
3. Does the backend support `DELETE /api/channels/:id/users/:userId` to take a channel off one dealer's Channel page without deleting it? The screens call it for Dealer and Dealer Admin, and the mock answers it. Should it also check that the channel belongs to that dealer?
4. For the Dealer role, does the Playing Where reply (`GET /api/channels/:id/playing-where`) already hold only that dealer's own branch? The screen hides the Dealers column for Dealer and shows the first dealer in the reply, so it relies on the backend to scope it. Dealer Admin is shown every dealer.
5. What happens to a block when a dealer removes a channel it plays? The Remove confirmation says the listed blocks "will be affected" but does not say how, because the screens do not know. Does the block keep the channel, drop it, or keep an empty slot? See "Removed channel placeholder" under Needed in other modules.
