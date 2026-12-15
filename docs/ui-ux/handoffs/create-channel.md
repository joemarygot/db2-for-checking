# Channel Manager: Create Channel preview handoff

**Status:** Built with dummy data (UXUI-69). One proposed field on the content list.
**Design source:** Figma "Channel Page V2", Content Overview container.

This handoff covers step 3 of the Create Channel wizard, **Channel Preview**: the content grid on the left and the Content Overview panel on the right.

## Screens and files

| Screen                          | Address                    | Component                                                                    |
| ------------------------------- | -------------------------- | ---------------------------------------------------------------------------- |
| Create Channel, Channel Preview | `/channels/create-channel` | `src/app/features/channels/components/create-channel/steps/channel-preview/` |
| Create Channel, Select Content  | `/channels/create-channel` | `src/app/features/channels/components/create-channel/steps/select-content/`  |

## Who can open it

Same as the rest of the Create Channel wizard: the route carries `dealerRestrictionGuard` in `app.routes.ts`. Nothing changed here.

## Calls

| State    | Method and address         | Request type | Reply type                             | Used for                                     |
| -------- | -------------------------- | ------------ | -------------------------------------- | -------------------------------------------- |
| Existing | `GET /api/channel-library` | query params | `ApiGetAllResponse<ChannelApiContent>` | Content list in Select Content               |
| Proposed | same call, new field       | —            | `ChannelApiContent.createdByName`      | Uploader name under the title in the preview |

Interfaces: `src/app/core/services/channels/channel-library.interfaces.ts`

`createdByName` is optional. The record already has `createdBy` (a user id) and `createdAt`; the screen needs the display name too, so it does not have to look the user up.

### Examples

One content record with the proposed field, made-up data:

```json
{
    "contentId": "00000002-0000-4000-8000-000000000001",
    "title": "Courtside Highlights",
    "fileType": "video/mp4",
    "fileSize": 8388608,
    "duration": 94,
    "createdBy": "00000009-0000-4000-8000-000000000001",
    "createdByName": "Alex Morgan",
    "createdAt": "2026-12-10T08:00:00.000Z"
}
```

## Behaviour

- **Content Overview layout (Figma):** media 250px tall with rounded corners, then 20px to the content. The title row has the file name with "uploader · date" under it on the left, and the open button with the file size under it on the right.
- **Uploader line:** shows `createdByName` and the upload date as "Dec 10, 2026". Files uploaded inside the wizard show the signed-in user and the upload time. If neither name nor date is known the line is hidden; if only one is known the dot is dropped.
- **Channel card:** 16px padding (adjusted from the design's 20px on request), 10px between rows, channel name beside the globe icon with the genre tags on the right, then the description and the Channel Duration / Channel Size box.
- **Duration field:** label "Duration, default is 20. (Applies to non video assets)" and a large input with a light grey border.
- **Reorder:** Reorder Contents swaps to Cancel and Save Order; Save Order stays disabled until the order changes. While dragging, the drop spot shows a dashed accent outline with a light tint, the size of a card.
- **Dark mode:** hover on a content name turns orange, uploaded files use the accent colour instead of green, and the drop outline is orange. Genre tags on step 1 and on the step 3 channel card show each genre's colour as a see-through tint (they were grey), and text typed into Channel Name and Description is white (it was navy).
- **Channel name on the channel card:** shown exactly as typed. It used to lowercase everything after the first letter.

## Differences from the design

- The panel keeps the app's current width (narrower than the 550px frame), so long titles and uploader names are cut with an ellipsis.

## Dummy data only

- Every mock content record uses the made-up uploader "Alex Morgan".

## Not built and not tested

- The other screens that show the same Content Overview (single channel Contents tab, Create Collection preview) were not changed to the new layout.
- No spec covers the uploader line; existing specs pass.

## Questions for developers

- Can `GET /api/channel-library` return `createdByName` (or a nested creator object) with each record?
