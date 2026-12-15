---
name: ui-pr
description: Commit, push and open a pull request for UI/UX work in this repo, with a description written for the UI/UX lead who reviews it. Use whenever the user says push, commit, open a PR, create a pull request or ship, for design work on this UI-only dashboard.
---

# UI pull request

The reviewer is the UI/UX lead, not a developer. They check what changed on screen against the design.
Do this whole flow without asking the user to repeat the format. Ask only when something below says to.

## 1. Check the branch

- Run `git status` and `git branch --show-current`. Never push to `main` or a `release*` branch: if on one, create a `feature/<short-topic>` branch first.
- Base branch: the newest `origin/release*` branch the work was merged from (for example `releaseV3.0`). If it is unclear, ask once.
- If the base moved, `git fetch` and merge it in before pushing. Stop and tell the user about conflicts.

## 2. Stage only the feature work

- Add files by name. Never `git add -A` or `git add .`.
- Never stage setup files: `.claude/settings.json`, `.claude/settings.local.json`, `.claude/hooks/`, `.claude/launch.json`, `angular.json`, `tools/`, `dist/`. Say they were left out.
- Never stage secrets, key files or credential files.
- Run `npx ng build --configuration development` from the project root first. If it fails, fix it or tell the user. Do not push a broken build.
- Commit with a short `feat(ui-only): ...` style message. End it with the attribution line from the session reminder. Never skip hooks.

## 3. Write the description

Plain language. No file paths, class names, signals, endpoints or other code terms. Say what the person sees and does.
Start the message to the user with one line naming the audience: "Written for: UI/UX lead."

Use these sections, in this order, and drop one only when it has nothing to say:

1. **Summary**: two or three sentences. What area changed and that it runs on sample data only.
2. **What changed**: grouped by screen or flow, short bullets. Mention colours, labels, buttons, states and sizes the lead can check. Name the button and the screen exactly as they read in the app.
3. **Please check in review**: the specific things a designer should compare against Figma (spacing, colours, wording, states, anything adjusted by eye).
4. **What was not built or not tested**: sample data, anything not matching the design, no browser check, unit tests not run, handoff docs state. Be honest. Never claim a check that was not done.

End the description with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

## 4. Push and open

- `git push -u origin <branch>`, then `gh pr create --base <base> --title "<short title>" --body-file <file>`. Write the body to the scratchpad directory first.
- Do not merge it, and do not add reviewers or labels unless asked.
- Reply with the PR link and the three most important things the lead should look at.

## 5. Handoff docs

If the change adds or alters a page, a data shape or an API call, run the `ui-handoff` skill first so `docs/ui-ux/handoffs/` matches the code.
