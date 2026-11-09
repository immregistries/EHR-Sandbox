import {ChangeDetectionStrategy, Component, computed, effect, inject, signal} from '@angular/core';
import {Router} from '@angular/router';
import {Store} from '@ngrx/store';
import {ButtonModule} from 'primeng/button';
import {CardModule} from 'primeng/card';
import {DialogModule} from 'primeng/dialog';
import {EhrPatient, VaccinationEvent} from '../../core/models';
import {PatientActions} from '../../core/store/patient/patient.actions';
import {
  selectAllPatients,
  selectCurrentPatient,
  selectCurrentPatientId,
  selectPatientsLoading,
} from '../../core/store/patient/patient.selectors';
import {selectRouteFacilityId, selectRouteTenantId,} from '../../core/store/router.selectors';
import {VaccinationActions} from '../../core/store/vaccination/vaccination.actions';
import {selectAllVaccinations, selectVaccinationsLoading,} from '../../core/store/vaccination/vaccination.selectors';
import {MessageService} from 'primeng/api';
import {Hl7Service} from '../../core/services/fhir/hl7.service';
import {MessagingContext} from '../../core/services/fhir/messaging.service';
import {RecordToolAction} from '../../shared/components/record-tools/record-tools.component';
import {qbpKind, vxuKind} from '../../shared/messaging/hl7-kinds';
import {MessageComposerComponent} from '../../shared/messaging/message-composer.component';
import {PatientFormComponent} from '../patient/patient-form/patient-form.component';
import {VaccinationFormComponent} from '../vaccination/vaccination-form/vaccination-form.component';
import {DashboardPanelComponent} from './dashboard-panel/dashboard-panel.component';
import {
  PatientSummaryTableComponent,
  PatientToolRequest,
} from './patient-summary-table/patient-summary-table.component';
import {
  VaccinationSummaryTableComponent,
  VaccinationToolRequest,
} from './vaccination-summary-table/vaccination-summary-table.component';

