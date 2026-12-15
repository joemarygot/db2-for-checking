#!/usr/bin/env node
/**
 * inject-testid.mjs
 * Injects data-testid attributes into Angular HTML template files.
 *
 * Usage:
 *   node inject-testid.mjs <file-or-glob>
 *
 * Examples:
 *   node inject-testid.mjs src/app/login/login.component.html
 *   node inject-testid.mjs "src/**\/*.component.html"
 *
 * Options:
 *   --dry-run   Preview changes without writing to files
 *   --prefix    Custom prefix for testid names (default: inferred from filename)
 */

import fs from 'fs';
import pkg from 'glob';
import { fileURLToPath } from 'node:url';
import path from 'path';
const { glob } = pkg;

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..');

function safeResolve(p) {
    const resolved = path.resolve(PROJECT_ROOT, p);
    const rel = path.relative(PROJECT_ROOT, resolved);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
        throw new Error(`Path escapes project root: ${p}`);
    }
    return resolved;
}

// ─── Config ──────────────────────────────────────────────────────────────────

const ARGS = process.argv.slice(2);
const DRY_RUN = ARGS.includes('--dry-run');
const prefixFlagIdx = ARGS.indexOf('--prefix');
const CUSTOM_PREFIX = prefixFlagIdx !== -1 ? ARGS[prefixFlagIdx + 1] : null;
const FILE_PATTERNS = ARGS.filter((a) => !a.startsWith('--') && a !== CUSTOM_PREFIX);

if (!FILE_PATTERNS.length) {
    console.error('Usage: node inject-testid.mjs <file-or-glob> [--dry-run] [--prefix myapp]');
    process.exit(1);
}

// Elements to target and how to name them
const TARGET_ELEMENTS = [
    { tag: 'button', suffix: 'btn' },
    { tag: 'input', suffix: 'input' },
    { tag: 'textarea', suffix: 'textarea' },
    { tag: 'select', suffix: 'select' },
    { tag: 'form', suffix: 'form' },
    { tag: 'a', suffix: 'link' },
    { tag: 'div', suffix: 'div', requiresClass: true }, // only divs with class/id
    { tag: 'section', suffix: 'section', requiresClass: true },
    { tag: 'nav', suffix: 'nav' },
    { tag: 'ul', suffix: 'list' },
    { tag: 'table', suffix: 'table' },
    { tag: 'img', suffix: 'img' },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Derives a base prefix from the component filename.
 * e.g. "login.component.html" → "login"
 *      "user-profile.component.html" → "user-profile"
 */
function prefixFromFile(filePath) {
    if (CUSTOM_PREFIX) return CUSTOM_PREFIX;
    const base = path
        .basename(filePath)
        .replace(/\.component\.html$/, '')
        .replace(/\.html$/, '');
    return base;
}

/**
 * Converts class/id/name/type/placeholder to a slug for testid naming.
 */
function toSlug(str) {
    return str
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

/**
 * Extract a meaningful identifier from an element's existing attributes.
 * Priority: id > name > formControlName > routerLink > type+value > class (first token)
 */
function extractIdentifier(attrString) {
    const patterns = [
        /\bid="([^"]+)"/,
        /\bname="([^"]+)"/,
        /\bformControlName="([^"]+)"/,
        /\[formControlName\]="'?([^"']+)'?"/,
        /\brouterLink="([^"]+)"/,
        /\bhref="([^"]+)"/,
        /\bplaceholder="([^"]+)"/,
        /\btype="([^"]+)"/,
    ];

    for (const pattern of patterns) {
        const m = attrString.match(pattern);
        if (m) return toSlug(m[1]);
    }

    // Fall back to first class token
    const classMatch = attrString.match(/\bclass="([^"]+)"/);
    if (classMatch) {
        const firstClass = classMatch[1].trim().split(/\s+/)[0];
        return toSlug(firstClass);
    }

    return null;
}

// Counter per (prefix + suffix) to ensure uniqueness within a file
function makeCounter() {
    const counts = {};
    return (key) => {
        counts[key] = (counts[key] || 0) + 1;
        return counts[key];
    };
}

// ─── Core Transformer ────────────────────────────────────────────────────────

function processFile(filePath) {
    const safePath = safeResolve(filePath);
    const content = fs.readFileSync(safePath, 'utf8');
    const prefix = prefixFromFile(safePath);
    const counter = makeCounter();

    let modified = content;
    let injectCount = 0;

    for (const { tag, suffix, requiresClass } of TARGET_ELEMENTS) {
        // Matches opening tags like <button ...> or <input ... />
        // Captures the full attribute string inside the tag
        const tagRegex = new RegExp(`(<${tag})(\\s[^>]*?)?(\/?>)`, 'gi');

        modified = modified.replace(tagRegex, (fullMatch, openTag, attrs = '', closeTag) => {
            // Skip if already has data-testid
            if (/data-testid=/i.test(attrs)) return fullMatch;

            // For divs/sections, only proceed if they have a class or id
            if (requiresClass && !/\b(class|id)=/i.test(attrs)) return fullMatch;

            // Build testid
            const identifier = extractIdentifier(attrs);
            const base = identifier ? `${prefix}-${identifier}-${suffix}` : `${prefix}-${suffix}`;
            const count = counter(base);
            const testid = count === 1 ? base : `${base}-${count}`;

            injectCount++;
            return `${openTag}${attrs} data-testid="${testid}"${closeTag}`;
        });
    }

    return { modified, injectCount, changed: modified !== content };
}

// ─── Runner ──────────────────────────────────────────────────────────────────

async function run() {
    let allFiles = [];

    for (const pattern of FILE_PATTERNS) {
        if (pattern.includes('*')) {
            const matched = await glob(pattern, { nodir: true, cwd: PROJECT_ROOT });
            allFiles.push(...matched);
        } else {
            allFiles.push(pattern);
        }
    }

    if (!allFiles.length) {
        console.error('No files matched.');
        process.exit(1);
    }

    let totalInjected = 0;
    let totalFiles = 0;

    for (const filePath of allFiles) {
        let safePath;
        try {
            safePath = safeResolve(filePath);
        } catch (e) {
            console.warn(`⚠  Skipping (unsafe path): ${filePath}`);
            continue;
        }
        if (!fs.existsSync(safePath)) {
            console.warn(`⚠  Skipping (not found): ${filePath}`);
            continue;
        }

        const { modified, injectCount, changed } = processFile(filePath);

        if (!changed) {
            console.log(`✔  No changes needed: ${filePath}`);
            continue;
        }

        if (DRY_RUN) {
            console.log(`[DRY RUN] Would inject ${injectCount} testid(s) into: ${filePath}`);
        } else {
            fs.writeFileSync(safePath, modified, 'utf8');
            console.log(`✅ Injected ${injectCount} testid(s) into: ${filePath}`);
        }

        totalInjected += injectCount;
        totalFiles++;
    }

    console.log(
        `\nDone. ${totalInjected} testid(s) across ${totalFiles} file(s).${DRY_RUN ? ' (dry run)' : ''}`,
    );
}

run().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});
