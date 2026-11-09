import {Router} from '@angular/router';
import {aPatient, aVaccinationEvent, ComponentHarness, renderComponent, resetFixtureIds,} from '../../../../testing';
import {initialState as feedbackInitial} from '../../../core/store/feedback/feedback.reducer';
import {adapter as patientAdapter, initialState as patientInitial,} from '../../../core/store/patient/patient.reducer';
import {
  adapter as vaccinationAdapter,
  initialState as vaccinationInitial,
} from '../../../core/store/vaccination/vaccination.reducer';
import {PatientDashboardComponent} from './patient-dashboard.component';

const ROUTE = {tenantId: 1, facilityId: 5, patientId: 7};

describe('PatientDashboardComponent', () => {
  const patient = aPatient({
    id: 7,
    names: [{nameFirst: 'Ada', nameLast: 'Lovelace', nameType: 'L'}],
    sex: 'F',
    groupNames: ['Cohort A', 'Study B'],
  });

  async function render() {
    resetFixtureIds();
    return renderComponent(PatientDashboardComponent, {
      state: {
        route: ROUTE,
        patient: patientAdapter.setAll([patient], patientInitial),
        vaccination: vaccinationAdapter.setAll(
          [aVaccinationEvent({id: 11})],
          vaccinationInitial,
        ),
        feedback: {
          ...feedbackInitial,
          feedbacks: [{id: 1, severity: 'ERROR', code: 'E001', content: 'Bad date'}],
        },
      },
    });
  }

  function panels(h: ComponentHarness<PatientDashboardComponent>): string[] {
    return h.queryAll<HTMLElement>('app-dashboard-panel h2').map((e) => e.textContent?.trim() ?? '');
  }

  it('shows the patient name as the page title', async () => {
    const h = await render();

    expect(h.text('.page-title h1')).toBe('Ada Lovelace');
  });

  it('lays out the panels of the old dashboard', async () => {
    const h = await render();

    expect(panels(h)).toEqual([
      'Actions',
      'Groups',
      'Data quality issues',
      'Immunizations',
      'Recommendations',
      'History',
    ]);
  });

  it('lists the groups the patient belongs to', async () => {
    const h = await render();

    const groups = h.queryAll<HTMLElement>('.groups p-tag').map((t) => t.textContent?.trim());
    expect(groups).toEqual(['Cohort A', 'Study B']);
  });

  it('says so when the patient is in no group', async () => {
    resetFixtureIds();
    const h = await renderComponent(PatientDashboardComponent, {
      state: {
        route: ROUTE,
        patient: patientAdapter.setAll([aPatient({id: 7, groupNames: []})], patientInitial),
      },
    });

    expect(h.text('.panel--groups .placeholder')).toContain('Not a member');
  });

  it('shows the registry issues for this patient', async () => {
    const h = await render();

    expect(h.queryAll('app-feedback-table tbody tr').length).toBe(1);
  });

  it('opens the edit form from the edit tool', async () => {
    const h = await render();

    h.component.onTool('edit');
    h.detectChanges();

    expect(h.component.editOpen()).toBeTrue();
  });

  it('does not offer an open tool, since this is that page', async () => {
    const h = await render();

    expect(h.component.patientTools.some((tool) => tool.action === 'open')).toBeFalse();
  });

  it('opens the HL7 messaging dialog for the current patient', async () => {
    const h = await render();

    h.component.onTool('hl7');
    h.detectChanges();

    expect(h.component.messagingOpen()).toBeTrue();
    expect(h.component.messagingKind().label).toBe('QBP');
    expect(h.component.messagingContext().patientId).toBe(7);
  });

  it('opens the HL7 messaging dialog for a vaccination', async () => {
    const h = await render();
    const vacc = aVaccinationEvent({id: 99});

    h.component.onVaccinationTool({action: 'hl7', vaccination: vacc});
    h.detectChanges();

    expect(h.component.messagingOpen()).toBeTrue();
    expect(h.component.messagingVaccinationId()).toBe(99);
    expect(h.component.messagingKind().label).toBe('VXU');
  });

  it('returns to the facility dashboard', async () => {
    const h = await render();
    const router = h.fixture.debugElement.injector.get(Router);
    const navigate = spyOn(router, 'navigate');

    h.component.backToFacility();

    expect(navigate).toHaveBeenCalledWith(['/t', 1, 'f', 5, 'dashboard']);
  });
});
