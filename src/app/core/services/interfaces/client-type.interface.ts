import { DateStamp } from '@shared';

export interface ApiClientType extends DateStamp {
    clientTypeId: string;
    clientTypeCode: string;
    clientTypeName: string;
    clientTypeDescription: string;
    organizationId: string;
}
