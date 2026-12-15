# Users handoff

**Status:** Built with dummy data (proposed calls)
**Design source:** Users prototype, pages Users, User detail and New User (current version)

## Screens and files

| Screen           | Address             | Component                                                         |
| ---------------- | ------------------- | ----------------------------------------------------------------- |
| Users list       | `/users`            | `src/app/features/users/users.component.*`                        |
| User detail      | `/users/:id`        | `src/app/features/users/components/single-user/`                  |
| Create User      | `/users/create`     | `src/app/features/users/components/create-user/`                  |
| Profile settings | `/profile-settings` | `src/app/features/users/components/profile-settings/` (unchanged) |

Shared pieces: `src/app/features/users/shared/user-app-toolbar/` (search, filters, date range).

## Who can open it

| Role         | Access                                                  |
| ------------ | ------------------------------------------------------- |
| Super Admin  | List, user detail, create                               |
| Dealer Admin | List and create. User detail is hidden (a hint says so) |
| Dealer       | No access to the list or create                         |

Guards in `app.routes.ts`: `dealerRestrictionGuard` on the list, `superAdminOnlyGuard` on the detail,
`authGuard` and `dealerRestrictionGuard` on create. Unchanged.

## Calls

| State    | Method and address                                | Request type                 | Reply type                                 | Used for                                                  |
| -------- | ------------------------------------------------- | ---------------------------- | ------------------------------------------ | --------------------------------------------------------- |
| Existing | `GET /api/users`                                  | `UsersQueryParams`           | `ApiGetAllResponse<ApiUser>`               | List, search, filters                                     |
| Existing | `GET /api/users/stats`                            | —                            | `ApiSingleResponse<ApiUsersStats>`         | The four cards                                            |
| Existing | `GET /api/users/:id`                              | —                            | `ApiSingleResponse<ApiUser>`               | User detail and Created by name                           |
| Existing | `PATCH /api/users/:id`                            | `UpdateUserDto`              | `ApiUser`                                  | Save Basic Information, change photo                      |
| Existing | `DELETE /api/users/:id`                           | —                            | none                                       | Delete User                                               |
| Existing | `POST /api/users`                                 | `CreateUserDTO`              | `ApiSingleResponse<ApiUser>`               | Create Account                                            |
| Existing | `POST /api/users/:id/auth0-verified-email-change` | `{ emailAddress: string }`   | `ApiSingleResponse<unknown>`               | Change Email, Send Verification                           |
| Existing | `GET /api/dealers`                                | `BaseQueryParams`            | `ApiGetAllResponse<ApiDealerInformation>`  | Add Dealers dialog (name, alias, host and license totals) |
| Proposed | `GET /api/users/:id/activities`                   | —                            | `ApiGetAllResponse<ApiUserActivity>`       | Activity tab                                              |
| Proposed | `GET /api/users/:id/dealers`                      | —                            | `ApiGetAllResponse<ApiUserAssignedDealer>` | Dealers tab (Dealer Admin only)                           |
| Proposed | `POST /api/users/:id/dealers`                     | `AssignUserDealersDto`       | `ApiGetAllResponse<ApiUserAssignedDealer>` | Dealers tab, Add Selected                                 |
| Proposed | `DELETE /api/users/:id/dealers/:dealerId`         | —                            | `ApiGetAllResponse<ApiUserAssignedDealer>` | Dealers tab, remove a dealer                              |
| Proposed | `GET /api/users/:id/sessions`                     | —                            | `ApiSingleResponse<ApiUserSessions>`       | Active Session line                                       |
| Proposed | `DELETE /api/users/:id/sessions`                  | —                            | `ApiSingleResponse<ApiUserSessions>`       | Sign out of every device                                  |
| Proposed | `PATCH /api/users/:id/account-status`             | `UpdateUserAccountStatusDto` | `ApiSingleResponse<ApiUser>`               | Disable Account switch                                    |

Proposed fields on `ApiUser`: `middleName` (Basic Information) and `disabled` (Disable Account).
`middleName` is also accepted by `PATCH /api/users/:id`.

Interfaces: `src/app/core/services/users/users.interface.ts` and `src/app/core/dto/users.dto.ts`.

### Examples

Activity row:

```json
{
    "activityId": "a-1",
    "userId": "user-1",
    "action": "Signed in",
    "module": "Account",
    "details": "Signed in from a new browser",
    "createdAt": "2026-12-01T10:00:00.000Z"
}
```

Assigned dealer row, and the body that assigns dealers (both reply with every assigned dealer):

