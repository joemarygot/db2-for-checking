# LogoLoader Usage

Draws any logo SVG outline first, then floods it with a gradient. Built to take
**any** logo markup, not one hand-prepared asset.

## Basic

```html
<ntv-logo-loader [svg]="brandLogoMarkup" />
```

`svg` takes raw `<svg>...</svg>` markup as a string — from a constant, an inlined
asset, or an HTTP fetch.

## Inputs

| Input         | Type                        | Default                           | Notes                                                                                              |
| ------------- | --------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------- |
| `svg`         | `string` (required)         | —                                 | Raw logo markup                                                                                    |
| `colors`      | `readonly string[] \| null` | `['#A00558','#EF060F','#F18029']` | Gradient stops, or **`null` to keep the logo's own colours**                                       |
| `angle`       | `number`                    | `0`                               | Gradient direction in degrees, 0 = left to right                                                   |
| `duration`    | `number`                    | `1.8`                             | Seconds per draw pass                                                                              |
| `stagger`     | `number`                    | `1.6`                             | Total spread of per-shape delays, in seconds                                                       |
| `direction`   | `LogoLoaderDirection`       | `'left-to-right'`                 | Sweep axis: `left-to-right` \| `right-to-left` \| `top-to-bottom` \| `bottom-to-top` \| `document` |
| `strokeWidth` | `number`                    | `2`                               | Outline thickness in **screen pixels**, any viewBox                                                |
| `size`        | `string`                    | `'64px'`                          | CSS width; height follows the source aspect ratio                                                  |
| `playback`    | `LogoLoaderPlayback`        | `'alternate'`                     | `alternate` \| `loop` \| `once`                                                                    |
| `animated`    | `boolean`                   | `true`                            | `false` renders the finished filled logo, no motion                                                |
| `label`       | `string`                    | `'Loading'`                       | Accessible label                                                                                   |

## Examples

```html
<!-- Keep the logo's own colours: each shape is stroked in its existing fill, so
     artwork with per-shape gradients draws in its true palette -->
<ntv-logo-loader [svg]="brandLogoMarkup" [colors]="null" />

<!-- Custom palette and direction -->
<ntv-logo-loader
    [svg]="brandLogoMarkup"
    [colors]="['#00C2FF', '#7B61FF', '#FF3DCB']"
    [angle]="45"
    [duration]="2.4"
    size="140px"
/>

<!-- Sweep the draw-in from the right, or down the mark instead of across it -->
<ntv-logo-loader [svg]="brandLogoMarkup" direction="right-to-left" />
<ntv-logo-loader [svg]="brandLogoMarkup" direction="top-to-bottom" />

<!-- Splash intro: play once, hold the finished logo -->
<ntv-logo-loader [svg]="brandLogoMarkup" playback="once" />

<!-- Static brand mark, recolored but not animated -->
<ntv-logo-loader [svg]="brandLogoMarkup" [animated]="false" />
```

## What it does to your SVG

Because every fill and stroke is overridden with one injected gradient, the source
logo's own colors and paint servers are irrelevant. That is what makes arbitrary
logos work. At runtime the component:

1. **Parses** the markup with `DOMParser` and attaches it via native DOM APIs, so
   Angular's sanitizer never strips it. `script`, `foreignObject`, `iframe`, inline
   `style` blocks, event handlers and remote `href`s are removed.
2. **Normalizes sizing** — synthesizes a `viewBox` from `width`/`height` when one is
   missing, then drops the fixed dimensions so CSS controls the size.
3. **Namespaces every id** with a per-instance prefix, rewriting `url(#id)` and
   `href="#id"` alongside. Figma exports ship document-global ids like
   `paint0_linear_1364_214629`; without this, two instances on one page collide.
4. **Injects one gradient** in `objectBoundingBox` units so it rescales to any
   viewBox, and points every shape's fill and stroke at it.
5. **Sets `pathLength="1"`** on each shape. This is the core trick — it renormalizes
   every shape's length to 1 regardless of geometry, so one hardcoded
   `stroke-dasharray: 1` animates a 24-unit icon and a 3000-unit letterform alike.
6. **Splits merged paths** into one path per visual shape. Stock icons and Figma
   exports often ship a whole logo as a single `<path>` of many subpaths, which has
   nothing to stagger. Subpaths that sit _inside_ another are treated as holes and
   stay welded to their container, carrying the original `fill-rule` — detaching them
   would turn the counter of an "O" into a filled blob.
7. **Staggers by measured position**, not by source order. Delays come from each
   shape's `getBBox()` along the `direction` axis, normalized against the logo's own
   extent. Source order is arbitrary — a Figma file stores paths in drawing order —
   so ordering by it makes the draw-in jump around the mark. Normalizing against
   extent rather than shape count means glyphs at the same offset start together, a
   gap in the wordmark reads as a real pause, and a dense cluster stays dense.
8. **Pins stroke width to screen pixels** with `vector-effect="non-scaling-stroke"`,
   which is what stops the outline vanishing on large-viewBox logos.

## Limitations

- **Raster-in-SVG artwork cannot animate.** Some exported "logos" are a single
  `rect` filled with a `pattern` wrapping a base64 PNG — there is no geometry to
  trace. Those shapes are detected and skipped, so the logo renders correctly but
  static. Use a true vector logo for the draw effect.
- `text`, `image` and `use` elements are not strokeable; they render statically.
- **A logo made of only one shape can't sweep.** Two motions are at play here. The _draw_ is
  per shape: the outline traces itself, then floods with colour. The _sweep_ is across shapes:
  each one starts at a slightly different moment, which is what makes the draw travel over the
  mark. The sweep therefore needs several shapes to spread across. The component splits merged
  paths apart to find them, but some artwork really is one shape — a rounded square with dots
  punched through it, say, where the dots are holes _in_ the square rather than separate
  pieces. Such a logo still draws — you see its outline trace and fill — but it can't sweep,
  and `direction` and `stagger` stop having any effect. Note the trace follows the path's own
  drawing order, so it still travels; you just don't get to choose which way.
- **When unsure, the splitter leaves the path alone.** Two things make it back off. First, if
  a later piece of a path starts with a relative `m`, where it lands depends on where the
  previous piece stopped — cutting there could move it, so the path is kept whole. Second,
  pieces are matched to the shape they belong to by comparing the rectangles around them, so
  a curved shape can swallow a neighbour that happens to sit inside its rectangle, and the two
  get drawn as one. Either way you lose a split, so there are fewer pieces to stagger. That's
  the deliberate trade: a wrong split would draw the logo incorrectly, which is worse than a
  logo that sweeps less.
- **Very thin logos come out as blobs.** The trace effect draws a line along the edge of
  each shape, and half of that line sits _inside_ the shape. Where a shape is thinner than
  about twice `strokeWidth`, the lines coming in from both edges meet in the middle and fill
  it completely — so it looks painted from the very first frame instead of being drawn in.
  Stroke width is measured in screen pixels, so this depends on the rendered `size`, not on
  the artwork: the same logo can be mush at `size="48px"` and clean at `size="200px"`. Lower
  `strokeWidth` or raise `size` to fix it. The effect suits solid, closed shapes.
- `prefers-reduced-motion: reduce` disables the animation and shows the filled logo.

## Styling

Styles are unscoped by design (`ViewEncapsulation.None`) because the SVG is attached
outside Angular's template, so emulated encapsulation would never reach the shapes.
Every selector is prefixed with `ntv-logo-loader`. Override via the custom properties
on `.ntv-logo-loader`: `--ntv-logo-loader-size`, `--ntv-logo-loader-duration`,
`--ntv-logo-loader-stroke-width`.
