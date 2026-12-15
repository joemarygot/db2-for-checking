# Timepicker Component Usage Examples

The `ntv-timepicker` component is a comprehensive and flexible scrollable timepicker that provides extensive customization and form integration capabilities.

## Data Format

**Important**: The timepicker component returns `TimeValue` objects, not strings. The data structure is:

```typescript
interface TimeValue {
  hours: number; // 0-23 (always 24-hour internally)
  minutes: number; // 0-59
  seconds?: number; // 0-59 (only if showSeconds is true)
}
```

### Examples of Returned Data:

```typescript
// User selects 2:30 PM in 12-hour format
// Returns: { hours: 14, minutes: 30 }

// User selects 9:15 AM in 24-hour format
// Returns: { hours: 9, minutes: 15 }

// User selects 14:30:45 with seconds enabled
// Returns: { hours: 14, minutes: 30, seconds: 45 }

// No selection
// Returns: null
```

## Basic Usage

### Simple Timepicker

```typescript
// Component
import { TimeValue } from '@your-lib/component-pantry';

export class MyComponent {
  selectedTime: TimeValue | null = null;

  onTimeChanged(time: TimeValue | null) {
    this.selectedTime = time;

    if (time) {
      console.log('Selected time:', time);
      console.log(`Hours: ${time.hours}, Minutes: ${time.minutes}`);

      // Convert to Date object
      const date = new Date();
      date.setHours(time.hours, time.minutes, time.seconds || 0);
      console.log('Date object:', date);
    } else {
      console.log('No time selected');
    }
  }
}
```

```html
<ntv-timepicker format="24h" label="Meeting Time" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>
```

### Timepicker with Config Object (Recommended)

```typescript
// Component
import { TimeValue, TimePickerConfig } from '@your-lib/component-pantry';

export class MyComponent {
  selectedTime: TimeValue | null = null;

  timeConfig: TimePickerConfig = {
    format: '12h',
    showSeconds: false,
    required: true,
    size: 'md',
    variant: 'default',
    borderRadius: 'md',

    step: 15, // 15-minute intervals
  };

  onTimeChanged(time: TimeValue | null) {
    this.selectedTime = time;

    if (time) {
      // Format for display
      const displayTime = this.formatTimeForDisplay(time);
      console.log('Display time:', displayTime);
    }
  }

  private formatTimeForDisplay(time: TimeValue): string {
    const hours = time.hours.toString().padStart(2, '0');
    const minutes = time.minutes.toString().padStart(2, '0');
    const seconds = time.seconds ? `:${time.seconds.toString().padStart(2, '0')}` : '';

    return `${hours}:${minutes}${seconds}`;
  }
}
```

```html
<ntv-timepicker [config]="timeConfig" label="Meeting Time" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>
```

## Time Formats

### 24-Hour Format

```typescript
// Component
export class MyComponent {
  onTimeChanged(time: TimeValue | null) {
    if (time) {
      // time.hours will be 0-23
      console.log(`24h time: ${time.hours}:${time.minutes.toString().padStart(2, '0')}`);
    }
  }
}
```

```html
<ntv-timepicker format="24h" label="24-Hour Format" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>
```

### 12-Hour Format

> **Note**: In 12-hour mode, the component displays AM/PM but internally stores hours as 0-23. For example, 2:30 PM is stored as `{ hours: 14, minutes: 30 }`.

```typescript
// Component
export class MyComponent {
  onTimeChanged(time: TimeValue | null) {
    if (time) {
      // Convert 24h to 12h display
      const isPM = time.hours >= 12;
      const displayHours = time.hours === 0 ? 12 : time.hours > 12 ? time.hours - 12 : time.hours;
      const ampm = isPM ? 'PM' : 'AM';

      console.log(`12h display: ${displayHours}:${time.minutes.toString().padStart(2, '0')} ${ampm}`);
      console.log(`Internal 24h: ${time.hours}:${time.minutes.toString().padStart(2, '0')}`);
    }
  }
}
```

