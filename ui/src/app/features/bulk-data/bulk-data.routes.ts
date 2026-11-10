import {Routes} from '@angular/router';

export const BULK_DATA_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./bulk-data.component').then((m) => m.BulkDataComponent),
  },
];
