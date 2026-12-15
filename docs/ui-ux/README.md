# UI/UX docs

Start here if you design screens in this repo, or if you are a developer picking up design work.

| Document                                    | Use it to                                                |
| ------------------------------------------- | -------------------------------------------------------- |
| [Rebuild guide](./rebuild-guide.md)         | Bring a design page into this Angular app                |
| [Handoffs](./handoffs/README.md)            | See what each page needs from developers, and its status |
| [Handoff template](./handoffs/_template.md) | Start the handoff for a new page                         |

## What this version of the app is

It is **UI-only**. There is no backend and no real sign-in: every `/api/*` call is answered in the
browser by dummy data, and you pick a demo role on the sign-in screen. Changes you make in the app
disappear when you reload.

## The designer workflow

1. **Get the design.** Use the design source your team agreed on (the shared design repo's Main
   version, or the approved Figma file). Say which one in the handoff.
2. **Build it the developers' way.** Follow the [rebuild guide](./rebuild-guide.md) and
   [CLAUDE.md](../../.claude/CLAUDE.md).
3. **Add types and dummy data** for anything new the screen needs.
4. **Check it in the browser** as each role that can open it, and run `npm run build`.
5. **Write the handoff** from the [template](./handoffs/_template.md) and update the
   [status table](./handoffs/README.md).
6. **Share it** with developers as one small, reviewable change.

A page is not finished until step 5 is done.

## Working with Claude

Claude reads the project rules in `.claude/CLAUDE.md`, which ask it to keep the handoff up to date
whenever it adds or changes a page or its data. You can also type `/ui-handoff` to run the steps in
[the skill](../../.claude/skills/ui-handoff/SKILL.md). Nothing forces this, so check that a handoff
changed before you share your work.

## What developers should take, and what they should not

| Take                                                                                  | Do not take into production                            |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Page templates, styles and components under `src/app/features/` and `src/app/layout/` | The demo sign-in and demo users                        |
| Interfaces and services, **after** agreeing the API                                   | Everything in `src/app/core/mocks/`                    |
| The handoff documents                                                                 | `.claude/launch.json` and other personal tool settings |

Endpoints marked **Proposed** in a handoff do not exist yet. They are a starting point for
discussion, not an agreed contract.

## Privacy

These documents can be shared widely. Use made-up people, `example.com` addresses and `555` phone
numbers. Never add real names, emails, keys, tokens, share links or folders from your own computer.
