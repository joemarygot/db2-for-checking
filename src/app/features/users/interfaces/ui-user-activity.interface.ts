export type ActivityTarget = string;

export type ActivityDescription =
    | 'Changed Password'
    | 'Deleted an Account'
    | 'Edit Account'
    | string;

export interface UiUserActivity {
    id: number;
    activityTarget: ActivityTarget;
    activityDescription: ActivityDescription;
    createdAt: string;
}
