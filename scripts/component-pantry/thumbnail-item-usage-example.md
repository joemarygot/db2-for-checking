# Thumbnail Item Component - Consumer Guide

## Basic Usage

```html
<ntv-thumbnail-item [item]="thumbnailItem" />
```

## Full Configuration

```html
<ntv-thumbnail-item
  [item]="thumbnailItem"
  size="md"
  variant="default"
  layout="grid"
  [selectable]="true"
  [showLabels]="true"
  [showThumbnailTag]="true"
  [showActionButtons]="true"
  [hoverEffects]="true"
  (itemClick)="onItemClick($event)"
  (selectionToggle)="onSelectionToggle($event)"
/>
```

```typescript
import {
  ThumbnailItem,
  ThumbnailClickEvent,
  ThumbnailItemSelectionEvent,
} from '@ntv360/component-pantry';

export class MyComponent {
  thumbnailItem: ThumbnailItem = {
    id: 'vid-001',
    name: 'Morning Highlights',
    type: 'video',
    thumbnail: 'https://cdn.example.com/thumb.jpg',
    url: 'https://cdn.example.com/video.mp4',
    duration: '2:34',
    size: '24.5 MB',
    modified: new Date(),
  };

  onItemClick(event: ThumbnailClickEvent) {
    console.log('Clicked:', event.item.id, event.index);
  }

  onSelectionToggle(event: ThumbnailItemSelectionEvent) {
    console.log('Selected:', event.item.id, event.selected, event.source);
  }
}
```

## Inputs

### Core

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `item` | `ThumbnailItem` | required | Thumbnail data to display |
| `index` | `number` | `0` | Item index, echoed back in click/selection events |
| `size` | `'sm' \| 'md' \| 'lg' \| 'xl' \| 'channel-sm' \| 'channel-md' \| 'channel-lg' \| 'channel-xl'` | `'md'` | Size preset |
| `variant` | `'default' \| 'bordered' \| 'shadow' \| 'rounded' \| 'channel'` | `'default'` | Visual style |
| `layout` | `'grid' \| 'list'` | `'grid'` | Display orientation |
| `customWidth` | `string` | `''` | Override width (CSS value) |
| `customHeight` | `string` | `''` | Override height (CSS value) |
| `customTextSize` | `string` | `''` | Override label text size, e.g. `'14px'` (per-item: `item.textSize`) |

### Selection & Interaction

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `selectable` | `boolean` | `false` | Enable selection; clicking the tile toggles instead of emitting `itemClick` |
| `selected` | `boolean` (two-way) | `false` | Selected state |
| `selectedIds` | `Set<string>` | `new Set()` | External selection source — the item counts as selected if its `id` is in the set |
| `clickable` | `boolean` | `true` | Make item clickable (ignored while `selectable` is `true`) |
| `hoverEffects` | `boolean` | `true` | Enable hover animations |
| `suppressHoverPlayback` | `boolean` | `false` | Disable hover video playback |
| `disableRightClick` | `boolean` | `false` | Suppress the right-click context menu |
| `isInsideGallery` | `boolean` | `false` | Set by the gallery to suppress the item's own context menu |
| `activeContextMenuId` | `string \| null` | `null` | Id of the item whose context menu is open |
| `actions` | `ThumbnailAction[]` | `DEFAULT_THUMBNAIL_ACTIONS` | Context menu entries (edit / copy / download / delete) |

### Labels & Metadata

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `showLabels` | `boolean` | `true` | Show file name label |
| `showMetadata` | `boolean` | `false` | Show metadata row |
| `showFileSize` | `boolean` | `false` | Show file size |
| `showModified` | `boolean` | `false` | Show last modified date |
| `showDuration` | `boolean` | `false` | Show duration badge on video/audio (per-item: `item.showDuration`) |
| `showTotalMins` | `boolean` | `false` | Show the total-minutes stats row |
| `totalMins` | `string` | `''` | Total minutes text, e.g. `'34 mins'` (per-item: `item.totalMins`) |
| `showTotalContents` | `boolean` | `false` | Show the total-contents stats row |
| `totalContents` | `string` | `''` | Contents count text, e.g. `'13 Contents'` (per-item: `item.totalContents`) |

