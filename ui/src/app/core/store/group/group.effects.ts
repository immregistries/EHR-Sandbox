import {inject, Injectable} from '@angular/core';
import {Actions, createEffect, ofType} from '@ngrx/effects';
import {concatLatestFrom} from '@ngrx/operators';
import {Store} from '@ngrx/store';
import {catchError, filter, map, of, switchMap} from 'rxjs';
import {GroupService} from '../../services';
import {selectRouteFacilityId, selectRouteTenantId} from '../router.selectors';
import {GroupActions} from './group.actions';

@Injectable()
export class GroupEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly groupService = inject(GroupService);

  loadGroups$ = createEffect(() =>
    this.actions$.pipe(
      ofType(GroupActions.loadGroups),
      switchMap(({tenantId, facilityId}) =>
        this.groupService.readGroups(tenantId, facilityId).pipe(
          map((groups) => GroupActions.loadGroupsSuccess({groups})),
          catchError((error) => of(GroupActions.loadGroupsFailure({error: error.message}))),
        ),
      ),
    ),
  );

  refresh$ = createEffect(() =>
    this.actions$.pipe(
      ofType(GroupActions.refresh),
      concatLatestFrom(() => this.store.select(selectRouteTenantId)),
      concatLatestFrom(([, tenantId]) => this.store.select(selectRouteFacilityId).pipe(map((facilityId) => ({
        tenantId,
        facilityId
      })))),
      filter(([, ids]) => ids.tenantId > 0 && ids.facilityId > 0),
      map(([, ids]) => GroupActions.loadGroups(ids)),
    ),
  );

  loadGroup$ = createEffect(() =>
    this.actions$.pipe(
      ofType(GroupActions.loadGroup),
      switchMap(({tenantId, facilityId, groupId}) =>
        this.groupService.getGroup(tenantId, facilityId, groupId).pipe(
          map((group) => GroupActions.loadGroupSuccess({group})),
          catchError((error) => of(GroupActions.loadGroupFailure({error: error.message}))),
        ),
      ),
    ),
  );

  createGroup$ = createEffect(() =>
    this.actions$.pipe(
      ofType(GroupActions.createGroup),
      switchMap(({tenantId, facilityId, group}) =>
        this.groupService.postGroup(tenantId, facilityId, group).pipe(
          switchMap((response) => {
            const body = response.body;
            // Old API returns the new id as text; follow with a full fetch.
            if (body && !isNaN(Number(body))) {
              return this.groupService.getGroup(tenantId, facilityId, Number(body)).pipe(
                map((fetched) => GroupActions.createGroupSuccess({group: fetched})),
                catchError(() => of(GroupActions.createGroupSuccess({group: {...group, id: Number(body)}}))),
              );
            }
            return [GroupActions.createGroupSuccess({group: body ? {...group, id: Number(body)} : group})];
          }),
          catchError((error) => of(GroupActions.saveGroupFailure({error: error.message}))),
        ),
      ),
    ),
  );

  updateGroup$ = createEffect(() =>
    this.actions$.pipe(
      ofType(GroupActions.updateGroup),
      switchMap(({tenantId, facilityId, group}) =>
        this.groupService.putGroup(tenantId, facilityId, group).pipe(
          map((saved) => GroupActions.updateGroupSuccess({group: saved})),
          catchError((error) => of(GroupActions.saveGroupFailure({error: error.message}))),
        ),
      ),
    ),
  );
}
