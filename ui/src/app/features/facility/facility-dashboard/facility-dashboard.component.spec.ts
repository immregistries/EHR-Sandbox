import {Router} from '@angular/router';
import {aFacility, ComponentHarness, renderComponent, resetFixtureIds} from '../../../../testing';
import {
  adapter as facilityAdapter,
  initialState as facilityInitial,
} from '../../../core/store/facility/facility.reducer';
import {initialState as feedbackInitial} from '../../../core/store/feedback/feedback.reducer';
import {FacilityDashboardComponent} from './facility-dashboard.component';

describe('FacilityDashboardComponent', () => {
  const facilities = [
    aFacility({id: 5, nameDisplay: 'North Clinic', type: 'clinic'}),
    aFacility({id: 6, nameDisplay: 'North Annex', type: 'satellite', parentFacility: 5}),
    aFacility({id: 7, nameDisplay: 'North Lab', type: 'lab', parentFacility: 5}),
    aFacility({id: 8, nameDisplay: 'South Clinic'}),
  ];

  async function render(facilityId = 5) {
    resetFixtureIds();
    return renderComponent(FacilityDashboardComponent, {
      state: {
        route: {tenantId: 1, facilityId},
        facility: facilityAdapter.setAll(facilities, facilityInitial),
        feedback: {
          ...feedbackInitial,
          feedbacks: [{id: 1, severity: 'WARN', code: 'W1', content: 'Something'}],
        },
      },
    });
  }

  function panels(h: ComponentHarness<FacilityDashboardComponent>): string[] {
    return h.queryAll<HTMLElement>('app-dashboard-panel h2').map((e) => e.textContent?.trim() ?? '');
  }

  it('shows the facility name as the page title', async () => {
    const h = await render();

    expect(h.text('.page-title h1')).toBe('North Clinic');
  });

  it('lays out the panels of the old dashboard', async () => {
    const h = await render();

    expect(panels(h)).toEqual([
      'Actions',
      'Parent facility',
      'Child facilities',
      'Issues for this facility',
    ]);
  });

  it('lists only the children of this facility', async () => {
    const h = await render();

    expect(h.component.children().map((row) => row.name)).toEqual([
      'North Annex',
      'North Lab',
    ]);
  });

  it('says so when the facility is top level', async () => {
    const h = await render();

    expect(h.component.parent()).toBeUndefined();
    expect(h.text('.panel--parent .placeholder')).toContain('top-level');
  });

  it('resolves a parent referenced by id', async () => {
    const h = await render(6);

    expect(h.component.parent()?.nameDisplay).toBe('North Clinic');
  });

  it('opens a child facility dashboard', async () => {
    const h = await render();
    const router = h.fixture.debugElement.injector.get(Router);
    const navigate = spyOn(router, 'navigate');

    h.component.open(facilities[1]);

    expect(navigate).toHaveBeenCalledWith(['/t', 1, 'f', 6, 'facility']);
  });

  it('shows the issues reported against this facility', async () => {
    const h = await render();

    expect(h.queryAll('.panel--issues tbody tr').length).toBe(1);
  });
});
