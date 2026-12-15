/** Core Imports */
import { AssignDemoScreenDto } from '@core/services/demo-screens/demo-screens.interfaces';

/** Local Imports */
import { MockRequest, MockRoute } from './mock-backend.types';
import { list, single } from './mock-backend.util';
import { assignDemoScreen, MOCK_DEMO_SCREENS, MockDemoScreen } from './playlists.mock';

/** Mock routes for demo screens. */
export const DEMO_SCREENS_MOCK_ROUTES: MockRoute[] = [
    {
        method: 'GET',
        path: '/api/demo-screens',
        handler: () =>
            list(
                MOCK_DEMO_SCREENS.map(
                    ({ plan: _plan, ...demoScreen }: MockDemoScreen) => demoScreen,
                ),
            ),
    },
    {
        method: 'POST',
        path: '/api/licenses/:id/demo-screen',
        handler: (req: MockRequest) => {
            const demo: MockDemoScreen | null = assignDemoScreen(
                req.params['id'],
                (req.body as AssignDemoScreenDto).demoScreenId,
            );
            return single({
                screenName: demo?.name ?? '—',
                screenTemplate: demo?.templateName ?? '—',
                screenPlaylists: demo?.plan ?? [],
                isDemoScreen: !!demo,
                demoScreenId: demo?.demoScreenId ?? null,
            });
        },
    },
];
