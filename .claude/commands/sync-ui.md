---
description: Pull only UI changes from development into this UI-only branch, skip backend and infra changes, then scaffold mock data for new API calls
argument-hint: "[source-ref, default origin/development]"
allowed-tools: Bash(git *), Bash(npx tsc *), Bash(npx prettier *), Read, Edit, Write, Grep, Glob, AskUserQuestion
---

# /sync-ui

Bring UI changes from `development` into this UI-only branch. Backend, infra and auth changes are never applied. New API calls get mock data so the app keeps running with no backend.

Source ref: `$ARGUMENTS`, or `origin/development` when empty.

## Path rules

Matched against `git diff --name-only`. First match wins, top to bottom.

**NEVER pull** (backend, infra, auth, mock layer, tooling):

- `src/server/**`, `lambda.mjs`, `terraform*/**`, `apprunner.yaml`, `Dockerfile*`, `deploy-*`, `proxy.conf.json`
- `.github/**`, `.forgejo/**`, `.husky/**`, `.claude/**`, `docs/**`
- `package.json`, `package-lock.json`, `angular.json`, `tsconfig*.json`, `.env*`
- `src/main.ts`, `src/app/app.config.ts`
- `src/app/core/mocks/**`, `src/app/core/guards/**`
- `src/app/core/services/auth/**` and any file under `src/app/core/` whose name contains `auth0` or `interceptor`

**PULL** (UI):

- `src/app/features/**`, `src/app/shared/**`, `src/app/layout/**`
- `src/app/app.routes.ts`, `src/app/app.html`, `src/app/app.scss`, `src/app/app.ts`
- `src/assets/**`, `src/styles*`, `src/index.html`, `tailwind.config.js`, `postcss.config.*`, `.prettierrc*`

**HELD** (everything else, mainly `src/app/core/**`): not pulled in step 3. Only pulled in step 6 if the build needs it, after the user confirms.

## Steps

1. **Preflight**
    - Run `git status --porcelain`. If not empty, stop and tell the user to commit or stash first.
    - Run `git fetch` for the remote in the source ref (`origin` by default). Stop if the ref does not resolve.

2. **Find the range**
    - Base = contents of `.claude/ui-sync-sha` if it exists, else `git merge-base HEAD <source-ref>`.
    - Run `git diff --name-status --no-renames <base> <source-ref>` and sort every file into NEVER, PULL, HELD using the path rules.
    - If PULL is empty, say so, update the marker (step 7), and stop.
    - Show the user the counts and the PULL list. List NEVER files that look relevant (for example `package.json`) so the user knows what was skipped.

3. **Apply UI changes only**
    - Build a patch limited to the PULL paths: `git diff --no-renames <base> <source-ref> -- <pull paths...> > <scratchpad>/ui-sync.patch`.
    - Apply with `git apply --3way --index <scratchpad>/ui-sync.patch`.
    - On conflicts, stop. List the conflicted files and let the user resolve. Do not force.
    - Never use `git merge` or `git pull`: they would bring in the NEVER files.

4. **Dependency check**
    - If the source diff touched `package.json`, run `git diff <base> <source-ref> -- package.json` and report any added or bumped dependency. Do not apply it. Ask the user whether a pulled UI file needs it.

5. **Find new API surface**
    - Collect `/api/...` URL strings, `ApiX` interfaces and service methods that the PULL files and the HELD `src/app/core/services/**` diff introduce: `git diff <base> <source-ref> -- src/app/core/services` and grep the applied files for `/api/`.
    - Compare against route paths in `src/app/core/mocks/*.mock.ts`. Mark each endpoint covered or missing.
    - A path is covered when a `MockRoute` with the same method and a matching pattern (`:id` segments) exists.

6. **Build check, then pull held files only if needed**
    - Run `npx tsc --noEmit -p tsconfig.app.json`.
    - If errors reference symbols from HELD core files (new service method, new `ApiX` type, new DTO), list those files and ask the user which to pull. Pull the confirmed ones with `git checkout <source-ref> -- <file>`. Re-run step 5 for them and re-run tsc.
    - Errors from anything else: report, do not fix silently.

7. **Scaffold mock data for missing endpoints**
    - Put new routes in the domain file that matches the service folder (`people`, `devices`, `playlists`, `media`, `misc`). Create a new `<entity>.mock.ts` only when none fits, and register it in `mock-routes.ts`.
    - Follow the existing patterns in those files: typed with the existing `ApiX` interface, `createStore` and `list` for GET lists, `single` for GET by id, `makeId` for POST. Lists must honour `page`, `limit`, search and filters.
    - Seed 5 to 10 realistic rows. No real names, emails, tokens or URLs. Use the `—` placeholder only where the UI does.
    - Follow `.claude/CLAUDE.md`: JSDoc on every member, explicit types, no comments, no `console.*`.
    - Mark every scaffolded route block for review in the final report. Do not mark it in code.
    - Re-run `npx tsc --noEmit -p tsconfig.app.json`. Fix type errors in the new mock code only.

8. **Record the sync point**
    - Write the resolved sha of `<source-ref>` (`git rev-parse <source-ref>`) to `.claude/ui-sync-sha` and stage it.

9. **Report**
    - Pulled files (count and list), skipped NEVER files, HELD files pulled and why, new mock routes (file and endpoint), endpoints still unmocked, tsc result.
    - Remind the user the work is staged, not committed. Never commit or push.

## Rules

- Never run `git merge`, `git pull`, `git rebase`, `git reset --hard` or `git checkout -- .`.
- Never edit NEVER paths, including to fix build errors. Report instead.
- Never weaken a type or add `any` to make the build pass.
- If the sync marker sha is no longer an ancestor of the source ref (force-pushed history), stop and ask the user for a new base.