### Buttons

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `showActionButtons` | `boolean` | `true` | Show the hover overlay action buttons |
| `eyeIconVisible` | `boolean` | `true` | Show preview eye icon |
| `menuOptionVisible` | `boolean` | `false` | Show the more-options icon in the name area |
| `showFavoriteIcon` | `boolean` (two-way) | `false` | Show the favorite icon in the name area |
| `showEditButton` | `boolean` (two-way) | `false` | Show edit button |
| `showDeleteButton` | `boolean` (two-way) | `false` | Show delete button |

### Type & Info Tag (top-right)

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `showThumbnailTag` | `boolean` | `true` | Show type tag badge |
| `showThumbnailInfoTag` | `boolean` | `true` | Show the info tag (per-item: `item.showThumbnailInfoTag`) |
| `infoTagText` | `string` | `''` | Info tag label; falls back to the variant's default label |
| `infoTagVariant` | `ThumbnailTagVariant` | `'documentary'` | Preset color pairing, e.g. `'entertainment'`, `'nature'`, `'custom'` |
| `infoTagTextColor` | `string` | `''` | Info tag text color (applies with `infoTagVariant="custom"`) |
| `infoTagBackgroundColor` | `string` | `''` | Info tag background color |
| `infoTagBorderRadius` | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'full'` | `'md'` | Info tag border radius |
| `infoTagMaxWidth` | `string` | `''` | Info tag max width; defaults to half the thumbnail width |

Each of these is overridden per item by the matching `item.infoTag*` / `item.showThumbnailInfoTag` property.

### Genre Tag (top-left, alongside the type tag)

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `showGenreTag` | `boolean` | `false` | Show the genre tag |
| `genreTagText` | `string` | `''` | Genre tag label, e.g. `'Action'` |
| `genreTagTextColor` | `string` | `'#FFFFFF'` | Genre tag text color |
| `genreTagBackgroundColor` | `string` | `'#0854E3'` | Genre tag background color |
| `genreTagBorderRadius` | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'full'` | `'md'` | Genre tag border radius |

Each is overridden per item by the matching `item.genreTag*` / `item.showGenreTag` property.

## Outputs

| Output | Type | Description |
|--------|------|-------------|
| `itemClick` | `ThumbnailClickEvent` | Item clicked while `clickable` and not `selectable` |
| `selectionToggle` | `ThumbnailItemSelectionEvent` | Selection toggled (only while `selectable`) |
| `nameClick` | `ThumbnailItem` | Name label clicked |
| `viewClick` | `ThumbnailItem` | Eye / preview button clicked |
| `editClick` | `ThumbnailItem` | Edit button or menu action |
| `deleteClick` | `ThumbnailItem` | Delete button or menu action |
| `copyClick` | `ThumbnailItem` | Copy menu action |
| `downloadClick` | `ThumbnailItem` | Download menu action |
| `favoriteClick` | `ThumbnailItem` | Favorite icon clicked (toggles internally, then emits) |
| `contextMenuRequest` | `{ item: ThumbnailItem; event: Event }` | Right-click, more-options click, or a menu action |
| `mouseEnter` | `ThumbnailItem` | Pointer entered the tile |
| `mouseLeave` | `void` | Pointer left the tile |

```typescript
interface ThumbnailClickEvent {
  item: ThumbnailItem;
  index: number;
  event: Event;
}

interface ThumbnailItemSelectionEvent {
  item: ThumbnailItem;
  event: Event;
  source?: 'checkbox' | 'name' | 'thumbnail';
  selected?: boolean;
  index?: number;
}
```

## ThumbnailItem Shape

