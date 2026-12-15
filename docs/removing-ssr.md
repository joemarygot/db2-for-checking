# Handoff: Angular UI + Express BFF, without SSR

How the GBP Management Tool runs an Angular app **without server-side rendering**: a plain
browser app (the UI) plus a separate Express server (the BFF, "backend for frontend") that
serves the built app and every `/api` call. Use it as the recipe to strip SSR out of another
Angular project and end up with the same setup.

Written 2026-11-11 from `NTV360/gbp-management-tool-ui` (Angular 22, Express 5, Node 22).

## The shape

```
Browser ──► Angular app (static files, rendered in the browser)
   │
   └── /api/* ──► Express BFF ──► Supabase, external APIs, widget service…
```

- **The UI** is a client-side rendered Angular app. Angular never runs on the server. It
  only calls `/api/...` on its own origin.
- **The BFF** is an ordinary Express app in `src/server/`. It holds every secret and talks to
  every backend. In production it also serves the built Angular files, with a fallback to
  `index.html` for client-side routes.
- **They're built separately:** Angular's `@angular/build:application` builds the UI;
  `tsc` type-checks the BFF and `esbuild` bundles it.
- **One deployable:** the browser build and the bundled server sit side by side, and one
  Node process (or one AWS Lambda) serves both.

|             | SSR (what you're removing)                               | UI + BFF (what you end up with)                        |
| ----------- | -------------------------------------------------------- | ------------------------------------------------------ |
| Rendering   | Server renders HTML, browser hydrates                    | Browser renders everything                             |
| Server code | Angular's `server.ts` (Express + `AngularNodeAppEngine`) | Your own Express app, no Angular in it                 |
| Data        | Often fetched during SSR                                 | Always fetched by the browser from `/api`              |
| Secrets     | Easy to leak into the server bundle shared with Angular  | Only in the BFF; the browser bundle never imports them |

## Folder layout

```
src/
  main.ts                 # bootstrapApplication(...) only, no main.server.ts
  app/                    # the Angular app (app.config.ts, routes, features, shared)
  server/                 # the BFF, plain Node/Express, never imported by the app
    main.ts               # local entry: app.listen(PORT)
    app.ts                # the Express app: middleware, /api routes, static files, SPA fallback
    lambda.ts             # AWS Lambda entry: wraps app with @vendia/serverless-express
    config/ routes/ controllers/ services/ middleware/ errors/ types/
proxy.conf.json           # dev: ng serve forwards /api to the BFF
tsconfig.app.json         # the Angular app (files: src/main.ts)
tsconfig.server.json      # the BFF (include: src/server/**), noEmit, type-check only
scripts/build-server.mjs  # esbuild bundle of the BFF into dist/<project>/server/*.mjs
```

The rule that keeps it clean: **the Angular app never imports from `src/server`, and the BFF
never imports from `src/app`.** Shared shapes are copied as types on each side.

## Step 1: Remove SSR from the Angular project

1. **Delete the SSR files:** `src/server.ts` (Angular's Express server),
   `src/main.server.ts`, `src/app/app.config.server.ts` and `src/app/app.routes.server.ts`
   (whichever exist).
2. **`angular.json` → `architect.build.options`:** remove `server`, `ssr` (or
   `ssr.entry`), `prerender` and `outputMode`. Keep the builder
   `@angular/build:application` with `"browser": "src/main.ts"`. Ours is:

    ```json
    "build": {
        "builder": "@angular/build:application",
        "options": {
            "browser": "src/main.ts",
            "tsConfig": "tsconfig.app.json",
            "inlineStyleLanguage": "scss",
            "assets": [{ "glob": "**/*", "input": "public" }],
            "styles": ["src/styles.scss"]
        }
    }
    ```

    Also remove any `serve-ssr` / `prerender` targets.

3. **`src/app/app.config.ts`:** remove `provideClientHydration(...)` (and `withEventReplay()`),
   plus `provideServerRendering` if it's there. Ours:

    ```ts
    export const appConfig: ApplicationConfig = {
        providers: [
            provideZonelessChangeDetection(),
            provideRouter(routes),
            provideHttpClient(withFetch(), withInterceptors([authErrorInterceptor])),
        ],
    };
    ```

4. **`src/main.ts`** stays a plain browser bootstrap:

    ```ts
    bootstrapApplication(AppComponent, appConfig).catch((err) => console.error(err));
    ```

5. **`package.json`:** uninstall `@angular/ssr` and `@angular/platform-server`. Remove the
   `serve:ssr:*` and `prerender` scripts.
6. **`tsconfig.app.json`:** `"files": ["src/main.ts"]` only (drop `main.server.ts` and `server.ts`).
7. **Code that guarded for the server** (`isPlatformBrowser`, `PLATFORM_ID`,
   `afterNextRender` used only to dodge SSR, `TransferState`) can be simplified or removed.
   `window`, `document` and `localStorage` are always available now.
8. Run `ng build` and check that `dist/<project>/browser/` holds `index.html` and the
   bundles, with no `server/` folder from Angular.

## Step 2: Add the BFF

### Dependencies

```bash
npm i express cookie-parser dotenv
npm i -D @types/express @types/cookie-parser tsx esbuild concurrently @vendia/serverless-express
```

`@vendia/serverless-express` is only needed when deploying to AWS Lambda.

### `src/server/app.ts`: the Express app

This is the core file. It builds the app and exports it; it never calls `listen()`.

```ts
import cookieParser from 'cookie-parser';
import express from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

// The browser build sits next to the bundled server: dist/<project>/{browser,server}
const browserDistFolder =
    process.env['BROWSER_DIST_DIR'] || join(import.meta.dirname, '../browser');

export const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// 1. API routes (each feature: routes → controller → service)
app.use('/api/auth', validateOrigin, authRoutes);
app.use('/api/businesses', validateOrigin, requireSession, businessesRoutes);
// …

// 2. Unknown /api routes: JSON 404, never the SPA
app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'not_found', errorDescription: 'API route not found.' });
});

// 3. Production only: serve the built Angular app
if (existsSync(browserDistFolder)) {
    const indexHtml = join(browserDistFolder, 'index.html');
    // Hashed bundles: cache for a year, never serve index.html from here
    app.use(express.static(browserDistFolder, { maxAge: '1y', index: false, redirect: false }));
    // SPA fallback: any other GET returns index.html so the Angular router resolves it
    app.get('/{*splat}', (_req, res) => {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexHtml);
    });
}

// 4. Final 404 (also avoids Express's default finalhandler, which breaks under Lambda)
app.use((_req, res) => res.status(404).type('text').send('Not found'));
```

Order matters: API routes → `/api` 404 → static files → SPA fallback → final 404. The
`existsSync` check means that in development, where there's no browser build next to the
source, the BFF only answers `/api` and `ng serve` serves the UI.

`/{*splat}` is Express 5 syntax; on Express 4 use `'*'`.

### `src/server/main.ts`: the local and Node entry

```ts
import { app } from './app.js';
import { SERVER_CONFIG } from './config/environment.config.js';

app.listen(SERVER_CONFIG.PORT, (error) => {
    if (error) throw error;
    console.log(`BFF server listening on http://localhost:${SERVER_CONFIG.PORT}`);
});
```

`environment.config.ts` calls `dotenv`'s `config({ path: 'env/.env' })` once, and reads every
variable lazily, so the server can start before all keys are set. Run the server from the repo
root so it finds `env/.env`.

### `src/server/lambda.ts`: the AWS Lambda entry (optional)

```ts
import serverlessExpress from '@vendia/serverless-express';
import { app } from './app.js';