```html
<ntv-timepicker format="12h" label="12-Hour Format" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>
```

### With Seconds

```typescript
// Component
export class MyComponent {
  onTimeChanged(time: TimeValue | null) {
    if (time && time.seconds !== undefined) {
      console.log(`Time with seconds: ${time.hours}:${time.minutes}:${time.seconds}`);
    }
  }
}
```

```html
<ntv-timepicker format="24h" [showSeconds]="true" label="Time with Seconds" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>
```

## Sizes

### Small Size

```html
<ntv-timepicker size="sm" label="Small Timepicker" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>
```

### Medium Size (Default)

```html
<ntv-timepicker size="md" label="Medium Timepicker" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>
```

### Large Size

```html
<ntv-timepicker size="lg" label="Large Timepicker" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>
```

## Variants

### Default Variant

```html
<ntv-timepicker variant="default" label="Default Variant" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>
```

### Custom Color

```html
<ntv-timepicker variant="#8B5CF6" label="Custom Purple" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>
```

## Form Integration

### Reactive Forms

```typescript
// Component
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { TimeValue } from '@your-lib/component-pantry';

export class MyComponent {
  timeForm: FormGroup;

  constructor(private fb: FormBuilder) {
    this.timeForm = this.fb.group({
      meetingTime: [null, Validators.required],
      startTime: [null],
      endTime: [null],
    });
  }

  onSubmit() {
    if (this.timeForm.valid) {
      const formValues = this.timeForm.value;
      console.log('Form values:', formValues);

      // Access the TimeValue objects
      const meetingTime: TimeValue = formValues.meetingTime;
      const startTime: TimeValue = formValues.startTime;
      const endTime: TimeValue = formValues.endTime;

      console.log('Meeting time:', meetingTime);
      console.log('Start time:', startTime);
      console.log('End time:', endTime);
    }
  }
}
```

```html
<form [formGroup]="timeForm" (ngSubmit)="onSubmit()">
  <ntv-timepicker formControlName="meetingTime" label="Meeting Time" format="12h" [required]="true"> </ntv-timepicker>

  <ntv-timepicker formControlName="startTime" label="Start Time" format="24h"> </ntv-timepicker>

  <ntv-timepicker formControlName="endTime" label="End Time" format="24h"> </ntv-timepicker>

  <button type="submit">Submit</button>
</form>
```

## Validation and Error Handling

### Required Field with Error

```typescript
// Component
export class MyComponent {
  timeConfig: TimePickerConfig = {
    format: '12h',
    required: true,
    size: 'md',
    variant: 'default',
  };

  onTimeChanged(time: TimeValue | null) {
    if (!time) {
      // Handle validation error
      console.log('Time is required');
    } else {
      console.log('Valid time selected:', time);
    }
  }
}
```

```html
<ntv-timepicker [config]="timeConfig" label="Required Time" error="Please select a time" [showError]="true" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>
```

### Forced Error State

> **Note**: `isError` forces the red border/text error styling independent of the `error` message. Use it to mirror an external/form validation state. `error` + `showError` displays a message; `isError` only toggles the visual error state.

```html
<ntv-timepicker label="Required Time" [isError]="form.invalid" error="Please select a time" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>
```

### With Info Text

```html
<ntv-timepicker format="12h" label="Appointment Time" info="Please select a time during business hours (9 AM - 5 PM)" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>
```

## Time Constraints

### Min/Max Time

```typescript
// Component
export class MyComponent {
  businessHoursConfig: TimePickerConfig = {
    format: '12h',
    minTime: { hours: 9, minutes: 0 }, // 9:00 AM
    maxTime: { hours: 17, minutes: 0 }, // 5:00 PM
    step: 15, // 15-minute intervals
  };

  onTimeChanged(time: TimeValue | null) {
    if (time) {
      // Validate business hours
      const isWithinHours = time.hours >= 9 && time.hours <= 17;
      console.log('Within business hours:', isWithinHours);
    }
  }
}
```

