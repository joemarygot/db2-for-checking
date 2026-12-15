# Licenses handoff

**Status:** Built with dummy data
**Design source:** Licenses and Single License pages in the UI design (Details, Content, Activity Logs, Settings and Installation tabs)

## Screens and files

| Screen                                 | Address                           | Component                                                                           |
| -------------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------- |
| Licenses list                          | `/licenses`                       | `src/app/features/licenses/licenses.component.*`                                    |
| Single License: Details                | `/licenses/:id`                   | `.../single-license/tabs/details-concept/`                                          |
| Single License: Content                | `/licenses/:id?tab=content`       | `.../single-license/tabs/content/`                                                  |
| Single License: Activity Logs          | `/licenses/:id?tab=activity-logs` | `.../single-license/tabs/terminal/`                                                 |
| Single License: Settings               | `/licenses/:id?tab=settings`      | `.../single-license/tabs/settings/`                                                 |
| Single License: Installation           | `/licenses/:id?tab=installation`  | `.../single-license/tabs/installation/`                                             |
| Insert from template, Manage templates | modals on the Installation tab    | `.../installation/components/insert-template-modal/`, `.../manage-templates-modal/` |

## Who can open it

| Role         | Access                                                                                                                             |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Super Admin  | Everything, including the Filter by User button and the Dealer column                                                              |
| Admin        | Same as Super Admin                                                                                                                |
| Dealer Admin | Licenses list without the Dealer column and without Filter by User; Single License without the Activity Logs and Installation tabs |
| Dealer       | Same as Dealer Admin                                                                                                               |

The routes in `app.routes.ts` have no role guard. The hiding is done in the components with `AuthService.isDealerScoped()` (single license tabs) and the page's own `isDealer()` (list). While the role is not known yet, the app treats the user as a dealer, so the hidden items never flash.

## Calls

| State    | Method and address                                                                 | Request type                                     | Reply type                      | Used for                                                                                                       |
| -------- | ---------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Existing | `GET /api/licenses`                                                                | `LicenseQueryParams`                             | `ApiGetAllResponse<ApiLicense>` | Licenses list. New filters sent: `ownerId`, `hostLocationId`                                                   |
| Existing | `PATCH /api/licenses/:id`                                                          | `UpdateLicenseDto` (`installDate`, `YYYY-MM-DD`) | `ApiLicense`                    | Edit the installation date from the list and the Installation tab                                              |
| Existing | `GET /api/licenses/:id/screens`                                                    | —                                                | `ApiScreenInfo`                 | Content tab: template name and the playlist of each zone                                                       |
| Existing | `GET /api/checklists`, `POST`, `PATCH`, `DELETE /api/checklists/:id`               | `CreateChecklistDto`                             | `ApiChecklists`                 | Installation sections (unchanged)                                                                              |
| Existing | `GET /api/entity-checklists`, `POST`, `PATCH`, `DELETE /api/entity-checklists/:id` | `CreateEntityChecklistDto`                       | `ApiEntityChecklist`            | Installation tasks per license (unchanged)                                                                     |
| Existing | `POST /api/licenses/:id/link`                                                      | `LinkLicenseDeviceDto`                           | `LinkLicenseDeviceAck`          | Link Device. **Proposed addition:** the reply also carries `deviceName`, shown as "Linked with TV Display 301" |
| Existing | `GET /api/licenses/:id/device-info`                                                | —                                                | `DeviceInfo`                    | Polled until the device's `serialKey` appears                                                                  |
| Proposed | `GET /api/demo-screens`                                                            | —                                                | `ApiDemoScreen[]`               | Demo Screen Setup list and preview                                                                             |
| Proposed | `POST /api/licenses/:id/demo-screen`                                               | `AssignDemoScreenDto`                            | `ApiScreenInfo`                 | Give the license a demo screen. `ApiScreenInfo` gains `isDemoScreen` and `demoScreenId`                        |
| Proposed | `GET /api/checklist-templates`                                                     | —                                                | `ApiChecklistTemplate[]`        | Insert and Manage template lists                                                                               |
| Proposed | `POST /api/checklist-templates`                                                    | `CreateChecklistTemplateDto`                     | `ApiChecklistTemplate`          | Save As New                                                                                                    |
| Proposed | `PATCH /api/checklist-templates/:id`                                               | `UpdateChecklistTemplateDto`                     | `ApiChecklistTemplate`          | Rename, make default, mark as used                                                                             |
| Proposed | `DELETE /api/checklist-templates/:id`                                              | —                                                | none                            | Delete one template                                                                                            |
| Proposed | `POST /api/checklist-templates/bulk-delete`                                        | `BulkDeleteChecklistTemplatesDto`                | none                            | Delete several templates                                                                                       |

Interfaces: `src/app/core/services/demo-screens/demo-screens.interfaces.ts`, `src/app/core/services/checklist-templates/checklist-templates.interfaces.ts` and `src/app/core/services/licenses/licenses.interfaces.ts`.
Service: `src/app/core/services/checklist-templates/checklist-templates.service.ts`.

