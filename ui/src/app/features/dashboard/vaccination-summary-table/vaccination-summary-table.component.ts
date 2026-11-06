import {DatePipe} from '@angular/common';
import {ChangeDetectionStrategy, Component, computed, input, output} from '@angular/core';
import {ButtonModule} from 'primeng/button';
import {TagModule} from 'primeng/tag';
import {TooltipModule} from 'primeng/tooltip';
import {VaccinationEvent} from '../../../core/models';
import {
  RecordToolAction,
  RecordToolsComponent,
  VACCINATION_TOOLS,
} from '../../../shared/components/record-tools/record-tools.component';
import {DataTableComponent} from '../../../shared/components/data-table/data-table.component';
import {DataColumn, DataRow} from '../../../shared/components/data-table/data-table.model';
import {parseApiDate} from '../../../shared/util/date';

export interface VaccinationToolRequest {
  action: RecordToolAction;
  vaccination: VaccinationEvent;
}

/**
 * Flattened row, so each column sorts on the value it displays rather than
 * on a path into the nested `vaccine` object.
 */
interface VaccinationRow extends DataRow {
  vaccination: VaccinationEvent;
  id: number;
  administeredDate: Date | undefined;
  cvx: string;
  lot: string;
  status: string;
  issues: number;
}

@Component({
  selector: 'app-vaccination-summary-table',
  standalone: true,
  imports: [
    DatePipe,
    ButtonModule,
    TagModule,
    TooltipModule,
    DataTableComponent,
    RecordToolsComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-data-table
      [rows]="rows()"
      [columns]="columns"
      [loading]="loading()"
      [paginated]="false"
      [scrollable]="true"
      [clickable]="false"
      emptyMessage="No immunizations recorded for this patient."
      loadingMessage="Loading immunizations…"
    >
      <ng-container toolbar>
        <p-button
          icon="pi pi-plus"
          label="New immunization"
          size="small"
          [disabled]="!canEdit()"
          [pTooltip]="canEdit() ? 'Record an immunization' : 'Select a patient first'"
          tooltipPosition="bottom"
          (onClick)="create.emit()"
        />
        <p-button
          icon="pi pi-sparkles"
          label="Populate"
          size="small"
          [outlined]="true"
          severity="secondary"
          [disabled]="!canPopulate()"
          [pTooltip]="populateTooltip()"
          tooltipPosition="bottom"
          (onClick)="populate.emit()"
        />
      </ng-container>

      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('administeredDate') {
            {{ row.administeredDate ? (row.administeredDate | date: 'mediumDate') : '—' }}
          }
          @case ('issues') {
            @if (row.issues) {
              <p-tag [value]="row.issues" severity="warn" [rounded]="true" />
            } @else {
              <span class="muted">—</span>
            }
          }
          @default {
            {{ row[column.field] || '—' }}
          }
        }
      </ng-template>

      <ng-template #expansion let-row>
        <app-record-tools
          [tools]="vaccinationTools"
          (toolSelect)="toolSelect.emit({action: $event, vaccination: row.vaccination})"
        />
      </ng-template>
    </app-data-table>
  `,
  styleUrl: './vaccination-summary-table.component.scss',
})
export class VaccinationSummaryTableComponent {
  readonly vaccinations = input.required<VaccinationEvent[]>();
  readonly loading = input(false);
  /** False until a patient is selected. */
  readonly canEdit = input(false);

  readonly toolSelect = output<VaccinationToolRequest>();
  readonly create = output<void>();
  readonly populate = output<void>();

  readonly vaccinationTools = VACCINATION_TOOLS;

  /** Every column is sortable; `field` names a flat key on VaccinationRow. */
  readonly columns: DataColumn[] = [
    {field: 'administeredDate', header: 'Administered'},
    {field: 'cvx', header: 'CVX', mono: true},
    {field: 'lot', header: 'Lot', mono: true},
    {field: 'status', header: 'Status'},
    {field: 'issues', header: 'Issues'},
  ];

  readonly rows = computed<VaccinationRow[]>(() =>
    this.vaccinations().map((vaccination) => ({
      vaccination,
      id: vaccination.id ?? -1,
      administeredDate: parseApiDate(vaccination.vaccine?.administeredDate),
      cvx: vaccination.vaccine?.vaccineCvxCode ?? '',
      lot: vaccination.vaccine?.lotNumber ?? '',
      status: vaccination.vaccine?.completionStatus ?? '',
      issues: vaccination.feedbacksCount ?? 0,
    })),
  );

  canPopulate(): boolean {
    return this.canEdit() && this.vaccinations().length === 0;
  }

  populateTooltip(): string {
    if (!this.canEdit()) {
      return 'Select a patient first';
    }
    return this.vaccinations().length
      ? 'Only available while the patient has no immunizations'
      : 'Populate with random immunizations';
  }
}
