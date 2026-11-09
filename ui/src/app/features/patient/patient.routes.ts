import {Routes} from '@angular/router';

export const PATIENT_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./patient-list/patient-list.component').then((m) => m.PatientListComponent),
  },
  {
    path: ':patientId',
    loadComponent: () =>
      import('./patient-dashboard/patient-dashboard.component').then(
        (m) => m.PatientDashboardComponent,
      ),
  },
];
