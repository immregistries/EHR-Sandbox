import {computed, signal} from '@angular/core';
import {Store} from '@ngrx/store';
import {EhrPatient, Facility, Tenant, VaccinationEvent} from '../../core/models';
import {MessagingContext} from '../../core/services/fhir/messaging.service';
import {FacilityActions} from '../../core/store/facility/facility.actions';
import {PatientActions} from '../../core/store/patient/patient.actions';
import {RegistryActions} from '../../core/store/registry/registry.actions';
import {TenantActions} from '../../core/store/tenant/tenant.actions';
import {VaccinationActions} from '../../core/store/vaccination/vaccination.actions';

/**
 * Wizard-owned context. Every global wizard (today only /vxu-steps) needs this
 * because `ContextEffects` only reacts to route params and does nothing on a
 * global route. Extracting it here keeps the `chosenTenant → loadFacilities →
 * chosenFacility → loadPatients → …` cascade in one place.
 *
 * Owns the cascade and the `-1`-fallback `ctx` that `MessagingBase` expects.
 * Does NOT own the table rows/cols mappers or the registry inline-editing —
 * those stay in the consumer (entity-specific and already concise).
 */
export function createWizardContext(store: Store) {
  const chosenTenant = signal<Tenant | undefined>(undefined);
  const chosenFacility = signal<Facility | undefined>(undefined);
  const chosenPatient = signal<EhrPatient | undefined>(undefined);
  const chosenVaccination = signal<VaccinationEvent | undefined>(undefined);

  const ctx = computed<MessagingContext>(() => ({
    tenantId: chosenTenant()?.id ?? -1,
    facilityId: chosenFacility()?.id ?? -1,
    patientId: chosenPatient()?.id ?? -1,
  }));

  function pickTenant(tenant: Tenant): void {
    chosenTenant.set(tenant);
    chosenFacility.set(undefined);
    chosenPatient.set(undefined);
    chosenVaccination.set(undefined);
    store.dispatch(FacilityActions.clear());
    store.dispatch(PatientActions.clear());
    store.dispatch(VaccinationActions.clear());
    store.dispatch(FacilityActions.loadFacilities({tenantId: tenant.id}));
  }

  function pickFacility(facility: Facility): void {
    chosenFacility.set(facility);
    chosenPatient.set(undefined);
    chosenVaccination.set(undefined);
    store.dispatch(PatientActions.clear());
    store.dispatch(VaccinationActions.clear());
    const tenantId = chosenTenant()?.id;
    if (tenantId !== undefined) {
      store.dispatch(PatientActions.loadPatients({tenantId, facilityId: facility.id!}));
    }
  }

  function pickPatient(patient: EhrPatient): void {
    chosenPatient.set(patient);
    chosenVaccination.set(undefined);
    store.dispatch(VaccinationActions.clear());
    const tenantId = chosenTenant()?.id;
    const facilityId = chosenFacility()?.id;
    if (tenantId !== undefined && facilityId !== undefined) {
      store.dispatch(VaccinationActions.loadVaccinations({tenantId, facilityId, patientId: patient.id!}));
    }
  }

  function pickVaccination(vaccination: VaccinationEvent | undefined): void {
    chosenVaccination.set(vaccination);
  }

  // Seed what every wizard needs on cold entry.
  store.dispatch(TenantActions.loadTenants());
  store.dispatch(RegistryActions.loadRegistries());

  return {
    chosenTenant,
    chosenFacility,
    chosenPatient,
    chosenVaccination,
    ctx,
    pickTenant,
    pickFacility,
    pickPatient,
    pickVaccination,
  };
}

export type WizardContext = ReturnType<typeof createWizardContext>;
