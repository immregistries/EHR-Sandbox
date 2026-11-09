import {inject, Injectable} from '@angular/core';
import {Actions, createEffect, ofType} from '@ngrx/effects';
import {catchError, map, of, switchMap} from 'rxjs';
import {FeedbackService} from '../../services';
import {FeedbackActions} from './feedback.actions';

@Injectable()
export class FeedbackEffects {
  private readonly actions$ = inject(Actions);
  private readonly feedbackService = inject(FeedbackService);

  loadFacilityFeedback$ = createEffect(() =>
    this.actions$.pipe(
      ofType(FeedbackActions.loadFacilityFeedback),
      switchMap(({tenantId, facilityId}) =>
        this.feedbackService.readFacilityFeedback(tenantId, facilityId).pipe(
          map((feedbacks) => FeedbackActions.loadFeedbackSuccess({feedbacks})),
          catchError((error) => of(FeedbackActions.loadFeedbackFailure({error: error.message}))),
        ),
      ),
    ),
  );

  loadPatientFeedback$ = createEffect(() =>
    this.actions$.pipe(
      ofType(FeedbackActions.loadPatientFeedback),
      switchMap(({tenantId, facilityId, patientId}) =>
        this.feedbackService.readPatientFeedback(tenantId, facilityId, patientId).pipe(
          map((feedbacks) => FeedbackActions.loadFeedbackSuccess({feedbacks})),
          catchError((error) => of(FeedbackActions.loadFeedbackFailure({error: error.message}))),
        ),
      ),
    ),
  );
}
