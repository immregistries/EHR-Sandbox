import {ChangeDetectionStrategy, Component, inject, signal} from '@angular/core';
import {Router, RouterLink} from '@angular/router';
import {Store} from '@ngrx/store';
import {MessageService} from 'primeng/api';
import {ButtonModule} from 'primeng/button';
import {CardModule} from 'primeng/card';
import {StepperModule} from 'primeng/stepper';
import {Facility, Tenant} from '../../core/models';
import {FacilityService, TenantService} from '../../core/services';
import {selectAllRegistries, selectRegistriesLoading} from '../../core/store/registry/registry.selectors';
import {TenantActions} from '../../core/store/tenant/tenant.actions';
import {FacilityFormComponent} from '../facility/facility-form/facility-form.component';
import {TenantFormComponent} from '../tenant/tenant-form/tenant-form.component';
import {createWizardContext} from '../../shared/wizard/wizard-context';
import {RegistryStepComponent} from '../../shared/wizard/registry-step.component';

/**
 * Initial configuration wizard: intro → create tenant → create facility →
 * configure remote IIS → ready. Port of the old `StepsComponent` (`/first-steps`),
 * modernised to PrimeNG + the shared `wizard/` primitives. The form steps are
 * create-only (the old behaviour) rather than the select-or-create tables in
 * vxu-steps; the random-sample shortcut is preserved as an explicit action.
 */
