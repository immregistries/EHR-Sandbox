import {ChangeDetectionStrategy, Component, computed, inject, input, signal} from '@angular/core';
import {Store} from '@ngrx/store';
import {MessageService} from 'primeng/api';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {TagModule} from 'primeng/tag';
import {BulkImportStatus} from '../../../core/models';
import {GroupService} from '../../../core/services/group.service';
import {selectRouteFacilityId, selectRouteTenantId} from '../../../core/store/router.selectors';

/**
 * Four-state bulk import panel lifted from the old GroupBulkCard.
 * - kickoff → status
 * - status / forceRefresh
 * - result (raw JSON) dialog
 * - result comparison dialog stub (uses same JSON view for now)
 */
@Component({
  selector: 'app-bulk-importer',
  standalone: true,
  imports: [ButtonModule, DialogModule, TagModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="bulk-importer">
      @if (importStatus(); as s) {
        <div class="bulk-status">
          <p-tag [value]="s.status ?? '—'" severity="info" />
          <span class="muted">Attempts: {{ s.lastAttemptCount ?? '—' }}</span>
          <span class="muted">Last: {{ s.lastAttemptTime ?? '—' }}</span>
        </div>
      } @else {
        <p class="placeholder">No import has been started for this group.</p>
      }
      <div class="bulk-actions">
        <p-button label="Initiate import" icon="pi pi-play" size="small" severity="secondary" [outlined]="true" (onClick)="kickoff()" />
        <p-button label="Check status" icon="pi pi-refresh" size="small" severity="secondary" [outlined]="true" (onClick)="checkStatus(false)" />
        <p-button label="Force refresh" icon="pi pi-sync" size="small" severity="secondary" [outlined]="true" (onClick)="checkStatus(true)" />
        <p-button label="View result" icon="pi pi-eye" size="small" severity="secondary" [outlined]="true" [disabled]="!importStatus()?.result" (onClick)="viewResult()" />
      </div>
    </div>
    <p-dialog header="Import result" [visible]="resultOpen()" (visibleChange)="resultOpen.set($event)" [modal]="true" [style]="{width: 'min(900px, 96vw)'}">
      <pre class="json-view">{{ resultText() }}</pre>
    </p-dialog>
  `,
  styles: [`
    .bulk-importer { display: flex; flex-direction: column; gap: 0.75rem; }
    .bulk-status { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
    .bulk-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .muted { font-size: 0.85rem; color: var(--app-text-muted); }
    .placeholder { font-size: 0.85rem; color: var(--app-text-muted); margin: 0; }
    .json-view { max-height: 60vh; overflow: auto; font-size: 0.82rem; white-space: pre-wrap; word-break: break-all; }
  `],
})
export class BulkImporterComponent {
  private readonly store = inject(Store);
  private readonly groupService = inject(GroupService);
  private readonly messageService = inject(MessageService);

  readonly groupId = input.required<number>();

  readonly importStatus = signal<BulkImportStatus | null>(null);
  readonly resultOpen = signal(false);
  readonly resultText = computed(() => this.importStatus()?.result ?? '');

  private ctx() {
    return {
      tenantId: this.store.selectSignal(selectRouteTenantId)(),
      facilityId: this.store.selectSignal(selectRouteFacilityId)(),
      groupId: this.groupId(),
    };
  }

  kickoff(): void {
    const {tenantId, facilityId, groupId} = this.ctx();
    if (tenantId <= 0 || facilityId <= 0 || groupId <= 0) return;
    this.groupService.groupBulkImportKickoff(tenantId, facilityId, groupId).subscribe({
      next: (status) => {
        this.importStatus.set(status);
        this.messageService.add({severity: 'success', summary: 'Import kicked off', life: 2500});
      },
      error: (err) => this.messageService.add({severity: 'error', summary: 'Kickoff failed', detail: err?.message ?? String(err), life: 3500}),
    });
  }

  checkStatus(force: boolean): void {
    const {tenantId, facilityId, groupId} = this.ctx();
    if (tenantId <= 0 || facilityId <= 0 || groupId <= 0) return;
    const req = force
      ? this.groupService.groupBulkImportStatusForceRefresh(tenantId, facilityId, groupId)
      : this.groupService.getGroupBulkImportStatus(tenantId, facilityId, groupId);
    req.subscribe({
      next: (status) => this.importStatus.set(status),
      error: (err) => this.messageService.add({severity: 'error', summary: 'Status check failed', detail: err?.message ?? String(err), life: 3500}),
    });
  }

  viewResult(): void {
    const result = this.importStatus()?.result;
    if (!result) {
      this.messageService.add({severity: 'info', summary: 'No result available', life: 2500});
      return;
    }
    this.resultOpen.set(true);
  }
}
