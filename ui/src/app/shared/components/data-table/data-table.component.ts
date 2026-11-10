import {ChangeDetectionStrategy, Component, computed, contentChild, input, output, signal, TemplateRef} from '@angular/core';
import {NgTemplateOutlet} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {IconFieldModule} from 'primeng/iconfield';
import {InputIconModule} from 'primeng/inputicon';
import {InputTextModule} from 'primeng/inputtext';
import {TableModule} from 'primeng/table';
import {TooltipModule} from 'primeng/tooltip';
import {DataColumn, DataRow} from './data-table.model';

/**
 * The scaffolding every list in the app shares: toolbar, search, sorting,
 * paginator, loading and empty states, and optional row expansion.
 *
 * Columns are declared as data; a page supplies a `#cell` template only
 * where a plain value will not do, and `#expansion` when rows expand.
 * Cells fall back to `row[column.field]`.
 */
@Component({
  selector: 'app-data-table',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    FormsModule,
    ButtonModule,
    IconFieldModule,
    InputIconModule,
    InputTextModule,
    TableModule,
    TooltipModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p-table
      #table
      [value]="rows()"
      [loading]="loading()"
      [rowHover]="true"
      dataKey="id"
      [expandedRowKeys]="displayedKeys()"
      (expandedRowKeysChange)="internalKeys.set($any($event))"
      sortMode="single"
      [scrollable]="scrollable()"
      [scrollHeight]="scrollable() ? 'flex' : undefined"
      [paginator]="paginated() && rows().length > pageSize()"
      [rows]="pageSize()"
      [globalFilterFields]="searchFields()"
      [styleClass]="tableStyleClass()"
    >
      <ng-template #caption>
        <div class="table-toolbar">
          <ng-content select="[toolbar]" />
          <span class="toolbar-spacer"></span>
          @if (searchFields().length) {
            <p-iconfield iconPosition="left">
              <p-inputicon styleClass="pi pi-search" />
              <input
                pInputText
                type="search"
                [placeholder]="searchPlaceholder()"
                [(ngModel)]="search"
                (ngModelChange)="table.filterGlobal($event, 'contains')"
              />
            </p-iconfield>
          }
        </div>
      </ng-template>

      <ng-template #header>
        <tr>
          @if (expandable()) {
            <th style="width: 3rem"></th>
          }
          @for (column of columns(); track column.field) {
            @if (column.noSort) {
              <th [style.width]="column.width">{{ column.header }}</th>
            } @else {
              <th [pSortableColumn]="column.field" [style.width]="column.width">
                {{ column.header }}
                <p-sortIcon [field]="column.field" />
              </th>
            }
          }
        </tr>
      </ng-template>

      <ng-template #body let-row let-expanded="expanded">
        <tr
          [pRowToggler]="row"
          [class.data-row--clickable]="clickable()"
          [class.data-row--active]="row.id === activeId()"
          (click)="clickable() && rowSelect.emit(row)"
        >
          @if (expandable()) {
            <td>
              <p-button
                type="button"
                [text]="true"
                size="small"
                severity="secondary"
                [icon]="expanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'"
                ariaLabel="Toggle actions"
                (click)="$event.stopPropagation(); clickable() && rowSelect.emit(row)"
              />
            </td>
          }
          @for (column of columns(); track column.field) {
            <td [class.mono]="column.mono">
              @if (cellTemplate()) {
                <ng-container
                  [ngTemplateOutlet]="cellTemplate()!"
                  [ngTemplateOutletContext]="{$implicit: row, column: column}"
                />
              } @else {
                {{ display(row, column) }}
              }
            </td>
          }
        </tr>
      </ng-template>

      @if (expandable()) {
        <ng-template #expandedrow let-row>
          <tr class="detail-row">
            <td [attr.colspan]="columns().length + 1">
              <ng-container
                [ngTemplateOutlet]="expansionTemplate()!"
                [ngTemplateOutletContext]="{$implicit: row}"
              />
            </td>
          </tr>
        </ng-template>
      }

      <ng-template #emptymessage>
        <tr>
          <td [attr.colspan]="columns().length + (expandable() ? 1 : 0)" class="empty">
            {{ loading() ? loadingMessage() : emptyMessage() }}
          </td>
        </tr>
      </ng-template>

      <ng-template #loadingbody>
        <tr>
          <td [attr.colspan]="columns().length + (expandable() ? 1 : 0)" class="empty">
            {{ loadingMessage() }}
          </td>
        </tr>
      </ng-template>
    </p-table>
  `,
  styleUrl: './data-table.component.scss',
})
export class DataTableComponent<T extends DataRow = DataRow> {
  readonly rows = input.required<T[]>();
  readonly columns = input.required<readonly DataColumn[]>();
  readonly loading = input(false);

  /** Fields the search box matches; no search box when empty. */
  readonly searchFields = input<string[]>([]);
  readonly searchPlaceholder = input('Search');

  readonly paginated = input(true);
  readonly pageSize = input(10);
  /** Fills its container and scrolls, for a table inside a dashboard panel. */
  readonly scrollable = input(false);
  readonly tableStyleClass = input('p-datatable-sm');

  /** Highlights the row matching this id. */
  readonly activeId = input(-1);
  readonly clickable = input(true);

  readonly rowSelect = output<T>();

  readonly cellTemplate = contentChild<TemplateRef<unknown>>('cell');
  readonly expansionTemplate = contentChild<TemplateRef<unknown>>('expansion');

  readonly emptyMessage = input('Nothing to show yet.');
  readonly loadingMessage = input('Loading…');

  search = '';

  expandable(): boolean {
    return this.expansionTemplate() !== undefined;
  }

  readonly internalKeys = signal<Record<string, boolean>>({});

  /** Merges controlled activeId expansion with pRowToggler's internal state so both legacy tables and group list work. */
  readonly displayedKeys = computed<Record<string, boolean>>(() => {
    const merged = {...this.internalKeys()};
    if (this.expandable() && this.activeId() !== -1) {
      merged[this.activeId()] = true;
    }
    return merged;
  });

  /** Controlled expansion — kept in sync with selection. Only the active row expands. */
  readonly expandedRowKeys = computed<Record<string, boolean>>(() => {
    if (!this.expandable() || this.activeId() === -1) return {};
    return {[this.activeId()]: true};
  });

  /** Default cell rendering: the row's value, or an em dash when absent. */
  display(row: T, column: DataColumn): string {
    const value = row[column.field];
    return value === null || value === undefined || value === '' ? '—' : String(value);
  }
}
