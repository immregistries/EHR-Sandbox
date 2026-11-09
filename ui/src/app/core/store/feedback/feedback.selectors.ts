import {createFeatureSelector, createSelector} from '@ngrx/store';
import {getError, isLoading} from '../call-state';
import {feedbackFeatureKey, FeedbackState} from './feedback.reducer';

export const selectFeedbackState = createFeatureSelector<FeedbackState>(feedbackFeatureKey);

export const selectFeedbacks = createSelector(selectFeedbackState, (s) => s.feedbacks);
export const selectFeedbackLoading = createSelector(selectFeedbackState, (s) =>
  isLoading(s.callState),
);
export const selectFeedbackError = createSelector(selectFeedbackState, (s) =>
  getError(s.callState),
);
