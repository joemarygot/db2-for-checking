# Tags handoff

**Status:** Built with dummy data
**Design source:** Shared design repo, Main version, Tags page

## Screens and files

| Screen             | Address | Component                       |
| ------------------ | ------- | ------------------------------- |
| Tags               | `/tags` | `src/app/features/tags/`        |
| Create or edit tag | pop-up  | `components/tag-form-modal/`    |
| Assign tags        | pop-up  | `components/assign-tags-modal/` |

- Interfaces: `src/app/core/services/tags/tags.interfaces.ts`
- Service: `src/app/core/services/tags/tags.service.ts`
- Dummy data: `src/app/core/mocks/tags.mock.ts`

## Who can open it

Every signed-in role. **The dummy data is not limited to a dealer's own records.** The server
must return only what the signed-in role may see and change.

## Calls

All **Proposed**.

| Method and address                        | Request type           | Reply type               | Used for                   |
| ----------------------------------------- | ---------------------- | ------------------------ | -------------------------- |
| `GET /api/tags`                           | —                      | `ApiTag[]`               | Tags Management table      |
| `GET /api/tags/assignments`               | —                      | `ApiTagAssignment[]`     | Tags Data table            |
| `GET /api/tags/stats`                     | —                      | `ApiTagStat[]`           | Four summary cards         |
| `POST /api/tags`                          | `SaveTagDto`           | `ApiTag`                 | Create Tag                 |
| `PUT /api/tags/:tagId`                    | `SaveTagDto`           | `ApiTag`                 | Edit tag                   |
| `DELETE /api/tags/:tagId`                 | —                      | `DeleteTagResult`        | Delete tag                 |
| `PUT /api/tags/assignments/:assignmentId` | `SetAssignmentTagsDto` | `ApiTagAssignment`       | Assign tags, or remove one |
| `POST /api/tags/assignments/clear`        | `ClearAssignmentsDto`  | `ClearAssignmentsResult` | Remove all, one or many    |

### Examples

`POST /api/tags`

```json
{ "name": "Weekend Promo", "color": "#095af3" }
```

Reply:

```json
{ "tagId": "tag-12", "name": "Weekend Promo", "color": "#095af3", "isSystem": false, "total": 0 }
```

`GET /api/tags/assignments` (one item) and the reply of `PUT /api/tags/assignments/:assignmentId`. `kind` is Dealer, Host, Advertiser, License or Screen; the Assign Tags search lists all five.

```json
{
    "assignmentId": "assignment-1",
    "kind": "Host",
    "name": "Plaza Corner Market",
    "tagIds": ["tag-1"]
}
```

`GET /api/tags/stats` (one item)

```json
{ "kind": "Host", "total": 8, "thisWeekChange": 4.2, "lastWeekChange": -2.4 }
```

`PUT /api/tags/assignments/assignment-1`

```json
{ "tagIds": ["tag-1", "tag-5"] }
```

`POST /api/tags/assignments/clear`, with reply `{ "cleared": 2 }`

```json
{ "assignmentIds": ["assignment-1", "assignment-2"] }
```

`DELETE /api/tags/tag-12` replies `{ "tagId": "tag-12" }`.

## Field rules

| Field      | Required | Limit         | Unique             | Notes                                                                 |
| ---------- | -------- | ------------- | ------------------ | --------------------------------------------------------------------- |
| `name`     | Yes      | 30 characters | Yes, ignoring case | Trimmed                                                               |
| `color`    | Yes      | `#RRGGBB`     | No                 | Eight presets or any colour                                           |
| `isSystem` | —        | —             | —                  | System tags cannot be edited, deleted or removed. Server must enforce |

## Behaviour

- Deleting a tag removes it from every record. Deleting and clearing ask for confirmation.
- Assigning **replaces** the record's tags. System tags it already has are kept.
- Clearing keeps system tags.
- Clicking a summary card filters Tags Data by kind.
- Search covers record name, kind and tag names.
- Search, filtering, sorting and paging (10 rows) happen in the browser. All records are loaded
  at once.
- Export builds `Tags.csv` in the browser from the filtered rows.

## Differences from the design

Uses the app's tables, buttons and pop-ups; the custom colour picker is the browser's own; search
does not cover dealer names.

## Dummy data only

Tags, records and the weekly percentages.

## Not built and not tested

No tests written. Export, column sorting, light mode and the Dealer view were not checked.

## Questions for developers

1. Do tags already exist on hosts and licenses? If so, which record is the source of truth?
2. Should these lists be paged and searched by the server?
3. Where should the weekly changes come from?
