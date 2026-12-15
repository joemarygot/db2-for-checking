import { DEALER_LICENSE_ACTION_BY_NAME } from './single-dealer-license-actions.constants';

describe('DEALER_LICENSE_ACTION_BY_NAME', () => {
    it('[NTV-566 E7] maps the three menu names to their actions', () => {
        expect(DEALER_LICENSE_ACTION_BY_NAME['Screenshot']).toBe('screenshot');
        expect(DEALER_LICENSE_ACTION_BY_NAME['Reboot Pi']).toBe('reboot-pi');
        expect(DEALER_LICENSE_ACTION_BY_NAME['Reboot Player']).toBe('reboot-player');
    });

    it('[NTV-566 E7] gives nothing for a name that is not listed', () => {
        expect(DEALER_LICENSE_ACTION_BY_NAME['Reboot Pie']).toBeUndefined();
        expect(DEALER_LICENSE_ACTION_BY_NAME['delete']).toBeUndefined();
    });
});
