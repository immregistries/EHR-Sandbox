import {ChangeDetectionStrategy, Component, computed, effect, inject, signal} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {Store} from '@ngrx/store';
import {MessageService} from 'primeng/api';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {TagModule} from 'primeng/tag';
import {TooltipModule} from 'primeng/tooltip';
import {BulkImportStatus, EhrGroup, EhrPatient} from '../../../core/models';
import {FhirResourceService} from '../../../core/services/fhir/fhir-resource.service';
import {GroupService} from '../../../core/services/group.service';
import {GroupActions} from '../../../core/store/group/group.actions';
import {selectAllGroups} from '../../../core/store/group/group.selectors';
import {selectRouteFacilityId, selectRouteTenantId} from '../../../core/store/router.selectors';
import {DashboardPanelComponent} from '../../dashboard/dashboard-panel/dashboard-panel.component';
import {DataTableComponent} from '../../../shared/components/data-table/data-table.component';
import {DataColumn, DataRow} from '../../../shared/components/data-table/data-table.model';
import {GroupFormComponent} from '../group-form/group-form.component';
import {GroupPickerComponent} from '../group-picker/group-picker.component';

interface MemberRow extends DataRow {
  patient: EhrPatient;
  id: number;
  name: string;
  mrn: string;
}

@Component({
  selector: 'app-group-dashboard',
  standalone: true,
  imports: [ButtonModule, DialogModule, TagModule, TooltipModule, DashboardPanelComponent, DataTableComponent, GroupFormComponent, GroupPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-header">
        <div class="page-title">
          <h1>{{ group()?.name ?? 'Group' }}</h1>
          @if (group()?.type; as type) { <p-tag [value]="type" severity="secondary" [rounded]="true" /> }
        </div>
        <div class="header-actions">
          <p-button label="All groups" icon="pi pi-arrow-left" severity="secondary" [text]="true" (onClick)="back()" />
        </div>
      </header>

      <div class="grid">
        <!-- Left: tools (expandable expansion from list, now full panel) -->
        <app-dashboard-panel class="panel panel--tools" title="Actions" icon="pi pi-wrench">
          <div class="tools">
            <p-button label="Edit group" icon="pi pi-pencil" size="small" severity="secondary" [outlined]="true" (onClick)="editOpen.set(true)" />
            <p-button label="FHIR resource" icon="pi pi-share-alt" size="small" severity="secondary" [outlined]="true" (onClick)="viewFhirResource()" />
            <p-button label="IIS refresh" icon="pi pi-refresh" size="small" severity="secondary" [outlined]="true" (onClick)="refreshGroup()" />
            <p-button label="Add patient" icon="pi pi-user-plus" size="small" severity="secondary" [outlined]="true" (onClick)="addPatient()" />
            <p-button label="View JSON" icon="pi pi-code" size="small" severity="secondary" [outlined]="true" (onClick)="viewJson()" />
          </div>
        </app-dashboard-panel>

        <!-- Center: identity -->
        <app-dashboard-panel class="panel panel--identity" title="Group details" icon="pi pi-info-circle">
          @if (group(); as g) {
            <dl class="details">
              <div class="detail"><dt>Name</dt><dd>{{ g.name ?? '—' }}</dd></div>
              <div class="detail"><dt>Description</dt><dd>{{ g.description ?? '—' }}</dd></div>
              <div class="detail"><dt>Type</dt><dd>{{ g.type ?? '—' }}</dd></div>
              <div class="detail"><dt>Code</dt><dd>{{ g.code ?? '—' }}</dd></div>
              <div class="detail"><dt>IIS</dt><dd>{{ iisName() }}</dd></div>
              <div class="detail"><dt>Managing facility</dt><dd>{{ managingFacilityName() }}</dd></div>
              @if (g.ehrGroupCharacteristics?.length) {
                <div class="detail detail--full">
                  <dt>Characteristics</dt>
                  <dd>
                    <div class="characteristics">
                      @for (c of g.ehrGroupCharacteristics; track $index) {
                        <p-tag [value]="characteristicLabel(c)" severity="info" [rounded]="true" />
                      }
                    </div>
                  </dd>
                </div>
              }
              @if (g.identifiers?.length) {
                <div class="detail detail--full">
                  <dt>Identifiers</dt>
                  <dd>
                    @for (id of g.identifiers; track $index) {
                      <span class="identifier">{{ id.type ?? '' }} {{ id.value ?? '' }} <span class="muted">{{ id.system ?? '' }}</span></span>
                    }
                  </dd>
                </div>
              }
            </dl>
          } @else {
            <p class="placeholder">Loading group…</p>
          }
        </app-dashboard-panel>

        <!-- Members -->
        <app-dashboard-panel class="panel panel--members" title="Members" icon="pi pi-users" [count]="members().length">
          <app-data-table
            [rows]="members()"
            [columns]="memberColumns"
            [loading]="false"
            [paginated]="false"
            [searchFields]="['name', 'mrn']"
            searchPlaceholder="Search members"
            emptyMessage="No members in this group."
            [clickable]="false"
          >
            <ng-template #cell let-row let-column="column">
              @switch (column.field) {
                @case ('remove') {
                  <p-button icon="pi pi-times" size="small" severity="danger" [text]="true" (onClick)="removeMember(row)" />
                }
                @default { {{ row[column.field] || '—' }} }
              }
            </ng-template>
          </app-data-table>
        </app-dashboard-panel>

        <!-- Bulk import — placeholder card mirroring the old layout -->
        <app-dashboard-panel class="panel panel--bulk" title="Bulk import" icon="pi pi-database">
          <div class="bulk-placeholder">
            @if (importStatus(); as s) {
              <div class="bulk-status">
                <span>Status: {{ s.status ?? '—' }}</span>
                <span>Attempts: {{ s.lastAttemptCount ?? '—' }}</span>
                <span>Last: {{ s.lastAttemptTime ?? '—' }}</span>
              </div>
            } @else {
              <p class="placeholder">Bulk import status and controls will appear here.</p>
            }
            <div class="bulk-actions">
              <p-button label="Initiate import" icon="pi pi-play" size="small" severity="secondary" [outlined]="true" (onClick)="bulkKickoff()" />
              <p-button label="Check importer status" icon="pi pi-refresh" size="small" severity="secondary" [outlined]="true" (onClick)="bulkStatus()" />
              <p-button label="Force refresh" icon="pi pi-sync" size="small" severity="secondary" [outlined]="true" (onClick)="bulkForceRefresh()" />
              <p-button label="Load result" icon="pi pi-download" size="small" severity="secondary" [outlined]="true" (onClick)="bulkResult()" />
            </div>
          </div>
        </app-dashboard-panel>
      </div>

      <p-dialog header="Edit group" [visible]="editOpen()" (visibleChange)="editOpen.set($event)" [modal]="true" [draggable]="false" styleClass="form-dialog">
        @if (editOpen()) {
          <app-group-form [group]="group()" (saved)="onSaved()" (cancelled)="editOpen.set(false)" />
        }
      </p-dialog>

      <p-dialog header="JSON" [visible]="jsonOpen()" (visibleChange)="jsonOpen.set($event)" [modal]="true" [draggable]="false" styleClass="form-dialog" [style]="{width: 'min(900px, 96vw)'}">
        <pre class="json-view">{{ jsonText() }}</pre>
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
        @if (pickerOpen() && groupId() > 0) {
          <app-group-picker [groupId]="groupId()" (added)="onPickerAdded()" (cancelled)="pickerOpen.set(false)" />
        }
      </p-dialog>
    </div>
  `,
  styleUrl: './group-dashboard.component.scss',
})
export class GroupDashboardComponent {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly messageService = inject(MessageService);
  private readonly groupService = inject(GroupService);
  private readonly fhirResourceService = inject(FhirResourceService);

  readonly tenantId = this.store.selectSignal(selectRouteTenantId);
  readonly facilityId = this.store.selectSignal(selectRouteFacilityId);
  readonly editOpen = signal(false);
  readonly jsonOpen = signal(false);
  readonly jsonText = signal('');
  readonly importStatus = signal<BulkImportStatus | null>(null);
  readonly pickerOpen = signal(false);

  readonly groupId = signal<number>(-1);
  private readonly groups = this.store.selectSignal(selectAllGroups);

  readonly group = computed<EhrGroup | undefined>(() => {
    const id = this.groupId();
    return this.groups().find((g) => g.id === id);
  });

  readonly iisName = computed(() => {
    const reg = this.group()?.immunizationRegistry as { name?: string } | undefined;
    return reg?.name ?? '—';
  });

  readonly managingFacilityName = computed(() => {
    const f = this.group()?.facility as { nameDisplay?: string } | number | undefined;
    return f && typeof f === 'object' ? (f.nameDisplay ?? '—') : '—';
  });

  readonly memberColumns: DataColumn[] = [
    {field: 'mrn', header: 'MRN', mono: true, width: '10rem'},
    {field: 'name', header: 'Name'},
    {field: 'remove', header: '', noSort: true, width: '4rem'},
  ];

  readonly members = computed<MemberRow[]>(() => {
    const list = this.group()?.patientList ?? [];
    return list.map((p) => {
      const name = p.names?.[0];
      return {
        patient: p,
        id: p.id ?? -1,
        name: [name?.nameFirst, name?.nameLast].filter(Boolean).join(' ') || '—',
        mrn: p.identifiers?.[0]?.value ?? '',
      };
    });
  });

  constructor() {
    effect(() => {
      const tenantId = this.tenantId();
      const facilityId = this.facilityId();
      if (tenantId > 0 && facilityId > 0) {
        this.store.dispatch(GroupActions.loadGroups({tenantId, facilityId}));
      }
    });

    // groupId comes from the child route param; ActivatedRoute is stable because the dashboard outlet stays mounted.
    const paramId = Number(this.route.snapshot.paramMap.get('groupId'));
    if (Number.isFinite(paramId) && paramId > 0) this.groupId.set(paramId);
    else {
      // Fallback: read from url segments (covers lazy-loaded child contexts).
      const segments = this.router.url.split('/').filter(Boolean);
      const idx = segments.indexOf('groups');
      if (idx >= 0 && segments[idx + 1]) {
        const parsed = Number(segments[idx + 1]);
        if (Number.isFinite(parsed)) this.groupId.set(parsed);
      }
    }
  }

  viewFhirResource(): void {
    const gid = this.groupId();
    const tid = this.tenantId();
    const fid = this.facilityId();
    if (gid <= 0 || tid <= 0 || fid <= 0) return;
    this.fhirResourceService.getGroupResource(tid, fid, gid).subscribe({
      next: (resource) => { this.jsonText.set(resource); this.jsonOpen.set(true); },
      error: (err) => this.messageService.add({severity: 'error', summary: 'FHIR resource failed', detail: err?.message ?? String(err), life: 3500}),
    });
  }

  refreshGroup(): void {
    const gid = this.groupId();
    const tid = this.tenantId();
    const fid = this.facilityId();
    if (gid <= 0 || tid <= 0 || fid <= 0) return;
    this.groupService.refreshGroup(tid, fid, gid).subscribe({
      next: (updated) => { this.store.dispatch(GroupActions.loadGroupSuccess({group: updated})); this.messageService.add({severity: 'success', summary: 'Group refreshed', life: 2500}); },
      error: (err) => this.messageService.add({severity: 'error', summary: 'Refresh failed', detail: err?.message ?? String(err), life: 3500}),
    });
  }

  addPatient(): void {
    if (this.groupId() > 0) this.pickerOpen.set(true);
  }

  onPickerAdded(): void {
    this.pickerOpen.set(false);
    this.store.dispatch(GroupActions.refresh());
  }

  viewJson(): void {
    const g = this.group();
    if (!g) return;
    this.jsonText.set(JSON.stringify(g, null, 2));
    this.jsonOpen.set(true);
  }

  removeMember(row: MemberRow): void {
    const gid = this.groupId();
    const tid = this.tenantId();
    const fid = this.facilityId();
    if (gid <= 0 || tid <= 0 || fid <= 0 || !row.patient?.id) return;
    this.groupService.removeMember(tid, fid, gid, row.patient.id).subscribe({
      next: (updated) => { this.store.dispatch(GroupActions.loadGroupSuccess({group: updated})); this.messageService.add({severity: 'success', summary: 'Member removed', life: 2500}); },
      error: (err) => this.messageService.add({severity: 'error', summary: 'Remove failed', detail: err?.message ?? String(err), life: 3500}),
    });
  }

  bulkKickoff(): void {
    const gid = this.groupId();
    const tid = this.tenantId();
    const fid = this.facilityId();
    if (gid <= 0 || tid <= 0 || fid <= 0) return;
    this.groupService.groupBulkImportKickoff(tid, fid, gid).subscribe({
      next: (status) => { this.importStatus.set(status); this.messageService.add({severity: 'success', summary: 'Import kicked off', life: 2500}); },
      error: (err) => this.messageService.add({severity: 'error', summary: 'Kickoff failed', detail: err?.message ?? String(err), life: 3500}),
    });
  }

  bulkStatus(): void {
    const gid = this.groupId();
    const tid = this.tenantId();
    const fid = this.facilityId();
    if (gid <= 0 || tid <= 0 || fid <= 0) return;
    this.groupService.getGroupBulkImportStatus(tid, fid, gid).subscribe({
      next: (status) => this.importStatus.set(status),
      error: (err) => this.messageService.add({severity: 'error', summary: 'Status failed', detail: err?.message ?? String(err), life: 3500}),
    });
  }

  bulkForceRefresh(): void {
    const gid = this.groupId();
    const tid = this.tenantId();
    const fid = this.facilityId();
    if (gid <= 0 || tid <= 0 || fid <= 0) return;
    this.groupService.groupBulkImportStatusForceRefresh(tid, fid, gid).subscribe({
      next: (status) => this.importStatus.set(status),
      error: (err) => this.messageService.add({severity: 'error', summary: 'Force refresh failed', detail: err?.message ?? String(err), life: 3500}),
    });
  }

  bulkResult(): void {
    const s = this.importStatus();
    if (!s?.result) { this.messageService.add({severity: 'info', summary: 'No result available', life: 2500}); return; }
    this.jsonText.set(s.result);
    this.jsonOpen.set(true);
  }

  characteristicLabel(c: NonNullable<EhrGroup['ehrGroupCharacteristics']>[number]): string {
    const parts = [c.codeSystem, c.codeValue, c.value].filter(Boolean);
    return parts.join(' · ') + (c.exclude ? ' (exclude)' : '');
  }

  back(): void {
    this.router.navigate(['/t', this.tenantId(), 'f', this.facilityId(), 'groups']);
  }

  onSaved(): void {
    this.editOpen.set(false);
    this.store.dispatch(GroupActions.refresh());
  }

  notImplemented(feature: string): void {
    this.messageService.add({
      severity: 'info',
      summary: `${feature} is not available yet`,
      detail: 'This action has not been migrated to the new UI yet.',
      life: 3500
    });
  }
}
