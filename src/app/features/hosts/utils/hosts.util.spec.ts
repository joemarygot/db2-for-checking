/** Local Imports */
import { toHostLicenseLabel, toRebootResultModal } from './hosts.util';

describe('hosts.util', () => {
    describe('toHostLicenseLabel', () => {
        it('uses the singular noun for one license', () => {
            expect(toHostLicenseLabel(1)).toBe('1 license');
        });

        it('uses the plural noun otherwise', () => {
            expect(toHostLicenseLabel(0)).toBe('0 licenses');
            expect(toHostLicenseLabel(3)).toBe('3 licenses');
        });
    });

    describe('toRebootResultModal', () => {
        const ack = { reqId: 'req-1', message: 'ok' };

        it('reports success when every license was dispatched', () => {
            expect(toRebootResultModal(2, { ack, skipped: [] })).toEqual({
                type: 'success',
                title: 'Reboot Sent',
                message: 'Reboot sent to 2 licenses.',
            });
        });

        it('warns when some licenses were skipped', () => {
            const result = toRebootResultModal(3, {
                ack,
                skipped: [{ licenseId: 'l-3', reason: 'not an AirWave device' }],
            });

            expect(result.type).toBe('warning');
            expect(result.title).toBe('Reboot Partially Sent');
            expect(result.message).toBe(
                'Reboot sent to 2 licenses. 1 license skipped without a supported player.',
            );
        });

        it('reports an error when every license was skipped', () => {
            const result = toRebootResultModal(1, {
                skipped: [{ licenseId: 'l-1', reason: 'not an AirWave device' }],
            });

            expect(result.type).toBe('error');
            expect(result.title).toBe('Reboot Not Sent');
            expect(result.message).toContain('1 license skipped');
        });
    });
});
