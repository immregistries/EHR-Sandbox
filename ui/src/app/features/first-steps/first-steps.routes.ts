import {Routes} from '@angular/router';

export const FIRST_STEPS_ROUTES: Routes = [
  {path: '', loadComponent: () => import('./first-steps.component').then(m => m.FirstStepsComponent)},
];
