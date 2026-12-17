import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { APPS as TEXT_ONLY_APPS } from './ntv360-placeholders/apps.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const target = join(root, '..', 'public', 'apps');

const ANGULAR_APPS = {
    'prospect-analyzer': 'prospect',
    'dashboard-v1': 'dash1',
    'proposal-builder': 'proposal',
    'gbp-tool': 'gbp',
    'hr-tool': 'hr',
    'template-library': 'template-library',
    'franchise-template': 'franchise-template',
    'seo-checkup': 'seo-checkup',
    'case-studies': 'case-studies',
};

const STATIC_SITES = {
    'ntv360-main-site': 'main-site',
    'ntv360-franchise': 'franchise',
    'ntv360-nctvworkph': 'nctvworkph',
};

const STATIC_FILES = ['index.html', 'styles.css', 'script.js', 'app-switcher.css', 'app-switcher.js', 'assets'];
const SHARED_TEXT_PAGE = '_placeholder';

const only = process.argv.slice(2);
const wanted = (name, id) => !only.length || only.includes(name) || only.includes(id);

if (!only.length) rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });

for (const [name, id] of Object.entries(ANGULAR_APPS)) {
    if (!wanted(name, id)) continue;
    process.stdout.write(`\n== ${name} -> /apps/${id}/\n`);
    execSync(`npx ng build ${name} --base-href /apps/${id}/`, { cwd: root, stdio: 'inherit' });
    rmSync(join(target, id), { recursive: true, force: true });
    cpSync(join(root, 'dist', name, 'browser'), join(target, id), { recursive: true });
}

for (const [name, id] of Object.entries(STATIC_SITES)) {
    if (!wanted(name, id)) continue;
    process.stdout.write(`== ${name} -> /apps/${id}/\n`);
    rmSync(join(target, id), { recursive: true, force: true });
    for (const file of STATIC_FILES) {
        cpSync(join(root, name, file), join(target, id, file), { recursive: true });
    }
}

if (!only.length || only.includes('ntv360-placeholders')) {
    const source = join(root, 'ntv360-placeholders');
    const shared = join(target, SHARED_TEXT_PAGE);
    rmSync(shared, { recursive: true, force: true });
    for (const file of ['styles.css', 'app-switcher.css', 'app-switcher.js', 'assets']) {
        cpSync(join(source, file), join(shared, file), { recursive: true });
    }
    const template = readFileSync(join(source, 'index.html'), 'utf8').replace(
        '<head>',
        `<head>\n        <base href="/apps/${SHARED_TEXT_PAGE}/" />`,
    );
    for (const app of TEXT_ONLY_APPS) {
        mkdirSync(join(target, app.id), { recursive: true });
        writeFileSync(
            join(target, app.id, 'index.html'),
            template.replaceAll('{{NAME}}', app.name).replaceAll('{{ID}}', app.id),
        );
        process.stdout.write(`== text page -> /apps/${app.id}/\n`);
    }
}

process.stdout.write(`\nCopied into ${target}. Restart the dashboard's ng serve to pick up new files.\n`);