The Filter by User modal reuses the Media Library dealer picker, so it also uses the dealer and host calls documented in [media-library.md](./media-library.md) and [dealers.md](./dealers.md).

### Examples

Save As New:

```json
{
    "name": "Installation template 7",
    "sections": [
        { "title": "Pre-Install TV", "tasks": ["TV brand recorded and tagged", "HDMI-CEC set up"] }
    ]
}
```

Reply:

```json
{
    "templateId": "tpl-example",
    "name": "Installation template 7",
    "access": "Only you",
    "isDefault": false,
    "createdByName": "Example User",
    "createdByMe": true,
    "sections": [
        { "title": "Pre-Install TV", "tasks": ["TV brand recorded and tagged", "HDMI-CEC set up"] }
    ],
    "usedOnCount": 0,
    "lastUsedAt": null,
    "createdAt": "2026-01-15T09:00:00.000Z"
}
```

Mark a template as used, after Insert: `PATCH /api/checklist-templates/tpl-example` with `{ "markUsed": true }`.

## Field rules

| Field                  | Required | Limit    | Unique | Notes                                                       |
| ---------------------- | -------- | -------- | ------ | ----------------------------------------------------------- |
| Template name (rename) | Yes      | none set | No     | A blank name or an unchanged name is ignored                |
| Reboot times           | No       | 6 rows   | —      | Six rows, each with a time and a reset button               |
| Player Boot Delay      | No       | none set | —      | Free-text box with placeholder text; not saved anywhere yet |

## Behaviour

**Licenses list**

- Toolbar uses the shared outlined style. Filter by and Filter by User are 40px tall.
- Filter by User opens a modal with Dealer (and Host after a dealer with hosts is picked). Proceed filters the list by that dealer's id and the host's id. The button shows a clear (x) while a filter is on.
- The table title carries a legend and each row a colour bar and a dot beside the license key. There are six statuses. The mapper writes `licenseKeyStatus` with these values:

| Legend label      | `licenseKeyStatus` | Colour (semantic token) | When                                                      |
| ----------------- | ------------------ | ----------------------- | --------------------------------------------------------- |
| Online            | `Active`           | Green (success)         | Host assigned and both the Pi and the player are on       |
| Offline           | `Inactive`         | Red (danger)            | Host assigned, device paired, but the Pi or player is off |
| Unassigned        | `Unassigned`       | Grey (slate 400)        | No host, or status 3                                      |
| Ready for Pairing | `Pending`          | Orange (warning)        | Host assigned, installed, no device paired yet            |
| Pending Install   | `Pending Install`  | Blue (information)      | Host assigned, status 4, installation still to be done    |
| Disabled          | `Disabled`         | Dark grey (slate 600)   | Status 5; wins over every other status                    |

Order of checks: Disabled, Unassigned, Pending Install, Ready for Pairing, then Online or Offline. The hex values are in `LICENSE_STATUS_META` in `licenses-table.constants.ts`.

- Default order is newest first (`createdAt` descending), so a license made with Generate License shows at the top with the Unassigned status (no host yet).
- Filter by > License Status lists Unassigned, Ready for Pairing, Pending Install, Disabled, Inactive and Recent Installs. The old "Pending" option was replaced. `ready_for_pairing`, `pending_install` and `disabled` are **Proposed** `licenseStatus` values. In the sample data Online and Offline no longer include licenses that are disabled, ready for pairing or pending install.
- Column widths: License Key 200px, others share the freed space. The Dealer column is removed for dealers.
- Installation Date has a pencil that opens the shared Edit Installation Date modal (the one on the single dealer page). The date may not be earlier than the Installation Request Date; Save sends `PATCH /api/licenses/:id` with `installDate`, updates the row and shows "Installation Date Updated".
- New **Installation Request Date** column after Installation Date, read-only and sortable (`sortBy=installRequestDate`). It reads `installRequestDate`, which `ApiLicense` already carries.

**Single License**

