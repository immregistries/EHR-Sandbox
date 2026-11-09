import {ChangeDetectionStrategy, Component, computed, effect, inject, signal} from '@angular/core';
import {Router} from '@angular/router';
import {Store} from '@ngrx/store';
import {MessageService} from 'primeng/api';
import {ButtonModule} from 'primeng/button';
import {TagModule} from 'primeng/tag';
import {TooltipModule} from 'primeng/tooltip';
import {Facility} from '../../../core/models';
import {DialogModule} from 'primeng/dialog';
import {DataTableComponent} from '../../../shared/components/data-table/data-table.component';
import {DataColumn, DataRow} from '../../../shared/components/data-table/data-table.model';
import {FacilityFormComponent} from '../facility-form/facility-form.component';
import {FacilityActions} from '../../../core/store/facility/facility.actions';
import {selectAllFacilities, selectFacilitiesLoading,} from '../../../core/store/facility/facility.selectors';
import {selectRouteFacilityId, selectRouteTenantId,} from '../../../core/store/router.selectors';
import {selectCurrentTenant} from '../../../core/store/tenant/tenant.selectors';

interface FacilityRow extends DataRow {
  facility: Facility;
  id: number;
  name: string;
  type: string;
  children: number;
  issues: number;
}

/**
 * Facility selection page for the tenant in the url. Picking a facility
 * navigates to /t/:tenantId/f/:facilityId/dashboard.
 */
@Component({
  selector: 'app-facility-list',
  standalone: true,
  imports: [ButtonModule, DialogModule, TagModule, TooltipModule, DataTableComponent, FacilityFormComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-header">
        <div class="page-title">
          <h1>Facilities</h1>
          @if (tenant(); as current) {
            <span class="subtitle">in {{ current.nameDisplay }}</span>
          }
        </div>
        <p-button label="New facility" icon="pi pi-plus" (onClick)="create()" />
      </header>

      <app-data-table
        [rows]="rows()"
        [columns]="columns"
        [loading]="loading()"
        [activeId]="activeFacilityId()"
        [searchFields]="['name', 'type']"
        searchPlaceholder="Search facilities"
        emptyMessage="No facilities in this tenant yet. Create one to get started."
        loadingMessage="Loading facilities…"
        (rowSelect)="select($event.facility)"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('name') {
              {{ row.name }}
              @if (row.id === activeFacilityId()) {
                <p-tag value="active" severity="success" [rounded]="true" />
              }
            }
            @case ('issues') {
              @if (row.issues) {
                <p-tag [value]="row.issues" severity="warn" [rounded]="true" />
              } @else {
                <span class="muted">—</span>
              }
            }
            @default {
              {{ row[column.field] === 0 ? 0 : row[column.field] || '—' }}
            }
          }
        </ng-template>
      </app-data-table>

      <p-dialog
        header="New facility"
        [visible]="formOpen()"
        (visibleChange)="formOpen.set($event)"
        [modal]="true"
        [draggable]="false"
        styleClass="form-dialog"
      >
        @if (formOpen()) {
          <app-facility-form (saved)="onSaved()" (cancelled)="formOpen.set(false)" />
        }
      </p-dialog>
    </div>
  `,
  styleUrl: './facility-list.component.scss',
})
export class FacilityListComponent {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);

  readonly tenantId = this.store.selectSignal(selectRouteTenantId);
  readonly tenant = this.store.selectSignal(selectCurrentTenant);
  readonly facilities = this.store.selectSignal(selectAllFacilities);
  readonly loading = this.store.selectSignal(selectFacilitiesLoading);
  readonly activeFacilityId = this.store.selectSignal(selectRouteFacilityId);

  readonly columns: DataColumn[] = [
    {field: 'id', header: 'ID', mono: true, width: '5rem'},
    {field: 'name', header: 'Name'},
    {field: 'type', header: 'Type'},
    {field: 'children', header: 'Sub-facilities'},
    {field: 'issues', header: 'Issues'},
  ];

  readonly rows = computed<FacilityRow[]>(() =>
    this.facilities().map((facility) => ({
      facility,
      id: facility.id ?? -1,
      name: facility.nameDisplay ?? '',
      type: facility.type ?? '',
      children: facility.childrenCount ?? 0,
      issues: facility.feedbacksCount ?? 0,
    })),
  );

  constructor() {
    effect(() => {
      const tenantId = this.tenantId();
      if (tenantId > 0) {
        this.store.dispatch(FacilityActions.loadFacilities({tenantId}));
      }
    });
  }

  select(facility: Facility): void {
    this.router.navigate(['/t', this.tenantId(), 'f', facility.id, 'dashboard']);
  }

  readonly formOpen = signal(false);

  create(): void {
    this.formOpen.set(true);
  }

  onSaved(): void {
    this.formOpen.set(false);
    this.store.dispatch(FacilityActions.refresh());
  }
}
