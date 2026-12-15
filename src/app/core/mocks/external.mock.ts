/** Core Imports */
import { ApiChatbotResponse } from '@core/services/chatbot/chatbot.interfaces';
import { ApiTimezoneDbResponse } from '@core/services/timezone/timezone.interfaces';

/** Local Imports */
import { MockRoute } from './mock-backend.types';
import { makeId } from './mock-backend.util';

/** Hosts of third-party services the mock backend answers instead of the network. */
export const MOCK_EXTERNAL_HOSTS: string[] = [
    'n8n.n-compass.online',
    'api.timezonedb.com',
    'cdn.filestackcontent.com',
    'nominatim.openstreetmap.org',
];

/** Canned chatbot reply returned for every message. */
const MOCK_CHATBOT_REPLY: ApiChatbotResponse[] = [
    {
        success: false,
        type: 'out_of_scope',
        count: 0,
        query_summary: '',
        data: [],
        message: 'This is a demo build, so I can only give canned answers.',
        reason: 'demo_mode',
        query: '',
    },
];

/** Canned TimezoneDB lookup returned for every position. */
const MOCK_TIMEZONE_RESPONSE: ApiTimezoneDbResponse = {
    status: 'OK',
    message: '',
    zoneName: 'America/Chicago',
    abbreviation: 'CST',
    nextAbbreviation: 'CDT',
    gmtOffset: -21600,
    countryCode: 'US',
    countryName: 'United States',
    regionName: 'Illinois',
    cityName: 'Chicago',
};

/** Mock routes for third-party services reached through `HttpClient`. */
export const EXTERNAL_MOCK_ROUTES: MockRoute[] = [
    {
        method: 'POST',
        path: '/webhook/:workflowId/chat',
        handler: (): ApiChatbotResponse[] => MOCK_CHATBOT_REPLY,
    },
    {
        method: 'GET',
        path: '/v2.1/get-time-zone',
        handler: (): ApiTimezoneDbResponse => MOCK_TIMEZONE_RESPONSE,
    },
    {
        method: 'GET',
        path: '/:apiKey/:operation/:handle',
        handler: (req): Record<string, unknown> =>
            req.params['operation'].startsWith('video_status')
                ? { status: 'completed', data: { encoding_progress: 100 } }
                : { uuid: makeId(), status: 'started' },
    },
    {
        method: 'GET',
        path: '/reverse',
        handler: (): Record<string, unknown> => ({
            address: { state: 'Illinois', city: 'Chicago', country: 'United States' },
        }),
    },
];
