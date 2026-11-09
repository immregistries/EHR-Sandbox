import {DatePipe} from '@angular/common';
import {ChangeDetectionStrategy, Component, computed, input} from '@angular/core';
import {TagModule} from 'primeng/tag';
import {Revision} from '../../../core/models';
import {parseApiDate} from '../../util/date';
import {DataTableComponent} from '../data-table/data-table.component';
import {DataColumn, DataRow} from '../data-table/data-table.model';

interface RevisionRow extends DataRow {
  revisionType: string;
  revisedAt: Date | undefined;
  author: string;
  registry: string;
}

/** Audit revisions of a record, newest first. */
@Component({
  selector: 'app-history-table',
  standalone: true,
  imports: [DatePipe, TagModule, DataTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-data-table
      [rows]="rows()"
      [columns]="columns"
      [loading]="loading()"
      [clickable]="false"
      [searchFields]="['author', 'revisionType']"
      searchPlaceholder="Search history"
      emptyMessage="No recorded changes."
      loadingMessage="Loading history…"
    >
      <ng-template #cell let-row let-column="column">
        @switch (column.field) {
          @case ('revisionType') {
            <p-tag [value]="row.revisionType" severity="secondary" [rounded]="true" />
          }
          @case ('revisedAt') {
            {{ row.revisedAt ? (row.revisedAt | date: 'short') : '—' }}
          }
          @default {
            {{ row[column.field] || '—' }}
          }
        }
      </ng-template>
    </app-data-table>
  `,
})
export class HistoryTableComponent {
  readonly revisions = input.required<Revision<unknown>[]>();
  readonly loading = input(false);

  readonly columns: DataColumn[] = [
    {field: 'revisedAt', header: 'When', width: '12rem'},
    {field: 'revisionType', header: 'Change', width: '8rem'},
    {field: 'author', header: 'By'},
    {field: 'registry', header: 'Registry'},
  ];

  readonly rows = computed<RevisionRow[]>(() =>
    this.revisions().map((revision, index) => ({
      id: revision.revisionNumber ?? revision.requiredRevisionNumber ?? index,
      revisionType: revision.metadata?.revisionType ?? '',
      revisedAt: parseApiDate(
        revision.revisionInstant ?? revision.requiredRevisionInstant,
      ),
      author: revision.metadata?.delegate?.user ?? '',
      registry: revision.metadata?.delegate?.immunizationRegistryId ?? '',
    })),
  );
}