@Component({
  selector: 'app-first-steps',
  standalone: true,
  imports: [RouterLink, ButtonModule, CardModule, StepperModule, TenantFormComponent, FacilityFormComponent, RegistryStepComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page wizard-page">
      <header class="page-header">
        <h1>First steps</h1>
        <span class="subtitle">Set up a testing environment, a facility, and a registry connection</span>
      </header>

      <p-stepper [value]="step()" [linear]="true">
        <p-step-list>
          <p-step [value]="1">Initial configuration</p-step>
          <p-step [value]="2">Create environment</p-step>
          <p-step [value]="3">Create facility</p-step>
          <p-step [value]="4">Configure remote IIS</p-step>
          <p-step [value]="5">Ready</p-step>
        </p-step-list>

        <p-step-panels>
          <!-- 1 — Intro -->
          <p-step-panel [value]="1">
            <ng-template #content let-activateCallback="activateCallback">
              <div class="step-panel">
                <h3>For first time users</h3>
                <ul>
                  <li>Set up a tenant / testing environment</li>
                  <li>Set up a facility</li>
                  <li>Configure the remote IIS connection for HL7v2 SOAP or FHIR REST</li>
                </ul>

                <div class="step-actions">
                  <p-button label="Skip configuration" icon="pi pi-forward" severity="secondary" [outlined]="true" (onClick)="goToDashboard()" />
                  <p-button label="Step by step configuration" icon="pi pi-play" (onClick)="activateCallback(2)" />
                  <p-button label="Random configuration" icon="pi pi-sparkles" severity="secondary" [loading]="randomLoading()" (onClick)="random()" />
                </div>
              </div>
            </ng-template>
          </p-step-panel>

          <!-- 2 — Create tenant -->
          <p-step-panel [value]="2">
            <ng-template #content let-activateCallback="activateCallback">
              <div class="step-panel">
                <p class="hint">Choose a name for the testing environment.</p>
                <app-tenant-form (saved)="onTenantCreated($event); activateCallback(3)" />
                @if (chosenTenant()) {
                  <div class="step-actions">
                    <p-button label="Continue" icon="pi pi-arrow-right" (onClick)="activateCallback(3)" />
                  </div>
                }
              </div>
            </ng-template>
          </p-step-panel>

          <!-- 3 — Create facility -->
          <p-step-panel [value]="3">
            <ng-template #content let-activateCallback="activateCallback">
              <div class="step-panel">
                @if (!chosenTenant()) {
                  <p class="hint">Create an environment first.</p>
                  <p-button label="Back" severity="secondary" [text]="true" (onClick)="activateCallback(2)" />
                } @else {
                  <app-facility-form [tenantId]="chosenTenant()!.id" (saved)="onFacilityCreated($event); activateCallback(4)" />
                }
              </div>
            </ng-template>
          </p-step-panel>

          <!-- 4 — Configure IIS -->
          <p-step-panel [value]="4">
            <ng-template #content let-activateCallback="activateCallback">
              <app-registry-step [registries]="registries()" [registriesLoading]="registriesLoading()" (skipped)="activateCallback(5)" (continued)="activateCallback(5)" />
            </ng-template>
          </p-step-panel>

          <!-- 5 — Ready -->
          <p-step-panel [value]="5">
            <ng-template #content>
              <div class="step-panel">
                <div class="step-actions">
                  <p-button label="Use EHR Sandbox" icon="pi pi-arrow-right" (onClick)="goToDashboard()" />
                </div>

                <h3>Other step by step tutorials</h3>
                <ul>
                  <li><a routerLink="/vxu-steps">Produce VXU step by step</a></li>
                </ul>
              </div>
            </ng-template>
          </p-step-panel>
        </p-step-panels>
      </p-stepper>
    </div>
  `,
  styleUrls: ['../../shared/wizard/wizard.scss'],
})
export class FirstStepsComponent {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly tenantService = inject(TenantService);
  private readonly facilityService = inject(FacilityService);
  private readonly messageService = inject(MessageService);

  readonly step = signal(1);
  readonly randomLoading = signal(false);

  private readonly wizard = createWizardContext(this.store);
  readonly chosenTenant = this.wizard.chosenTenant;
  readonly chosenFacility = this.wizard.chosenFacility;

  readonly registries = this.store.selectSignal(selectAllRegistries);
  readonly registriesLoading = this.store.selectSignal(selectRegistriesLoading);

  onTenantCreated(tenant: Tenant): void {
    this.wizard.pickTenant(tenant);
  }

  onFacilityCreated(facility: Facility): void {
    this.wizard.pickFacility(facility);
  }

  goToDashboard(): void {
    const tenantId = this.chosenTenant()?.id;
    const facilityId = this.chosenFacility()?.id;
    if (tenantId && facilityId) {
      this.router.navigate(['/t', tenantId, 'f', facilityId, 'dashboard']);
    } else if (tenantId) {
      this.router.navigate(['/t', tenantId, 'facilities']);
    } else {
      this.router.navigate(['/home']);
    }
  }

  /** Old StepsComponent.random(): random tenant + random facility (populate) → dashboard. */
  random(): void {
    this.randomLoading.set(true);
    this.tenantService.getRandom().subscribe({
      next: (tenant) => {
        this.tenantService.postTenant(tenant).subscribe({
          next: (tenantRes) => {
            const savedTenant = tenantRes.body;
            if (!savedTenant) {
              this.randomLoading.set(false);
              return;
            }
            this.store.dispatch(TenantActions.refresh());
            const tenantId = savedTenant.id;
            this.facilityService.getRandom(tenantId).subscribe({
              next: (facility) => {
                this.facilityService.postFacility(tenantId, facility, true).subscribe({
                  next: (facilityRes) => {
                    this.randomLoading.set(false);
                    const savedFacility = facilityRes.body;
                    if (savedFacility?.id) {
                      this.router.navigate(['/t', tenantId, 'f', savedFacility.id, 'dashboard']);
                    } else {
                      this.router.navigate(['/t', tenantId, 'facilities']);
                    }
                    this.messageService.add({
                      severity: 'success',
                      summary: 'Sample data created',
                      detail: `${savedTenant.nameDisplay ?? 'Tenant'} is ready.`,
                      life: 3000
                    });
                  },
                  error: (err: { error?: { message?: string }; message?: string }) => {
                    this.randomLoading.set(false);
                    this.messageService.add({
                      severity: 'error',
                      summary: 'Could not create facility',
                      detail: err?.error?.message ?? err?.message ?? 'Unknown error',
                      life: 4000
                    });
                    this.router.navigate(['/t', tenantId, 'facilities']);
                  },
                });
              },
              error: () => this.randomLoading.set(false),
            });
          },
          error: (err: { error?: { message?: string }; message?: string }) => {
            this.randomLoading.set(false);
            this.messageService.add({
              severity: 'error',
              summary: 'Could not create tenant',
              detail: err?.error?.message ?? err?.message ?? 'Unknown error',
              life: 4000
            });
          },
        });
      },
      error: () => this.randomLoading.set(false),
    });
  }
}
