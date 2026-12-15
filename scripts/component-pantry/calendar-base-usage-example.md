# Calendar Base Component - Consumer Guide

`ntv-calendar-base` renders the base calendar layout (month/week/day views) and
displays typed data — events, host installations, leaves, or attendance. Styling and
cell rendering vary by `calendarType`. Navigation, year picker, view switching, and
legends are built in.

## Basic Usage

```html
<ntv-calendar-base
  [calendarType]="'event'"
  [data]="events"
  (onDayClick)="handleDayClick($event)"
/>
```

```typescript
import { CalendarTypes, CalendarData } from '@ntv360/component-pantry';

export class MyComponent {
  events: CalendarData[] = [
    {
      type: CalendarTypes.EVENT,
      id: 'e1',
      title: 'Team Sync',
      date: new Date(),
      startTime: '09:00',
      endTime: '10:00',
      bgColor: '#3B82F6',
    },
  ];

  handleDayClick(e: { payload: CalendarData[]; dateClicked: Date; isForAddEvent: boolean }) {
    console.log(e.dateClicked, e.payload, e.isForAddEvent);
  }
}
```

## Inputs

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `calendarType` | `CalendarTypes` | `CalendarTypes.DEFAULT` | Data/render mode: `default \| event \| host-installation \| leave \| attendance` |
| `data` | `CalendarData[]` | `[]` | Items to render (union type — see below) |
| `calendarConfig` | `CalendarConfig` | `{}` | Custom color overrides (color only, not layout) |
| `isLoading` | `boolean` | `false` | Show loading state |
| `showYearPicker` | `boolean` | `true` | Enable year picker |
| `showCalendarLegends` | `boolean` | `false` | Show legends bar (also requires non-empty `calendarLegends`) |
| `calendarLegends` | `Record<string, string>[]` | `[]` | Legend entries as `{ name: color }` objects |

> Legends auto-disable: if `showCalendarLegends` is `true` but `calendarLegends` is
> empty, legends stay hidden.

## Outputs

| Output | Type | Description |
|--------|------|-------------|
| `onDayClick` | `{ payload: CalendarData[]; dateClicked: Date; isForAddEvent: boolean }` | Emitted on day-cell click. Suppressed when the cell has no data unless `isForAddEvent` (event calendar `+` button) |

## CalendarTypes

```typescript
enum CalendarTypes {
  DEFAULT          = 'default',
  EVENT            = 'event',
  HOST_INSTALLATION = 'host-installation',
  LEAVE            = 'leave',
  ATTENDANCE       = 'attendance',
}
```

## CalendarData Shapes

`CalendarData = Event | HostInstallation | Leave | Attendance`. Pick the shape
matching `calendarType`.

### Event

```typescript
interface Event {
  type?: CalendarTypes.EVENT;
  id: string;
  title: string;
  description?: string;
  date: Date;
  bgColor?: string;
  isAllDay?: boolean;
  startTime?: string;   // 'HH:mm'
  endTime?: string;     // 'HH:mm'
}
```

### HostInstallation

```typescript
interface HostInstallation {
  type?: CalendarTypes.HOST_INSTALLATION;
  id?: string;
  date: Date;
  licenses: string[];
  licenseColors?: { [licenseId: string]: string };
  bgColor?: string;     // Deprecated — use licenseColors
}
```

### Leave

```typescript
interface Leave {
  type?: CalendarTypes.LEAVE;
  id: number;
  employeeName: string;
  leaveType:
    | 'Vacation Leave' | 'Personal Leave' | 'Sick Leave'
    | 'Maternity Leave' | 'Paternity Leave' | 'Bereavement Leave';
  startDate: string;    // 'YYYY-MM-DD'
  endDate: string;      // 'YYYY-MM-DD'
  status: 'approved' | 'pending' | 'rejected';
}
```

### Attendance

```typescript
interface Attendance {
  type?: CalendarTypes.ATTENDANCE;
  id: number;
  employeeName: string;
  attendanceType: 'Present' | 'Late' | 'Absent' | 'Leave';
  date: string;         // 'YYYY-MM-DD'
  timeIn?: string;      // 'HH:mm'
  timeOut?: string;     // 'HH:mm'
}
```

## Color Config

`calendarConfig` overrides default colors. Unset keys fall back to defaults
(`color: #8dcb2c`, `bgColor: #fff`, `hover-md: #EEF7DF`).

```typescript
interface CalendarConfig {
  colorConfig?: {
    color: string;
    bgColor: string;
    opacityColors: {
      'hover-sm'?: string;
      'hover-md'?: string;   // primary hover background
      'hover-lg'?: string;
      'hover-xl'?: string;
      'hover-2xl'?: string;
    };
  };
}
```

## Examples

### Leave Calendar with Legends

```typescript
export class MyComponent {
  leaves: CalendarData[] = [
    {
      type: CalendarTypes.LEAVE,
      id: 1,
      employeeName: 'Jane Cruz',
      leaveType: 'Sick Leave',
      startDate: '2026-07-14',
      endDate: '2026-07-15',
      status: 'approved',
    },
  ];

  legends = [
    { 'Sick Leave': '#26A69A' },
    { 'Vacation Leave': '#095AF3' },
    { 'Personal Leave': '#8E0064' },
  ];
}
```

```html
<ntv-calendar-base
  [calendarType]="'leave'"
  [data]="leaves"
  [showCalendarLegends]="true"
  [calendarLegends]="legends"
/>
```

### Attendance Calendar

```html
<ntv-calendar-base
  [calendarType]="'attendance'"
  [data]="attendanceRecords"
  [showYearPicker]="false"
/>
```

### Custom Colors + Loading

```html
<ntv-calendar-base
  [calendarType]="'event'"
  [data]="events"
  [isLoading]="loading()"
  [calendarConfig]="{
    colorConfig: {
      color: '#1e40af',
      bgColor: '#ffffff',
      opacityColors: { 'hover-md': '#dbeafe' }
    }
  }"
  (onDayClick)="handleDayClick($event)"
/>
```

## Notes

- Default view is `month`; users switch to `week` / `day` via the built-in view switcher.
- The component provides its own `CalendarService` — each instance manages its own state.
- Cell clicks on empty cells are ignored unless triggered by the event-calendar add (`+`) button (`isForAddEvent: true`).
