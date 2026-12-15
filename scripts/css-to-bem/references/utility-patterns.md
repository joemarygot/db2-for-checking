# Utility Class Detection Patterns

## What Makes a Class "Utility-Based"

A class attribute should be flagged for BEM conversion if ANY of the following are true:

### Rule 1: Multiple tokens
The `class=""` value contains 2 or more space-separated tokens.
```
class="flex flex-col gap-3"     ← 3 tokens → CONVERT
class="items-center"            ← 1 token, but matches pattern below → CONVERT
class="my-component__header"    ← 1 token, BEM pattern → SKIP
```

### Rule 2: Matches utility token patterns
A single token should still be flagged if it matches known utility prefixes/patterns:

**Tailwind CSS patterns:**
```regex
^(flex|grid|block|inline|hidden|relative|absolute|fixed|sticky)$
^(flex-|grid-|items-|justify-|content-|self-)
^(gap-|space-x-|space-y-)
^(p-|px-|py-|pt-|pr-|pb-|pl-|m-|mx-|my-|mt-|mr-|mb-|ml-)
^(w-|h-|min-w-|min-h-|max-w-|max-h-)
^(text-|font-|leading-|tracking-)
^(bg-|border-|rounded-|shadow-|ring-)
^(overflow-|z-|opacity-|cursor-)
^(col-span-|row-span-|col-start-|col-end-)
^(sm:|md:|lg:|xl:|2xl:)   ← responsive prefix
^(hover:|focus:|active:|disabled:)  ← state prefix
```

**Bootstrap patterns:**
```regex
^(d-|display-)
^(flex-|justify-content-|align-items-|align-self-)
^(g-|gap-|gx-|gy-)
^(p-|px-|py-|pt-|pr-|pb-|pl-|ps-|pe-|m-|mx-|my-|mt-|mr-|mb-|ml-|ms-|me-)
^(col-|row-|container|container-)
^(text-|fw-|fs-|lh-)
^(bg-|border-|rounded-|shadow-)
^(w-|h-|mw-|mh-)
^(btn|badge|card|modal|nav|navbar)  ← Bootstrap components
```

### Rule 3: Inline style attributes
```
style="..."   ← ALWAYS convert (no exceptions)
```

### Rule 4: Mixed BEM + utilities
```
class="my-block__element flex items-center"   ← KEEP BEM name, CONVERT utilities
```

---

## BEM Class Patterns (DO NOT CONVERT)

Skip classes that match BEM conventions:
```regex
^[a-z][a-z0-9-]*$                    ← simple block: my-component
^[a-z][a-z0-9-]*__[a-z][a-z0-9-]*$  ← element: my-component__header  
^[a-z][a-z0-9-]*--[a-z][a-z0-9-]*$  ← modifier: my-component--active
^[a-z][a-z0-9-]*__[a-z][a-z0-9-]*--[a-z][a-z0-9-]*$  ← element+modifier
```

---

## Angular/Vue/React Special Cases

### Angular class bindings — inspect the string value, not the attribute name
```html
[class]="'flex ' + ..."           ← CONVERT the string content
[ngClass]="{'flex': true}"       ← CONVERT the key names  
class="static-class"             ← normal — inspect value
```

### Vue
```html
:class="['flex', 'items-center']"  ← CONVERT array items
:class="{'flex': isActive}"        ← CONVERT key names
```

### React
```jsx
className="flex items-center"     ← CONVERT
className={`flex ${dynamic}`}     ← CONVERT static part, note dynamic part
```

---

## Edge Cases

| Situation | Action |
|-----------|--------|
| `class=""` (empty) | Skip |
| `class="sr-only"` | Skip — screen-reader utility, leave as is |
| `class="container"` | Depends on context — could be Bootstrap or semantic |
| `class="active"`, `class="disabled"` | Skip — state classes, not utilities |
| `class="clearfix"` | Convert — legacy utility |
| Conditional class with `*ngClass` object syntax | Flag for manual review |