```html
<ntv-timepicker [config]="businessHoursConfig" label="Business Hours" info="Select a time between 9 AM and 5 PM" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>
```

### Step Intervals

```html
<!-- 30-minute intervals -->
<ntv-timepicker format="12h" [step]="30" label="30-Minute Intervals" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>

<!-- 5-minute intervals -->
<ntv-timepicker format="24h" [step]="5" label="5-Minute Intervals" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>
```

## Event Handling

```typescript
// Component
export class MyComponent {
  onTimeChanged(time: TimeValue | null) {
    console.log('Time changed:', time);

    if (time) {
      // Process the time value
      this.processTimeSelection(time);
    }
  }

  onPickerOpened() {
    console.log('Timepicker opened');
  }

  onPickerClosed() {
    console.log('Timepicker closed');
  }

  private processTimeSelection(time: TimeValue) {
    // Convert to minutes for calculations
    const totalMinutes = time.hours * 60 + time.minutes;
    console.log('Total minutes:', totalMinutes);

    // Convert to Date object
    const date = new Date();
    date.setHours(time.hours, time.minutes, time.seconds || 0);
    console.log('Date object:', date);
  }
}
```

```html
<ntv-timepicker format="24h" label="Event Handling" (timeChanged)="onTimeChanged($event)" (opened)="onPickerOpened()" (closed)="onPickerClosed()"> </ntv-timepicker>
```

## Accessibility Features

The timepicker component includes built-in accessibility features:

- **ARIA labels**: Proper labeling for screen readers
- **Keyboard navigation**: Full keyboard support for time selection
- **Focus management**: Automatic focus handling
- **Screen reader support**: Semantic HTML structure

### With Title and ID

```html
<ntv-timepicker id="meeting-time-picker" title="Team Meeting" label="Meeting Time" format="12h" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>
```

## Border Radius Options

```html
<!-- No border radius -->
<ntv-timepicker borderRadius="none" label="No Border Radius" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>

<!-- Small border radius -->
<ntv-timepicker borderRadius="sm" label="Small Border Radius" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>

<!-- Medium border radius (default) -->
<ntv-timepicker borderRadius="md" label="Medium Border Radius" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>

<!-- Large border radius -->
<ntv-timepicker borderRadius="lg" label="Large Border Radius" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>

<!-- Extra large border radius -->
<ntv-timepicker borderRadius="xl" label="Extra Large Border Radius" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>
```

## Disabled State

```html
<ntv-timepicker [disabledInput]="true" label="Disabled Timepicker"> </ntv-timepicker>
```

## Border

> **Note**: `border` is a config-only option. When `true`, renders a visible border around the timepicker.

```typescript
borderConfig: TimePickerConfig = {
  format: '24h',
  border: true,
};
```

```html
<ntv-timepicker [config]="borderConfig" label="Bordered Timepicker"> </ntv-timepicker>
```

## Display-Only Mode

> **Note**: `display` is a config-only option. When `true`, the timepicker renders read-only — the dropdown will not open and values cannot be edited. Use for showing a time value without allowing changes.

```typescript
displayConfig: TimePickerConfig = {
  format: '12h',
  display: true,
};
```

```html
<ntv-timepicker [config]="displayConfig" label="Read-Only Time"> </ntv-timepicker>
```

## Custom Dimensions

> **Note**: `width`, `height`, and `textSize` are config-only options, all in pixels. They override the size-variant defaults. When `height` is set without `textSize`, the text size is inferred from the height.

```typescript
customSizeConfig: TimePickerConfig = {
  format: '24h',
  width: 140, // overall picker width in px
  height: 48, // control + option height in px
  textSize: 18, // selected digits / separator / period size in px
};
```

