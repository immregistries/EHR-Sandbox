import {Routes} from '@angular/router';
export const VXU_STEPS_ROUTES: Routes = [
  {path: '', loadComponent: () => import('./vxu-steps.component').then(m => m.VxuStepsComponent)},
];
