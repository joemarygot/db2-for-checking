---
name: ui-handoff
description: Write or update the developer handoff for UI/UX work in this repo. Use after building or changing a page, menu, form, mock data, interface or API call, when importing a design into the Angular app, or when asked for a handoff, API contract, data structure or developer notes.
---

# UI handoff

Keeps `docs/ui-ux/handoffs/` matching the code, so frontend, API and backend developers can build
from it. Run it as part of the same piece of work as the UI change.

## 1. Find what changed

- `git status --porcelain -uall` and `git diff` for the pages, services, interfaces, mocks,
  routes and menus touched.
- List the affected pages. Each has one file in `docs/ui-ux/handoffs/`; for a new page, copy
  `_template.md`.

## 2. Finish the types

In `src/app/core/services/<page>/`:

- A named interface for every record, request body and reply. JSDoc each field.
- Services return the real reply type. No `Observable<unknown>`, no inline body types.
- Handlers in `src/app/core/mocks/<page>.mock.ts` use the same interfaces.

Run `npx tsc --noEmit -p tsconfig.app.json`, `npx tsc --noEmit -p tsconfig.spec.json` and
`npm run build`.

## 3. Write the handoff

Take every fact from the code, not from memory:

| Section                     | Read from                                                |
| --------------------------- | -------------------------------------------------------- |
| Calls and types             | the service and interfaces files                         |
| Examples                    | the interfaces; use made-up values                       |
| Field rules                 | the templates and component validation                   |
| Roles                       | guards in `src/app/app.routes.ts` and the menu constants |
| Behaviour                   | the component                                            |
| Differences from the design | compare with the design source                           |

Mark each call **Existing** (the developers' backend has it) or **Proposed**. If unsure, say
Proposed and add a question.

Always state what is dummy data, what is not built, and what was not tested. Do not claim a check
you did not run.

## 4. Update the index

Set the page's status and what it is waiting on in `docs/ui-ux/handoffs/README.md`. If menus or
access changed, update `navigation.md`.

## 5. Verify

- Every call in each touched service file appears in its handoff with the same type names.
- Every relative link in the changed documents points to a real file.
- No real names, emails, phone numbers, keys, tokens, share links or local folder paths. The only
  addresses allowed are `example.com`.

## 6. Report

Tell the person, in plain language: which handoffs changed, the open questions for developers, and
anything left unchecked. Do not commit or push unless asked.
