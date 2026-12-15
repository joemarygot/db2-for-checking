# Media Library (dealer upload) handoff

**Status:** The Media Library page is back to the original (Dealer view keeps its folders). Its
"Upload Content" pop-up now has the **Assign To** chips and the **AI Content Scan** (built with dummy
data). The older upload pop-up opens only from the Advertiser profile. Ownership, ad reading and the
scan are **Proposed**
**Design source:** Shared design repo, changed Media Library flow; Dashboard v2 mockup, Media
Library › Upload Media ("AI scan" and "Advertiser profile from media library" changes)

The Media Library page itself no longer has the upload-design switch, the owner chips, the
"unassigned items" banner, the owner line on tiles or the host and advertiser fields in Rename. They
were removed on request. Only the upload pop-up and its shared state remain, used from the
Advertiser profile (Upload Content).

## Screens and files

| Part                      | Component                         |
| ------------------------- | --------------------------------- |
| Upload pop-ups and review | `components/dealer-media-upload/` |
| Shared state              | `services/dealer-media.store.ts`  |
| Assign To chips           | `ui/dealer-selection-base/`       |
| AI Content Scan pop-up    | `components/content-scan-modal/`  |

All under `src/app/features/media-library/`, address `/media-library`.

## Who can open it

| Role         | Access                       |
| ------------ | ---------------------------- |
| Super Admin  | Unchanged upload and library |
| Dealer Admin | Original library             |
| Dealer       | Original library, folders    |

The Media Library page uses its original uploader for every role. The new upload pop-up opens only
from the Advertiser profile.

## Calls

| State    | Method and address                            | Request type                           | Reply type              | Used for                           |
| -------- | --------------------------------------------- | -------------------------------------- | ----------------------- | ---------------------------------- |
| Existing | `POST /api/media-library`                     | `MediaLibraryUploadDto`                | `ApiContent`            | Save each file                     |
| Proposed | `GET /api/content-ownership?contentIds`       | —                                      | `ApiContentOwnership[]` | Owner lines                        |
| Proposed | `PUT /api/content-ownership/:contentId`       | `UpdateContentOwnershipDto`            | `ApiContentOwnership`   | Set owner, playlists               |
| Proposed | `POST /api/content-ownership/read`            | `ReadAdsDto`                           | `ApiAdReading[]`        | Read ads                           |
| Proposed | `POST /api/content-ownership/scrape`          | `ScrapeAdvertiserDto`                  | `ApiAdvertiserScrape`   | Scrape advertiser details          |
| Proposed | `POST /api/content-ownership/scan`            | `ScanContentDto`                       | `ApiContentScan`        | AI Content Scan, one file per call |
| Proposed | `POST /api/advertisers` (`brandColors` added) | `CreateAdvertiserDto`                  | `ApiAdvertiser`         | Create a scanned business          |
| Proposed | `POST` / `PATCH` / `DELETE /api/advertisers`  | See [advertisers.md](./advertisers.md) | `ApiAdvertiser`         | Create from ad, update phone, undo |

It also uses the advertisers, hosts and playlists lists.
Interfaces: `src/app/core/services/media-ownership/media-ownership.interfaces.ts`.

### Examples

```json
{
    "advertiserId": "a1",
    "advertiserName": "Sample Fitness",
    "hostLocationId": null,
    "hostName": null,
    "playlistIds": ["p1"]
}
```

```json
{ "fileNames": ["Spring_Promo.jpg"] }
```

`ApiAdReading` can return proposed confidence values for business name, phone, email, website,
address, location and social links. `ApiAdReadingProfile` mirrors those profile fields. The mock
reader merges only non-empty detected values, so a missing value in one ad does not erase an
existing advertiser detail. It does not attempt to detect Google Business Profile.

## Upload Content: Assign To and AI Content Scan

Opened by **Upload Media** and a folder's **Add content**, for Super Admin, Dealer Admin and Dealer.

1. Super Admin picks the **Dealer Business Name** first; dealers skip it (they are the dealer).
2. **Assign To** chips appear: **Host**, **Advertiser**, **Others**. None is picked at first.
    - Host shows the Host field with the dealer's hosts.
    - Advertiser shows the Advertiser field with the dealer's advertisers. The advertiser details
      scrape below still runs for this choice.
    - Others shows nothing more.
    - Changing the dealer or the chip clears the earlier picks.
3. There is no **Skip**. **Done** stays disabled until the dealer, a chip and (for Host or
   Advertiser) its pick are set.
