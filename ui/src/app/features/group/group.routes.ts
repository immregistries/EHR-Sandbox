import {Routes} from '@angular/router';

export const GROUP_ROUTES: Routes = [
  {path: '', loadComponent: () => import('./group-list/group-list.component').then(m => m.GroupListComponent)},
  {
    path: ':groupId',
    loadComponent: () => import('./group-dashboard/group-dashboard.component').then(m => m.GroupDashboardComponent),
  },
];
