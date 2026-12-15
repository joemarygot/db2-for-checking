---
name: css-to-bem
description: >
  Detects inline CSS utility classes (Tailwind, Bootstrap, or raw inline styles) in HTML/Angular/Vue/React template files 
  and converts them into structured BEM class names with corresponding SCSS. Use this skill whenever the user wants to: 
  refactor utility classes into BEM, extract inline styles to SCSS, clean up HTML templates with too many utility classes, 
  convert Tailwind/Bootstrap classes to semantic BEM CSS, or generate SCSS files from template markup. 
  Trigger on keywords like "inline css", "BEM", "scss", "refactor classes", "utility classes", "css classes", 
  "extract styles", or when user pastes HTML/Angular/Vue with class attributes containing multiple utility tokens.
---

# CSS-to-BEM Refactor Skill

Converts inline utility CSS classes in HTML/Angular/Vue/React templates into semantic BEM class names and generates the corresponding SCSS.

---

## Workflow Overview

1. **Parse** the template file — find all elements with multi-token class attributes or `style=""` attributes
2. **Classify** each element — determine if it has utility classes (Tailwind, Bootstrap, etc.) or raw inline styles
3. **Infer BEM names** — based on context (parent classes, element type, component name)
4. **Generate new HTML** — replace utility class strings with BEM class names
5. **Generate SCSS** — write a `.scss` file mapping BEM classes to their CSS properties
6. **Output both files** — the refactored HTML and the new SCSS

---

## Step 1: Parse the Template

When given a file or snippet, scan for:

**Inline utility classes** (multi-token `class=""` values):
```html
<div class="flex flex-col gap-3">         ← DETECT
<div class="flex items-center gap-3">     ← DETECT
<div class="flex-1">                      ← DETECT
<div class="installation__add-task-form"> ← SKIP (already BEM)
```

**Inline styles** (`style=""` attributes):
```html
<div style="display:flex; gap:12px;">     ← DETECT
```

**Rules for detection:**
- A class attribute is "utility-based" if it contains 2+ space-separated tokens **OR** if any token matches known utility patterns (see references/utility-patterns.md)
- Single semantic class names (e.g., `installation__add-task-form`) are already BEM — **skip them**
- If a class has BOTH a BEM name and utility tokens, keep the BEM name and convert the utilities to a modifier or child class

---

## Step 2: Infer BEM Names

Use a **contextual BEM naming strategy**:

### Block
- The **block** comes from the nearest ancestor with an existing BEM class (e.g., `installation__add-task-form` → block is `installation`)
- If no BEM ancestor, derive from component name or filename (e.g., `task-form.component.html` → block is `task-form`)

### Element
- The **element** describes the role of the current node
- Use element tag + position/role: `list`, `item`, `row`, `field`, `header`, `actions`, `icon`, `label`, `wrapper`, `container`
- For repeated items (inside `*ngFor` / `v-for` / `.map()`), name them `__item`
- For flex/grid wrappers, name them `__row` or `__group` based on axis

### Modifier (optional)
- Only add modifiers (`--`) when there's a meaningful state or variant
- Don't add modifiers for pure layout-only differences

### Example Naming:
```
Parent block: installation__add-task-form
  → <div class="flex flex-col gap-3">   becomes   installation__task-list
  → <div class="flex items-center gap-3"> becomes  installation__task-item  
  → <div class="flex-1">                becomes  installation__task-field
```

---

## Step 3: Map Utility Classes to CSS Properties

Read `references/utility-map.md` for the full Tailwind → CSS property mapping.

Key mappings (abbreviated):

