/** One step of the link device tutorial and the second of the video where it starts. */
export interface LinkDeviceTutorialStep {
    /** Label shown in the stepper. */
    label: string;
    /** Second of the video where the step starts. */
    startSeconds: number;
}

/** Path to the tutorial video. */
export const LINK_DEVICE_TUTORIAL_VIDEO: string = 'assets/tutorials/link-device-airwave.mp4';

/** Steps of the link device tutorial, in order. */
export const LINK_DEVICE_TUTORIAL_STEPS: LinkDeviceTutorialStep[] = [
    { label: 'Open AirWave App', startSeconds: 0 },
    { label: 'Setup', startSeconds: 10 },
    { label: 'Connect Device', startSeconds: 23 },
    { label: 'Add Wi-Fi', startSeconds: 41 },
    { label: 'Select License', startSeconds: 48 },
];

/** Width of the tutorial modal. */
export const LINK_DEVICE_TUTORIAL_MODAL_WIDTH: string = '1156px';
