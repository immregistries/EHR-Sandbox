import {createFeatureSelector, createSelector} from '@ngrx/store';
import {getError, isLoading} from '../call-state';
import {adapter, groupFeatureKey, GroupState} from './group.reducer';

export const selectGroupState = createFeatureSelector<GroupState>(groupFeatureKey);

const {selectAll, selectEntities} = adapter.getSelectors();

export const selectAllGroups = createSelector(selectGroupState, selectAll);
export const selectGroupEntities = createSelector(selectGroupState, selectEntities);
export const selectGroupsLoading = createSelector(selectGroupState, (s) => isLoading(s.callState));
export const selectGroupsError = createSelector(selectGroupState, (s) => getError(s.callState));
