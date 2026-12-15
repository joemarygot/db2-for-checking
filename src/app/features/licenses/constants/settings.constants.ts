import { SettingsList } from '../components/interface';

export const SETTINGS_LIST: SettingsList[] = [
    {
        label: 'Enable Scheduled Screenshot',
        value: 'scheduledScreenshot',
        description:
            'For players with limited internet data, Disabling this feature is recommended. Manual screenshot will still be available of use.',
        enabled: false,
    },
    {
        label: 'Enable Speedtest',
        value: 'speedtest',
        description:
            'Internet Speedtest uses almost 200MB of internet data. For players with limited internet data, disabling this feature is recommended.',
        enabled: false,
    },
    {
        label: 'Enable Email Settings',
        value: 'emailSettings',
        description:
            'Allows the dealer to receive EMAIL notifications from this license when the device is offline.',
        enabled: false,
    },
    {
        label: 'Display Control Settings',
        value: 'displayControlSettings',
        description:
            'Allows the player to control the TV display based on the business hour schedule.',
        enabled: false,
    },
    {
        label: 'Enable Notification Settings',
        value: 'notificationSettings',
        description:
            'Allows the dealer to receive ALERT notifications from this license when the device is offline.',
        enabled: false,
    },
    {
        label: 'Enable Resource Log Sending',
        value: 'resourceLogSending',
        description:
            "This will send the player's CPU and RAM average usage every 2 hours. Requires data usage, toggle off to disable.",
        enabled: false,
    },
];
