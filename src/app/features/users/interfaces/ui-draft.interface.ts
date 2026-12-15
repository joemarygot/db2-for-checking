import { CreateUserFlowDraft } from './create-user-steps.interface';

export type UiDraft<TRole extends keyof CreateUserFlowDraft> = {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    /**
     * The role we're creating this draft for since every user role as different schema per step and has different steps to fill-out
     */
    role: TRole;
    checkedConfirmed?: boolean;
} & CreateUserFlowDraft[TRole]; // Merged existing fields for this specific role
