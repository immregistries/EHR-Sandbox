import {FormArray} from '@angular/forms';
import {Facility} from '../../../core/models';
import {aFacility, ComponentHarness, renderComponent, resetFixtureIds} from '../../../../testing';
import {
  adapter as facilityAdapter,
  initialState as facilityInitial
} from '../../../core/store/facility/facility.reducer';
import {FacilityFormComponent} from './facility-form.component';
import {FACILITY_FORM_CONFIG} from './facility-form.config';

describe('FacilityFormComponent', () => {
  let h: ComponentHarness<FacilityFormComponent>;

  beforeEach(async () => {
    resetFixtureIds();
    h = await renderComponent(FacilityFormComponent, {state: {route: {tenantId: 1}}});
  });

  it('renders every configured section in order', () => {
    const titles = h.queryAll<HTMLElement>('app-form-card h3').map((el) => el.textContent?.trim());
    expect(titles).toEqual(FACILITY_FORM_CONFIG.map((card) => card.title));
    expect(titles).toEqual(['Facility name and type', 'Identifiers', 'Address', 'Parent facility']);
  });

  it('marks name required, matching the old form', () => {
    expect(h.component.form().get('nameDisplay')?.hasError('required')).toBeTrue();
  });

  it('blocks submission while required fields are empty', () => {
    let saved = 0;
    h.component.saved.subscribe(() => (saved += 1));
    h.component.submit();
    expect(saved).toBe(0);
    expect(h.component.form().get('nameDisplay')?.touched).toBeTrue();
  });

  it('builds repeating groups for list sections', () => {
    expect(h.component.form().get('identifiers') instanceof FormArray).toBeTrue();
    expect(h.component.form().get('addresses') instanceof FormArray).toBeTrue();
  });
});

describe('FacilityFormComponent parent filtering', () => {
  it('excludes the facility itself from the parent options', async () => {
    resetFixtureIds();
    const self = aFacility({id: 5, nameDisplay: 'Self'});
    const other = aFacility({id: 6, nameDisplay: 'Other'});
    const h = await renderComponent(FacilityFormComponent, {
      state: {
        route: {tenantId: 1},
        facility: facilityAdapter.setAll([self, other], facilityInitial),
      },
      inputs: {facility: self},
    });
    const parentField = h.component.resolvedConfig().find((c) => c.title === 'Parent facility')?.fields[0];
    const codes = parentField?.options?.map((o) => o.code) ?? [];
    expect(codes).not.toContain('5');
    expect(codes).toContain('6');
  });
});

describe('FacilityFormComponent when editing', () => {
  it('populates the form from the facility being edited', async () => {
    resetFixtureIds();
    const facility = aFacility({id: 9, nameDisplay: 'North Clinic', type: 'clinic'});
    const h = await renderComponent(FacilityFormComponent, {
      state: {route: {tenantId: 1}},
      inputs: {facility},
    });
    expect(h.component.form().get('nameDisplay')?.value).toBe('North Clinic');
    expect(h.component.form().get('type')?.value).toBe('clinic');
    expect(h.component.isCreating()).toBeFalse();
  });

  it('normalises a numeric parentFacility for the select', async () => {
    resetFixtureIds();
    const parent = aFacility({id: 3, nameDisplay: 'Parent'});
    const facility = aFacility({id: 9, nameDisplay: 'Child', parentFacility: 3 as unknown as Facility});
    const h = await renderComponent(FacilityFormComponent, {
      state: {
        route: {tenantId: 1},
        facility: facilityAdapter.setAll([parent, facility], facilityInitial),
      },
      inputs: {facility},
    });
    expect(h.component.form().get('parentFacility')?.value).toBe('3');
  });
});
