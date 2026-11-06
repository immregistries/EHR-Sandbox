import {ChangeDetectionStrategy, Component, computed, effect, inject, signal} from '@angular/core';
import {Store} from '@ngrx/store';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {TagModule} from 'primeng/tag';
import {TooltipModule} from 'primeng/tooltip';
import {Clinician} from '../../../core/models';
import {DataTableComponent} from '../../../shared/components/data-table/data-table.component';
import {DataColumn, DataRow} from '../../../shared/components/data-table/data-table.model';
import {ClinicianActions} from '../../../core/store/clinician/clinician.actions';
import {
  clinicianLabel,
  selectAllClinicians,
  selectCliniciansLoading,
} from '../../../core/store/clinician/clinician.selectors';
import {selectRouteTenantId} from '../../../core/store/router.selectors';
import {selectCurrentTenant} from '../../../core/store/tenant/tenant.selectors';
import {ClinicianFormComponent} from '../clinician-form/clinician-form.component';

interface ClinicianRow extends DataRow {
  clinician: Clinician;
  id: number;
  name: string;
  qualification: string;
  identifier: string;
  contact: string;
}

/**
 * Clinicians of the tenant in the url. Clinicians are tenant-scoped, not
 * facility-scoped, so this sits beside Facilities rather than under one.
 */
@Component({
  selector: 'app-clinician-list',
  standalone: true,
  imports: [
    ButtonModule,
    DialogModule,
    TagModule,
    TooltipModule,
    DataTableComponent,
    ClinicianFormComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-header">
        <div class="page-title">
          <h1>Clinicians</h1>
          @if (tenant(); as current) {
            <span class="subtitle">in {{ current.nameDisplay }}</span>
          }
        </div>
        <p-button label="New clinician" icon="pi pi-plus" (onClick)="openCreate()" />
      </header>

      <app-data-table
        [rows]="rows()"
        [columns]="columns"
        [loading]="loading()"
        [searchFields]="['name', 'qualification', 'identifier']"
        searchPlaceholder="Search clinicians"
        emptyMessage="No clinicians in this tenant yet. Create one to get started."
        loadingMessage="Loading clinicians…"
        (rowSelect)="openEdit($event.clinician)"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('qualification') {
              @if (row.qualification) {
                <p-tag [value]="row.qualification" severity="info" [rounded]="true" />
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

      <p-dialog
        [header]="editing() ? 'Edit clinician' : 'New clinician'"
        [visible]="formOpen()"
        (visibleChange)="formOpen.set($event)"
        [modal]="true"
        [draggable]="false"
        styleClass="form-dialog"
      >
        @if (formOpen()) {
          <app-clinician-form
            [clinician]="editing()"
            (saved)="onSaved()"
            (cancelled)="formOpen.set(false)"
          />
        }
      </p-dialog>
    </div>
  `,
  styleUrl: './clinician-list.component.scss',
})
export class ClinicianListComponent {
  private readonly store = inject(Store);

  readonly tenantId = this.store.selectSignal(selectRouteTenantId);
  readonly tenant = this.store.selectSignal(selectCurrentTenant);
  readonly clinicians = this.store.selectSignal(selectAllClinicians);
  readonly loading = this.store.selectSignal(selectCliniciansLoading);

  readonly formOpen = signal(false);
  readonly editing = signal<Clinician | undefined>(undefined);

  readonly columns: DataColumn[] = [
    {field: 'id', header: 'ID', mono: true, width: '5rem'},
    {field: 'name', header: 'Name'},
    {field: 'qualification', header: 'Qualification'},
    {field: 'identifier', header: 'Identifier', mono: true},
    {field: 'contact', header: 'Contact'},
  ];

  readonly rows = computed<ClinicianRow[]>(() =>
    this.clinicians().map((clinician) => ({
      clinician,
      id: clinician.id ?? -1,
      name: clinicianLabel(clinician),
      qualification: clinician.qualification ?? '',
      identifier: clinician.identifiers?.[0]?.value ?? '',
      contact: clinician.phones?.[0]?.number ?? '',
    })),
  );

  constructor() {
    effect(() => {
      const tenantId = this.tenantId();
      if (tenantId > 0) {
        this.store.dispatch(ClinicianActions.loadClinicians({tenantId}));
      }
    });
  }

  openCreate(): void {
    this.editing.set(undefined);
    this.formOpen.set(true);
  }

  openEdit(clinician: Clinician): void {
    this.editing.set(clinician);
    this.formOpen.set(true);
  }

  onSaved(): void {
    this.formOpen.set(false);
    this.store.dispatch(ClinicianActions.refresh());
  }
}