let instance: ReturnType<typeof serverlessExpress> | undefined;
export const handler = async (event: unknown, context: unknown) => {
    instance ??= serverlessExpress({ app /*, binarySettings for PDFs/images */ });
    return instance(event, context);
};
```

Our version also sets `binarySettings.isBinary` so PDFs, images and Office files survive API
Gateway (they go back base64), and rewrites the `host` header from `ALLOWED_ORIGIN`.

### `tsconfig.server.json`: type-check the BFF

```json
{
    "extends": "./tsconfig.json",
    "compilerOptions": {
        "outDir": "./out-tsc/server",
        "noEmit": true,
        "lib": ["ES2022"],
        "types": ["node"]
    },
    "include": ["src/server/**/*.ts"]
}
```

Server imports use the `.js` suffix (`import { app } from './app.js'`) because the output is
ESM.

### `scripts/build-server.mjs`: bundle the BFF

```js
import { build } from 'esbuild';

await build({
    entryPoints: {
        server: 'src/server/main.ts',
        app: 'src/server/app.ts',
        lambda: 'src/server/lambda.ts',
    },
    outdir: 'dist/<project>/server',
    outExtension: { '.js': '.mjs' },
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'esm',
    sourcemap: true,
    minify: process.env.NODE_ENV === 'production',
    tsconfig: 'tsconfig.server.json',
    // Lets bundled CommonJS packages (express, dotenv) call require() inside ESM
    banner: {
        js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
    },
});
```

Dependencies are bundled, so `server.mjs` runs without `node_modules`.

### `proxy.conf.json`: dev proxy

```json
{
    "/api": { "target": "http://localhost:4000", "secure": false, "changeOrigin": false }
}
```

And in `angular.json` → `architect.serve.options`: `"proxyConfig": "proxy.conf.json"`.

### `package.json` scripts

```json
"start": "concurrently -n ui,bff -c blue,magenta \"npm:start:ui\" \"npm:start:bff\"",
"start:ui": "ng serve",
"start:bff": "tsx watch src/server/main.ts",
"build": "npm run build:ui && npm run build:bff",
"build:ui": "ng build",
"build:bff": "tsc -p tsconfig.server.json && node scripts/build-server.mjs",
"serve": "node dist/<project>/server/server.mjs"
```

## How it runs

### Development: `npm start`

```
Browser :4200 ──► ng serve (UI, hot reload)
                     └── /api/* ──proxy──► tsx watch src/server/main.ts (BFF :4000)
```

- The browser only ever talks to `:4200`. `/api` calls are proxied, so they're
  **same-origin**: cookies just work, and no CORS setup is needed.
- `tsx watch` restarts the BFF on every server file change.

### Production: `npm run build`, then `npm run serve` (or Lambda)

```
dist/<project>/
  browser/            # Angular build (index.html + hashed bundles + public/ assets)
  server/
    server.mjs        # node entry: listens on PORT
    app.mjs           # the Express app
    lambda.mjs        # Lambda handler
```

- **Node or containers:** `node dist/<project>/server/server.mjs`. One process serves `/api`,
  the static files and the SPA fallback. The default `BROWSER_DIST_DIR` resolves to `../browser`.
- **AWS Lambda (what we deploy):** CI runs `npm run build`, copies `server/lambda.mjs` to the
  zip root, and zips `lambda.mjs browser server` (excluding `*.map`). Terraform sets
  `handler = "lambda.handler"`, `runtime = "nodejs22.x"` and
  `BROWSER_DIST_DIR=/var/task/browser`. API Gateway sends every path to the Lambda.

## Auth and security without SSR

- **Sessions live in httpOnly cookies set by the BFF** (`/api/auth/login` signs in with
  Supabase on the server and sets the cookies). JavaScript in the browser never sees a token.
- **The browser calls `/api` with plain `HttpClient`**: same origin, so cookies go along
  automatically. A small interceptor (`authErrorInterceptor`) sends the user to the login page
  on 401.
- **Every `/api` route runs `validateOrigin`**, a check that the request came from our own
  site, and protected routes also run `requireSession` (and `requirePermission` for admin-only
  ones).
- **Secrets stay in the BFF.** The browser bundle is built from `tsconfig.app.json`
  (`files: ["src/main.ts"]`), which can't reach `src/server`. Keys come from `env/.env`
  locally and from Lambda environment variables in deployed environments.
- **Route guards are for UX only.** The BFF enforces every permission itself.

## Checklist

- [ ] SSR files deleted (`server.ts`, `main.server.ts`, `app.config.server.ts`, `app.routes.server.ts`)
- [ ] `angular.json`: no `server` / `ssr` / `prerender` / `outputMode`; `serve.options.proxyConfig` set
- [ ] `app.config.ts`: no `provideClientHydration` / `provideServerRendering`
- [ ] `@angular/ssr` and `@angular/platform-server` uninstalled
- [ ] `src/server/` with `app.ts` (exports the app), `main.ts` (listens), `lambda.ts` (optional)
- [ ] Route order in `app.ts`: `/api` routes → `/api` 404 → static → SPA fallback → final 404
- [ ] `tsconfig.server.json` + `scripts/build-server.mjs`; `npm run build` produces `browser/` and `server/`
- [ ] `proxy.conf.json` forwards `/api` to the BFF port; `npm start` runs both
- [ ] No import from `src/server` in the app, and none from `src/app` in the BFF
- [ ] `npm run serve` serves the app: a deep link (e.g. `/businesses/123`) reloads without 404,
      and `/api/unknown` returns JSON 404
