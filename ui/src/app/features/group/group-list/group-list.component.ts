import {ChangeDetectionStrategy, Component, computed, effect, inject, signal} from '@angular/core';
import {Router} from '@angular/router';
import {Store} from '@ngrx/store';
import {MessageService} from 'primeng/api';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {TagModule} from 'primeng/tag';
import {TooltipModule} from 'primeng/tooltip';
import {EhrGroup} from '../../../core/models';
import {FhirResourceService} from '../../../core/services/fhir/fhir-resource.service';
import {GroupService} from '../../../core/services/group.service';
import {GroupActions} from '../../../core/store/group/group.actions';
import {selectAllGroups, selectGroupsLoading} from '../../../core/store/group/group.selectors';
import {selectRouteFacilityId, selectRouteTenantId} from '../../../core/store/router.selectors';
import {DataTableComponent} from '../../../shared/components/data-table/data-table.component';
import {DataColumn, DataRow} from '../../../shared/components/data-table/data-table.model';
import {GroupFormComponent} from '../group-form/group-form.component';
import {GroupPickerComponent} from '../group-picker/group-picker.component';

interface GroupRow extends DataRow {
  group: EhrGroup;
  id: number;
  name: string;
  iis: string;
  type: string;
  code: string;
  members: number;
  managingFacility: string;
}

