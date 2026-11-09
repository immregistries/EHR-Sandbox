import {Router} from '@angular/router';
import {MessageService, ToastMessageOptions} from 'primeng/api';
import {PatientActions} from '../../core/store/patient/patient.actions';
import {adapter as patientAdapter, initialState as patientInitial} from '../../core/store/patient/patient.reducer';
import {VaccinationActions} from '../../core/store/vaccination/vaccination.actions';
import {aPatient, ComponentHarness, recordDispatches, renderComponent,} from '../../../testing';
import {DashboardComponent} from './dashboard.component';

describe('DashboardComponent', () => {
  const patients = [aPatient({id: 1}), aPatient({id: 2})];

  async function render(route: Record<string, number>): Promise<ComponentHarness<DashboardComponent>> {
    return renderComponent(DashboardComponent, {
      state: {
        route,
        patient: patientAdapter.setAll(patients, patientInitial),
      },
    });
  }

  it('loads the facility patients from the route context', async () => {
    const h = await render({tenantId: 4, facilityId: 9});
    const dispatches = recordDispatches(h.store);

    h.component.refreshPatients();

    expect(dispatches.actions).toEqual([PatientActions.refresh()]);
  });

  it('renders a row per patient', async () => {
    const h = await render({tenantId: 4, facilityId: 9});

    expect(h.queryAll('tbody tr').length).toBeGreaterThanOrEqual(patients.length);
  });

  it('prompts for a patient when none is selected', async () => {
    const h = await render({tenantId: 4, facilityId: 9});

    expect(h.text('.panel--vaccinations .placeholder')).toContain('Select a patient');
  });

  it('titles the immunization panel with the selected patient', async () => {
    const h = await render({tenantId: 4, facilityId: 9, patientId: 1});

    expect(h.component.vaccinationsTitle()).toContain('Ada');
  });

  it('navigates when a patient is selected, instead of mutating state', async () => {
    const h = await render({tenantId: 4, facilityId: 9});
    const router = h.fixture.debugElement.injector.get(Router);
    const navigate = spyOn(router, 'navigate');

    h.component.selectPatient(patients[1]);

    expect(navigate).toHaveBeenCalledWith(['/t', 4, 'f', 9, 'dashboard', 'patients', 2]);
  });

  it('populates an empty facility through the store', async () => {
    const h = await render({tenantId: 4, facilityId: 9});
    const dispatches = recordDispatches(h.store);

    h.component.populateFacility();

    expect(dispatches.actions).toEqual([
      PatientActions.populateFacility({tenantId: 4, facilityId: 9}),
    ]);
  });

  it('populates the selected patient with random vaccinations', async () => {
    const h = await render({tenantId: 4, facilityId: 9, patientId: 1});
    const dispatches = recordDispatches(h.store);

    h.component.populatePatient();

    expect(dispatches.actions).toEqual([
      PatientActions.populatePatient({tenantId: 4, facilityId: 9, patientId: 1}),
    ]);
  });

  it('opens the patient dashboard from the open tool', async () => {
    const h = await render({tenantId: 4, facilityId: 9});
    const router = h.fixture.debugElement.injector.get(Router);
    const navigate = spyOn(router, 'navigate');

    h.component.onPatientTool({action: 'open', patient: patients[0]});

    // The patient's own dashboard, not inline selection.
    expect(navigate).toHaveBeenCalledWith(['/t', 4, 'f', 9, 'patients', 1]);
  });

  it('still selects inline when a row is clicked', async () => {
    const h = await render({tenantId: 4, facilityId: 9});
    const router = h.fixture.debugElement.injector.get(Router);
    const navigate = spyOn(router, 'navigate');

    h.component.selectPatient(patients[0]);

    expect(navigate).toHaveBeenCalledWith(['/t', 4, 'f', 9, 'dashboard', 'patients', 1]);
  });

  it('opens the HL7 messaging dialog for a patient QBP', async () => {
    const h = await render({tenantId: 4, facilityId: 9});

    h.component.onPatientTool({action: 'hl7', patient: patients[0]});
    h.detectChanges();

    expect(h.component.messagingOpen()).toBeTrue();
    expect(h.component.messagingContext().patientId).toBe(1);
    expect(h.component.messagingKind().label).toBe('QBP');
  });

  it('opens the HL7 messaging dialog for a vaccination VXU', async () => {
    const h = await render({tenantId: 4, facilityId: 9, patientId: 1});
    const vacc = {id: 11} as any;

    h.component.onVaccinationTool({action: 'hl7', vaccination: vacc});
    h.detectChanges();

    expect(h.component.messagingOpen()).toBeTrue();
    expect(h.component.messagingVaccinationId()).toBe(11);
    expect(h.component.messagingKind().label).toBe('VXU');
  });

  it('still reports unmigrated dialogs instead of failing silently', async () => {
    const h = await render({tenantId: 4, facilityId: 9});
    const messageService = h.fixture.debugElement.injector.get(MessageService);
    const messages: ToastMessageOptions[] = [];
    spyOn(messageService, 'add').and.callFake((message: ToastMessageOptions) => {
      messages.push(message);
    });

    h.component.onPatientTool({action: 'fhir', patient: patients[0]});

    expect(messages.length).toBe(1);
    expect(messages[0].summary).toContain('FHIR messaging');
  });

  it('dispatches a vaccination refresh', async () => {
    const h = await render({tenantId: 4, facilityId: 9, patientId: 1});
    const dispatches = recordDispatches(h.store);

    h.component.refreshVaccinations();

    expect(dispatches.actions).toEqual([VaccinationActions.refresh()]);
  });
});
