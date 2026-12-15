import { execFileSync } from 'node:child_process';

const FORGEJO_URL = 'https://git.clevernorthforge.xyz/NTV360/ncompasstv-dashboard.git';
const BRANCH_PREFIX = 'releaseUI-v';

const force = process.argv.includes('--force');
const branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
    encoding: 'utf8',
}).trim();

if (!branch.startsWith(BRANCH_PREFIX)) {
    console.error(`Refusing to push "${branch}". Only ${BRANCH_PREFIX}* branches are mirrored.`);
    process.exit(1);
}

const args = ['push', ...(force ? ['--force'] : []), FORGEJO_URL, `HEAD:refs/heads/${branch}`];
console.log(`git ${args.join(' ')}`);
execFileSync('git', args, { stdio: 'inherit' });