```html
<ntv-timepicker [config]="customSizeConfig" label="Custom Sized Timepicker"> </ntv-timepicker>
```

## Complete Example

```typescript
// Component
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { TimeValue, TimePickerConfig } from '@your-lib/component-pantry';

export class MeetingSchedulerComponent {
  meetingForm: FormGroup;
  selectedStartTime: TimeValue | null = null;
  selectedEndTime: TimeValue | null = null;

  startTimeConfig: TimePickerConfig = {
    format: '12h',
    required: true,
    size: 'md',
    variant: 'default',
    minTime: { hours: 9, minutes: 0 },
    maxTime: { hours: 17, minutes: 0 },
    step: 15,
  };

  endTimeConfig: TimePickerConfig = {
    format: '12h',
    required: true,
    size: 'md',
    variant: 'default',
    minTime: { hours: 9, minutes: 0 },
    maxTime: { hours: 17, minutes: 0 },
    step: 15,
  };

  constructor(private fb: FormBuilder) {
    this.meetingForm = this.fb.group({
      startTime: [null, Validators.required],
      endTime: [null, Validators.required],
    });
  }

  onStartTimeChanged(time: TimeValue | null) {
    this.selectedStartTime = time;

    if (time) {
      // Update end time constraints
      this.endTimeConfig = {
        ...this.endTimeConfig,
        minTime: time,
      };

      console.log('Start time set:', time);
    }
  }

  onEndTimeChanged(time: TimeValue | null) {
    this.selectedEndTime = time;

    if (time) {
      console.log('End time set:', time);
    }
  }

  onSubmit() {
    if (this.meetingForm.valid) {
      const formValues = this.meetingForm.value;
      console.log('Meeting scheduled:', formValues);

      // Calculate duration
      if (formValues.startTime && formValues.endTime) {
        const duration = this.calculateDuration(formValues.startTime, formValues.endTime);
        console.log('Meeting duration:', duration, 'minutes');
      }
    }
  }

  private calculateDuration(start: TimeValue, end: TimeValue): number {
    const startMinutes = start.hours * 60 + start.minutes;
    const endMinutes = end.hours * 60 + end.minutes;
    return endMinutes - startMinutes;
  }
}
```

```html
<!-- Template -->
<div class="meeting-scheduler">
  <h2>Schedule Meeting</h2>

  <form [formGroup]="meetingForm" (ngSubmit)="onSubmit()">
    <div class="time-inputs">
      <ntv-timepicker formControlName="startTime" [config]="startTimeConfig" title="Team Meeting" label="Start Time" info="Select a start time during business hours" (timeChanged)="onStartTimeChanged($event)"> </ntv-timepicker>

      <ntv-timepicker formControlName="endTime" [config]="endTimeConfig" title="Team Meeting" label="End Time" info="Select an end time after start time" (timeChanged)="onEndTimeChanged($event)"> </ntv-timepicker>
    </div>

    <button type="submit" [disabled]="!meetingForm.valid">Schedule Meeting</button>
  </form>
</div>
```

## Data Processing Examples

### Converting TimeValue to Different Formats

```typescript
export class TimeProcessingComponent {
  // Convert TimeValue to display string
  formatTimeForDisplay(time: TimeValue, format: '12h' | '24h' = '24h'): string {
    if (format === '12h') {
      const isPM = time.hours >= 12;
      const displayHours = time.hours === 0 ? 12 : time.hours > 12 ? time.hours - 12 : time.hours;
      const ampm = isPM ? 'PM' : 'AM';
      return `${displayHours}:${time.minutes.toString().padStart(2, '0')} ${ampm}`;
    } else {
      return `${time.hours.toString().padStart(2, '0')}:${time.minutes.toString().padStart(2, '0')}`;
    }
  }

  // Convert TimeValue to total minutes
  timeToMinutes(time: TimeValue): number {
    return time.hours * 60 + time.minutes;
  }

  // Convert TimeValue to Date object
  timeToDate(time: TimeValue): Date {
    const date = new Date();
    date.setHours(time.hours, time.minutes, time.seconds || 0);
    return date;
  }

  // Convert TimeValue to ISO string
  timeToISOString(time: TimeValue): string {
    const date = this.timeToDate(time);
    return date.toISOString();
  }

  // Calculate duration between two times
  calculateDuration(start: TimeValue, end: TimeValue): number {
    const startMinutes = this.timeToMinutes(start);
    const endMinutes = this.timeToMinutes(end);
    return endMinutes - startMinutes;
  }
}
```

