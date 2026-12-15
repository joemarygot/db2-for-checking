# Template Component - Consumer Guide

`ntv-template` renders a layout of positioned zones. Each zone can host a playlist,
whose content items cycle automatically based on their type/duration.

## Basic Usage

```html
<ntv-template
  [zones]="zones"
  [availablePlaylists]="playlists"
  (zoneSelected)="onZoneSelected($event)"
/>
```

## Inputs

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `zones` | `ZoneData[]` | `undefined` | Zone layout configuration array |
| `availablePlaylists` | `Playlist[]` | `[]` | Playlists assignable to zones (matched by `playlistId`) |
| `showZoneInfo` | `boolean` | `false` | Show zone info overlay on each zone |
| `showHoverEffects` | `boolean` | `true` | Enable hover/selection highlight on zones |

## Outputs

| Output | Type | Description |
|--------|------|-------------|
| `zoneSelected` | `string` | Emits selected zone's `id` (falls back to `name`). Re-clicking a selected zone deselects it internally but emits nothing |

## ZoneData Shape

```typescript
interface ZoneData {
  name: string;              // Zone display name
  xPos: number;              // Left offset
  yPos: number;              // Top offset
  width: number;             // Zone width
  height: number;            // Zone height
  zIndex: number;            // Stacking order
  backgroundColor: string;   // Zone background
  containerWidth: number;    // Parent container width (for relative positioning)
  containerHeight: number;   // Parent container height
  playlistId?: string;       // Assigned playlist id (resolved from availablePlaylists)
  id?: string;               // Stable unique id (emitted on select)
}
```

## Playlist Shape

```typescript
interface Playlist {
  id: string;
  name: string;
  description?: string;
  createdAt?: Date;
  contents: PlaylistContent[];
}

interface PlaylistContent {
  id: string;
  title: string;
  type: 'IMAGE' | 'VIDEO' | 'TEXT' | 'FEED' | 'FILLER';
  src: string;
  thumbnail?: string;
  duration?: number;   // Seconds
  content?: string;
}
```

> Content cycling: zones with a multi-item playlist auto-advance. Duration per item
> is seconds — IMAGE defaults 2s, TEXT 5s, VIDEO reads metadata (fallback 10s).

## Examples

### Basic Zone Layout

```typescript
export class MyComponent {
  zones: ZoneData[] = [
    {
      id: 'zone-1', name: 'Header',
      xPos: 0, yPos: 0, width: 1920, height: 200, zIndex: 1,
      backgroundColor: '#111827',
      containerWidth: 1920, containerHeight: 1080,
      playlistId: 'pl-1',
    },
    {
      id: 'zone-2', name: 'Main',
      xPos: 0, yPos: 200, width: 1344, height: 880, zIndex: 1,
      backgroundColor: '#1f2937',
      containerWidth: 1920, containerHeight: 1080,
      playlistId: 'pl-2',
    },
  ];

  playlists: Playlist[] = [
    {
      id: 'pl-1', name: 'Morning News',
      contents: [
        { id: 'c1', title: 'Intro', type: 'IMAGE', src: '/assets/intro.jpg', duration: 4 },
        { id: 'c2', title: 'Clip', type: 'VIDEO', src: '/assets/clip.mp4' },
      ],
    },
    {
      id: 'pl-2', name: 'Highlights',
      contents: [
        { id: 'c3', title: 'Banner', type: 'IMAGE', src: '/assets/banner.jpg', duration: 6 },
      ],
    },
  ];

  selectedZone = signal<string | null>(null);

  onZoneSelected(zoneId: string) {
    this.selectedZone.set(zoneId);
  }
}
```

```html
<ntv-template
  [zones]="zones"
  [availablePlaylists]="playlists"
  [showZoneInfo]="true"
  (zoneSelected)="onZoneSelected($event)"
/>
```

### Without Hover Effects

```html
<ntv-template
  [zones]="zones"
  [showHoverEffects]="false"
/>
```
