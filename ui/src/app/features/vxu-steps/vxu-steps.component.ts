import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {Router} from '@angular/router';
import {Store} from '@ngrx/store';
import {ButtonModule} from 'primeng/button';
import {CardModule} from 'primeng/card';
import {DialogModule} from 'primeng/dialog';
import {TagModule} from 'primeng/tag';
import {StepperModule} from 'primeng/stepper';
import {EhrPatient, Facility, ImmunizationRegistry, Tenant, VaccinationEvent} from '../../core/models';
import {Hl7Service} from '../../core/services/fhir/hl7.service';
import {MessagingContext} from '../../core/services/fhir/messaging.service';
import {FacilityActions} from '../../core/store/facility/facility.actions';
import {PatientActions} from '../../core/store/patient/patient.actions';
import {RegistryActions} from '../../core/store/registry/registry.actions';
import {TenantActions} from '../../core/store/tenant/tenant.actions';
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
import {DataTableComponent} from '../../shared/components/data-table/data-table.component';
import {DataColumn, DataRow} from '../../shared/components/data-table/data-table.model';
import {MessageComposerComponent} from '../../shared/messaging/message-composer.component';
import {MessageKindConfig} from '../../shared/messaging/message-kind.config';
import {RegistryCheckComponent} from '../settings/registry-check/registry-check.component';
import {RegistryFormComponent} from '../settings/registry-form/registry-form.component';

type TenantRow = DataRow & { tenant: Tenant; name: string };
type FacilityRow = DataRow & { facility: Facility; name: string };
type PatientRow = DataRow & { patient: EhrPatient; name: string; mrn: string };
type VaccRow = DataRow & { vaccination: VaccinationEvent; cvx: string; date: string };

/**
 * Guided VXU wizard: tenant → facility → registry → patient → vacc → send.
 * Modernised from the old mat-stepper. Context is owned by this component's
 * local signals (chosenTenant / chosenFacility / chosenPatient), not the url —
 * the wizard lives on the global /vxu-steps route so it must drive every load
 * itself. The old route-bound ContextEffects only react to routerNavigatedAction
 * with a tenantId in the url, which never fires here.
 */