## Best Practices

1. **Use Config Objects**: For complex configurations, use the `config` input instead of individual properties
2. **Handle Events**: Always handle `timeChanged` events to update your component state
3. **Type Safety**: Use TypeScript interfaces for proper type checking
4. **Accessibility**: Ensure proper labeling and ARIA attributes
5. **Validation**: Use form validation for required fields
6. **Time Constraints**: Set appropriate min/max times for business logic
7. **Step Intervals**: Choose appropriate step values for your use case
8. **Error Handling**: Provide clear error messages and validation feedback
9. **Responsive Design**: Consider different screen sizes when choosing timepicker size
10. **Form Integration**: Use reactive forms for complex form scenarios
11. **Performance**: Use OnPush change detection for better performance
12. **Data Processing**: Always validate and process TimeValue objects before using them

## Configuration Options

### Individual Properties

```html
<ntv-timepicker format="12h" [showSeconds]="false" [required]="true" size="md" variant="default" borderRadius="md" label="Meeting Time" title="Team Meeting" info="Select a time during business hours" error="Please select a valid time" [showError]="true" [isError]="false" [disabledInput]="false" [step]="15" id="meeting-time" [minTime]="{ hours: 9, minutes: 0 }" [maxTime]="{ hours: 17, minutes: 0 }" (timeChanged)="onTimeChanged($event)" (opened)="onOpened()" (closed)="onClosed()"> </ntv-timepicker>
```

> **Note**: `border`, `display`, `width`, `height`, and `textSize` are only available through the `config` object — they have no individual property inputs.

### Config Object (Recommended)

```typescript
const timeConfig: TimePickerConfig = {
  format: '12h',
  showSeconds: false,
  required: true,
  size: 'md',
  variant: 'default',
  borderRadius: 'md',
  step: 15,
  minTime: { hours: 9, minutes: 0 },
  maxTime: { hours: 17, minutes: 0 },
  border: false, // config-only: visible border
  display: false, // config-only: read-only mode
  isError: false, // forced error state
  // Optional pixel overrides (config-only):
  // width: 140,
  // height: 48,
  // textSize: 18,
};
```

```html
<ntv-timepicker [config]="timeConfig" label="Meeting Time" title="Team Meeting" info="Select a time during business hours" (timeChanged)="onTimeChanged($event)"> </ntv-timepicker>
```

## Common Use Cases

### Meeting Scheduler

```typescript
const meetingConfig: TimePickerConfig = {
  format: '12h',
  required: true,
  size: 'md',
  variant: 'default',
  minTime: { hours: 9, minutes: 0 },
  maxTime: { hours: 17, minutes: 0 },
  step: 15,
};
```

### Appointment Booking

```typescript
const appointmentConfig: TimePickerConfig = {
  format: '12h',
  required: true,
  size: 'md',
  variant: 'default',
  step: 30,
};
```

### Time Tracking

```typescript
const timeTrackingConfig: TimePickerConfig = {
  format: '24h',
  showSeconds: true,
  required: true,
  size: 'md',
  variant: 'default',
  step: 1,
};
```

### Alarm Setting

```typescript
const alarmConfig: TimePickerConfig = {
  format: '12h',
  required: true,
  size: 'md',
  variant: 'default',
  step: 5,
};
```
