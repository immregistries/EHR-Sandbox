import {createReducer, on} from '@ngrx/store';
import {Feedback} from '../../models';
import {CallState} from '../call-state';
import {FeedbackActions} from './feedback.actions';

export const feedbackFeatureKey = 'feedback';

export interface FeedbackState {
  feedbacks: Feedback[];
  callState: CallState;
}

export const initialState: FeedbackState = {feedbacks: [], callState: 'init'};

export const reducer = createReducer(
  initialState,
  on(
    FeedbackActions.loadFacilityFeedback,
    FeedbackActions.loadPatientFeedback,
    (state) => ({...state, callState: 'loading' as CallState}),
  ),
  on(FeedbackActions.loadFeedbackSuccess, (state, {feedbacks}) => ({
    ...state,
    feedbacks,
    callState: 'loaded' as CallState,
  })),
  on(FeedbackActions.loadFeedbackFailure, (state, {error}) => ({...state, callState: {error}})),
  on(FeedbackActions.clear, () => initialState),
);