4. The uploader opens. Files transfer as before.
5. **Others only:** each file's record is held after its transfer. When the whole batch has
   transferred (failed files are left out), the **AI Content Scan** pop-up opens over the uploader:
    - Files are scanned one at a time with `POST /api/content-ownership/scan`, so the bar and
      "Analyzing 2 of 5…" are real progress.
    - The server reads the file name first. Code `<prefix>_<number><A|H><BusinessName>`, for
      example `6NTV-BED_10AHinesInsuranceGroupLLC_FS_1`: `A` is an advertiser, `H` host content.
      Files without the code are read from their content.
    - Each finished file shows one of: a new business ("Create as advertiser", unticked); an
      existing advertiser or host ("Assign to this advertiser/host", ticked); host content with no
      matching host; or no business found. The last two are uploaded as Others.
    - A new business shows business name, phone, location, website, logo and primary and
      secondary colours. Ticking one file ticks every file of the same business.
    - One file: a detailed row. Two or more: a grid of cards, 12 per page, with **Create all as
      advertisers (N)**.
    - **Upload** (disabled while analysing) creates each ticked business once with
      `POST /api/advertisers`, then saves every record with its advertiser or host.
    - **X** (disabled while analysing) saves the records without creating advertisers; ticked
      existing matches are still assigned.
    - If the scan finds no new business, the pop-up closes by itself and the records are saved.
6. The success message names what was created, for example "Your 3 contents have been uploaded and
   Lakeside Yoga Studio was created as an advertiser."

If an advertiser cannot be created, an error toast says so and its files are saved as Others.

### Scan examples

`POST /api/content-ownership/scan`

```json
{
    "dealerId": "dealer-1",
    "fileName": "6NTV-BED_10AHinesInsuranceGroupLLC_FS_1.jpg",
    "url": "https://cdn.example.com/uploads/abc123.jpg"
}
```

Reply:

```json
{
    "fileName": "6NTV-BED_10AHinesInsuranceGroupLLC_FS_1.jpg",
    "source": "fileName",
    "kind": "advertiser",
    "businessName": "Hines Insurance Group LLC",
    "category": "",
    "phone": "(555) 010-1234",
    "location": "Springfield, TX",
    "website": "hinesinsurancegroupllc.example.com",
    "logoUrl": "https://cdn.example.com/logos/hines.png",
    "primaryColor": "#0B5394",
    "secondaryColor": "#F1C232",
    "matchedAdvertiserId": null,
    "matchedAdvertiserName": null,
    "matchedHostLocationId": null,
    "matchedHostName": null
}
```

`POST /api/advertisers` for a ticked business sends `ownerId`, `businessName`, `category`,
`address` (the location read), `phone`, `website`, `logoUrl` and the proposed
`brandColors: ["#0B5394", "#F1C232"]`.

Each saved record then sends `contentAssignments` with `dealerId` and either `advertiserId` or
`hostLocationId` (both empty for Others), through the existing `POST /api/media-library`.

## Behaviour

- Delete confirmation (single and bulk, every role): the red warning now leads with the playlists the
  content sits in, for example "These files are in 3 playlists (A, B, C +2 more). Deleting them will
  remove them from all of them.", with the same hover list for the rest. The folder warning shows
  only when the content sits in no playlist. Uses the existing
  `GET /api/media-library/:contentId/playlists` (one call per selected content, up to 100 playlists
  each); the mock returns the same three playlists for every content. Not checked in the browser.
- Media Library upload, Dealer and Dealer Admin: "Upload Media" and a folder's "Add content" first
  open the same "Upload Content" assign pop-up as the Admin roles, with the Dealer field left out
  because the signed-in dealer is the dealer. It offers Host and Advertiser (each appears only when
  the dealer has some), with Done and Skip (unassigned). The choice goes to the uploader as the
  `contentAssignments` host and advertiser with the dealer's own id. Reuses the existing
  `GET /api/hosts?dealerId=` and `GET /api/advertisers?dealerId=` lookups; no new endpoint. Not
  checked: a real upload after assigning, and the Dealer Admin role.

- The upload pop-up keeps the step-by-step design as its default. The background design is still in
  the code but has no switch. **Pick one before release.**
    - Step by step: add files (each is read), choose who each is for (Advertiser, Host, Both,
      Unassigned, "use for all"), then optional playlists. Detected details merge into a matched
      advertiser.
- Not checked after the removal: opening the pop-up from the Advertiser profile end to end.

## Advertiser details scrape (Dealer and Dealer Admin)

When an Advertiser is picked in the assign pop-up, each uploaded file starts a scrape of that
advertiser's details as soon as its record is saved. The scrape is **simulated**: the mock waits
about 3.5 seconds and answers from the advertiser's saved record. Every advertiser gets changes (phone and website) except Longhorn Fitness Club, which gets none, so
both outcomes can be tried.
Interfaces: `src/app/core/services/advertiser-scrape/advertiser-scrape.interfaces.ts`.

