/**
 * PreToolUse hook: blocks any tool call that touches a .env file (or dumps
 * environment variables) so Claude never sees secrets. Safe placeholders such
 * as .env.example are allowed. Exit code 2 = block, and stderr is shown to Claude.
 */

const SAFE_SUFFIX = /\.(example|sample|template|dist)$/i;
const ENV_BASENAME = /^\.env|\.env$/i;
const CODE_REFERENCE = /(^|\.)(process|meta)\.env$/i;
const ENV_DUMP = /(^|[;&|(]|\s)(printenv|Get-ChildItem\s+env:|gci\s+env:|dir\s+env:|ls\s+env:)|(^|[;&|(])\s*(env|set|export)\s*($|[;&|)])/i;

/**
 * Collects every string value inside a tool input object.
 *
 * @param value - Any JSON value.
 * @param out - Accumulator of strings.
 * @returns The accumulator.
 */
function collectStrings(value, out = []) {
    if (typeof value === 'string') {
        out.push(value);
    } else if (Array.isArray(value)) {
        value.forEach((v) => collectStrings(v, out));
    } else if (value && typeof value === 'object') {
        Object.values(value).forEach((v) => collectStrings(v, out));
    }
    return out;
}

/**
 * Checks whether a string references a protected env file.
 *
 * @param text - A string pulled from the tool input.
 * @returns True when it points at a real .env file.
 */
function referencesEnvFile(text) {
    return text
        .split(/[\s"'`=:,;()<>|&]+/)
        .filter(Boolean)
        .some((token) => {
            const base = token.split(/[\\/]/).pop() ?? '';
            if (!ENV_BASENAME.test(base)) return false;
            if (SAFE_SUFFIX.test(base)) return false;
            if (CODE_REFERENCE.test(token)) return false;
            return true;
        });
}

let raw = '';
process.stdin.on('data', (chunk) => (raw += chunk));
process.stdin.on('end', () => {
    let input;
    try {
        input = JSON.parse(raw);
    } catch {
        process.exit(0);
    }

    const strings = collectStrings(input.tool_input ?? {});
    const isShell = input.tool_name === 'Bash' || input.tool_name === 'PowerShell';

    if (strings.some(referencesEnvFile)) {
        console.error('Blocked: .env files are private and must not be accessed by Claude. Ask the user to run this themselves.');
        process.exit(2);
    }

    if (isShell && strings.some((s) => ENV_DUMP.test(s))) {
        console.error('Blocked: dumping environment variables could expose secrets. Ask the user to run this themselves.');
        process.exit(2);
    }

    process.exit(0);
});
