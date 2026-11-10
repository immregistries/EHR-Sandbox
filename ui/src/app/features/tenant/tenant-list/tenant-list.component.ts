import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {Router} from '@angular/router';
import {Store} from '@ngrx/store';
import {MessageService} from 'primeng/api';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {TagModule} from 'primeng/tag';
import {TooltipModule} from 'primeng/tooltip';
import {Tenant} from '../../../core/models';
import {FacilityService, TenantService} from '../../../core/services';
import {DataTableComponent} from '../../../shared/components/data-table/data-table.component';
import {DataColumn, DataRow} from '../../../shared/components/data-table/data-table.model';
import {selectRouteTenantId} from '../../../core/store/router.selectors';
import {TenantActions} from '../../../core/store/tenant/tenant.actions';
import {selectAllTenants, selectFlavors, selectTenantsLoading,} from '../../../core/store/tenant/tenant.selectors';
import {TenantFormComponent} from '../tenant-form/tenant-form.component';

interface TenantRow extends DataRow {
  tenant: Tenant;
  id: number;
  name: string;
  alias: string;
  flavors: string[];
}

/**
 * Tenant selection page. Picking a tenant navigates to /t/:tenantId, which is
 * what makes the choice persist — context lives in the url, not in a service.
 */
@Component({
  selector: 'app-tenant-list',
  standalone: true,
  imports: [ButtonModule, DialogModule, TagModule, TooltipModule, DataTableComponent, TenantFormComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-header">
        <div class="page-title">
          <h1>Tenants</h1>
          <p-tag
            value="?"
            [rounded]="true"
            severity="info"
            pTooltip="A tenant is an isolated testing environment — one tenant stands in for one IIS. Facilities registered under it act as its information sources."
            tooltipPosition="right"
          />
        </div>
        <p-button label="Sample data" icon="pi pi-sparkles" severity="secondary" [outlined]="true" (onClick)="createSampleData()" [loading]="sampleLoading()" pTooltip="Create a random tenant with a populated facility" tooltipPosition="left" />
        <p-button
          label="New tenant"
          icon="pi pi-plus"
          (onClick)="create()"
        />
      </header>

      <app-data-table
        [rows]="rows()"
        [columns]="columns"
        [loading]="loading()"
        [activeId]="activeTenantId()"
        [searchFields]="['name', 'alias']"
        searchPlaceholder="Search tenants"
        emptyMessage="No tenants yet. Create one to get started."
        loadingMessage="Loading tenants…"
        (rowSelect)="select($event.tenant)"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('name') {
              {{ row.name }}
              @if (row.id === activeTenantId()) {
                <p-tag value="active" severity="success" [rounded]="true" />
              }
            }
            @case ('flavors') {
              @if (row.flavors.length) {
                <div class="flavors">
                  @for (flavor of row.flavors; track flavor) {
                    <p-tag [value]="flavor" severity="warn" [rounded]="true" />
                  }
                </div>
              } @else {
                <span class="muted">—</span>
              }
            }
            @default {
              {{ row[column.field] || '—' }}
            }
          }
        </ng-template>
      </app-data-table>

      <p-dialog header="New tenant" [visible]="formOpen()" (visibleChange)="formOpen.set($event)" [modal]="true" [draggable]="false" styleClass="form-dialog">
        @if (formOpen()) {
          <app-tenant-form (saved)="onSaved($event)" (cancelled)="formOpen.set(false)" />
        }
      </p-dialog>
    </div>
  `,
  styleUrl: './tenant-list.component.scss',
})
export class TenantListComponent {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);
  private readonly tenantService = inject(TenantService);
  private readonly facilityService = inject(FacilityService);

  readonly tenants = this.store.selectSignal(selectAllTenants);
  readonly loading = this.store.selectSignal(selectTenantsLoading);
  readonly activeTenantId = this.store.selectSignal(selectRouteTenantId);
  private readonly flavors = this.store.selectSignal(selectFlavors);

  readonly columns: DataColumn[] = [
    {field: 'id', header: 'ID', mono: true, width: '5rem'},
    {field: 'name', header: 'Name'},
    {field: 'alias', header: 'Alias'},
    {field: 'flavors', header: 'Flavors', noSort: true},
  ];

  readonly rows = computed<TenantRow[]>(() => {
    const flavors = this.flavors();
    return this.tenants().map((tenant) => {
      const name = tenant.nameDisplay ?? '';
      return {
        tenant,
        id: tenant.id,
        name,
        alias: tenant.alias ?? '',
        // Flavors are encoded in the tenant name, as the backend does.
        flavors: flavors
          .filter((flavor) => !flavor.hidden && name.toUpperCase().includes(flavor.key))
          .map((flavor) => flavor.key),
      };
    });
  });

  constructor() {
    this.store.dispatch(TenantActions.loadTenants());
    this.store.dispatch(TenantActions.loadFlavors());
  }

  select(tenant: Tenant): void {
    this.router.navigate(['/t', tenant.id, 'facilities']);
  }

  readonly formOpen = signal(false);

  create(): void {
    this.formOpen.set(true);
  }

  onSaved(tenant: Tenant): void {
    this.formOpen.set(false);
    this.store.dispatch(TenantActions.refresh());
    if (tenant.id) {
      this.router.navigate(['/t', tenant.id, 'facilities']);
    }
  }

  readonly sampleLoading = signal(false);

  /** Old StepsComponent.random(): create a random tenant with a populated facility. */
  createSampleData(): void {
    this.sampleLoading.set(true);
    this.tenantService.getRandom().subscribe({
      next: (tenant) => {
        this.tenantService.postTenant(tenant).subscribe({
          next: (tenantRes) => {
            const savedTenant = tenantRes.body;
            if (!savedTenant) {
              this.sampleLoading.set(false);
              return;
            }
            this.store.dispatch(TenantActions.refresh());
            const tenantId = savedTenant.id;
            this.facilityService.getRandom(tenantId).subscribe({
              next: (facility) => {
                this.facilityService.postFacility(tenantId, facility, true).subscribe({
                  next: (facilityRes) => {
                    this.sampleLoading.set(false);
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
                    this.sampleLoading.set(false);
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
              error: () => this.sampleLoading.set(false),
            });
          },
          error: (err: { error?: { message?: string }; message?: string }) => {
            this.sampleLoading.set(false);
            this.messageService.add({
              severity: 'error',
              summary: 'Could not create tenant',
              detail: err?.error?.message ?? err?.message ?? 'Unknown error',
              life: 4000
            });
          },
        });
      },
      error: () => this.sampleLoading.set(false),
    });
  }
}
