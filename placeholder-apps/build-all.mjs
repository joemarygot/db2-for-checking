import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const workspace = JSON.parse(readFileSync(new URL('./angular.json', import.meta.url), 'utf8'));

for (const name of Object.keys(workspace.projects)) {
    process.stdout.write(`\n== ${name}\n`);
    execSync(`npx ng build ${name}`, { cwd: root, stdio: 'inherit' });
}