```json
{
    "dealerId": "dealer-1",
    "businessName": "Sample Signage Co",
    "alias": "sample-signage",
    "hostCount": 3,
    "licenseCount": 15,
    "dateAdded": "2026-11-29T10:00:00.000Z"
}
```

```json
{ "dealerIds": ["dealer-2", "dealer-3"] }
```

Sessions reply and disable request:

```json
{ "userId": "user-1", "deviceCount": 2, "lastLocation": "Denver, USA" }
```

```json
{ "disabled": true }
```

## Field rules

| Field          | Required | Limit                   | Notes                                       |
| -------------- | -------- | ----------------------- | ------------------------------------------- |
| First, Last    | Yes      | 120 characters          | Save stays off while either is empty        |
| Middle         | No       | 120 characters          |                                             |
| Contact Number | No       | 10 digits, digits only  | Letters and symbols are dropped as you type |
| New Email      | Yes      | Must look like an email | Send Verification stays off until it does   |

## Behaviour

**List**

- Four cards: Total Users, Super Admins, Dealers Admin, Dealers, each with Last Week and This Week trend.
- Filter by has Role (Super Admin, Dealer Admin, Dealer), Status (Verified, Unverified) and
  Email Notification (On, Off). Picked filters show as chips with Clear All. One date range filters
  Creation Date. Search is by name or email address.
- Columns: #, Name (opens the detail for Super Admins), Email Address, Contact Number, Role (coloured
  tag), Business Name, Email Notification switch, Status, Creation Date, Created By, a delete action.
- Show More adds the next page; the footer reads "Showing x of y items".
- Delete asks "Delete User" first, then shows a toast "<name> was deleted".
- The Email Notification switch only changes the row on screen and shows a toast. It is not saved.
- Export downloads the rows on screen as CSV and shows a toast.
- New User opens the create page.

**Detail**

- Header card: photo or default icon, name, role tag, Active or Disabled, Created by, Creation Date,
  Last Active, and Business Name for dealers or Role for everyone else.
- Photo: the camera button on the photo opens a file picker (JPG or PNG only; anything else shows
  "Choose a JPG or PNG image"). The picked photo shows at once with a spinner while it uploads to
  Filestack, then the page saves its CDN URL as `profilePicture` with `PATCH /api/users/:id` and
  shows "Profile photo updated". On failure the old photo comes back with "Profile photo could not
  be updated". This does not need the Edit button.
- Profile tab: Basic Information (Edit, then Cancel or Save, toast "Basic information saved") and
  Security. Each Security change is confirmed on its own: Change Email, Disable Account (switch with
  a Disable or Enable confirmation) and Active Session (Sign out, then the button turns off).
- Dealer Admin only: a Dealers tab between Profile and Activity. "Manage Dealers" card with
  "Change dealer admin’s associate dealers.", a "Search assigned dealers..." box (name or alias),
  Add Dealer, and the app's standard table (same as the Users list) with #, Dealer Name, Hosts,
  Licenses, Date Added and an Actions column with a delete icon. It shows 10 rows; the standard
  "Showing x of y dealers" footer has Show More... for the next 10. Add Dealer opens the
  same Add Dealers dialog as Create User and shows "N dealers assigned". Remove asks "Remove Dealer"
  first, then shows "<dealer> removed". With no dealers it shows "No dealers assigned yet".
- Activity tab: a card titled "Activity" with "What this user did recently in NTV360", a Refresh
  button that loads the activity again, the column settings button, and a table with #, Action,
  Module, Details, Date & Time.
- While not editing, Basic Information fields are greyed out (light border, grey text). Save is
  the red primary button.
- If no user matches the id (deleted user or wrong link), the page shows a "User not found" card
  with "Back to Users", and the breadcrumb shows the id. The page treats an empty `data` reply and
  an error reply the same way.

**Create**

- Step 1 offers three roles only: Super Admin, Dealer Admin, Dealer.
- Super Admin: Input Information, Preview Details. Dealer Admin: Input Information, Assign Dealer,
  Preview Details. Dealer: Input Information, Create Territory, Preview Details.
- Create Account stays off until the confirmation is ticked.
- Assign Dealer (Dealer Admin): Manage Dealers with a search of the assigned dealers and an Add Dealer
  button. Add Dealer opens a dialog listing dealers not yet assigned, with a search, host counts and
  "N selected"; Add Selected assigns them and shows "N dealers assigned". The assigned table shows #,
  Dealer Name, Dealer Alias, Hosts, Licenses and a remove button, with "Showing X of Y dealers". Next
  stays off until at least one dealer is assigned. Each assigned dealer is saved in the draft as
  `SelectedDealer` (label, value, alias, hostCount, licenseCount).