@Component({
  selector: 'app-group-list',
  standalone: true,
  imports: [ButtonModule, DialogModule, TagModule, TooltipModule, DataTableComponent, GroupFormComponent, GroupPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-header">
        <h1>Groups</h1>
        <div class="header-actions">
          <p-button label="New group" icon="pi pi-plus" (onClick)="create()" />
        </div>
      </header>

      <app-data-table
        [rows]="rows()"
        [columns]="columns"
        [loading]="loading()"
        [searchFields]="['name', 'type', 'code', 'iis']"
        searchPlaceholder="Search groups"
        emptyMessage="No groups in this facility yet. Create one to get started."
        loadingMessage="Loading groups…"
        [activeId]="activeId()"
        (rowSelect)="toggle($event)"
      >
        <ng-template #cell let-row let-column="column">
          @switch (column.field) {
            @case ('members') {
              @if (row.members) {
                <p-tag [value]="row.members" severity="secondary" [rounded]="true" />
              } @else {
                <span class="muted">—</span>
              }
            }
            @default {
              {{ row[column.field] === 0 ? 0 : row[column.field] || '—' }}
            }
          }
        </ng-template>

        <ng-template #expansion let-row>
          <div class="group-expansion">
            @if (row.group.description) {
              <p class="group-description">{{ row.group.description }}</p>
            }
            <div class="group-tools">
              <p-button label="Edit" icon="pi pi-pencil" size="small" severity="secondary" [outlined]="true" (onClick)="openEdit(row.group)" />
              <p-button label="FHIR" icon="pi pi-share-alt" size="small" severity="secondary" [outlined]="true" (onClick)="viewFhirResource(row.group)" />
              <p-button label="IIS refresh" icon="pi pi-refresh" size="small" severity="secondary" [outlined]="true" (onClick)="refreshGroup(row.group)" />
              <p-button label="Add patient" icon="pi pi-user-plus" size="small" severity="secondary" [outlined]="true" (onClick)="addPatient(row.group)" />
              <p-button label="Dashboard" icon="pi pi-external-link" size="small" severity="secondary" [text]="true" (onClick)="openDashboard(row.group)" />
            </div>
          </div>
        </ng-template>
      </app-data-table>

      <p-dialog
        [header]="editingGroup() ? 'Edit group' : 'New group'"
        [visible]="formOpen()"
        (visibleChange)="formOpen.set($event)"
        [modal]="true"
        [draggable]="false"
        styleClass="form-dialog"
      >
        @if (formOpen()) {
          <app-group-form [group]="editingGroup()" (saved)="onSaved($event)" (cancelled)="formOpen.set(false)" />
        }
      </p-dialog>

      <p-dialog
        header="Add patient to group"
        [visible]="pickerOpen()"
        (visibleChange)="pickerOpen.set($event)"
        [modal]="true"
        [draggable]="false"
        styleClass="form-dialog"
        [style]="{width: 'min(960px, 96vw)'}"
      >
        @if (pickerOpen() && pickerGroupId() > 0) {
          <app-group-picker [groupId]="pickerGroupId()" (added)="onPickerAdded()" (cancelled)="pickerOpen.set(false)" />
        }
      </p-dialog>

      <p-dialog header="FHIR resource" [visible]="jsonOpen()" (visibleChange)="jsonOpen.set($event)" [modal]="true" [draggable]="false" styleClass="form-dialog" [style]="{width: 'min(900px, 96vw)'}">
        <pre class="json-view">{{ jsonText() }}</pre>
      </p-dialog>
    </div>
  `,
  styleUrl: './group-list.component.scss',
})
export class GroupListComponent {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);
  private readonly groupService = inject(GroupService);
  private readonly fhirResourceService = inject(FhirResourceService);

  readonly tenantId = this.store.selectSignal(selectRouteTenantId);
  readonly facilityId = this.store.selectSignal(selectRouteFacilityId);
  readonly groups = this.store.selectSignal(selectAllGroups);
  readonly loading = this.store.selectSignal(selectGroupsLoading);

  readonly columns: DataColumn[] = [
    {field: 'name', header: 'Name'},
    {field: 'iis', header: 'IIS', noSort: true},
    {field: 'members', header: 'Members', width: '7rem'},
    {field: 'managingFacility', header: 'Managing facility', noSort: true},
  ];

  readonly rows = computed<GroupRow[]>(() =>
    this.groups().map((group) => ({
      group,
      id: group.id ?? -1,
      name: group.name ?? '',
      // Registry column — mirrors registryName pipe in the old table.
      iis: (group.immunizationRegistry as { name?: string } | undefined)?.name ?? '',
      type: group.type ?? '',
      code: group.code ?? '',
      members: group.patientList?.length ?? 0,
      managingFacility: (() => {
        const f = group.facility as { nameDisplay?: string } | number | undefined;
        return f && typeof f === 'object' ? (f.nameDisplay ?? '') : '';
      })(),
    })),
  );

  readonly formOpen = signal(false);
  readonly editingGroup = signal<EhrGroup | undefined>(undefined);
  readonly activeId = signal(-1);
  readonly pickerOpen = signal(false);
  readonly pickerGroupId = signal(-1);
  readonly jsonOpen = signal(false);
  readonly jsonText = signal('');

  constructor() {
    effect(() => {
      const tenantId = this.tenantId();
      const facilityId = this.facilityId();
      if (tenantId > 0 && facilityId > 0) {
        this.store.dispatch(GroupActions.loadGroups({tenantId, facilityId}));
      }
    });
  }

  toggle(row: GroupRow): void {
    this.activeId.set(this.activeId() === row.id ? -1 : row.id);
  }

  refreshGroup(group: EhrGroup): void {
    const gid = group.id;
    const tid = this.tenantId();
    const fid = this.facilityId();
    if (!gid || tid <= 0 || fid <= 0) return;
    this.groupService.refreshGroup(tid, fid, gid).subscribe({
      next: (updated) => {
        this.store.dispatch(GroupActions.loadGroupSuccess({group: updated}));
        this.messageService.add({severity: 'success', summary: 'Group refreshed', life: 2500});
      },
      error: (err) => this.messageService.add({severity: 'error', summary: 'Refresh failed', detail: err?.message ?? String(err), life: 3500}),
    });
  }

  addPatient(group: EhrGroup): void {
    if (!group.id) return;
    this.pickerGroupId.set(group.id);
    this.pickerOpen.set(true);
  }

  viewFhirResource(group: EhrGroup): void {
    const gid = group.id;
    const tid = this.tenantId();
    const fid = this.facilityId();
    if (!gid || tid <= 0 || fid <= 0) return;
    this.fhirResourceService.getGroupResource(tid, fid, gid).subscribe({
      next: (resource) => { this.jsonText.set(resource); this.jsonOpen.set(true); },
      error: (err) => this.messageService.add({severity: 'error', summary: 'FHIR resource failed', detail: err?.message ?? String(err), life: 3500}),
    });
  }

  onPickerAdded(): void {
    this.pickerOpen.set(false);
    this.store.dispatch(GroupActions.refresh());
  }

  create(): void {
    this.editingGroup.set(undefined);
    this.formOpen.set(true);
  }

  openEdit(group: EhrGroup): void {
    this.editingGroup.set(group);
    this.formOpen.set(true);
  }

  openDashboard(group: EhrGroup): void {
    if (group.id) {
      this.router.navigate(['/t', this.tenantId(), 'f', this.facilityId(), 'groups', group.id]);
    }
  }

  onSaved(result: EhrGroup | number): void {
    this.formOpen.set(false);
    this.editingGroup.set(undefined);
    if (typeof result === 'number' && result > 0) {
      this.store.dispatch(GroupActions.refresh());
      return;
    }
    if (typeof result === 'object' && result && result.id) {
      this.store.dispatch(GroupActions.refresh());
      return;
    }
    this.store.dispatch(GroupActions.refresh());
  }

  notImplemented(feature: string): void {
    this.messageService.add({
      severity: 'info',
      summary: `${feature} is not available yet`,
      detail: 'This action has not been migrated to the new UI yet.',
      life: 3500,
    });
  }
}
