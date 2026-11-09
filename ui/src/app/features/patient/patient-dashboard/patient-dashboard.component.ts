import {ChangeDetectionStrategy, Component, computed, effect, inject, signal} from '@angular/core';
import {Router} from '@angular/router';
import {Store} from '@ngrx/store';
import {MessageService} from 'primeng/api';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {TagModule} from 'primeng/tag';
import {VaccinationEvent} from '../../../core/models';
import {Hl7Service} from '../../../core/services/fhir/hl7.service';
import {MessagingContext} from '../../../core/services/fhir/messaging.service';
import {qbpKind, vxuKind} from '../../../shared/messaging/hl7-kinds';
import {MessageComposerComponent} from '../../../shared/messaging/message-composer.component';
import {FeedbackActions} from '../../../core/store/feedback/feedback.actions';
import {selectFeedbackLoading, selectFeedbacks,} from '../../../core/store/feedback/feedback.selectors';
import {PatientActions} from '../../../core/store/patient/patient.actions';
import {selectCurrentPatient, selectPatientHistory,} from '../../../core/store/patient/patient.selectors';
import {selectRouteFacilityId, selectRoutePatientId, selectRouteTenantId,} from '../../../core/store/router.selectors';
import {VaccinationActions} from '../../../core/store/vaccination/vaccination.actions';
import {selectAllVaccinations, selectVaccinationsLoading,} from '../../../core/store/vaccination/vaccination.selectors';
import {DashboardPanelComponent} from '../../dashboard/dashboard-panel/dashboard-panel.component';
import {
  VaccinationSummaryTableComponent,
  VaccinationToolRequest,
} from '../../dashboard/vaccination-summary-table/vaccination-summary-table.component';
import {VaccinationFormComponent} from '../../vaccination/vaccination-form/vaccination-form.component';
import {FeedbackTableComponent} from '../../../shared/components/feedback-table/feedback-table.component';
import {HistoryTableComponent} from '../../../shared/components/history-table/history-table.component';
import {
  PATIENT_TOOLS,
  RecordToolAction,
  RecordToolsComponent,
} from '../../../shared/components/record-tools/record-tools.component';
import {patientDisplayName} from '../../../shared/pipes/patient-name.pipe';
import {PatientFormComponent} from '../patient-form/patient-form.component';

/**
 * Everything about one patient: actions, group membership, registry issues,
 * immunizations, forecast and audit history. Mirrors the old UI's layout.
 */