```typescript
interface ThumbnailItem {
  id: string;
  name: string;
  type: 'image' | 'video' | 'document' | 'audio' | 'folder' | 'archive' | 'code' | 'feed' | 'filler' | 'unknown';
  src?: string;          // Fallback URL
  url?: string;          // Full media URL, loaded on interaction for playback
  thumbnail?: string;    // Lightweight preview image
  icon?: string;
  size?: string;         // Human-readable file size
  modified?: Date;
  duration?: string;     // '1:30', '02:15:00', or raw seconds — overrides metadata.duration
  metadata?: { dimensions?: string; duration?: string; pages?: number; [key: string]: any };
  selected?: boolean;
  favorited?: boolean;
  totalMins?: string;
  totalContents?: string;
  textSize?: string;
  showDuration?: boolean;
  showThumbnailInfoTag?: boolean;
  infoTagText?: string;
  infoTagVariant?: ThumbnailTagVariant;
  infoTagTextColor?: string;
  infoTagBackgroundColor?: string;
  infoTagBorderRadius?: 'xs' | 'sm' | 'md' | 'lg' | 'full';
  infoTagMaxWidth?: string;
  showGenreTag?: boolean;
  genreTagText?: string;
  genreTagTextColor?: string;
  genreTagBackgroundColor?: string;
  genreTagBorderRadius?: 'xs' | 'sm' | 'md' | 'lg' | 'full';
}
```

Duration accepts either a preformatted string (anything containing `:` is shown as-is) or raw
seconds, which are formatted to `mm:ss`, or `hh:mm:ss` past an hour. The displayed image
resolves as `thumbnail` > `metadata.thumbnail` > `src`; a placeholder shows when none of
`thumbnail`, `src`, or `url` is set.

## Per-Item Override Precedence

Item properties win over the component-level input of the same name, so one item can opt out
of a shared default while the rest fall back to it. Two merge rules apply:

- **Toggles and text** (`showThumbnailInfoTag`, `infoTagText`, `showGenreTag`, `genreTagText`,
  `showDuration`, `totalMins`, `totalContents`) merge with `??` — an explicit `false` or `''`
  on the item wins over the input.
- **Colors, radius, and variant** (`infoTagTextColor`, `genreTagBackgroundColor`,
  `infoTagVariant`, …) merge with `||` — an empty string on the item falls through to the input.

## Examples

### List Layout with Metadata

```html
<ntv-thumbnail-item
  [item]="item"
  layout="list"
  [showMetadata]="true"
  [showFileSize]="true"
  [showModified]="true"
/>
```

### Selectable Grid Item

```html
<ntv-thumbnail-item
  [item]="item"
  [selectable]="true"
  [(selected)]="item.selected"
  (selectionToggle)="onSelect($event)"
/>
```

Selection can also be driven externally — useful when it must survive filtering or searching —
by passing a set of ids instead of the two-way binding:

```html
<ntv-thumbnail-item [item]="item" [selectable]="true" [selectedIds]="selectedIds()" />
```

An item renders as selected when either source says so.

### Channel Variant

```html
<ntv-thumbnail-item
  [item]="channelItem"
  size="channel-md"
  variant="channel"
/>
```

### Stats Row

```html
<ntv-thumbnail-item
  [item]="playlistItem"
  [showTotalMins]="true"
  [showTotalContents]="true"
  totalMins="34 mins"
  totalContents="13 Contents"
/>
```

### Info Tag

```html
<ntv-thumbnail-item
  [item]="item"
  [showThumbnailInfoTag]="true"
  infoTagVariant="entertainment"
  infoTagText="Series"
  infoTagBorderRadius="full"
/>
```

Use `infoTagVariant="custom"` with `infoTagTextColor` / `infoTagBackgroundColor` for colors
outside the presets.

### Genre Tag

```html
<ntv-thumbnail-item
  [item]="item"
  [showGenreTag]="true"
  genreTagText="Action"
  genreTagBackgroundColor="#B82A2A"
  genreTagTextColor="#FFFFFF"
/>
```

### Action Buttons and Context Menu

```html
<ntv-thumbnail-item
  [item]="item"
  [showActionButtons]="true"
  [eyeIconVisible]="true"
  [menuOptionVisible]="true"
  [showFavoriteIcon]="true"
  [showEditButton]="true"
  [showDeleteButton]="true"
  (viewClick)="preview($event)"
  (favoriteClick)="toggleFavorite($event)"
  (editClick)="edit($event)"
  (deleteClick)="remove($event)"
  (copyClick)="copy($event)"
  (downloadClick)="download($event)"
/>
```

Standalone, the item renders its own context menu from `actions` on right-click or on the
more-options button. Inside `ntv-thumbnail-gallery` the gallery sets `isInsideGallery` and owns
the menu instead. Pass `[disableRightClick]="true"` to suppress it entirely; the menu is also
skipped while the item is selected.
