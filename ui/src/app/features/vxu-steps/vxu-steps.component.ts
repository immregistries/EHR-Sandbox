import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {Router} from '@angular/router';
import {Store} from '@ngrx/store';
import {ButtonModule} from 'primeng/button';
import {CardModule} from 'primeng/card';
import {DialogModule} from 'primeng/dialog';
import {StepperModule} from 'primeng/stepper';
import {EhrPatient, Facility, Tenant, VaccinationEvent} from '../../core/models';
import {Hl7Service} from '../../core/services/fhir/hl7.service';
import {FacilityActions} from '../../core/store/facility/facility.actions';
import {PatientActions} from '../../core/store/patient/patient.actions';
import {VaccinationActions} from '../../core/store/vaccination/vaccination.actions';
import {selectAllFacilities} from '../../core/store/facility/facility.selectors';
import {selectAllPatients} from '../../core/store/patient/patient.selectors';
import {selectAllRegistries, selectRegistriesLoading} from '../../core/store/registry/registry.selectors';
import {selectAllVaccinations} from '../../core/store/vaccination/vaccination.selectors';
import {selectAllTenants} from '../../core/store/tenant/tenant.selectors';
import {TenantFormComponent} from '../tenant/tenant-form/tenant-form.component';
import {FacilityFormComponent} from '../facility/facility-form/facility-form.component';
import {PatientFormComponent} from '../patient/patient-form/patient-form.component';
import {VaccinationFormComponent} from '../vaccination/vaccination-form/vaccination-form.component';
import {DataColumn, DataRow} from '../../shared/components/data-table/data-table.model';
import {MessageComposerComponent} from '../../shared/messaging/message-composer.component';
import {MessageKindConfig} from '../../shared/messaging/message-kind.config';
import {createWizardContext} from '../../shared/wizard/wizard-context';
import {RegistryStepComponent} from '../../shared/wizard/registry-step.component';
import {WizardSelectStepComponent} from '../../shared/wizard/wizard-select-step.component';

type TenantRow = DataRow & { tenant: Tenant; name: string };
type FacilityRow = DataRow & { facility: Facility; name: string };
type PatientRow = DataRow & { patient: EhrPatient; name: string; mrn: string };
type VaccRow = DataRow & { vaccination: VaccinationEvent; cvx: string; date: string };

/**
 * Guided VXU wizard: tenant → facility → registry → patient → vacc → send.
 * Uses the shared `wizard/` primitives for the repeated mechanics — the context
 * cascade, the select-or-create table panels, and the IIS/registry panel.
 * See `shared/wizard/` for the extraction rationale.
 */