@Component({
  selector: 'app-vxu-steps',
  standalone: true,
  imports: [ButtonModule, CardModule, DialogModule, StepperModule, TagModule, DataTableComponent, MessageComposerComponent, TenantFormComponent, FacilityFormComponent, PatientFormComponent, VaccinationFormComponent, RegistryFormComponent, RegistryCheckComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page vxu-steps">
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
              <div class="step-panel">
                <div class="step-header-row">
                  <p>Select a tenant / testing environment.</p>
                  <p-button label="New tenant" icon="pi pi-plus" severity="secondary" [outlined]="true" size="small" (onClick)="tenantFormOpen.set(true)" />
                </div>
                @if (chosenTenant()) {
                  <p class="chosen">Selected: <strong>{{ chosenTenant()!.nameDisplay ?? 'Tenant ' + chosenTenant()!.id }}</strong></p>
                }
                <app-data-table [rows]="tenantRows()" [columns]="tenantCols" [loading]="false" (rowSelect)="onTenantSelect($event); activateCallback(2)" />
              </div>
            </ng-template>
          </p-step-panel>

          <!-- 2 — Facility -->
          <p-step-panel [value]="2">
            <ng-template #content let-activateCallback="activateCallback">
              <div class="step-panel">
                <div class="step-header-row">
                  <p>Select a facility.</p>
                  @if (chosenTenant()) {
                    <p-button label="New facility" icon="pi pi-plus" severity="secondary" [outlined]="true" size="small" (onClick)="facilityFormOpen.set(true)" />
                  }
                </div>
                @if (!chosenTenant()) {
                  <p class="hint">Pick an environment first.</p>
                } @else {
                  @if (chosenFacility()) {
                    <p class="chosen">Selected: <strong>{{ chosenFacility()!.nameDisplay ?? 'Facility ' + chosenFacility()!.id }}</strong></p>
                  }
                  <app-data-table [rows]="facilityRows()" [columns]="facilityCols" [loading]="false" (rowSelect)="onFacilitySelect($event); activateCallback(3)" />
                }
              </div>
            </ng-template>
          </p-step-panel>

          <!-- 3 — IIS connection -->
          <p-step-panel [value]="3">
            <ng-template #content let-activateCallback="activateCallback">
              <div class="step-panel">
                <p>Configure the remote IIS to send to. The default registry is used when this step is skipped.</p>

                <div class="registry-step">
                  <nav class="registry-list" aria-label="Registries">
                    @for (registry of registries(); track registry.id) {
                      <button type="button" class="registry" [class.registry--active]="selectedRegistryId() === registry.id" (click)="pickRegistry(registry)">
                        <span class="registry-name">{{ registry.name || 'Unnamed registry' }}</span>
                        @if (registry.default) { <p-tag value="default" severity="success" [rounded]="true" /> }
                        <span class="registry-url">{{ registry.iisFhirUrl || registry.iisHl7Url || '—' }}</span>
                      </button>
                    } @empty {
                      <p class="empty">{{ registriesLoading() ? 'Loading registries…' : 'No registries yet. Add one below, or skip to use whatever the IIS defaults to.' }}</p>
                    }
                  </nav>

                  <div class="registry-detail">
                    @if (editingRegistry(); as reg) {
                      <app-registry-form [registry]="reg" (saved)="onRegistrySaved($event)" (checkRequested)="openRegistryCheck($event)" (duplicate)="duplicateRegistry()" (deleted)="onRegistryDelete($event)" />
                    } @else if (creatingRegistry()) {
                      <app-registry-form [registry]="draftRegistry()" (saved)="onRegistrySaved($event)" />
                    } @else {
                      <p-button label="New IIS connection" icon="pi pi-plus" severity="secondary" [outlined]="true" (onClick)="startNewRegistry()" />
                    }
                  </div>
                </div>

                <div class="step-actions">
                  <p-button label="Skip — use default" severity="secondary" [text]="true" icon="pi pi-forward" (onClick)="activateCallback(4)" />
                  @if (selectedRegistryId() !== undefined || draftRegistry()) {
                    <p-button label="Continue" icon="pi pi-arrow-right" (onClick)="activateCallback(4)" />
                  }
                </div>
              </div>
            </ng-template>
          </p-step-panel>

          <!-- 4 — Patient -->
          <p-step-panel [value]="4">
            <ng-template #content let-activateCallback="activateCallback">
              <div class="step-panel">
                <div class="step-header-row">
                  <p>Select a patient.</p>
                  @if (chosenFacility()) {
                    <p-button label="New patient" icon="pi pi-plus" severity="secondary" [outlined]="true" size="small" (onClick)="patientFormOpen.set(true)" />
                  }
                </div>
                @if (!chosenFacility()) {
                  <p class="hint">Pick a facility first.</p>
                } @else {
                  <app-data-table [rows]="patientRows()" [columns]="patientCols" [loading]="false" (rowSelect)="onPatientSelect($event); activateCallback(5)" />
                  @if (chosenPatient()) {
                    <p-button label="Continue" icon="pi pi-arrow-right" (onClick)="activateCallback(5)" />
                  }
                }
              </div>
            </ng-template>
          </p-step-panel>

          <!-- 5 — Vaccination -->
          <p-step-panel [value]="5">
            <ng-template #content let-activateCallback="activateCallback">
              <div class="step-panel">
                <div class="step-header-row">
                  <p>Select a vaccination.</p>
                  @if (chosenPatient()) {
                    <p-button label="New immunization" icon="pi pi-plus" severity="secondary" [outlined]="true" size="small" (onClick)="vaccinationFormOpen.set(true)" />
                  }
                </div>
                @if (!chosenPatient()) {
                  <p class="hint">Pick a patient first.</p>
                } @else {
                  <app-data-table [rows]="vaccRows()" [columns]="vaccCols" [loading]="false" (rowSelect)="onVaccinationSelect($event); activateCallback(6)" />
                  <div class="step-actions">
                    <p-button label="Skip — send VXU for all vaccinations" severity="secondary" [outlined]="true" (onClick)="pickVaccination(undefined); activateCallback(6)" />
                    @if (chosenVaccination()) {
                      <p-button label="Continue" icon="pi pi-arrow-right" (onClick)="activateCallback(6)" />
                    }
                  </div>
                }
              </div>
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

      <p-dialog header="Connection check" [visible]="checkingRegistry() !== undefined" (visibleChange)="!$event && checkingRegistry.set(undefined)" [modal]="true" [draggable]="false" [style]="{width: 'min(560px, 95vw)'}">
        @if (checkingRegistry(); as registry) { <app-registry-check [registry]="registry" /> }
      </p-dialog>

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
  styles: `
    .vxu-steps { max-width: 960px; }
    .page-header h1 { margin: 0; font-size: 1.35rem; }
    .subtitle { color: var(--p-text-muted-color); font-size: 0.9rem; }
    .step-panel { display: flex; flex-direction: column; gap: 1rem; padding: 1rem 0; }
    .step-header-row { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
    .step-header-row p { margin: 0; }
    .step-actions { display: flex; gap: 0.5rem; flex-wrap: wrap; }
    .chosen { font-size: 0.9rem; }
    .hint { color: var(--p-text-muted-color); font-size: 0.9rem; }
    .registry-step { display: grid; grid-template-columns: 220px 1fr; gap: 1rem; }
    @media (max-width: 640px) { .registry-step { grid-template-columns: 1fr; } }
    .registry-list { display: flex; flex-direction: column; gap: 0.5rem; }
    .registry { text-align: left; border: 1px solid var(--p-content-border-color); border-radius: 8px; padding: 0.6rem 0.75rem; background: transparent; cursor: pointer; display: flex; flex-direction: column; gap: 0.25rem; }
    .registry--active { border-color: var(--p-primary-color); background: color-mix(in srgb, var(--p-primary-color) 8%, transparent); }
    .registry-name { font-weight: 600; font-size: 0.9rem; }
    .registry-url { font-size: 0.78rem; color: var(--p-text-muted-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .registry-detail { min-width: 0; }
    .empty { color: var(--p-text-muted-color); font-size: 0.9rem; }
  `,
})
export class VxuStepsComponent {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly hl7 = inject(Hl7Service);

  readonly step = signal(1);

  // Wizard-owned context — the global /vxu-steps route carries no tenant/facility
  // params, so route selectors are always -1 here. Every load is driven from the
  // signals below, not from ContextEffects.
  readonly chosenTenant = signal<Tenant | undefined>(undefined);
  readonly chosenFacility = signal<Facility | undefined>(undefined);
  readonly chosenPatient = signal<EhrPatient | undefined>(undefined);
  readonly chosenVaccination = signal<VaccinationEvent | undefined>(undefined);

  readonly tenants = this.store.selectSignal(selectAllTenants);
  readonly facilities = this.store.selectSignal(selectAllFacilities);
  readonly patients = this.store.selectSignal(selectAllPatients);
  readonly vaccinations = this.store.selectSignal(selectAllVaccinations);
  readonly registries = this.store.selectSignal(selectAllRegistries);
  readonly registriesLoading = this.store.selectSignal(selectRegistriesLoading);

  // Registry inline editing — mirrors settings-page but lighter.
  readonly selectedRegistryId = signal<number | undefined>(undefined);
  readonly draftRegistry = signal<ImmunizationRegistry | undefined>(undefined);
  readonly checkingRegistry = signal<ImmunizationRegistry | undefined>(undefined);

  readonly creatingRegistry = computed(() => this.draftRegistry() !== undefined);
  readonly editingRegistry = computed(() => {
    const draft = this.draftRegistry();
    if (draft) return undefined;
    const id = this.selectedRegistryId();
    return id !== undefined ? this.registries().find(r => r.id === id) : undefined;
  });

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

  readonly ctx = computed<MessagingContext>(() => ({
    tenantId: this.chosenTenant()?.id ?? -1,
    facilityId: this.chosenFacility()?.id ?? -1,
    patientId: this.chosenPatient()?.id ?? -1,
  }));

  readonly vxuKind: MessageKindConfig = {
    label: 'VXU',
    placeholder: 'VXU HL7v2 message',
    generate: (ctx, vaccId) => vaccId ? this.hl7.getVXU(ctx, vaccId) : this.hl7.getVXUAll(ctx),
    send: (ctx, vaccId, hl7, regId) => this.hl7.postVXU(ctx, vaccId, hl7, regId),
  };

  constructor() {
    this.store.dispatch(TenantActions.loadTenants());
    this.store.dispatch(RegistryActions.loadRegistries());
  }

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

  pickTenant(t: Tenant): void {
    this.chosenTenant.set(t);
    // Facilities were cleared on construction or by a previous tenant pick
    // via ContextEffects.facilityChanged — re-seed them for this tenant.
    this.chosenFacility.set(undefined);
    this.chosenPatient.set(undefined);
    this.chosenVaccination.set(undefined);
    this.store.dispatch(FacilityActions.clear());
    this.store.dispatch(PatientActions.clear());
    this.store.dispatch(VaccinationActions.clear());
    this.store.dispatch(FacilityActions.loadFacilities({tenantId: t.id}));
  }

  pickFacility(f: Facility): void {
    this.chosenFacility.set(f);
    this.chosenPatient.set(undefined);
    this.chosenVaccination.set(undefined);
    this.store.dispatch(PatientActions.clear());
    this.store.dispatch(VaccinationActions.clear());
    const tenantId = this.chosenTenant()?.id;
    if (tenantId !== undefined) {
      this.store.dispatch(PatientActions.loadPatients({tenantId, facilityId: f.id!}));
    }
  }

  pickPatient(p: EhrPatient): void {
    this.chosenPatient.set(p);
    this.chosenVaccination.set(undefined);
    this.store.dispatch(VaccinationActions.clear());
    const tenantId = this.chosenTenant()?.id;
    const facilityId = this.chosenFacility()?.id;
    if (tenantId !== undefined && facilityId !== undefined) {
      this.store.dispatch(VaccinationActions.loadVaccinations({tenantId, facilityId, patientId: p.id!}));
    }
  }

  pickVaccination(v: VaccinationEvent | undefined): void {
    this.chosenVaccination.set(v);
  }

  // — Registry inline management —

  pickRegistry(registry: ImmunizationRegistry): void {
    this.draftRegistry.set(undefined);
    this.selectedRegistryId.set(registry.id);
  }

  startNewRegistry(): void {
    this.selectedRegistryId.set(undefined);
    this.draftRegistry.set({});
  }

  onRegistrySaved(registry: ImmunizationRegistry): void {
    this.draftRegistry.set(undefined);
    this.selectedRegistryId.set(registry.id);
  }

  openRegistryCheck(registry: ImmunizationRegistry): void {
    this.checkingRegistry.set(registry);
  }

  duplicateRegistry(): void {
    const current = this.editingRegistry();
    if (!current) return;
    this.selectedRegistryId.set(undefined);
    this.draftRegistry.set({...current, id: undefined, default: false, name: `${current.name ?? 'Registry'} copy`});
  }

  onRegistryDelete(id: number): void {
    this.store.dispatch(RegistryActions.deleteRegistry({registryId: id}));
    this.selectedRegistryId.set(undefined);
  }

  readonly tenantFormOpen = signal(false);
  readonly facilityFormOpen = signal(false);
  readonly patientFormOpen = signal(false);
  readonly vaccinationFormOpen = signal(false);

  onTenantCreated(tenant: Tenant): void {
    this.tenantFormOpen.set(false);
    this.pickTenant(tenant);
    this.store.dispatch(TenantActions.refresh());
  }

  onFacilityCreated(facility: Facility): void {
    this.facilityFormOpen.set(false);
    this.pickFacility(facility);
    this.store.dispatch(FacilityActions.refresh());
  }

  onPatientCreated(saved: EhrPatient | number): void {
    this.patientFormOpen.set(false);
    if (typeof saved === 'number') {
      // Created via POST, backend returns an id — refresh and let the user pick.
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
