#!/usr/bin/env node
/**
 * css-to-bem.ts
 * Detects utility CSS classes in HTML/Angular/Vue/React templates
 * and converts them to BEM class names with corresponding SCSS output.
 *
 * Usage:
 *   npx tsx css-to-bem.ts <input-file> [--block <name>] [--scss <output.scss>] [--html <output.html>]
 */

import * as fs from 'fs';
import * as path from 'path';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

interface DetectedElement {
    line: number;
    tag: string;
    originalClass: string | null;
    inlineStyle: string | null;
    bemTokens: string[];
    utilityTokens: string[];
    suggestedBlock: string | null;
    suggestedElement: string;
    cssProperties: string[];
    unknownTokens: string[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Static utility → CSS map
// ─────────────────────────────────────────────────────────────────────────────

const STATIC_MAP: Record<string, string> = {
    // Display
    flex: 'display: flex',
    'inline-flex': 'display: inline-flex',
    grid: 'display: grid',
    'inline-grid': 'display: inline-grid',
    block: 'display: block',
    'inline-block': 'display: inline-block',
    inline: 'display: inline',
    hidden: 'display: none',
    contents: 'display: contents',
    // Flex direction
    'flex-row': 'flex-direction: row',
    'flex-col': 'flex-direction: column',
    'flex-row-reverse': 'flex-direction: row-reverse',
    'flex-col-reverse': 'flex-direction: column-reverse',
    // Flex wrap
    'flex-wrap': 'flex-wrap: wrap',
    'flex-nowrap': 'flex-wrap: nowrap',
    // Flex sizing
    'flex-1': 'flex: 1 1 0%',
    'flex-auto': 'flex: 1 1 auto',
    'flex-initial': 'flex: 0 1 auto',
    'flex-none': 'flex: none',
    'flex-grow': 'flex-grow: 1',
    grow: 'flex-grow: 1',
    'flex-grow-0': 'flex-grow: 0',
    'grow-0': 'flex-grow: 0',
    'flex-shrink': 'flex-shrink: 1',
    shrink: 'flex-shrink: 1',
    'flex-shrink-0': 'flex-shrink: 0',
    'shrink-0': 'flex-shrink: 0',
    // Alignment
    'items-start': 'align-items: flex-start',
    'items-center': 'align-items: center',
    'items-end': 'align-items: flex-end',
    'items-stretch': 'align-items: stretch',
    'items-baseline': 'align-items: baseline',
    'justify-start': 'justify-content: flex-start',
    'justify-center': 'justify-content: center',
    'justify-end': 'justify-content: flex-end',
    'justify-between': 'justify-content: space-between',
    'justify-around': 'justify-content: space-around',
    'justify-evenly': 'justify-content: space-evenly',
    'self-start': 'align-self: flex-start',
    'self-center': 'align-self: center',
    'self-end': 'align-self: flex-end',
    'self-stretch': 'align-self: stretch',
    // Sizing
    'w-full': 'width: 100%',
    'w-screen': 'width: 100vw',
    'w-auto': 'width: auto',
    'w-fit': 'width: fit-content',
    'h-full': 'height: 100%',
    'h-screen': 'height: 100vh',
    'h-auto': 'height: auto',
    'h-fit': 'height: fit-content',
    'min-w-0': 'min-width: 0',
    'min-w-full': 'min-width: 100%',
    'min-h-0': 'min-height: 0',
    'min-h-full': 'min-height: 100%',
    'max-w-full': 'max-width: 100%',
    'max-h-full': 'max-height: 100%',
    // Position
    static: 'position: static',
    relative: 'position: relative',
    absolute: 'position: absolute',
    fixed: 'position: fixed',
    sticky: 'position: sticky',
    'inset-0': 'inset: 0',
    'inset-x-0': 'left: 0; right: 0',
    'inset-y-0': 'top: 0; bottom: 0',
    // Overflow
    'overflow-hidden': 'overflow: hidden',
    'overflow-auto': 'overflow: auto',
    'overflow-scroll': 'overflow: scroll',
    'overflow-x-hidden': 'overflow-x: hidden',
    'overflow-y-auto': 'overflow-y: auto',
    // Typography
    'text-xs': 'font-size: 0.75rem; line-height: 1rem',
    'text-sm': 'font-size: 0.875rem; line-height: 1.25rem',
    'text-base': 'font-size: 1rem; line-height: 1.5rem',
    'text-lg': 'font-size: 1.125rem; line-height: 1.75rem',
    'text-xl': 'font-size: 1.25rem; line-height: 1.75rem',
    'text-2xl': 'font-size: 1.5rem; line-height: 2rem',
    'text-3xl': 'font-size: 1.875rem; line-height: 2.25rem',
    'font-thin': 'font-weight: 100',
    'font-light': 'font-weight: 300',
    'font-normal': 'font-weight: 400',
    'font-medium': 'font-weight: 500',
    'font-semibold': 'font-weight: 600',
    'font-bold': 'font-weight: 700',
    'font-extrabold': 'font-weight: 800',
    'text-left': 'text-align: left',
    'text-center': 'text-align: center',
    'text-right': 'text-align: right',
    'text-justify': 'text-align: justify',
    truncate: 'overflow: hidden; text-overflow: ellipsis; white-space: nowrap',
    'whitespace-nowrap': 'white-space: nowrap',
    'break-words': 'overflow-wrap: break-word',
    uppercase: 'text-transform: uppercase',
    lowercase: 'text-transform: lowercase',
    capitalize: 'text-transform: capitalize',
    'leading-none': 'line-height: 1',
    'leading-tight': 'line-height: 1.25',
    'leading-normal': 'line-height: 1.5',
    'leading-loose': 'line-height: 2',
    // Border / rounded
    border: 'border: 1px solid',
    'border-2': 'border-width: 2px',
    'border-t': 'border-top: 1px solid',
    'border-b': 'border-bottom: 1px solid',
    rounded: 'border-radius: 0.25rem',
    'rounded-sm': 'border-radius: 0.125rem',
    'rounded-md': 'border-radius: 0.375rem',
    'rounded-lg': 'border-radius: 0.5rem',
    'rounded-xl': 'border-radius: 0.75rem',
    'rounded-2xl': 'border-radius: 1rem',
    'rounded-full': 'border-radius: 9999px',
    'rounded-none': 'border-radius: 0',
    // Misc
    'cursor-pointer': 'cursor: pointer',
    'cursor-default': 'cursor: default',
    'cursor-not-allowed': 'cursor: not-allowed',
    'pointer-events-none': 'pointer-events: none',
    'select-none': 'user-select: none',
    'm-auto': 'margin: auto',
    'mx-auto': 'margin-inline: auto',
    'my-auto': 'margin-block: auto',
    'col-span-full': 'grid-column: 1 / -1',
    // Bootstrap
    'd-flex': 'display: flex',
    'd-none': 'display: none',
    'd-block': 'display: block',
    'd-inline-flex': 'display: inline-flex',
    'justify-content-center': 'justify-content: center',
    'justify-content-between': 'justify-content: space-between',
    'justify-content-end': 'justify-content: flex-end',
    'align-items-center': 'align-items: center',
    'align-items-start': 'align-items: flex-start',
    'align-items-end': 'align-items: flex-end',
    'fw-bold': 'font-weight: 700',
    'fw-normal': 'font-weight: 400',
};

// ─────────────────────────────────────────────────────────────────────────────
// Dynamic scale patterns  (gap-3 → gap: 0.75rem, etc.)
// ─────────────────────────────────────────────────────────────────────────────

type DynamicPattern = [RegExp, (m: RegExpMatchArray) => string];

function rem(n: string): string {
    return `${parseFloat(n) * 0.25}rem`;
}

const DYNAMIC_PATTERNS: DynamicPattern[] = [
    [/^gap-(\d+)$/, (m) => `gap: ${rem(m[1])}`],
    [/^gap-x-(\d+)$/, (m) => `column-gap: ${rem(m[1])}`],
    [/^gap-y-(\d+)$/, (m) => `row-gap: ${rem(m[1])}`],
    [/^g-(\d+)$/, (m) => `gap: ${rem(m[1])}`],
    [/^gx-(\d+)$/, (m) => `column-gap: ${rem(m[1])}`],
    [/^gy-(\d+)$/, (m) => `row-gap: ${rem(m[1])}`],
    [/^p-(\d+)$/, (m) => `padding: ${rem(m[1])}`],
    [/^px-(\d+)$/, (m) => `padding-inline: ${rem(m[1])}`],
    [/^py-(\d+)$/, (m) => `padding-block: ${rem(m[1])}`],
    [/^pt-(\d+)$/, (m) => `padding-top: ${rem(m[1])}`],
    [/^pr-(\d+)$/, (m) => `padding-right: ${rem(m[1])}`],
    [/^pb-(\d+)$/, (m) => `padding-bottom: ${rem(m[1])}`],
    [/^pl-(\d+)$/, (m) => `padding-left: ${rem(m[1])}`],
    [/^ps-(\d+)$/, (m) => `padding-inline-start: ${rem(m[1])}`],
    [/^pe-(\d+)$/, (m) => `padding-inline-end: ${rem(m[1])}`],
    [/^m-(\d+)$/, (m) => `margin: ${rem(m[1])}`],
    [/^mx-(\d+)$/, (m) => `margin-inline: ${rem(m[1])}`],
    [/^my-(\d+)$/, (m) => `margin-block: ${rem(m[1])}`],
    [/^mt-(\d+)$/, (m) => `margin-top: ${rem(m[1])}`],
    [/^mr-(\d+)$/, (m) => `margin-right: ${rem(m[1])}`],
    [/^mb-(\d+)$/, (m) => `margin-bottom: ${rem(m[1])}`],
    [/^ml-(\d+)$/, (m) => `margin-left: ${rem(m[1])}`],
    [/^w-(\d+)$/, (m) => `width: ${rem(m[1])}`],
    [/^w-(\d+)\/(\d+)$/, (m) => `width: ${((+m[1] / +m[2]) * 100).toFixed(3)}%`],
    [/^h-(\d+)$/, (m) => `height: ${rem(m[1])}`],
    [/^min-w-(\d+)$/, (m) => `min-width: ${rem(m[1])}`],
    [/^max-w-(\d+)$/, (m) => `max-width: ${rem(m[1])}`],
    [/^min-h-(\d+)$/, (m) => `min-height: ${rem(m[1])}`],
    [/^max-h-(\d+)$/, (m) => `max-height: ${rem(m[1])}`],
    [/^z-(\d+)$/, (m) => `z-index: ${m[1]}`],
    [/^opacity-(\d+)$/, (m) => `opacity: ${+m[1] / 100}`],
    [/^grid-cols-(\d+)$/, (m) => `grid-template-columns: repeat(${m[1]}, minmax(0, 1fr))`],
    [/^grid-rows-(\d+)$/, (m) => `grid-template-rows: repeat(${m[1]}, minmax(0, 1fr))`],
    [/^col-span-(\d+)$/, (m) => `grid-column: span ${m[1]} / span ${m[1]}`],
    [/^row-span-(\d+)$/, (m) => `grid-row: span ${m[1]} / span ${m[1]}`],
    [/^space-x-(\d+)$/, (m) => `& > * + * { margin-left: ${rem(m[1])} }`],
    [/^space-y-(\d+)$/, (m) => `& > * + * { margin-top: ${rem(m[1])} }`],
    [/^top-(\d+)$/, (m) => `top: ${rem(m[1])}`],
    [/^right-(\d+)$/, (m) => `right: ${rem(m[1])}`],
    [/^bottom-(\d+)$/, (m) => `bottom: ${rem(m[1])}`],
    [/^left-(\d+)$/, (m) => `left: ${rem(m[1])}`],
    [/^duration-(\d+)$/, (m) => `transition-duration: ${m[1]}ms`],
    [/^text-(white|black)$/, (m) => `color: ${m[1] === 'white' ? '#ffffff' : '#000000'}`],
    [
        /^bg-(white|black|transparent)$/,
        (m) =>
            m[1] === 'transparent'
                ? 'background-color: transparent'
                : `background-color: ${m[1] === 'white' ? '#ffffff' : '#000000'}`,
    ],
    // Color utilities with shade — emit CSS variable reference
    [/^text-([a-z]+)-(\d+)$/, (m) => `color: var(--color-${m[1]}-${m[2]})`],
    [/^bg-([a-z]+)-(\d+)$/, (m) => `background-color: var(--color-${m[1]}-${m[2]})`],
    [/^border-([a-z]+)-(\d+)$/, (m) => `border-color: var(--color-${m[1]}-${m[2]})`],
    // Support for [value] syntax like w-[44px]
    [/^w-\[(.*)\]$/, (m) => `width: ${m[1]}`],
    [/^h-\[(.*)\]$/, (m) => `height: ${m[1]}`],
    [/^max-w-\[(.*)\]$/, (m) => `max-width: ${m[1]}`],
    [/^max-h-\[(.*)\]$/, (m) => `max-height: ${m[1]}`],
    [/^bg-\[(.*)\]$/, (m) => `background-color: ${m[1]}`],
    [/^text-\[(.*)\]$/, (m) => `color: ${m[1]}`],
    [/^p-\[(.*)\]$/, (m) => `padding: ${m[1]}`],
    [/^m-\[(.*)\]$/, (m) => `margin: ${m[1]}`],
    [/^rounded-\[(.*)\]$/, (m) => `border-radius: ${m[1]}`],
];

// ─────────────────────────────────────────────────────────────────────────────
// BEM detection — skip tokens that already look like BEM
// ─────────────────────────────────────────────────────────────────────────────

const BEM_RE = /^[a-z][a-z0-9-]*(__[a-z][a-z0-9-]*)?(--[a-z][a-z0-9-]*)?$/;
const SKIP_TOKENS = new Set(['active', 'disabled', 'sr-only', 'clearfix']);

function resolveUtility(token: string): string | null {
    if (SKIP_TOKENS.has(token)) return null;

    // Handle variants like hover:
    const variantMatch = token.match(/^([a-z-]+):(.*)$/);
    if (variantMatch) {
        const variant = variantMatch[1];
        const baseToken = variantMatch[2];
        const baseCss = resolveUtility(baseToken);
        if (baseCss) {
            if (variant === 'hover') {
                return `&:hover { ${baseCss} }`;
            }
            // Add other variants here if needed
            return `${variant}: ${baseCss}`;
        }
        return null;
    }

    if (token in STATIC_MAP) return STATIC_MAP[token];
    for (const [pattern, handler] of DYNAMIC_PATTERNS) {
        const m = token.match(pattern);
        if (m) return handler(m);
    }
    return null;
}

function isUtilityToken(token: string): boolean {
    const css = resolveUtility(token);
    return css !== null;
}

function parseClassTokens(classStr: string): { bemTokens: string[]; utilityTokens: string[] } {
    const tokens = classStr.trim().split(/\s+/).filter(Boolean);
    const bemTokens: string[] = [];
    const utilityTokens: string[] = [];

    for (const t of tokens) {
        if (isUtilityToken(t)) {
            utilityTokens.push(t);
        } else {
            bemTokens.push(t);
        }
    }
    return { bemTokens, utilityTokens };
}

// ─────────────────────────────────────────────────────────────────────────────
// Element role inference
// ─────────────────────────────────────────────────────────────────────────────

const TAG_ROLE_MAP: Record<string, string> = {
    header: 'header',
    footer: 'footer',
    main: 'content',
    nav: 'nav',
    aside: 'sidebar',
    section: 'section',
    article: 'article',
    ul: 'list',
    ol: 'list',
    li: 'item',
    form: 'form',
    button: 'action-btn',
    label: 'label',
    select: 'select',
    textarea: 'textarea',
    img: 'image',
    a: 'link',
    p: 'text',
    span: 'label',
    h1: 'title',
    h2: 'title',
    h3: 'subtitle',
    ntv_card: 'card-body', // Specific mapping for component wrappers
    ntv_button: 'action-btn',
};

function inferRole(tag: string, index: number, hasFor: boolean): string {
    if (hasFor) return 'item';
    const normalizedTag = tag.toLowerCase().replace(/-/g, '_');
    return (
        TAG_ROLE_MAP[normalizedTag] ?? TAG_ROLE_MAP[tag.toLowerCase()] ?? `container-${index + 1}`
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// File scanner
// ─────────────────────────────────────────────────────────────────────────────

const CLASS_ATTR_RE = /\bclass=["']([^"']*)["']/g;
const STYLE_ATTR_RE = /\bstyle=["']([^"']*)["']/g;
const TAG_OPEN_RE = /^.*<([a-zA-Z][a-zA-Z0-9:-]*)/;

export function scanFile(filepath: string): DetectedElement[] {
    const content = fs.readFileSync(filepath, 'utf-8');
    const lines = content.split('\n');
    const results: DetectedElement[] = [];
    const roleCounter: Record<string, number> = {};

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const lineNum = i + 1;
        const hasFor =
            line.includes('@for') ||
            line.includes('*ngFor') ||
            line.includes('v-for') ||
            line.includes('.map(');

        // ── class attributes ──
        let m: RegExpExecArray | null;
        CLASS_ATTR_RE.lastIndex = 0;
        while ((m = CLASS_ATTR_RE.exec(line)) !== null) {
            const classStr = m[1];
            const { bemTokens, utilityTokens } = parseClassTokens(classStr);
            if (utilityTokens.length === 0) continue;

            const tagMatch = line.slice(0, m.index).match(TAG_OPEN_RE);
            const tag = tagMatch ? tagMatch[1] : 'div';

            const suggestedBlock = bemTokens[0]?.split('__')[0].split('--')[0] ?? null;
            const role = inferRole(tag, results.length, hasFor);

            // Ensure element name doesn't contain duplicated block info
            const cleanRole = role.startsWith(suggestedBlock ?? '')
                ? role.slice(suggestedBlock?.length ?? 0)
                : role;
            const strippedRole = cleanRole.startsWith('__') ? cleanRole.slice(2) : cleanRole;

            const key = `${suggestedBlock ?? 'block'}__${strippedRole}`;
            roleCounter[key] = (roleCounter[key] ?? 0) + 1;
            const suggestedElement =
                roleCounter[key] > 1 ? `${strippedRole}-${roleCounter[key]}` : strippedRole;

            const cssProperties: string[] = [];
            const unknownTokens: string[] = [];
            for (const token of utilityTokens) {
                const css = resolveUtility(token);
                css ? cssProperties.push(css) : unknownTokens.push(token);
            }

            results.push({
                line: lineNum,
                tag,
                originalClass: classStr,
                inlineStyle: null,
                bemTokens,
                utilityTokens,
                suggestedBlock,
                suggestedElement,
                cssProperties,
                unknownTokens,
            });
        }

        // ── inline style attributes ──
        STYLE_ATTR_RE.lastIndex = 0;
        while ((m = STYLE_ATTR_RE.exec(line)) !== null) {
            const styleStr = m[1];
            const tagMatch = line.slice(0, m.index).match(TAG_OPEN_RE);
            const tag = tagMatch ? tagMatch[1] : 'div';
            const role = inferRole(tag, results.length, hasFor);

            results.push({
                line: lineNum,
                tag,
                originalClass: null,
                inlineStyle: styleStr,
                bemTokens: [],
                utilityTokens: [],
                suggestedBlock: null,
                suggestedElement: role,
                cssProperties: styleStr
                    .split(';')
                    .map((s) => s.trim())
                    .filter(Boolean),
                unknownTokens: [],
            });
        }
    }

    return results;
}

// ─────────────────────────────────────────────────────────────────────────────
// SCSS generator
// ─────────────────────────────────────────────────────────────────────────────

export function generateScss(results: DetectedElement[], blockName: string): string {
    const lines: string[] = [`// Generated from inline classes`, `.${blockName} {`];

    for (const r of results) {
        const elem = r.suggestedElement;
        lines.push(``, `  &__${elem} {`);
        for (const prop of r.cssProperties) {
            // Handle multi-property strings (e.g. "font-size: ...; line-height: ...")
            for (const p of prop
                .split(';')
                .map((s) => s.trim())
                .filter(Boolean)) {
                lines.push(`    ${p};`);
            }
        }
        for (const tok of r.unknownTokens) {
            lines.push(`    // TODO: map .${tok}`);
        }
        lines.push(`  }`);
    }

    lines.push(`}`);
    return lines.join('\n');
}

// ─────────────────────────────────────────────────────────────────────────────
// HTML patcher — replaces utility class strings with BEM class names
// ─────────────────────────────────────────────────────────────────────────────

export function patchHtml(filepath: string, results: DetectedElement[], blockName: string): string {
    let content = fs.readFileSync(filepath, 'utf-8');

    for (const r of results) {
        if (!r.originalClass) continue; // skip inline-style-only entries

        const bemClass = `${r.suggestedBlock ?? blockName}__${r.suggestedElement}`;

        // If there were existing BEM tokens, keep them; otherwise just use the new BEM class
        const newClass = r.bemTokens.length > 0 ? [...r.bemTokens, bemClass].join(' ') : bemClass;

        // Replace just the value inside the class attribute (handles both " and ')
        const escaped = r.originalClass.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        content = content.replace(
            new RegExp(`(class=["'])${escaped}(["'])`, 'g'),
            `$1${newClass}$2`,
        );
    }

    return content;
}

// ─────────────────────────────────────────────────────────────────────────────
// CLI
// ─────────────────────────────────────────────────────────────────────────────

function parseArgs(argv: string[]): {
    file: string;
    block?: string;
    scss?: string;
    html?: string;
    json?: string;
} {
    const args = argv.slice(2);
    const opts: Record<string, string> = {};
    let file = '';

    for (let i = 0; i < args.length; i++) {
        if (args[i].startsWith('--')) {
            opts[args[i].slice(2)] = args[i + 1];
            i++;
        } else {
            file = args[i];
        }
    }

    return { file, ...opts } as any;
}

function main() {
    const { file, block, scss, html, json } = parseArgs(process.argv);

    if (!file) {
        console.error(
            'Usage: npx tsx css-to-bem.ts <file> [--block name] [--scss out.scss] [--html out.html] [--json out.json]',
        );
        process.exit(1);
    }

    if (!fs.existsSync(file)) {
        console.error(`File not found: ${file}`);
        process.exit(1);
    }

    // Derive block name from filename if not given
    const blockName =
        block ??
        path
            .basename(file)
            .replace(/\.component\.(html|ts|vue|jsx|tsx)$/, '')
            .replace(/\.(html|ts|vue|jsx|tsx)$/, '')
            .replace(/_/g, '-');

    const results = scanFile(file);

    if (results.length === 0) {
        console.log('✅ No utility classes detected — template looks clean.');
        return;
    }

    console.log(`\n🔍 Found ${results.length} element(s) with utility classes:\n`);
    for (const r of results) {
        const bem = `${r.suggestedBlock ?? blockName}__${r.suggestedElement}`;
        console.log(`  Line ${r.line}  [${r.tag}]`);
        console.log(`    Before: class="${r.originalClass ?? `style="${r.inlineStyle}"`}"`);
        console.log(`    After:  class="${bem}"`);
        if (r.unknownTokens.length) {
            console.log(`    ⚠️  Unknown tokens: ${r.unknownTokens.join(', ')}`);
        }
        console.log();
    }

    // Write JSON report
    if (json) {
        fs.writeFileSync(json, JSON.stringify(results, null, 2));
        console.log(`📄 JSON report → ${json}`);
    }

    // Write SCSS
    const scssContent = generateScss(results, blockName);
    if (scss) {
        fs.writeFileSync(scss, scssContent);
        console.log(`🎨 SCSS output → ${scss}`);
    } else {
        console.log('─── Generated SCSS ───────────────────────────────────────\n');
        console.log(scssContent);
    }

    // Write patched HTML
    const patchedHtml = patchHtml(file, results, blockName);
    if (html) {
        fs.writeFileSync(html, patchedHtml);
        console.log(`🔧 Patched HTML → ${html}`);
    } else {
        console.log('\n─── Refactored HTML ──────────────────────────────────────\n');
        console.log(patchedHtml);
    }
}

main();