/**
 * Facility dashboard: patients on the left, the selected patient's
 * vaccinations below, with quality and forecast panels alongside.
 *
 * Selecting a patient navigates (…/patients/:patientId) rather than setting
 * a service field, so the dashboard state is shareable as a url.
 */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    ButtonModule,
    CardModule,
    DialogModule,
    PatientFormComponent,
    VaccinationFormComponent,
    DashboardPanelComponent,
    MessageComposerComponent,
    PatientSummaryTableComponent,
    VaccinationSummaryTableComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dashboard">
      <app-dashboard-panel
        class="panel panel--patients"
        title="Patients"
        icon="pi pi-users"
        [count]="patients().length"
        [loading]="patientsLoading()"
      >
        <ng-container actions>
          <p-button
            icon="pi pi-refresh"
            [text]="true"
            size="small"
            severity="secondary"
            ariaLabel="Refresh patients"
            (onClick)="refreshPatients()"
          />
        </ng-container>

        <app-patient-summary-table
          [patients]="patients()"
          [loading]="patientsLoading()"
          [selectedId]="selectedPatientId()"
          [canEdit]="hasFacility()"
          (patientSelect)="selectPatient($event)"
          (create)="openCreate()"
          (populate)="populateFacility()"
          (toolSelect)="onPatientTool($event)"
        />
      </app-dashboard-panel>

      <app-dashboard-panel
        class="panel panel--quality"
        title="Data quality"
        icon="pi pi-exclamation-triangle"
      >
        <p class="placeholder">
          Acknowledgements and feedback reported by the registry will appear here.
        </p>
      </app-dashboard-panel>

      <app-dashboard-panel
        class="panel panel--vaccinations"
        [title]="vaccinationsTitle()"
        icon="pi pi-syringe"
        [count]="vaccinations().length"
        [loading]="vaccinationsLoading()"
      >
        <ng-container actions>
          <p-button
            icon="pi pi-refresh"
            [text]="true"
            size="small"
            severity="secondary"
            ariaLabel="Refresh vaccinations"
            (onClick)="refreshVaccinations()"
          />
        </ng-container>

        @if (selectedPatientId() > 0) {
          <app-vaccination-summary-table
            [vaccinations]="vaccinations()"
            [loading]="vaccinationsLoading()"
            [canEdit]="selectedPatientId() > 0"
            (create)="openVaccinationCreate()"
            (populate)="populatePatient()"
            (toolSelect)="onVaccinationTool($event)"
          />
        } @else {
          <p class="placeholder">Select a patient to see their immunizations.</p>
        }
      </app-dashboard-panel>

      <p-dialog
        [header]="editingPatient() ? 'Edit patient' : 'New patient'"
        [visible]="formOpen()"
        (visibleChange)="formOpen.set($event)"
        [modal]="true"
        [draggable]="false"
        [dismissableMask]="false"
        styleClass="form-dialog"
      >
        @if (formOpen()) {
          <app-patient-form
            [patient]="editingPatient()"
            (saved)="onSaved()"
            (cancelled)="formOpen.set(false)"
          />
        }
      </p-dialog>

      <p-dialog
        [header]="editingVaccination() ? 'Edit immunization' : 'New immunization'"
        [visible]="vaccinationFormOpen()"
        (visibleChange)="vaccinationFormOpen.set($event)"
        [modal]="true"
        [draggable]="false"
        styleClass="form-dialog"
      >
        @if (vaccinationFormOpen()) {
          <app-vaccination-form
            [vaccination]="editingVaccination()"
            (saved)="onVaccinationSaved()"
            (cancelled)="vaccinationFormOpen.set(false)"
          />
        }
      </p-dialog>

      <app-dashboard-panel
        class="panel panel--forecast"
        title="Recommendations"
        icon="pi pi-calendar"
      >
        <p class="placeholder">
          @if (selectedPatientId() > 0) {
            Forecast returned by the registry will appear here.
          } @else {
            Select a patient to request a forecast.
          }
        </p>
      </app-dashboard-panel>

      <p-dialog
        [header]="messagingTitle()"
        [visible]="messagingOpen()"
        (visibleChange)="messagingOpen.set($event)"
        [modal]="true"
        [draggable]="false"
        [dismissableMask]="false"
        styleClass="messaging-dialog"
      >
        @if (messagingOpen()) {
          <app-message-composer
            [context]="messagingContext()"
            [kind]="messagingKind()"
            [vaccinationId]="messagingVaccinationId()"
          />
        }
      </p-dialog>
    </div>
  `,
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);

  readonly tenantId = this.store.selectSignal(selectRouteTenantId);
  readonly facilityId = this.store.selectSignal(selectRouteFacilityId);

  readonly patients = this.store.selectSignal(selectAllPatients);
  readonly patientsLoading = this.store.selectSignal(selectPatientsLoading);
  readonly selectedPatientId = this.store.selectSignal(selectCurrentPatientId);
  readonly selectedPatient = this.store.selectSignal(selectCurrentPatient);

  private readonly hl7 = inject(Hl7Service);

  readonly formOpen = signal(false);
  readonly editingPatient = signal<EhrPatient | undefined>(undefined);
  readonly vaccinationFormOpen = signal(false);
  readonly editingVaccination = signal<VaccinationEvent | undefined>(undefined);

  // HL7 messaging dialog — one dialog, driven by the tool that opened it.
  readonly messagingOpen = signal(false);
  readonly messagingContext = signal<MessagingContext>({tenantId: -1, facilityId: -1, patientId: -1});
  readonly messagingVaccinationId = signal<number | undefined>(undefined);
  readonly messagingKind = signal(qbpKind(this.hl7));
  readonly messagingTitle = computed(() =>
    this.messagingKind().label === 'QBP' ? 'Send QBP — query by parameter' : 'Send VXU — vaccination update',
  );

  readonly vaccinations = this.store.selectSignal(selectAllVaccinations);
  readonly vaccinationsLoading = this.store.selectSignal(selectVaccinationsLoading);

  readonly hasFacility = computed(() => this.tenantId() > 0 && this.facilityId() > 0);

  readonly vaccinationsTitle = computed(() => {
    const patient = this.selectedPatient();
    const name = patient?.names?.[0];
    return name ? `Immunizations — ${name.nameFirst} ${name.nameLast}` : 'Immunizations';
  });

  constructor() {
    // Load the facility's patients whenever the route context resolves.
    effect(() => {
      const tenantId = this.tenantId();
      const facilityId = this.facilityId();
      if (tenantId > 0 && facilityId > 0) {
        this.store.dispatch(PatientActions.loadPatients({tenantId, facilityId}));
      }
    });

    // And the selected patient's vaccinations.
    effect(() => {
      const tenantId = this.tenantId();
      const facilityId = this.facilityId();
      const patientId = this.selectedPatientId();
      if (tenantId > 0 && facilityId > 0 && patientId > 0) {
        this.store.dispatch(
          VaccinationActions.loadVaccinations({tenantId, facilityId, patientId}),
        );
      }
    });
  }

  selectPatient(patient: EhrPatient): void {
    this.router.navigate([
      '/t',
      this.tenantId(),
      'f',
      this.facilityId(),
      'dashboard',
      'patients',
      patient.id,
    ]);
  }

  refreshPatients(): void {
    this.store.dispatch(PatientActions.refresh());
  }

  refreshVaccinations(): void {
    this.store.dispatch(VaccinationActions.refresh());
  }

  populateFacility(): void {
    this.store.dispatch(
      PatientActions.populateFacility({
        tenantId: this.tenantId(),
        facilityId: this.facilityId(),
      }),
    );
  }

  populatePatient(): void {
    this.store.dispatch(
      PatientActions.populatePatient({
        tenantId: this.tenantId(),
        facilityId: this.facilityId(),
        patientId: this.selectedPatientId(),
      }),
    );
  }

  onPatientTool({action, patient}: PatientToolRequest): void {
    if (action === 'open') {
      this.router.navigate([
        '/t',
        this.tenantId(),
        'f',
        this.facilityId(),
        'patients',
        patient.id,
      ]);
      return;
    }
    if (action === 'edit') {
      this.openEdit(patient);
      return;
    }
    if (action === 'hl7') {
      this.openMessaging({tenantId: this.tenantId(), facilityId: this.facilityId(), patientId: patient.id!}, undefined, 'qbp');
      return;
    }
    this.notImplemented(this.toolName(action));
  }

  openCreate(): void {
    this.editingPatient.set(undefined);
    this.formOpen.set(true);
  }

  openEdit(patient: EhrPatient): void {
    this.editingPatient.set(patient);
    this.formOpen.set(true);
  }

  onSaved(): void {
    this.formOpen.set(false);
    this.store.dispatch(PatientActions.refresh());
  }

  onVaccinationTool({action, vaccination}: VaccinationToolRequest): void {
    if (action === 'edit') {
      this.editingVaccination.set(vaccination);
      this.vaccinationFormOpen.set(true);
      return;
    }
    if (action === 'hl7') {
      this.openMessaging(
        {tenantId: this.tenantId(), facilityId: this.facilityId(), patientId: this.selectedPatientId()},
        vaccination.id,
        'vxu',
      );
      return;
    }
    this.notImplemented(this.toolName(action));
  }

  private openMessaging(ctx: MessagingContext, vaccinationId: number | undefined, kind: 'vxu' | 'qbp'): void {
    this.messagingContext.set(ctx);
    this.messagingVaccinationId.set(vaccinationId);
    this.messagingKind.set(kind === 'vxu' ? vxuKind(this.hl7) : qbpKind(this.hl7));
    this.messagingOpen.set(true);
  }

  openVaccinationCreate(): void {
    this.editingVaccination.set(undefined);
    this.vaccinationFormOpen.set(true);
  }

  onVaccinationSaved(): void {
    this.vaccinationFormOpen.set(false);
    this.store.dispatch(VaccinationActions.refresh());
  }

  /** Dialogs are not built yet; say so rather than failing silently. */
  notImplemented(feature: string): void {
    this.messageService.add({
      severity: 'info',
      summary: `${feature} is not available yet`,
      detail: 'This dialog has not been migrated to the new UI yet.',
      life: 3500,
    });
  }

  private toolName(action: RecordToolAction): string {
    const names: Record<RecordToolAction, string> = {
      open: 'Patient dashboard',
      edit: 'Editing',
      hl7: 'HL7v2 messaging',
      fhir: 'FHIR messaging',
      ips: 'IPS bundle',
      localCopy: 'Local facility copy',
      remoteHistory: 'Remote history fetch',
      json: 'Raw record inspection',
    };
    return names[action];
  }
}