- Preview Details for a Dealer Admin lists the assigned dealers (#, Dealer Name, Hosts, Licenses).
- Step 1 has a Previous button that goes back to the Users list.
- Preview Details does not show the password. The profile photo can be changed from the profile
  card as well as on Input Information (JPG or PNG only).
- Steps are flagged as incomplete only when the user leaves them, not when a "go back" confirmation
  is cancelled.
- Dealer Input Information: Owner First and Last Name, Dealer ID and Dealer Alias, Business Name
  and Contact Number, then Email, City, State and Region, then Password and Re-type Password.
  There is no Contact Person field; the create request sends the owner's full name as the contact
  person in `clientInformation.metadata`. The Edit Dealer modal still shows Contact Person.
- Password Requirements tick off each rule (green check) as the password is typed. This applies to
  every role.
- Input Information shows a profile icon in the photo circle until a photo is picked. State and
  Region stay greyed out until a City is chosen.
- Create Territory, Draw Territory: map tools are Select, Draw, Delete, Undo and Redo (Upload was
  removed because it did nothing). A "Search a city or place" box sits top right, zoom buttons
  bottom right, and a hint at the bottom shows how many points are placed ("at least 3"), then
  "Drag the white points to reshape the territory." once the shape is closed. Next stays off until
  the shape is closed.
- Create Territory, Name Territory and Confirm: a Territory Name card (placeholder "Ex: Westbroke
  Territory"), Territory Details (Assigned Dealer, State, Total Area as a whole number of km²,
  Created) and a "Confirm Territory Setup" note, with the map in its own card on the right. Next
  stays off until a name is typed.
- Preview Details for a Dealer shows a bordered Territory Information card with a map Edit button.

## Differences from the design

- Create User keeps the existing wizard screens. The role step, the removal of My Drafts and the
  Preview Details step (profile card and Territory Information card on the left, details and
  confirmation on the right) and the Assign Dealer step (Manage Dealers and the Add Dealers dialog) were reworked to match the
  design.
- Create Territory: the completed sub-step shows its number, not a check mark; the map shown on Name
  Territory and Confirm keeps its zoom buttons at the top left.
- The Add Dealers dialog loads every dealer once and searches in the browser. With many dealers, a
  server-side search may be needed.
- The detail page tabs use the app's standard tab component, so their look follows the app, not the
  design. The activity table keeps the app's shared table look: grey header row, no column dividers
  and a lowercase am/pm.
- Removed from the app to match the design: Sub Dealer, Tech Officer, Advertiser and Guest roles,
  My Drafts, row checkboxes, per-column filters and bulk delete on the list, and Edit User, Change
  Password and Manage Dealers on the detail page.

## Dummy data only

- Users, sessions and activity rows come from `src/app/core/mocks/people.mock.ts`.
- A Dealer Admin's dealers are seeded from the dealers each admin already manages in the mock
  (`DEALER_ADMIN_SCOPE`), with made-up Date Added values. A user created with assigned dealers keeps
  them.
- The "Admin" seeded user was removed. Created By shows the first Super Admin or "System".
- Trend percentages come from the seeded creation dates.

## Not built and not tested

- No real call is made for the Email Notification switch.
- A Dealer Admin signed in and viewing the detail page, and a Dealer opening the list, were not
  tested here. The Dealers tab was checked in the browser as a Super Admin (list, Show More,
  remove, add).
- The territory unit tests (`name-territory`, `territory-summary`) only check that the components
  render; the new territory behaviour has no unit tests of its own.
- Create Account was not pressed in the browser. The Dealer flow was checked in the browser up to
  Preview Details with a drawn territory; the State shown for a territory comes from the mock
  location lookup and may not match the drawn area.

## Questions for developers

- Can `GET /api/users/:id/sessions` and `DELETE /api/users/:id/sessions` be added, and what does
  the backend know about location?
- Should disabling an account also revoke sessions, and does it use `account-status` or the existing
  status field?
- Does the user record store a middle name?
- Where does the activity log come from, and is Module a fixed list?
- Should the Email Notification switch call `PATCH /api/users/:id` with the user settings?
- Can `GET`, `POST /api/users/:id/dealers` and `DELETE /api/users/:id/dealers/:dealerId` be added?
  Today the create request sends `assignedDealers`; is that the same list, and where is the Date
  Added kept?
