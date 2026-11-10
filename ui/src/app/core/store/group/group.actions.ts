import {createActionGroup, emptyProps, props} from '@ngrx/store';
import {EhrGroup} from '../../models';

export const GroupActions = createActionGroup({
  source: 'Group',
  events: {
    'Load Groups': props<{ tenantId: number; facilityId: number }>(),
    'Load Groups Success': props<{ groups: EhrGroup[] }>(),
    'Load Groups Failure': props<{ error: string }>(),

    'Load Group': props<{ tenantId: number; facilityId: number; groupId: number }>(),
    'Load Group Success': props<{ group: EhrGroup }>(),
    'Load Group Failure': props<{ error: string }>(),

    'Create Group': props<{ tenantId: number; facilityId: number; group: EhrGroup }>(),
    'Create Group Success': props<{ group: EhrGroup }>(),
    'Update Group': props<{ tenantId: number; facilityId: number; group: EhrGroup }>(),
    'Update Group Success': props<{ group: EhrGroup }>(),
    'Save Group Failure': props<{ error: string }>(),

    Refresh: emptyProps(),
    Clear: emptyProps(),
  },
});