- A license with no linked device keeps all its tabs, but every tab except Details is disabled. Details shows "No Device Linked Yet" with a Link Device button inside a bordered card.
- Link Device modal: the link "View Tutorial on How to Connect Using Mobile App" opens a tutorial modal with a five-step stepper (Open AirWave App, Setup, Connect Device, Add Wi-Fi, Select License), the walkthrough video, Close Tutorial, Previous and Next. The stepper follows the video, and Previous and Next jump to the start of a step. The video is `public/assets/tutorials/link-device-airwave.mp4`, a 720p copy of the supplied file.
- Link Device flow (admin and dealer): the user enters the six-character code. The Linking Device screen reads "Please wait. This might take a few seconds." A rejected code shows "Code Not Found. Please Try Again" with a note that links the Mobile App tutorial, and Cancel and Try Again buttons. A good code shows "Linked with TV Display 301" and an Ok button. After Ok the page fills with the device's player data and the Demo Screen Setup opens.
- Demo Screen Setup: two steps. Step 1 lists demo screens as picture tiles (the category ribbons from the design were left out). Step 2 previews the chosen screen: clickable zones, as on the screens pages, and a Content Preview strip that shows "All Contents" or the clicked zone's sample content. Proceed gives the license the demo screen. Back returns to the list.
- Content tab on a demo screen: the playlist content is dimmed, with a "Switch Demo Screen" button and the text "This player is currently using a Demo Screen. Assign a Screen to this License to showcase real content." The button reopens the Demo Screen Setup.
- Success pop-ups on the Licenses list (alias updated, license deleted, bulk delete) use the label "OK" on the gradient button.
- Breadcrumb in the sub-navbar shows the license alias, falling back to the id.
- Details: the camera icon opens a capture modal for about 1.2 seconds, then a confirm modal. Thumbnails keep the latest screenshots; each has a remove button and the delete icon removes the oldest. Screenshots are kept on screen only.
- Content: zone map with a Background button that selects the background zone. Selecting a zone shows a link to that zone's playlist (`/playlists/:id`). Empty state when the license has no content.
- Activity Logs: table only, no terminal and no column-visibility icon.
- Settings: Additional Settings card with the boot delay field, six reboot times and a Save button with an icon.
- Installation: the Installation Checklist header shows "Requested" (read-only, `—` when empty) and "Installation date" with the date picker ("Set installation date" when empty, so new licenses show it too). Picking a date saves it straight away with `PATCH /api/licenses/:id` and shows a toast. A date before the request date is refused with an error toast, and a failed save puts the old date back.
- Installation, empty state: a license with no checklist shows a small list icon (32 px), "No Installation Checklist Yet" in a compact 14 px bold title, and a 12 px description, "Build this license's checklist from scratch, or start from one of your saved templates.", with two buttons. Sizes and spacing were set by eye and not yet compared against Figma. **Use a Template** opens the Insert from template picker; **Add a Section** scrolls to the Add section box at the bottom and puts the cursor in it. The sidebar Insert button and the Add section box keep working as before. Sample licenses without a checklist exist for testing (seven unpaired ones with an installation date).
- Installation: Insert opens the template picker (search, preview, "Replace the current checklist", Undo toast). Manage opens the template table (search, All, Shared, Created by you and Never used chips, tick boxes, star, rename, delete, Delete selected). Save As New saves at once with the name "Installation template N".

## Differences from the design

- Save As New has no naming step because the design did not show one.
- The "Manage" link in the sidebar footer and the Insert modal's "Manage templates" open the same modal; Back returns to Insert.
- Padding inside the two template modals and the status colours were matched by eye.

## Dummy data only

- The 49 sample licenses (mix of online, offline, standby, ready for pairing, pending install, disabled and unassigned) and their owners, hosts and content plans in `src/app/core/mocks/devices.mock.ts` and `playlists.mock.ts`. Their installation dates are spread around today (unpaired licenses from 45 days ago to 24 days ahead), and every license with a host has the four installation checklist sections. The Installations page reads these same licenses.
- Six sample templates and the template calls in `src/app/core/mocks/checklist-templates.mock.ts`.
- Owners and the first 12 hosts use the same ids as the dealers and hosts of the Media Library picker so the filter returns rows. This is a mock arrangement only.
- The first code entered for each license in a browser session is always rejected, and the next one is accepted, so the whole flow can be shown. Codes are not checked. The linked device is always "TV Display 301" with made-up player data.
- Eight demo screens are built from the sample templates and playlists. Their tile pictures and sample content use placeholder photos from picsum.photos.
- Screenshots on the Details tab, Player Boot Delay and the reboot times are not stored or sent anywhere.

## Not built and not tested

- Demo screens only: choosing a demo screen is not saved anywhere after a page reload. The category ribbons, the Select Background tag in the preview, and real photos in the zone preview were not built.
- The Demo Screen Setup has no unit tests yet.

- The tutorial video has no sound and no captions. The step start times (0s, 10s, 23s, 41s, 48s) were read off the video by eye.

- Save on Additional Settings does nothing yet.
- Sharing rules for templates (who may delete a shared template) are shown in text but not enforced.
- Undo after Insert deletes the added sections and re-creates replaced ones; ids of replaced sections change.
- Unit tests were not run for these changes. The app builds, but the screens were not checked in a browser.
- Installation date editing (list and Installation tab) has no unit tests and was not checked in a browser. The pantry date picker has no minimum-date setting, so the request-date rule is checked after a date is picked.
- The mock stores a saved `YYYY-MM-DD` date as local noon so it reads back on the same day. If the real API stores date-only values, the license mapper will read them as midnight UTC and show the day before in US time zones; developers should confirm the stored format.
- No error states for failed template calls; a failure shows nothing.

## Questions for developers

- Is a demo screen a real record the backend stores per license, and how is it told apart from a real screen (`isDemoScreen`)?
- Does the link call return the device name?

- Do checklist templates exist in the backend? What are the names and shapes of the calls?
- Does `GET /api/licenses` filter on `ownerId` and `hostLocationId`?
- How should the API report the six statuses? The mock uses `statusId` 2 (Ready for Pairing), 3 (Unassigned), 4 (Pending Install) and 5 (Disabled); please confirm or give the real values.
- Does `licenseStatus` accept `ready_for_pairing`, `pending_install` and `disabled`?
- Where are the six reboot times and the Player Boot Delay stored?
