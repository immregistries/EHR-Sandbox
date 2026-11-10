import {ChangeDetectionStrategy, Component, computed, effect, inject, signal} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {Store} from '@ngrx/store';
import {MessageService} from 'primeng/api';
import {ButtonModule} from 'primeng/button';
import {EhrPatient} from '../../../core/models';
import {GroupService} from '../../../core/services/group.service';
import {PatientService} from '../../../core/services/patient.service';
import {GroupActions} from '../../../core/store/group/group.actions';
import {selectRouteFacilityId, selectRouteTenantId} from '../../../core/store/router.selectors';
import {DataTableComponent} from '../../../shared/components/data-table/data-table.component';
import {DataColumn, DataRow} from '../../../shared/components/data-table/data-table.model';

interface PickerRow extends DataRow {
  patient: EhrPatient;
  id: number;
  name: string;
  mrn: string;
  birthDate: string;
}

@Component({
  selector: 'app-group-picker',
  standalone: true,
  imports: [ButtonModule, DataTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-header">
        <h1>Add patient to group</h1>
        <p-button label="Back" icon="pi pi-arrow-left" severity="secondary" [text]="true" (onClick)="back()" />
      </header>
      <app-data-table
        [rows]="rows()"
        [columns]="columns"
        [loading]="loading()"
        [searchFields]="['name', 'mrn']"
        searchPlaceholder="Search patients"
        emptyMessage="No patients in this facility."
        (rowSelect)="select($event)"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('action') {
              <p-button label="Add" icon="pi pi-plus" size="small" (onClick)="add(row)" />
            }
            @default { {{ row[column.field] || '—' }} }
          }
        </ng-template>
      </app-data-table>
    </div>
  `,
  styles: [`
    .page { display: flex; flex-direction: column; gap: 1rem; }
    .page-header { display: flex; align-items: center; justify-content: space-between; }
    .page-header h1 { margin: 0; font-size: 1.25rem; }
  `],
})
export class GroupPickerComponent {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly groupService = inject(GroupService);
  private readonly patientService = inject(PatientService);
  private readonly messageService = inject(MessageService);

  readonly tenantId = this.store.selectSignal(selectRouteTenantId);
  readonly facilityId = this.store.selectSignal(selectRouteFacilityId);
  private readonly groupId = signal<number>(-1);

  readonly loading = signal(true);
  private readonly patients = signal<EhrPatient[]>([]);

  readonly columns: DataColumn[] = [
    {field: 'mrn', header: 'MRN', mono: true, width: '10rem'},
    {field: 'name', header: 'Name'},
    {field: 'birthDate', header: 'Birth date', width: '10rem'},
    {field: 'action', header: '', noSort: true, width: '6rem'},
  ];

  readonly rows = computed<PickerRow[]>(() =>
    this.patients().map((p) => {
      const name = p.names?.[0];
      return {
        patient: p,
        id: p.id ?? -1,
        name: [name?.nameFirst, name?.nameLast].filter(Boolean).join(' ') || '—',
        mrn: p.identifiers?.[0]?.value ?? '',
        birthDate: p.birthDate ? new Date(p.birthDate).toLocaleDateString() : '',
      };
    }),
  );

  constructor() {
    const paramId = Number(this.route.snapshot.paramMap.get('groupId'));
    if (Number.isFinite(paramId) && paramId > 0) this.groupId.set(paramId);

    effect(() => {
      const tid = this.tenantId();
      const fid = this.facilityId();
      if (tid > 0 && fid > 0) {
        this.loading.set(true);
        this.patientService.readPatients(tid, fid).subscribe({
          next: (patients) => { this.patients.set(patients); this.loading.set(false); },
          error: () => this.loading.set(false),
        });
      }
    });
  }

  select(row: PickerRow): void {
    this.add(row);
  }

  add(row: PickerRow): void {
    const tid = this.tenantId();
    const fid = this.facilityId();
    const gid = this.groupId();
    const pid = row.patient.id;
    if (tid <= 0 || fid <= 0 || gid <= 0 || !pid) return;
    this.groupService.addMember(tid, fid, gid, pid).subscribe({
      next: (updated) => {
        this.store.dispatch(GroupActions.loadGroupSuccess({group: updated}));
        this.messageService.add({severity: 'success', summary: 'Patient added to group', life: 2500});
        this.back();
      },
      error: (err) => this.messageService.add({severity: 'error', summary: 'Add failed', detail: err?.message ?? String(err), life: 3500}),
    });
  }

  back(): void {
    const tid = this.tenantId();
    const fid = this.facilityId();
    const gid = this.groupId();
    if (gid > 0) this.router.navigate(['/t', tid, 'f', fid, 'groups', gid]);
    else this.router.navigate(['/t', tid, 'f', fid, 'groups']);
  }
}
