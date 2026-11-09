import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {Router} from '@angular/router';
import {Store} from '@ngrx/store';
import {ButtonModule} from 'primeng/button';
import {CardModule} from 'primeng/card';
import {StepperModule} from 'primeng/stepper';
import {EhrPatient, Facility, Tenant, VaccinationEvent} from '../../core/models';
import {Hl7Service} from '../../core/services/fhir/hl7.service';
import {MessagingContext} from '../../core/services/fhir/messaging.service';
import {FacilityActions} from '../../core/store/facility/facility.actions';
import {PatientActions} from '../../core/store/patient/patient.actions';
import {VaccinationActions} from '../../core/store/vaccination/vaccination.actions';
import {selectAllFacilities} from '../../core/store/facility/facility.selectors';
import {selectAllPatients} from '../../core/store/patient/patient.selectors';
import {selectAllVaccinations} from '../../core/store/vaccination/vaccination.selectors';
import {selectAllTenants} from '../../core/store/tenant/tenant.selectors';
import {selectRouteFacilityId, selectRouteTenantId} from '../../core/store/router.selectors';
import {DataTableComponent} from '../../shared/components/data-table/data-table.component';
import {DataColumn} from '../../shared/components/data-table/data-table.model';
import {MessageComposerComponent} from '../../shared/messaging/message-composer.component';
import {MessageKindConfig} from '../../shared/messaging/message-kind.config';

/**
 * Guided VXU wizard: tenant → facility → registry → patient → vacc → send.
 * Modernised from the old mat-stepper. Context lives in the url + store;
 * steps that are already satisfied (tenant/facility in url) show "Skip".
 */