- In the uploader footer, bottom left: "Advertiser details for X will be read from these ads" once an
  advertiser is picked, then a spinner with "Scraping advertiser details for X…" while it runs.
  The uploader closes itself when the upload settles, so the spinner is mostly seen during upload.
- Each file being scraped has a circling outline in the library grid (and the folder preview), and a
  "Scraping advertiser details…" toast with a spinner stays until all are done. This keeps
  going if the user leaves the page; it lives in a root service, not the page.
- No changes: an info toast, "No changes detected for X".
- Changes: a toast "Changes detected for X" with a "View changes" link. It opens a pop-up listing
  each detail as saved value → scraped value, with **Apply now** (saves them through
  `PATCH /api/advertisers/:id`) and **Not now** (leaves the advertiser as it is). All or nothing;
  no per-field choice and no undo after Apply.
- A failed scrape shows an error toast.
- Not built: the real reading of ads, per-field apply, undo after Apply, and a remembered result
  after a page reload (a closed or unread "View changes" toast is lost).
- The toast got a spinner variant and the light toast's action link got a darker colour so it is
  readable in dark mode.

## Archive

**Status:** Built with dummy data for every role: Super Admin, Admin, Dealer and Dealer Admin. The
Dealer view was checked in the browser (archive, Archives view, restore) with the same results as the
Admin view.

1. **Archive Content** is a row in a content thumbnail's three-dot menu, above Delete.
2. It opens a confirmation, "Archive Content?", that says the content moves to Archives and leaves
   the Media Library, and that it can be restored from Filter by > View > Archives. **Archive**
   confirms, **Cancel** keeps it. After it succeeds a "Content archived" toast shows and the tile
   leaves the list.
3. **Filter by** has a new **View** group below **Media Type**, with two radio rows: **Media
   Library** (the default) and **Archives**. Picking Archives lists only archived content, counts
   as one active filter and adds a "View: Archives" chip. Picking Media Library, removing the chip
   or **Clear All** returns to the library. It combines with the Media Type rows and with search.
4. In the archived list the three-dot menu holds only **Restore** and **Permanently Delete**.
    - **Restore**: the tile dims with a circling outline and a "Restoring..." toast with a spinner
      shows while the request runs, then a "Content restored" success toast, and the tile leaves
      the archived list.
    - **Permanently Delete** reuses the existing delete confirmation, titled "Permanently Delete
      Media?", with the existing "cannot be undone" warning.
5. **Bulk Restore** (Archives only, every role): a button between the search bar and Bulk Delete,
   disabled and grey until **two or more** tiles are selected, then the same gradient as Upload
   Media, with a restore arrow icon (`restore` in the sprite). Clicking it opens a "Restore Selected
   Media?" confirmation ("Are you sure you want to restore the selected N media contents?", with an
   amber note "They will be moved back to your Media Library." and a gradient Restore button, laid
   out from the Figma frame); **Cancel** restores nothing. **Restore** then
   restores every selected item at once: the selected tiles show the circling outline and one
   "Restoring N contents..." toast shows, then one "Content restored" toast counts them (a second
   error toast counts any that failed). The single Restore in the tile menu has no confirmation. It
   uses the same restore call, one request per selected item; a bulk restore endpoint is **not**
   proposed yet.
6. **Archive instead** (bulk delete only, library view, every role): the "Delete Selected Media"
   confirmation has a line under the red warning, "Want to keep them? Archive instead". Clicking it
   closes the modal and archives every selected item (one archive call each, with the same
   processing tiles and loading, success and error toasts as Bulk Restore) instead of deleting
   them. It is not shown on a single delete or inside Archives. The shared confirmation modal gained
   optional `alternativeLabel` and `alternativePrompt` inputs and an `alternative` output for it.
7. **Bulk rules, every role:** Bulk Add, Bulk Restore and Bulk Delete are disabled until **two or
   more** contents are selected (Bulk Delete also arms for two or more focused folders). After a
   bulk action's confirmation modal the result is a **toast**, never a second success modal: "N
   media contents were deleted" for Bulk Delete, "N contents are back in your library" for Bulk
   Restore, "N contents were moved to Archives" for Archive instead. A single content delete
   ("<name> was deleted") and a single Archive Content ("<name> was moved to Archives") are toasts
   too, so the content delete success modal is gone; a folder delete keeps its own. Delete and
   archive toasts are **red** with the success check icon (the toast got an optional `tone`
   colour override and a `destructive` shortcut); restore toasts stay green, and a failure is a red
   toast with the exclamation icon.
8. Archived content is left out of the library list, the library stats and the folder panel.

