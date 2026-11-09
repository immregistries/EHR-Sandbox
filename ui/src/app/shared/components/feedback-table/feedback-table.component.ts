import {DatePipe} from '@angular/common';
import {ChangeDetectionStrategy, Component, computed, input} from '@angular/core';
import {TagModule} from 'primeng/tag';
import {TooltipModule} from 'primeng/tooltip';
import {Feedback} from '../../../core/models';
import {hl7LocationLabel} from '../../forms/form-config';
import {parseApiDate} from '../../util/date';
import {DataTableComponent} from '../data-table/data-table.component';
import {DataColumn, DataRow} from '../data-table/data-table.model';

interface FeedbackRow extends DataRow {
  feedback: Feedback;
  severity: string;
  code: string;
  content: string;
  location: string;
  reported: Date | undefined;
}

/** Severities the registry reports, mapped to a tag colour. */
function severityTone(severity: string): 'danger' | 'warn' | 'info' | 'secondary' {
  switch (severity.toUpperCase()) {
    case 'ERROR':
      return 'danger';
    case 'WARN':
    case 'WARNING':
      return 'warn';
    case 'NOTICE':
    case 'INFO':
      return 'info';
    default:
      return 'secondary';
  }
}

/** Data quality issues reported by the registry, for any scope. */
@Component({
  selector: 'app-feedback-table',
  standalone: true,
  imports: [DatePipe, TagModule, TooltipModule, DataTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-data-table
      [rows]="rows()"
      [columns]="columns"
      [loading]="loading()"
      [paginated]="paginated()"
      [scrollable]="scrollable()"
      [clickable]="false"
      [searchFields]="['content', 'code', 'severity']"
      searchPlaceholder="Search issues"
      emptyMessage="No issues reported."
      loadingMessage="Loading issues…"
    >
      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('severity') {
            <p-tag
              [value]="row.severity || '—'"
              [severity]="tone(row.severity)"
              [rounded]="true"
            />
          }
          @case ('reported') {
            {{ row.reported ? (row.reported | date: 'short') : '—' }}
          }
          @default {
            {{ row[column.field] || '—' }}
          }
        }
      </ng-template>
    </app-data-table>
  `,
})
export class FeedbackTableComponent {
  readonly feedbacks = input.required<Feedback[]>();
  readonly loading = input(false);
  readonly paginated = input(true);
  readonly scrollable = input(false);

  readonly columns: DataColumn[] = [
    {field: 'severity', header: 'Severity', width: '7rem'},
    {field: 'code', header: 'Code', mono: true, width: '7rem'},
    {field: 'content', header: 'Issue'},
    {field: 'location', header: 'HL7 location', mono: true, width: '9rem'},
    {field: 'reported', header: 'Reported', width: '11rem'},
  ];

  readonly rows = computed<FeedbackRow[]>(() =>
    this.feedbacks().map((feedback, index) => ({
      feedback,
      id: feedback.id ?? index,
      severity: feedback.severity ?? '',
      code: feedback.code ?? '',
      content: feedback.content ?? '',
      location: (feedback.hl7Locations ?? []).map(hl7LocationLabel).filter(Boolean).join(', '),
      reported: parseApiDate(
        feedback.timestamp ? new Date(feedback.timestamp) : undefined,
      ),
    })),
  );

  tone(severity: string): 'danger' | 'warn' | 'info' | 'secondary' {
    return severityTone(severity);
  }
}