@Component({
  selector: 'app-vxu-steps',
  standalone: true,
  imports: [ButtonModule, CardModule, StepperModule, DataTableComponent, MessageComposerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page vxu-steps">
      <header class="page-header">
        <h1>VXU Step by Step</h1>
        <span class="subtitle">Build context, pick a patient, create a vaccination, send the VXU</span>
      </header>

      <p-stepper [value]="step()" linear>
        <p-step-list>
          <p-step [value]="1">Environment</p-step>
          <p-step [value]="2">Facility</p-step>
          <p-step [value]="3">Patient</p-step>
          <p-step [value]="4">Vaccination</p-step>
          <p-step [value]="5">Send VXU</p-step>
        </p-step-list>

        <p-step-panels>
          <!-- 1 — Environment -->
          <p-step-panel [value]="1">
            <ng-template #content let-activateCallback="activateCallback">
              <div class="step-panel">
                <p>Select a tenant / testing environment.</p>
                <app-data-table [rows]="tenantRows()" [columns]="tenantCols" [loading]="false" (rowSelect)="pickTenant($event.tenant); activateCallback(2)" />
                @if (tenantId() > 0) {
                  <p-button label="Skip — already selected" severity="secondary" [text]="true" (onClick)="activateCallback(2)" />
                }
              </div>
            </ng-template>
          </p-step-panel>

          <!-- 2 — Facility -->
          <p-step-panel [value]="2">
            <ng-template #content let-activateCallback="activateCallback">
              <div class="step-panel">
                <p>Select a facility.</p>
                <app-data-table [rows]="facilityRows()" [columns]="facilityCols" [loading]="false" (rowSelect)="pickFacility($event.facility); activateCallback(3)" />
                @if (facilityId() > 0) {
                  <p-button label="Skip — already selected" severity="secondary" [text]="true" (onClick)="activateCallback(3)" />
                }
              </div>
            </ng-template>
          </p-step-panel>

          <!-- 3 — Patient -->
          <p-step-panel [value]="3">
            <ng-template #content let-activateCallback="activateCallback">
              <div class="step-panel">
                <p>Select a patient (or create one via the facility dashboard).</p>
                <app-data-table [rows]="patientRows()" [columns]="patientCols" [loading]="false" (rowSelect)="pickPatient($event.patient); activateCallback(4)" />
                @if (chosenPatient()) {
                  <p-button label="Continue" icon="pi pi-arrow-right" (onClick)="activateCallback(4)" />
                }
              </div>
            </ng-template>
          </p-step-panel>

          <!-- 4 — Vaccination -->
          <p-step-panel [value]="4">
            <ng-template #content let-activateCallback="activateCallback">
              <div class="step-panel">
                <p>Select a vaccination (or create one via the patient dashboard).</p>
                <app-data-table [rows]="vaccRows()" [columns]="vaccCols" [loading]="false" (rowSelect)="pickVaccination($event.vaccination); activateCallback(5)" />
                <div class="step-actions">
                  <p-button label="Skip — send VXU for all vaccinations" severity="secondary" [outlined]="true" (onClick)="pickVaccination(undefined); activateCallback(5)" />
                  @if (chosenVaccination()) {
                    <p-button label="Continue" icon="pi pi-arrow-right" (onClick)="activateCallback(5)" />
                  }
                </div>
              </div>
            </ng-template>
          </p-step-panel>

          <!-- 5 — Send -->
          <p-step-panel [value]="5">
            <ng-template #content>
              <div class="step-panel">
                <app-message-composer [context]="ctx()" [kind]="vxuKind" [vaccinationId]="chosenVaccination()?.id" />
                <p-button label="Done — back to dashboard" severity="secondary" [outlined]="true" (onClick)="done()" />
              </div>
            </ng-template>
          </p-step-panel>
        </p-step-panels>
      </p-stepper>
    </div>
  `,
  styles: `
    .vxu-steps { max-width: 960px; }
    .page-header h1 { margin: 0; font-size: 1.35rem; }
    .subtitle { color: var(--p-text-muted-color); font-size: 0.9rem; }
    .step-panel { display: flex; flex-direction: column; gap: 1rem; padding: 1rem 0; }
    .step-actions { display: flex; gap: 0.5rem; flex-wrap: wrap; }
  `,
})
export class VxuStepsComponent {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly hl7 = inject(Hl7Service);

  readonly step = signal(1);

  readonly tenantId = this.store.selectSignal(selectRouteTenantId);
  readonly facilityId = this.store.selectSignal(selectRouteFacilityId);

  readonly tenants = this.store.selectSignal(selectAllTenants);
  readonly facilities = this.store.selectSignal(selectAllFacilities);
  readonly patients = this.store.selectSignal(selectAllPatients);
  readonly vaccinations = this.store.selectSignal(selectAllVaccinations);

  readonly chosenPatient = signal<EhrPatient | undefined>(undefined);
  readonly chosenVaccination = signal<VaccinationEvent | undefined>(undefined);

  readonly tenantCols: DataColumn[] = [{field: 'name', header: 'Tenant'}];
  readonly facilityCols: DataColumn[] = [{field: 'name', header: 'Facility'}];
  readonly patientCols: DataColumn[] = [{field: 'name', header: 'Patient'}, {field: 'mrn', header: 'MRN'}];
  readonly vaccCols: DataColumn[] = [{field: 'cvx', header: 'CVX'}, {field: 'date', header: 'Date'}];

  readonly tenantRows = computed(() => this.tenants().map(t => ({id: t.id, tenant: t, name: t.nameDisplay ?? `Tenant ${t.id}`})));
  readonly facilityRows = computed(() => this.facilities().map(f => ({id: f.id, facility: f, name: f.nameDisplay ?? `Facility ${f.id}`})));
  readonly patientRows = computed(() => this.patients().map(p => ({id: p.id, patient: p, name: (p.names?.[0]?.nameFirst ?? '') + ' ' + (p.names?.[0]?.nameLast ?? ''), mrn: p.identifiers?.[0]?.value ?? ''})));
  readonly vaccRows = computed(() => this.vaccinations().map(v => ({id: v.id, vaccination: v, cvx: v.vaccine?.vaccineCvxCode ?? '', date: v.vaccine?.administeredDate ?? ''})));

  readonly ctx = computed<MessagingContext>(() => ({
    tenantId: this.tenantId(),
    facilityId: this.facilityId(),
    patientId: this.chosenPatient()?.id ?? -1,
  }));

  readonly vxuKind: MessageKindConfig = {
    label: 'VXU',
    placeholder: 'VXU HL7v2 message',
    generate: (ctx, vaccId) => vaccId ? this.hl7.getVXU(ctx, vaccId) : this.hl7.getVXUAll(ctx),
    send: (ctx, vaccId, hl7, regId) => this.hl7.postVXU(ctx, vaccId, hl7, regId),
  };

  pickTenant(t: Tenant): void {
    this.store.dispatch({type: '[Tenant] Set Current', tenant: t} as any);
  }
  pickFacility(f: Facility): void {
    this.store.dispatch(FacilityActions.loadFacility({tenantId: this.tenantId(), facilityId: f.id!}));
    this.router.navigate(['/t', this.tenantId(), 'f', f.id, 'vxu-steps']);
  }
  pickPatient(p: EhrPatient): void {
    this.chosenPatient.set(p);
    this.store.dispatch(VaccinationActions.loadVaccinations({tenantId: this.tenantId(), facilityId: this.facilityId(), patientId: p.id!}));
  }
  pickVaccination(v: VaccinationEvent | undefined): void {
    this.chosenVaccination.set(v);
  }
  done(): void {
    this.router.navigate(['/t', this.tenantId(), 'f', this.facilityId(), 'dashboard']);
  }
}
