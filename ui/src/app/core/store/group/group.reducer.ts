import {createEntityAdapter, EntityState} from '@ngrx/entity';
import {createReducer, on} from '@ngrx/store';
import {EhrGroup} from '../../models';
import {CallState} from '../call-state';
import {GroupActions} from './group.actions';

export const groupFeatureKey = 'group';

export interface GroupState extends EntityState<EhrGroup> {
  callState: CallState;
}

export const adapter = createEntityAdapter<EhrGroup>({
  selectId: (group) => group.id ?? -1,
  sortComparer: (a, b) => (a.name ?? '').localeCompare(b.name ?? ''),
});

export const initialState: GroupState = adapter.getInitialState({
  callState: 'init' as CallState,
});

export const reducer = createReducer(
  initialState,
  on(GroupActions.loadGroups, GroupActions.loadGroup, (state) => ({
    ...state,
    callState: 'loading' as CallState,
  })),
  on(GroupActions.loadGroupsSuccess, (state, {groups}) =>
    adapter.setAll(groups, {...state, callState: 'loaded' as CallState}),
  ),
  on(GroupActions.loadGroupSuccess, (state, {group}) =>
    adapter.upsertOne(group, {...state, callState: 'loaded' as CallState}),
  ),
  on(GroupActions.createGroupSuccess, GroupActions.updateGroupSuccess, (state, {group}) =>
    adapter.upsertOne(group, state),
  ),
  on(
    GroupActions.loadGroupsFailure,
    GroupActions.loadGroupFailure,
    GroupActions.saveGroupFailure,
    (state, {error}) => ({...state, callState: {error}}),
  ),
  on(GroupActions.clear, () => initialState),
);