| State    | Method and address                                | Request type | Reply type                      | Used for                                   |
| -------- | ------------------------------------------------- | ------------ | ------------------------------- | ------------------------------------------ |
| Proposed | `POST /api/media-library/:contentId/archive`      | none         | `ApiSingleResponse<ApiContent>` | Move a content to Archives                 |
| Proposed | `POST /api/media-library/:contentId/restore`      | none         | `ApiSingleResponse<ApiContent>` | Bring a content back                       |
| Proposed | `GET /api/media-library` with `isArchived` filter | none         | `ApiGetAllResponse<ApiContent>` | List Archives; no filter means the library |
| Existing | `DELETE /api/media-library/:contentId`            | none         | none                            | Permanently Delete from Archives           |

The list filter is sent as `isArchived` with `_eq` `true`. `ApiContent` gains the proposed
`isArchived`, `archivedAt` and `archivedBy`. Code: `archiveContent` and `restoreContent` in
`core/services/media-library/media-library.service.ts`; handlers and four seeded archived items in
`core/mocks/media.mock.ts` (restore takes about 1.5 seconds so the processing state can be seen). A
new `archive` icon was added to the sprite; Restore uses the existing `undo`.

Differences and gaps:

- Dealer and Dealer Admin: the Archives view shows no Folders section, and an open folder panel
  closes when it is picked. Archived tiles cannot be dragged and Bulk Move is hidden there. Archive
  Content is also in the menu of a content opened inside a folder's panel.
- Not built: archiving several items at once and the list (table) view. The bulk Delete in the
  toolbar still deletes for good, including in Archives.
- Dummy data only: nothing is kept after a reload. What happens to playlists, schedules and folders
  that use archived content is not decided; the mock only hides it from the library.
- Not tested in the browser or with unit tests; only a build was run.

## Differences from the design

AI Content Scan:

| Design                                                 | Built                                                               |
| ------------------------------------------------------ | ------------------------------------------------------------------- |
| Scan opens straight after "Upload (N) Content"         | Files transfer first (with progress), then the scan opens over them |
| Only new businesses are listed                         | Every file is listed; matches start ticked and are assigned         |
| The window is skipped when there is nothing new        | It opens, then closes by itself once nothing new is found           |
| Matching is done in the browser                        | Matching is done by the scan call (dummy data here)                 |
| Primary and secondary colours stored on the advertiser | Sent as the proposed `brandColors`; not shown on the profile yet    |

Earlier upload pop-up:

| Design                                   | Built                                  |
| ---------------------------------------- | -------------------------------------- |
| New files listed first                   | The page's current sort order applies  |
| Host list narrows the advertiser list    | Both list everything                   |
| "Assign" selects the unassigned file     | "Show" switches to the Unassigned chip |
| Guided tours                             | Not brought over                       |
| "Panther Coffee already plays here" hint | Not shown                              |

## Dummy data only

Reading an ad is **simulated**: "Add sample files" gives set results, and any other file reads as
"No business found". The sample readings include varied email, address and social-media results.
Owners of existing files are made up.

The AI Content Scan is **simulated** (`src/app/core/mocks/content-scan.mock.ts`, about 1.2 seconds
per file). The file name code is read as described above. Other files get, in turn, three made-up
businesses (Maple Street Burgers, Lakeside Yoga Studio, Summit Roofing Co) and then "no business
found". Logos are generated initials; phones use 555 and websites use example.com.

## Not built and not tested

- AI Content Scan: not checked in the browser, no tests written. Leaving the page while the scan is
  open loses the held records (the files are transferred but never saved). The scan reads
  `category` but the dummy file-name results leave it empty.
- The "Filled in from the uploaded content" note and the phone and location fields of the
  advertiser profile form in the mockup were not built: the final mockup creates advertisers from
  ticks, not from that form.

- **Files are not transferred.** Only the record is saved, with a browser preview address. A real
  build must send each file through the existing Filestack upload (conversion, thumbnail, duration)
  first; every video is saved as 15 seconds.
- The duplicate-name check and "optimize video" option of the earlier uploader are not in the new
  flow.
- Playlist ticks are sent to the ownership call; no playlist is changed.
- Checked in the browser: V1 with sample files and the phone revert, V2 with sample files, review and
  undo, the Unassigned chip, rename with owner. Real files, folder upload and the other chips were
  not checked. Unit tests were not run (no test browser).
- Undo is offered only on the notice, which closes by itself.
- The "Media Contents" count stays the full total while a chip narrows the list.

## Questions for developers

- Should the scan read a whole batch in one call, and can it return results as each file finishes?
- Who matches a scanned business to an existing advertiser or host: the scan call or the browser?
- Is the file name code (`<prefix>_<number><A|H><BusinessName>`) the agreed format?
- Where are brand colours stored on the advertiser?

1. Can ownership be returned with each content record, and filtered on the server?
2. What reads the ads, how long does it take, and how are results delivered in the background?
3. Should detected profile changes other than phone have their own review and revert history?
4. Which upload design should stay?