| Utility Class        | CSS Property               |
|----------------------|----------------------------|
| `flex`               | `display: flex`            |
| `flex-col`           | `flex-direction: column`   |
| `flex-1`             | `flex: 1`                  |
| `items-center`       | `align-items: center`      |
| `justify-between`    | `justify-content: space-between` |
| `gap-{n}`            | `gap: {n * 0.25}rem`       |
| `p-{n}`              | `padding: {n * 0.25}rem`   |
| `px-{n}`             | `padding-inline: {n * 0.25}rem` |
| `py-{n}`             | `padding-block: {n * 0.25}rem` |
| `pt/pr/pb/pl-{n}`    | `padding-top/right/bottom/left` |
| `m-{n}`              | `margin: {n * 0.25}rem`    |
| `w-full`             | `width: 100%`              |
| `w-{n}`              | `width: {n * 0.25}rem`     |
| `h-full`             | `height: 100%`             |
| `text-{size}`        | `font-size: ...`           |
| `font-{weight}`      | `font-weight: ...`         |
| `rounded`            | `border-radius: 0.25rem`   |
| `rounded-{size}`     | `border-radius: ...`       |
| `bg-{color}`         | `background-color: ...`    |
| `text-{color}`       | `color: ...`               |
| `border`             | `border: 1px solid`        |
| `overflow-hidden`    | `overflow: hidden`         |
| `hidden`             | `display: none`            |
| `block`              | `display: block`           |
| `inline-flex`        | `display: inline-flex`     |
| `relative`           | `position: relative`       |
| `absolute`           | `position: absolute`       |

For unknown/custom utilities, add a `// TODO: map this class` comment in the SCSS.

---

## Step 4: Generate SCSS Output

Use **nested SCSS** with BEM structure:

```scss
.installation {
  // ...

  &__task-list {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  &__task-item {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  &__task-field {
    flex: 1;
  }
}
```

**Rules:**
- Always use `&__element` nesting under the block
- If the block already has an SCSS file, append the new rules (don't duplicate the block selector)
- Add a `// Generated from inline classes` comment above new additions
- Group related elements together
- Add a blank line between element blocks for readability

---

## Step 5: Generate Refactored HTML

Replace utility class strings with the new BEM class names:

**Before:**
```html
<div class="flex flex-col gap-3">
  <div class="flex items-center gap-3">
    <div class="flex-1">
```

**After:**
```html
<div class="installation__task-list">
  <div class="installation__task-item">
    <div class="installation__task-field">
```

**Rules:**
- Preserve all non-class attributes exactly
- Preserve Angular bindings (`[(ngModel)]`, `[options]`, `*ngFor`, `@for`, etc.)
- Preserve Vue directives (`v-model`, `v-for`, `:class`, etc.)
- Preserve React props (`className` with dynamic expressions)
- If a `class` had BOTH a BEM name and utilities: keep the BEM name, discard the utilities (they're now in SCSS)
- Remove `style=""` attributes entirely if they were converted to a BEM class

---

## Output Format

Always produce **two clearly labeled code blocks**:

### 1. Refactored Template
```html
<!-- Filename: [original-filename] -->
[full refactored HTML/template]
```

### 2. SCSS additions
```scss
// File: [component-name].component.scss
// Generated from inline classes — add to your existing SCSS or create new file

.block-name {
  &__element {
    // ...
  }
}
```

If the user provides both files (HTML + existing SCSS), merge the new rules into the existing SCSS structure.

---

## Running the Script

The skill includes a TypeScript CLI at `scripts/css-to-bem.ts`. Run it with `tsx` (no compile step needed):

```bash
# Install tsx if needed (one-time)
npm install -g tsx

# Basic usage — prints SCSS + patched HTML to console
npx tsx css-to-bem.ts my-component.component.html --block my-component

# Write output files directly
npx tsx css-to-bem.ts my-component.component.html \
  --block my-component \
  --scss my-component.component.scss \
  --html my-component.component.patched.html

# All options
#   --block <name>   Override the BEM block name (default: derived from filename)
#   --scss  <path>   Write generated SCSS to this file
#   --html  <path>   Write patched HTML to this file
#   --json  <path>   Write a full JSON report of all detections
```

The script requires only Node.js + `tsx` — no other dependencies.

---

## Reference Files

- `references/utility-map.md` — Extended Tailwind/Bootstrap → CSS mapping table
- `references/utility-patterns.md` — Regex/pattern list for detecting utility class tokens

Read these when you need to map an unfamiliar utility class or need help detecting utilities in edge cases.
