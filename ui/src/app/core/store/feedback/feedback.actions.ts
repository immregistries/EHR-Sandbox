import {createActionGroup, emptyProps, props} from '@ngrx/store';
import {Feedback} from '../../models';

export const FeedbackActions = createActionGroup({
  source: 'Feedback',
  events: {
    'Load Facility Feedback': props<{ tenantId: number; facilityId: number }>(),
    'Load Patient Feedback': props<{ tenantId: number; facilityId: number; patientId: number }>(),
    'Load Feedback Success': props<{ feedbacks: Feedback[] }>(),
    'Load Feedback Failure': props<{ error: string }>(),
    Clear: emptyProps(),
  },
});