@Component({
  selector: 'app-vxu-steps',
  standalone: true,
  imports: [ButtonModule, CardModule, DialogModule, StepperModule, WizardSelectStepComponent, RegistryStepComponent, MessageComposerComponent, TenantFormComponent, FacilityFormComponent, PatientFormComponent, VaccinationFormComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page wizard-page">
      <header class="page-header">
        <h1>VXU Step by Step</h1>
        <span class="subtitle">Build context, pick a patient, create a vaccination, send the VXU</span>
      </header>

      <p-stepper [value]="step()" [linear]="true">
        <p-step-list>
          <p-step [value]="1">Environment</p-step>
          <p-step [value]="2">Facility</p-step>
          <p-step [value]="3">IIS connection</p-step>
          <p-step [value]="4">Patient</p-step>
          <p-step [value]="5">Vaccination</p-step>
          <p-step [value]="6">Send VXU</p-step>
        </p-step-list>

        <p-step-panels>
          <!-- 1 — Environment -->
          <p-step-panel [value]="1">
            <ng-template #content let-activateCallback="activateCallback">
              <app-wizard-select-step
                description="Select a tenant / testing environment."
                createLabel="New tenant"
                [chosenLabel]="chosenTenant() ? (chosenTenant()!.nameDisplay ?? 'Tenant ' + chosenTenant()!.id) : undefined"
                [rows]="tenantRows()" [columns]="tenantCols"
                (createClick)="tenantFormOpen.set(true)"
                (rowSelect)="onTenantSelect($event); activateCallback(2)"
              />
            </ng-template>
          </p-step-panel>

          <!-- 2 — Facility -->
          <p-step-panel [value]="2">
            <ng-template #content let-activateCallback="activateCallback">
              <app-wizard-select-step
                description="Select a facility."
                [createLabel]="chosenTenant() ? 'New facility' : undefined"
                [chosenLabel]="chosenFacility() ? (chosenFacility()!.nameDisplay ?? 'Facility ' + chosenFacility()!.id) : undefined"
                hint="Pick an environment first."
                [blocked]="!chosenTenant()"
                [rows]="facilityRows()" [columns]="facilityCols"
                (createClick)="facilityFormOpen.set(true)"
                (rowSelect)="onFacilitySelect($event); activateCallback(3)"
              />
            </ng-template>
          </p-step-panel>

          <!-- 3 — IIS connection -->
          <p-step-panel [value]="3">
            <ng-template #content let-activateCallback="activateCallback">
              <app-registry-step
                [registries]="registries()" [registriesLoading]="registriesLoading()"
                (skipped)="activateCallback(4)" (continued)="activateCallback(4)"
              />
            </ng-template>
          </p-step-panel>

          <!-- 4 — Patient -->
          <p-step-panel [value]="4">
            <ng-template #content let-activateCallback="activateCallback">
              <app-wizard-select-step
                description="Select a patient."
                [createLabel]="chosenFacility() ? 'New patient' : undefined"
                hint="Pick a facility first."
                [blocked]="!chosenFacility()"
                [rows]="patientRows()" [columns]="patientCols"
                (createClick)="patientFormOpen.set(true)"
                (rowSelect)="onPatientSelect($event); activateCallback(5)"
              >
                @if (chosenPatient()) {
                  <p-button label="Continue" icon="pi pi-arrow-right" (onClick)="activateCallback(5)" />
                }
              </app-wizard-select-step>
              <!-- WizardSelectStep projected actions sit below the table; when the Continue needs
                   to live outside the table entirely we keep the extra button here as before.
                   The select-step already projects <ng-content> into .step-actions. -->
            </ng-template>
          </p-step-panel>

          <!-- 5 — Vaccination -->
          <p-step-panel [value]="5">
            <ng-template #content let-activateCallback="activateCallback">
              <app-wizard-select-step
                description="Select a vaccination."
                [createLabel]="chosenPatient() ? 'New immunization' : undefined"
                hint="Pick a patient first."
                [blocked]="!chosenPatient()"
                [rows]="vaccRows()" [columns]="vaccCols"
                (createClick)="vaccinationFormOpen.set(true)"
                (rowSelect)="onVaccinationSelect($event); activateCallback(6)"
              >
                <p-button label="Skip — send VXU for all vaccinations" severity="secondary" [outlined]="true" (onClick)="pickVaccination(undefined); activateCallback(6)" />
                @if (chosenVaccination()) {
                  <p-button label="Continue" icon="pi pi-arrow-right" (onClick)="activateCallback(6)" />
                }
              </app-wizard-select-step>
            </ng-template>
          </p-step-panel>

          <!-- 6 — Send -->
          <p-step-panel [value]="6">
            <ng-template #content>
              <div class="step-panel">
                @if (ctx().tenantId < 0 || ctx().facilityId < 0 || ctx().patientId < 0) {
                  <p class="hint">Complete the earlier steps to build the sending context.</p>
                } @else {
                  <app-message-composer [context]="ctx()" [kind]="vxuKind" [vaccinationId]="chosenVaccination()?.id" [showRegistryControls]="false" />
                }
                <p-button label="Done — back to dashboard" severity="secondary" [outlined]="true" (onClick)="done()" />
              </div>
            </ng-template>
          </p-step-panel>
        </p-step-panels>
      </p-stepper>

      <p-dialog header="New tenant" [visible]="tenantFormOpen()" (visibleChange)="tenantFormOpen.set($event)" [modal]="true" [draggable]="false" styleClass="form-dialog">
        @if (tenantFormOpen()) { <app-tenant-form (saved)="onTenantCreated($event)" (cancelled)="tenantFormOpen.set(false)" /> }
      </p-dialog>

      <p-dialog header="New facility" [visible]="facilityFormOpen()" (visibleChange)="facilityFormOpen.set($event)" [modal]="true" [draggable]="false" styleClass="form-dialog">
        @if (facilityFormOpen()) { <app-facility-form [tenantId]="chosenTenant()?.id" (saved)="onFacilityCreated($event)" (cancelled)="facilityFormOpen.set(false)" /> }
      </p-dialog>

      <p-dialog header="New patient" [visible]="patientFormOpen()" (visibleChange)="patientFormOpen.set($event)" [modal]="true" [draggable]="false" styleClass="form-dialog">
        @if (patientFormOpen()) {
          <app-patient-form [tenantId]="ctx().tenantId" [facilityId]="ctx().facilityId" (saved)="onPatientCreated($event)" (cancelled)="patientFormOpen.set(false)" />
        }
      </p-dialog>

      <p-dialog header="New immunization" [visible]="vaccinationFormOpen()" (visibleChange)="vaccinationFormOpen.set($event)" [modal]="true" [draggable]="false" styleClass="form-dialog">
        @if (vaccinationFormOpen()) {
          <app-vaccination-form [tenantId]="ctx().tenantId" [facilityId]="ctx().facilityId" [patientId]="ctx().patientId" (saved)="onVaccinationCreated($event)" (cancelled)="vaccinationFormOpen.set(false)" />
        }
      </p-dialog>
    </div>
  `,
  styleUrls: ['../../shared/wizard/wizard.scss'],
})
export class VxuStepsComponent {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly hl7 = inject(Hl7Service);

  readonly step = signal(1);

  // Wizard-owned context — seeded on construction (loadTenants + loadRegistries).
  private readonly wizard = createWizardContext(this.store);
  readonly chosenTenant = this.wizard.chosenTenant;
  readonly chosenFacility = this.wizard.chosenFacility;
  readonly chosenPatient = this.wizard.chosenPatient;
  readonly chosenVaccination = this.wizard.chosenVaccination;
  readonly ctx = this.wizard.ctx;
  readonly pickTenant = this.wizard.pickTenant.bind(this.wizard);
  readonly pickFacility = this.wizard.pickFacility.bind(this.wizard);
  readonly pickPatient = this.wizard.pickPatient.bind(this.wizard);
  readonly pickVaccination = this.wizard.pickVaccination.bind(this.wizard);

  readonly tenants = this.store.selectSignal(selectAllTenants);
  readonly facilities = this.store.selectSignal(selectAllFacilities);
  readonly patients = this.store.selectSignal(selectAllPatients);
  readonly vaccinations = this.store.selectSignal(selectAllVaccinations);
  readonly registries = this.store.selectSignal(selectAllRegistries);
  readonly registriesLoading = this.store.selectSignal(selectRegistriesLoading);

  readonly tenantCols: DataColumn[] = [{field: 'name', header: 'Tenant'}];
  readonly facilityCols: DataColumn[] = [{field: 'name', header: 'Facility'}];
  readonly patientCols: DataColumn[] = [{field: 'name', header: 'Patient'}, {field: 'mrn', header: 'MRN'}];
  readonly vaccCols: DataColumn[] = [{field: 'cvx', header: 'CVX'}, {field: 'date', header: 'Date'}];

  readonly tenantRows = computed<TenantRow[]>(() => this.tenants().map(t => ({
    id: Number(t.id ?? -1),
    tenant: t,
    name: t.nameDisplay ?? `Tenant ${t.id}`
  })));
  readonly facilityRows = computed<FacilityRow[]>(() => this.facilities().map(f => ({
    id: Number(f.id ?? -1),
    facility: f,
    name: f.nameDisplay ?? `Facility ${f.id}`
  })));
  readonly patientRows = computed<PatientRow[]>(() => this.patients().map(p => ({
    id: Number(p.id ?? -1),
    patient: p,
    name: (p.names?.[0]?.nameFirst ?? '') + ' ' + (p.names?.[0]?.nameLast ?? ''),
    mrn: p.identifiers?.[0]?.value ?? ''
  })));
  readonly vaccRows = computed<VaccRow[]>(() => this.vaccinations().map(v => ({
    id: Number(v.id ?? -1),
    vaccination: v,
    cvx: v.vaccine?.vaccineCvxCode ?? '',
    date: String(v.vaccine?.administeredDate ?? '')
  })));

  readonly vxuKind: MessageKindConfig = {
    label: 'VXU',
    placeholder: 'VXU HL7v2 message',
    generate: (ctx, vaccId) => vaccId ? this.hl7.getVXU(ctx, vaccId) : this.hl7.getVXUAll(ctx),
    send: (ctx, vaccId, hl7, regId) => this.hl7.postVXU(ctx, vaccId, hl7, regId),
  };

  onTenantSelect(row: DataRow): void {
    this.pickTenant((row as TenantRow).tenant);
  }

  onFacilitySelect(row: DataRow): void {
    this.pickFacility((row as FacilityRow).facility);
  }

  onPatientSelect(row: DataRow): void {
    this.pickPatient((row as PatientRow).patient);
  }

  onVaccinationSelect(row: DataRow): void {
    this.pickVaccination((row as VaccRow).vaccination);
  }

  readonly tenantFormOpen = signal(false);
  readonly facilityFormOpen = signal(false);
  readonly patientFormOpen = signal(false);
  readonly vaccinationFormOpen = signal(false);

  onTenantCreated(tenant: Tenant): void {
    this.tenantFormOpen.set(false);
    this.pickTenant(tenant);
    this.store.dispatch(FacilityActions.refresh());
  }

  onFacilityCreated(facility: Facility): void {
    this.facilityFormOpen.set(false);
    this.pickFacility(facility);
    this.store.dispatch(FacilityActions.refresh());
  }

  onPatientCreated(saved: EhrPatient | number): void {
    this.patientFormOpen.set(false);
    if (typeof saved === 'number') {
      this.store.dispatch(PatientActions.refresh());
      if (this.chosenTenant()?.id !== undefined && this.chosenFacility()?.id !== undefined) {
        this.store.dispatch(PatientActions.loadPatients({
          tenantId: this.chosenTenant()!.id,
          facilityId: this.chosenFacility()!.id!
        }));
      }
    } else {
      this.pickPatient(saved);
      this.store.dispatch(PatientActions.refresh());
    }
  }

  onVaccinationCreated(saved: VaccinationEvent | number): void {
    this.vaccinationFormOpen.set(false);
    if (typeof saved === 'number') {
      this.store.dispatch(VaccinationActions.refresh());
      if (this.chosenTenant()?.id !== undefined && this.chosenFacility()?.id !== undefined && this.chosenPatient()?.id !== undefined) {
        this.store.dispatch(VaccinationActions.loadVaccinations({
          tenantId: this.chosenTenant()!.id,
          facilityId: this.chosenFacility()!.id!,
          patientId: this.chosenPatient()!.id!,
        }));
      }
    } else {
      this.pickVaccination(saved);
      this.store.dispatch(VaccinationActions.refresh());
    }
  }

  done(): void {
    const tid = this.chosenTenant()?.id;
    const fid = this.chosenFacility()?.id;
    if (tid !== undefined && fid !== undefined) {
      this.router.navigate(['/t', tid, 'f', fid, 'dashboard']);
    } else if (tid !== undefined) {
      this.router.navigate(['/t', tid, 'facilities']);
    } else {
      this.router.navigate(['/home']);
    }
  }
}