@Component({
  selector: 'app-patient-dashboard',
  standalone: true,
  imports: [
    ButtonModule,
    DialogModule,
    TagModule,
    DashboardPanelComponent,
    FeedbackTableComponent,
    HistoryTableComponent,
    MessageComposerComponent,
    RecordToolsComponent,
    VaccinationSummaryTableComponent,
    PatientFormComponent,
    VaccinationFormComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-header">
        <div class="page-title">
          <h1>{{ patientName() }}</h1>
          @if (patient()?.sex; as sex) {
            <p-tag [value]="sex" severity="secondary" [rounded]="true" />
          }
          @if (issueCount(); as count) {
            <p-tag [value]="count + ' issues'" severity="warn" [rounded]="true" />
          }
        </div>
        <p-button
          label="Back to facility"
          icon="pi pi-arrow-left"
          severity="secondary"
          [text]="true"
          (onClick)="backToFacility()"
        />
      </header>

      <div class="grid">
        <app-dashboard-panel class="panel panel--tools" title="Actions" icon="pi pi-wrench">
          <app-record-tools [tools]="patientTools" (toolSelect)="onTool($event)" />
        </app-dashboard-panel>

        <app-dashboard-panel class="panel panel--groups" title="Groups" icon="pi pi-clone">
          @if (groupNames().length) {
            <div class="groups">
              @for (group of groupNames(); track group) {
                <p-tag [value]="group" severity="info" [rounded]="true" />
              }
            </div>
          } @else {
            <p class="placeholder">Not a member of any group.</p>
          }
        </app-dashboard-panel>

        <app-dashboard-panel
          class="panel panel--issues"
          title="Data quality issues"
          icon="pi pi-exclamation-triangle"
          [count]="feedbacks().length"
          [loading]="feedbackLoading()"
        >
          <app-feedback-table
            [feedbacks]="feedbacks()"
            [loading]="feedbackLoading()"
            [paginated]="false"
          />
        </app-dashboard-panel>

        <app-dashboard-panel
          class="panel panel--vaccinations"
          title="Immunizations"
          icon="pi pi-syringe"
          [count]="vaccinations().length"
          [loading]="vaccinationsLoading()"
        >
          <app-vaccination-summary-table
            [vaccinations]="vaccinations()"
            [loading]="vaccinationsLoading()"
            [canEdit]="true"
            (create)="openVaccinationCreate()"
            (populate)="populate()"
            (toolSelect)="onVaccinationTool($event)"
          />
        </app-dashboard-panel>

        <app-dashboard-panel
          class="panel panel--forecast"
          title="Recommendations"
          icon="pi pi-calendar"
        >
          <p class="placeholder">Forecast returned by the registry will appear here.</p>
        </app-dashboard-panel>

        <app-dashboard-panel
          class="panel panel--history"
          title="History"
          icon="pi pi-history"
          [count]="history().length"
        >
          <app-history-table [revisions]="history()" />
        </app-dashboard-panel>
      </div>

      <p-dialog
        header="Edit patient"
        [visible]="editOpen()"
        (visibleChange)="editOpen.set($event)"
        [modal]="true"
        [draggable]="false"
        styleClass="form-dialog"
      >
        @if (editOpen()) {
          <app-patient-form
            [patient]="patient()"
            [issues]="feedbacks()"
            (saved)="onPatientSaved()"
            (cancelled)="editOpen.set(false)"
          />
        }
      </p-dialog>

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
    </div>
  `,
  styleUrl: './patient-dashboard.component.scss',
})
export class PatientDashboardComponent {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);

  readonly tenantId = this.store.selectSignal(selectRouteTenantId);
  readonly facilityId = this.store.selectSignal(selectRouteFacilityId);
  readonly patientId = this.store.selectSignal(selectRoutePatientId);

  readonly patient = this.store.selectSignal(selectCurrentPatient);
  readonly vaccinations = this.store.selectSignal(selectAllVaccinations);
  readonly vaccinationsLoading = this.store.selectSignal(selectVaccinationsLoading);
  readonly feedbacks = this.store.selectSignal(selectFeedbacks);
  readonly feedbackLoading = this.store.selectSignal(selectFeedbackLoading);
  readonly history = this.store.selectSignal(selectPatientHistory);

  private readonly hl7 = inject(Hl7Service);

  readonly editOpen = signal(false);
  readonly vaccinationFormOpen = signal(false);
  readonly editingVaccination = signal<VaccinationEvent | undefined>(undefined);

  readonly messagingOpen = signal(false);
  readonly messagingContext = signal<MessagingContext>({tenantId: -1, facilityId: -1, patientId: -1});
  readonly messagingVaccinationId = signal<number | undefined>(undefined);
  readonly messagingKind = signal(qbpKind(this.hl7));
  readonly messagingTitle = computed(() =>
    this.messagingKind().label === 'QBP' ? 'Send QBP — query by parameter' : 'Send VXU — vaccination update',
  );

  readonly patientTools = PATIENT_TOOLS.filter((tool) => tool.action !== 'open');

  readonly patientName = computed(() => {
    const patient = this.patient();
    return patient ? patientDisplayName(patient) || 'Unnamed patient' : 'Patient';
  });

  readonly groupNames = computed(() => (this.patient()?.groupNames ?? []).map(String));
  readonly issueCount = computed(() => this.feedbacks().length);

  constructor() {
    effect(() => {
      const tenantId = this.tenantId();
      const facilityId = this.facilityId();
      const patientId = this.patientId();
      if (tenantId > 0 && facilityId > 0 && patientId > 0) {
        this.store.dispatch(PatientActions.loadPatient({tenantId, facilityId, patientId}));
        this.store.dispatch(PatientActions.loadHistory({tenantId, facilityId, patientId}));
        this.store.dispatch(
          VaccinationActions.loadVaccinations({tenantId, facilityId, patientId}),
        );
        this.store.dispatch(
          FeedbackActions.loadPatientFeedback({tenantId, facilityId, patientId}),
        );
      }
    });
  }

  backToFacility(): void {
    this.router.navigate(['/t', this.tenantId(), 'f', this.facilityId(), 'dashboard']);
  }

  onTool(action: RecordToolAction): void {
    if (action === 'edit') {
      this.editOpen.set(true);
      return;
    }
    if (action === 'hl7') {
      this.openMessaging(
        {tenantId: this.tenantId(), facilityId: this.facilityId(), patientId: this.patientId()},
        undefined,
        'qbp',
      );
      return;
    }
    this.notImplemented(action);
  }

  onVaccinationTool({action, vaccination}: VaccinationToolRequest): void {
    if (action === 'edit') {
      this.editingVaccination.set(vaccination);
      this.vaccinationFormOpen.set(true);
      return;
    }
    if (action === 'hl7') {
      this.openMessaging(
        {tenantId: this.tenantId(), facilityId: this.facilityId(), patientId: this.patientId()},
        vaccination.id,
        'vxu',
      );
      return;
    }
    this.notImplemented(action);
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

  populate(): void {
    this.store.dispatch(
      PatientActions.populatePatient({
        tenantId: this.tenantId(),
        facilityId: this.facilityId(),
        patientId: this.patientId(),
      }),
    );
  }

  onPatientSaved(): void {
    this.editOpen.set(false);
    this.store.dispatch(PatientActions.refresh());
  }

  onVaccinationSaved(): void {
    this.vaccinationFormOpen.set(false);
    this.store.dispatch(VaccinationActions.refresh());
  }

  private notImplemented(action: RecordToolAction): void {
    this.messageService.add({
      severity: 'info',
      summary: `${action} is not available yet`,
      detail: 'This dialog has not been migrated to the new UI yet.',
      life: 3500,
    });
  }
}
