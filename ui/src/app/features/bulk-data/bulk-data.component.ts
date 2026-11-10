import {ChangeDetectionStrategy, Component, computed, effect, inject, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {Store} from '@ngrx/store';
import {MessageService} from 'primeng/api';
import {ButtonModule} from 'primeng/button';
import {CheckboxModule} from 'primeng/checkbox';
import {DialogModule} from 'primeng/dialog';
import {InputTextModule} from 'primeng/inputtext';
import {ProgressBarModule} from 'primeng/progressbar';
import {SelectModule} from 'primeng/select';
import {TabsModule} from 'primeng/tabs';
import {TagModule} from 'primeng/tag';
import {TextareaModule} from 'primeng/textarea';
import {BulkImportStatus} from '../../core/models';
import {FhirBulkService} from '../../core/services/fhir/fhir-bulk.service';
import {GroupService} from '../../core/services/group.service';
import {GroupActions} from '../../core/store/group/group.actions';
import {selectAllGroups} from '../../core/store/group/group.selectors';
import {RegistryActions} from '../../core/store/registry/registry.actions';
import {selectAllRegistries, selectCurrentRegistry} from '../../core/store/registry/registry.selectors';
import {selectRouteFacilityId, selectRouteTenantId} from '../../core/store/router.selectors';
import {DashboardPanelComponent} from '../dashboard/dashboard-panel/dashboard-panel.component';
import {BulkImporterComponent} from '../group/bulk-import/bulk-importer.component';

@Component({
  selector: 'app-bulk-data',
  standalone: true,
  imports: [
    FormsModule,
    ButtonModule,
    CheckboxModule,
    DialogModule,
    InputTextModule,
    ProgressBarModule,
    SelectModule,
    TabsModule,
    TagModule,
    TextareaModule,
    DashboardPanelComponent,
    BulkImporterComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-header">
        <div>
          <h1>Bulk Data Exchange</h1>
          <p class="subtitle">FHIR Bulk Data export, NDJSON ingestion and Group import testing.</p>
        </div>
      </header>

      <p-tabs [value]="activeTab()" (valueChange)="activeTab.set($any($event))">
        <p-tablist>
          <p-tab value="group-import">Group Import</p-tab>
          <p-tab value="fhir-export">FHIR $export</p-tab>
          <p-tab value="ndjson">NDJSON</p-tab>
        </p-tablist>
        <p-tabpanels>
          <!-- GROUP IMPORT -->
          <p-tabpanel value="group-import">
            <div class="grid">
              <app-dashboard-panel class="span-2" title="Group" icon="pi pi-clone">
                <div class="panel-form">
                  <label class="field-label" for="gi-group">Group</label>
                  <p-select
                    inputId="gi-group"
                    [options]="groupOptions()"
                    optionLabel="label"
                    optionValue="value"
                    [(ngModel)]="groupImportGroupId"
                    placeholder="Select a group"
                    [style]="{width: '100%'}"
                  />
                  @if (selectedGroup(); as g) {
                    <div class="meta">
                      <span class="muted">{{ g.description ?? 'No description' }}</span>
                      <p-tag [value]="(g.patientList?.length ?? 0) + ' members'" severity="secondary" [rounded]="true" />
                    </div>
                  }
                  @if (importStatus(); as s) {
                    <div class="bulk-status">
                      <p-tag [value]="s.status ?? '—'" severity="info" />
                      <span class="muted">Attempts: {{ s.lastAttemptCount ?? '—' }}</span>
                      <span class="muted">Last: {{ s.lastAttemptTime ?? '—' }}</span>
                    </div>
                  }
                  <div class="bulk-actions">
                    <p-button label="Initiate import" icon="pi pi-play" size="small" severity="secondary" [outlined]="true" [disabled]="!groupImportGroupId()" (onClick)="bulkKickoff()" />
                    <p-button label="Check status" icon="pi pi-refresh" size="small" severity="secondary" [outlined]="true" [disabled]="!groupImportGroupId()" (onClick)="bulkStatus(false)" />
                    <p-button label="Force refresh" icon="pi pi-sync" size="small" severity="secondary" [outlined]="true" [disabled]="!groupImportGroupId()" (onClick)="bulkStatus(true)" />
                    <p-button label="View result" icon="pi pi-eye" size="small" severity="secondary" [outlined]="true" [disabled]="!importStatus()?.result" (onClick)="resultOpen.set(true)" />
                  </div>
                </div>
              </app-dashboard-panel>

              <app-dashboard-panel class="span-2" title="Bulk importer" icon="pi pi-database">
                @if (groupImportGroupId() > 0) {
                  <div class="panel-body-pad">
                    <app-bulk-importer [groupId]="groupImportGroupId()" />
                  </div>
                } @else {
                  <p class="placeholder">Select a group to use the dedicated importer widget.</p>
                }
              </app-dashboard-panel>
            </div>
            <p-dialog header="Import result" [visible]="resultOpen()" (visibleChange)="resultOpen.set($event)" [modal]="true" [draggable]="false" styleClass="form-dialog" [style]="{width: 'min(960px,96vw)'}">
              <pre class="json-view">{{ importStatus()?.result ?? '' }}</pre>
            </p-dialog>
          </p-tabpanel>

          <!-- FHIR EXPORT -->
          <p-tabpanel value="fhir-export">
            <div class="grid grid--3">
              <app-dashboard-panel title="Export operation" icon="pi pi-upload">
                <div class="panel-form">
                  <label class="field-label" for="exp-group">Group ID</label>
                  <input pInputText id="exp-group" [(ngModel)]="exportGroupId" placeholder="e.g. 42" style="width:100%" />
                  <label class="field-label" for="exp-params">Parameters</label>
                  <input pInputText id="exp-params" [(ngModel)]="exportParams" placeholder="_type=Patient,Immunization" style="width:100%" />
                  <p class="hint">Request: /Group/{{ exportGroupId() || '{groupId}' }}/$export{{ exportParams() ? '?' + exportParams() : '' }}</p>
                  <label class="field-label" for="exp-registry">Registry</label>
                  <p-select
                    inputId="exp-registry"
                    [options]="registryOptions()"
                    optionLabel="label"
                    optionValue="value"
                    [(ngModel)]="exportRegistryId"
                    placeholder="Registry"
                    [style]="{width: '100%'}"
                  />
                  <div class="row">
                    <p-checkbox inputId="autofillStatus" [(ngModel)]="autofillStatus" [binary]="true" />
                    <label for="autofillStatus" class="cb-label">Autofill status URL</label>
                  </div>
                  <div class="bulk-actions">
                    <p-button label="Export async" icon="pi pi-cloud-download" size="small" (onClick)="exportAsynch()" [loading]="exportLoading()" [disabled]="!exportGroupId()" />
                    <p-button label="Export synch" icon="pi pi-bolt" size="small" severity="secondary" [outlined]="true" (onClick)="exportSynch()" [loading]="exportLoading()" [disabled]="!exportGroupId()" />
                  </div>
                  @if (exportLoading()) { <p-progressbar mode="indeterminate" [style]="{height: '2px'}" /> }
                  <pre class="result-area" [class.result-error]="exportError()">{{ exportResult() || 'No export yet.' }}</pre>
                </div>
              </app-dashboard-panel>

              <app-dashboard-panel title="Status check" icon="pi pi-clock">
                <div class="panel-form">
                  <label class="field-label" for="status-url">Content / Status URL</label>
                  <input pInputText id="status-url" [(ngModel)]="contentUrl" placeholder="https://… or Content-Location" style="width:100%" />
                  <div class="row">
                    <p-checkbox inputId="autofillNd" [(ngModel)]="autofillNd" [binary]="true" />
                    <label for="autofillNd" class="cb-label">Autofill NDJSON URL</label>
                  </div>
                  <div class="bulk-actions">
                    <p-button label="Check status" icon="pi pi-refresh" size="small" severity="secondary" [outlined]="true" (onClick)="checkExportStatus()" [loading]="statusLoading()" [disabled]="!contentUrl()" />
                    <p-button label="Cancel" icon="pi pi-times" size="small" severity="danger" [text]="true" (onClick)="cancelExport()" [loading]="statusLoading()" [disabled]="!contentUrl()" />
                  </div>
                  @if (statusLoading()) { <p-progressbar mode="indeterminate" [style]="{height: '2px'}" /> }
                  <pre class="result-area" [class.result-error]="statusError()">{{ statusResult() || 'No status check yet.' }}</pre>
                  @if (outputOptions().length) {
                    <label class="field-label">Output files</label>
                    <div class="output-list">
                      @for (o of outputOptions(); track o.url) {
                        <p-button [label]="o.type + ' → use'" size="small" severity="secondary" [text]="true" (onClick)="ndUrl.set(o.url)" />
                      }
                    </div>
                  }
                </div>
              </app-dashboard-panel>

              <app-dashboard-panel title="Get NDJSON" icon="pi pi-file">
                <div class="panel-form">
                  <label class="field-label" for="nd-url">Result file URL</label>
                  <input pInputText id="nd-url" [(ngModel)]="ndUrl" placeholder="https://…/Patient.ndjson" style="width:100%" />
                  <div class="row">
                    <p-checkbox inputId="loadFacility" [(ngModel)]="loadInFacility" [binary]="true" />
                    <label for="loadFacility" class="cb-label">Load content in current facility</label>
                  </div>
                  <div class="bulk-actions">
                    <p-button label="Get NDJSON" icon="pi pi-download" size="small" (onClick)="fetchNdJson()" [loading]="ndjsonLoading()" [disabled]="!ndUrl()" />
                  </div>
                  @if (ndjsonLoading()) { <p-progressbar mode="indeterminate" [style]="{height: '2px'}" /> }
                  <pre class="result-area" [class.result-error]="ndjsonError()">{{ ndjsonResult() || 'No NDJSON fetch yet.' }}</pre>
                </div>
              </app-dashboard-panel>
            </div>
          </p-tabpanel>

          <!-- NDJSON MANUAL -->
          <p-tabpanel value="ndjson">
            <div class="grid">
              <app-dashboard-panel title="Import NDJSON bundle" icon="pi pi-file-import">
                <div class="panel-form">
                  <label class="field-label" for="ndjson-input">NDJSON</label>
                  <textarea pTextarea id="ndjson-input" [(ngModel)]="ndjsonInput" rows="10" placeholder="Paste NDJSON here…" style="width:100%"></textarea>
                  <div class="bulk-actions">
                    <p-button label="Load NDJSON" icon="pi pi-cloud-upload" size="small" (onClick)="loadNdJsonManual()" [loading]="ndjsonManualLoading()" [disabled]="!ndjsonInput()" />
                  </div>
                  @if (ndjsonManualLoading()) { <p-progressbar mode="indeterminate" [style]="{height: '2px'}" /> }
                  <pre class="result-area" [class.result-error]="ndjsonManualError()">{{ ndjsonManualResult() || 'No load yet.' }}</pre>
                </div>
              </app-dashboard-panel>

              <app-dashboard-panel title="Import JSON bundle" icon="pi pi-file-arrow-up">
                <div class="panel-form">
                  <label class="field-label" for="json-input">FHIR JSON</label>
                  <textarea pTextarea id="json-input" [(ngModel)]="jsonInput" rows="10" placeholder="Paste FHIR Bundle JSON here…" style="width:100%"></textarea>
                  <div class="bulk-actions">
                    <p-button label="Load JSON" icon="pi pi-cloud-upload" size="small" severity="secondary" [outlined]="true" (onClick)="loadJsonManual()" [loading]="jsonLoading()" [disabled]="!jsonInput()" />
                  </div>
                  @if (jsonLoading()) { <p-progressbar mode="indeterminate" [style]="{height: '2px'}" /> }
                  <pre class="result-area" [class.result-error]="jsonError()">{{ jsonResult() || 'No load yet.' }}</pre>
                </div>
              </app-dashboard-panel>
            </div>
          </p-tabpanel>
        </p-tabpanels>
      </p-tabs>
    </div>
  `,
  styleUrl: './bulk-data.component.scss',
})
export class BulkDataComponent {
  private readonly store = inject(Store);
  private readonly groupService = inject(GroupService);
  private readonly fhirBulk = inject(FhirBulkService);
  private readonly message = inject(MessageService);

  readonly activeTab = signal('group-import');

  readonly tenantId = this.store.selectSignal(selectRouteTenantId);
  readonly facilityId = this.store.selectSignal(selectRouteFacilityId);
  readonly groups = this.store.selectSignal(selectAllGroups);
  readonly registries = this.store.selectSignal(selectAllRegistries);
  readonly currentRegistry = this.store.selectSignal(selectCurrentRegistry);

  // Group import
  readonly groupImportGroupId = signal(-1);
  readonly importStatus = signal<BulkImportStatus | null>(null);
  readonly resultOpen = signal(false);

  readonly groupOptions = computed(() =>
    this.groups().map((g) => ({label: g.name ?? `Group ${g.id}`, value: g.id!})),
  );
  readonly selectedGroup = computed(() => {
    const id = this.groupImportGroupId();
    return this.groups().find((g) => g.id === id);
  });

  readonly registryOptions = computed(() =>
    this.registries().map((r) => ({label: r.name ?? `Registry ${r.id}`, value: r.id!})),
  );

  // FHIR export state
  readonly exportGroupId = signal('');
  readonly exportParams = signal('_type=Patient,Immunization');
  readonly exportRegistryId = signal<number | null>(null);
  readonly autofillStatus = signal(true);
  readonly exportResult = signal('');
  readonly exportLoading = signal(false);
  readonly exportError = signal(false);
  readonly outputOptions = signal<{type: string; url: string}[]>([]);

  readonly contentUrl = signal('');
  readonly autofillNd = signal(true);
  readonly statusResult = signal('');
  readonly statusLoading = signal(false);
  readonly statusError = signal(false);

  readonly ndUrl = signal('');
  readonly loadInFacility = signal(false);
  readonly ndjsonResult = signal('');
  readonly ndjsonLoading = signal(false);
  readonly ndjsonError = signal(false);

  // NDJSON manual
  readonly ndjsonInput = signal('');
  readonly ndjsonManualResult = signal('');
  readonly ndjsonManualLoading = signal(false);
  readonly ndjsonManualError = signal(false);

  readonly jsonInput = signal('');
  readonly jsonResult = signal('');
  readonly jsonLoading = signal(false);
  readonly jsonError = signal(false);

  constructor() {
    effect(() => {
      const tid = this.tenantId();
      const fid = this.facilityId();
      if (tid > 0 && fid > 0) {
        this.store.dispatch(GroupActions.loadGroups({tenantId: tid, facilityId: fid}));
      }
    });
    // Ensure registries are available for export
    this.store.dispatch(RegistryActions.loadRegistries());

    // Default registry from current selection
    effect(() => {
      const cur = this.currentRegistry();
      if (cur?.id && this.exportRegistryId() === null) {
        this.exportRegistryId.set(cur.id);
      }
    });
  }

  // ---- Group import ----
  bulkKickoff(): void {
    const gid = this.groupImportGroupId();
    const tid = this.tenantId();
    const fid = this.facilityId();
    if (gid <= 0 || tid <= 0 || fid <= 0) return;
    this.groupService.groupBulkImportKickoff(tid, fid, gid).subscribe({
      next: (s) => {
        this.importStatus.set(s);
        this.message.add({severity: 'success', summary: 'Import kicked off', life: 2500});
      },
      error: (err) => this.message.add({severity: 'error', summary: 'Kickoff failed', detail: err?.message ?? String(err), life: 3500}),
    });
  }

  bulkStatus(force: boolean): void {
    const gid = this.groupImportGroupId();
    const tid = this.tenantId();
    const fid = this.facilityId();
    if (gid <= 0 || tid <= 0 || fid <= 0) return;
    const req = force
      ? this.groupService.groupBulkImportStatusForceRefresh(tid, fid, gid)
      : this.groupService.getGroupBulkImportStatus(tid, fid, gid);
    req.subscribe({
      next: (s) => this.importStatus.set(s),
      error: (err) => this.message.add({severity: 'error', summary: 'Status failed', detail: err?.message ?? String(err), life: 3500}),
    });
  }

  // ---- FHIR $export ----
  private effectiveRegistryId(): number {
    return this.exportRegistryId() ?? this.currentRegistry()?.id ?? -1;
  }

  private parseOutput(result: string): void {
    if (!result.trim().startsWith('{')) return;
    try {
      const parsed = JSON.parse(result);
      const out: {type: string; url: string}[] = parsed.output ?? [];
      if (parsed.error?.[0]) out.push(parsed.error[0]);
      this.outputOptions.set(out);
      if (this.autofillStatus() && result) {
        // For synch, output contains ndjson urls; for asynch, status url is returned directly
      }
      if (this.autofillNd() && out.length) {
        const patientUrl = out.find((o) => o.type === 'Patient')?.url ?? out[0]?.url ?? '';
        if (patientUrl) this.ndUrl.set(patientUrl);
      }
    } catch {
      /* not JSON */
    }
  }

  exportAsynch(): void {
    const tid = this.tenantId();
    const gid = this.exportGroupId().trim();
    const rid = this.effectiveRegistryId();
    if (tid <= 0 || !gid || rid <= 0) {
      this.message.add({severity: 'warn', summary: 'Select a registry and enter a Group ID', life: 3000});
      return;
    }
    this.exportLoading.set(true);
    this.exportError.set(false);
    this.fhirBulk.groupExportAsynch(tid, gid, this.exportParams(), rid).subscribe({
      next: (res) => {
        this.exportResult.set(res.trim());
        this.exportLoading.set(false);
        if (this.autofillStatus()) this.contentUrl.set(res.trim());
        this.parseOutput(res);
      },
      error: (err) => {
        this.exportResult.set(err?.error ?? err?.message ?? String(err));
        this.exportError.set(true);
        this.exportLoading.set(false);
      },
    });
  }

  exportSynch(): void {
    const tid = this.tenantId();
    const gid = this.exportGroupId().trim();
    const rid = this.effectiveRegistryId();
    if (tid <= 0 || !gid || rid <= 0) {
      this.message.add({severity: 'warn', summary: 'Select a registry and enter a Group ID', life: 3000});
      return;
    }
    this.exportLoading.set(true);
    this.exportError.set(false);
    this.fhirBulk.groupExportSynch(tid, gid, this.exportParams(), rid).subscribe({
      next: (res) => {
        this.exportResult.set(res.trim());
        this.exportLoading.set(false);
        this.parseOutput(res);
      },
      error: (err) => {
        this.exportResult.set(err?.error ?? err?.message ?? String(err));
        this.exportError.set(true);
        this.exportLoading.set(false);
      },
    });
  }

  checkExportStatus(): void {
    const tid = this.tenantId();
    const url = this.contentUrl().trim();
    if (tid <= 0 || !url) return;
    this.statusLoading.set(true);
    this.statusError.set(false);
    this.fhirBulk.groupExportStatus(tid, url).subscribe({
      next: (res) => {
        this.statusResult.set(res.trim());
        this.statusLoading.set(false);
        this.parseOutput(res);
      },
      error: (err) => {
        this.statusResult.set(err?.error ?? err?.message ?? String(err));
        this.statusError.set(true);
        this.statusLoading.set(false);
      },
    });
  }

  cancelExport(): void {
    const tid = this.tenantId();
    const url = this.contentUrl().trim();
    if (tid <= 0 || !url) return;
    this.statusLoading.set(true);
    this.fhirBulk.groupExportDelete(tid, url).subscribe({
      next: (res) => {
        this.statusResult.set(res.trim());
        this.statusLoading.set(false);
      },
      error: (err) => {
        this.statusResult.set(err?.error ?? err?.message ?? String(err));
        this.statusError.set(true);
        this.statusLoading.set(false);
      },
    });
  }

  fetchNdJson(): void {
    const tid = this.tenantId();
    const url = this.ndUrl().trim();
    if (tid <= 0 || !url) return;
    this.ndjsonLoading.set(true);
    this.ndjsonError.set(false);
    this.fhirBulk.groupNdJson(tid, url, this.loadInFacility()).subscribe({
      next: (res) => {
        this.ndjsonResult.set(res.trim());
        this.ndjsonLoading.set(false);
      },
      error: (err) => {
        this.ndjsonResult.set(err?.error ?? err?.message ?? String(err));
        this.ndjsonError.set(true);
        this.ndjsonLoading.set(false);
      },
    });
  }

  loadNdJsonManual(): void {
    const tid = this.tenantId();
    const fid = this.facilityId();
    const body = this.ndjsonInput().trim();
    if (tid <= 0 || fid <= 0 || !body) return;
    this.ndjsonManualLoading.set(true);
    this.ndjsonManualError.set(false);
    this.fhirBulk.loadNdJson(tid, fid, body).subscribe({
      next: (res) => {
        this.ndjsonManualResult.set(res);
        this.ndjsonManualLoading.set(false);
        this.message.add({severity: 'success', summary: 'NDJSON loaded', life: 2500});
      },
      error: (err) => {
        this.ndjsonManualResult.set(err?.error ?? err?.message ?? String(err));
        this.ndjsonManualError.set(true);
        this.ndjsonManualLoading.set(false);
      },
    });
  }

  loadJsonManual(): void {
    const tid = this.tenantId();
    const fid = this.facilityId();
    const body = this.jsonInput().trim();
    if (tid <= 0 || fid <= 0 || !body) return;
    this.jsonLoading.set(true);
    this.jsonError.set(false);
    this.fhirBulk.loadJson(tid, fid, body).subscribe({
      next: (res) => {
        this.jsonResult.set(res);
        this.jsonLoading.set(false);
        this.message.add({severity: 'success', summary: 'JSON bundle loaded', life: 2500});
      },
      error: (err) => {
        this.jsonResult.set(err?.error ?? err?.message ?? String(err));
        this.jsonError.set(true);
        this.jsonLoading.set(false);
      },
    });
  }
}
