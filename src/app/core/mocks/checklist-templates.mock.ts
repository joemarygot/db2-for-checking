/** Core Imports */
import {
    ApiChecklistTemplate,
    ApiChecklistTemplateSection,
    BulkDeleteChecklistTemplatesDto,
    CreateChecklistTemplateDto,
    UpdateChecklistTemplateDto,
} from '@core/services/checklist-templates/checklist-templates.interfaces';

/** Local Imports */
import { MockRoute } from './mock-backend.types';
import { createStore, list, MockStore, single } from './mock-backend.util';

/** Milliseconds in one day. */
const DAY_MS: number = 86_400_000;

/**
 * Builds an ISO date a number of days in the past.
 *
 * @param days - Days before now.
 * @returns The ISO date.
 */
function daysAgo(days: number): string {
    return new Date(Date.now() - days * DAY_MS).toISOString();
}

/** Sections of the standard install template. */
const STANDARD_SECTIONS: ApiChecklistTemplateSection[] = [
    {
        title: 'Pre-Install Host (Software)',
        tasks: [
            'Host created in software',
            'Host address correct',
            'Host hours of operation match install form',
            'Host time zone correct',
            'Correct content loaded',
            'License temporarily activated',
        ],
    },
    {
        title: 'Pre-Install Player (Pi)',
        tasks: [
            'Crontab set',
            'Screen blank disabled (Pi3)',
            'Screen saver disabled (Pi3)',
            '/boot/config.txt updated',
        ],
    },
    { title: 'Pre-Install TV', tasks: ['TV brand recorded and tagged', 'HDMI-CEC set up'] },
    { title: 'Actual Install (Game Day)', tasks: [] },
];

/** In-memory template store. */
const TEMPLATE_STORE: MockStore<ApiChecklistTemplate> = createStore<ApiChecklistTemplate>(
    [
        {
            templateId: 'tpl-0001',
            name: 'Standard install',
            access: 'Shared',
            isDefault: true,
            createdByName: 'Lorem Ipsum',
            createdByMe: false,
            sections: STANDARD_SECTIONS,
            usedOnCount: 42,
            lastUsedAt: daysAgo(70),
            createdAt: daysAgo(300),
        },
        {
            templateId: 'tpl-0002',
            name: 'Player only (Pi)',
            access: 'Shared',
            isDefault: false,
            createdByName: 'Lorem Ipsum',
            createdByMe: false,
            sections: [STANDARD_SECTIONS[1]],
            usedOnCount: 9,
            lastUsedAt: daysAgo(83),
            createdAt: daysAgo(250),
        },
        {
            templateId: 'tpl-0003',
            name: 'TV only',
            access: 'Shared',
            isDefault: false,
            createdByName: 'Lorem Ipsum',
            createdByMe: false,
            sections: [STANDARD_SECTIONS[2]],
            usedOnCount: 5,
            lastUsedAt: daysAgo(96),
            createdAt: daysAgo(240),
        },
        {
            templateId: 'tpl-0004',
            name: 'Standard install – old',
            access: 'Shared',
            isDefault: false,
            createdByName: 'Lorem Ipsum',
            createdByMe: false,
            sections: STANDARD_SECTIONS.slice(0, 3),
            usedOnCount: 3,
            lastUsedAt: daysAgo(265),
            createdAt: daysAgo(400),
        },
        {
            templateId: 'tpl-0005',
            name: 'Standard install (copy)',
            access: 'Only you',
            isDefault: false,
            createdByName: 'You',
            createdByMe: true,
            sections: STANDARD_SECTIONS,
            usedOnCount: 0,
            lastUsedAt: null,
            createdAt: daysAgo(20),
        },
        {
            templateId: 'tpl-0006',
            name: 'Test template',
            access: 'Only you',
            isDefault: false,
            createdByName: 'You',
            createdByMe: true,
            sections: [
                {
                    title: 'Test section',
                    tasks: [
                        'Task one',
                        'Task two',
                        'Task three',
                        'Task four',
                        'Task five',
                        'Task six',
                    ],
                },
            ],
            usedOnCount: 0,
            lastUsedAt: null,
            createdAt: daysAgo(2),
        },
    ],
    'templateId',
);

/** Mock routes for installation checklist templates. */
export const CHECKLIST_TEMPLATES_MOCK_ROUTES: MockRoute[] = [
    {
        method: 'GET',
        path: '/api/checklist-templates',
        handler: () => list(TEMPLATE_STORE.all()),
    },
    {
        method: 'POST',
        path: '/api/checklist-templates/bulk-delete',
        handler: (req) => {
            (req.body as BulkDeleteChecklistTemplatesDto).ids.forEach((id) =>
                TEMPLATE_STORE.remove(id),
            );
            return null;
        },
    },
    {
        method: 'POST',
        path: '/api/checklist-templates',
        handler: (req) => {
            const body = req.body as CreateChecklistTemplateDto;
            return single(
                TEMPLATE_STORE.create({
                    templateId: `tpl-${Date.now().toString(36)}`,
                    name: body.name,
                    access: 'Only you',
                    isDefault: false,
                    createdByName: 'You',
                    createdByMe: true,
                    sections: body.sections,
                    usedOnCount: 0,
                    lastUsedAt: null,
                    createdAt: new Date().toISOString(),
                }),
            );
        },
    },
    {
        method: 'PATCH',
        path: '/api/checklist-templates/:id',
        handler: (req) => {
            const body = req.body as UpdateChecklistTemplateDto;
            const current = TEMPLATE_STORE.get(req.params['id']);
            if (!current) return null;
            if (body.isDefault) {
                TEMPLATE_STORE.all().forEach((t) =>
                    TEMPLATE_STORE.update(t.templateId, { isDefault: false }),
                );
            }
            return single(
                TEMPLATE_STORE.update(req.params['id'], {
                    ...(body.name !== undefined ? { name: body.name } : {}),
                    ...(body.isDefault !== undefined ? { isDefault: body.isDefault } : {}),
                    ...(body.markUsed
                        ? {
                              usedOnCount: current.usedOnCount + 1,
                              lastUsedAt: new Date().toISOString(),
                          }
                        : {}),
                }),
            );
        },
    },
    {
        method: 'DELETE',
        path: '/api/checklist-templates/:id',
        handler: (req) => {
            TEMPLATE_STORE.remove(req.params['id']);
            return null;
        },
    },
];
