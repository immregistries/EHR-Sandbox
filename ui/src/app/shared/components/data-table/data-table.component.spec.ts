import {Component, signal} from '@angular/core';
import {renderComponent} from '../../../../testing';
import {DataTableComponent} from './data-table.component';
import {DataColumn, DataRow} from './data-table.model';

interface Row extends DataRow {
  name: string;
  code: string;
  count: number;
}

const COLUMNS: DataColumn[] = [
  {field: 'name', header: 'Name'},
  {field: 'code', header: 'Code', mono: true},
  {field: 'count', header: 'Count', noSort: true},
];

const ROWS: Row[] = [
  {id: 1, name: 'Zulu', code: 'Z1', count: 3},
  {id: 2, name: 'Alpha', code: 'A1', count: 1},
];

@Component({
  standalone: true,
  imports: [DataTableComponent],
  template: `
    <app-data-table
      [rows]="rows()"
      [columns]="columns"
      [loading]="loading()"
      [activeId]="activeId()"
      [searchFields]="searchFields()"
      [emptyMessage]="'Nothing here.'"
      (rowSelect)="selected.set($event)"
    />
  `,
})
class PlainHost {
  readonly columns = COLUMNS;
  readonly rows = signal<Row[]>(ROWS);
  readonly loading = signal(false);
  readonly activeId = signal(-1);
  readonly searchFields = signal<string[]>(['name']);
  readonly selected = signal<Row | undefined>(undefined);
}

describe('DataTableComponent', () => {
  it('renders a header per column', async () => {
    const h = await renderComponent(PlainHost);

    const headers = h.queryAll<HTMLElement>('thead th').map((t) => t.textContent?.trim());
    expect(headers).toEqual(['Name', 'Code', 'Count']);
  });

  it('renders row values without a cell template', async () => {
    const h = await renderComponent(PlainHost);

    const first = h.queryAll<HTMLElement>('tbody tr')[0];
    expect(first.textContent).toContain('Zulu');
    expect(first.textContent).toContain('Z1');
  });

  it('shows an em dash for an absent value', async () => {
    const h = await renderComponent(PlainHost);
    h.component.rows.set([{id: 3, name: '', code: 'C', count: 0} as Row]);
    h.detectChanges();

    expect(h.queryAll<HTMLElement>('tbody tr')[0].textContent).toContain('—');
  });

  it('marks sortable columns, and skips those that opt out', async () => {
    const h = await renderComponent(PlainHost);

    const sortable = h
      .queryAll<HTMLElement>('thead th.p-datatable-sortable-column')
      .map((t) => t.textContent?.trim());

    expect(sortable).toEqual(['Name', 'Code']);
  });

  it('emits the clicked row', async () => {
    const h = await renderComponent(PlainHost);

    h.queryAll<HTMLElement>('tbody tr')[1]?.click();
    h.detectChanges();

    expect(h.component.selected()?.id).toBe(2);
  });

  it('highlights the active row', async () => {
    const h = await renderComponent(PlainHost);
    h.component.activeId.set(2);
    h.detectChanges();

    const active = h.queryAll<HTMLElement>('tbody tr.data-row--active');
    expect(active.length).toBe(1);
    expect(active[0].textContent).toContain('Alpha');
  });

  it('shows the empty message when there are no rows', async () => {
    const h = await renderComponent(PlainHost);
    h.component.rows.set([]);
    h.detectChanges();

    expect(h.text('.empty')).toBe('Nothing here.');
  });

  it('shows a loading message instead while loading', async () => {
    const h = await renderComponent(PlainHost);
    h.component.rows.set([]);
    h.component.loading.set(true);
    h.detectChanges();

    expect(h.text('.empty')).toBe('Loading…');
  });

  it('offers a search box only when fields are searchable', async () => {
    const h = await renderComponent(PlainHost);
    expect(h.query('input[type="search"]')).not.toBeNull();

    h.component.searchFields.set([]);
    h.detectChanges();

    expect(h.query('input[type="search"]')).toBeNull();
  });
});

@Component({
  standalone: true,
  imports: [DataTableComponent],
  template: `
    <app-data-table [rows]="rows" [columns]="columns" [searchFields]="[]" [activeId]="activeId()" (rowSelect)="activeId.set($event.id)">
      <ng-template #cell let-row let-column="column">
        @if (column.field === 'name') {
          <strong class="custom">{{ row.name }}!</strong>
        } @else {
          {{ row[column.field] }}
        }
      </ng-template>
      <ng-template #expansion let-row>
        <span class="expanded">tools for {{ row.name }}</span>
      </ng-template>
    </app-data-table>
  `,
})
class TemplatedHost {
  readonly columns = COLUMNS;
  readonly rows = ROWS;
  readonly activeId = signal(-1);
}

describe('DataTableComponent with templates', () => {
  it('renders cells through the supplied template', async () => {
    const h = await renderComponent(TemplatedHost);

    expect(h.text('.custom')).toBe('Zulu!');
  });

  it('adds a toggle column when rows expand', async () => {
    const h = await renderComponent(TemplatedHost);

    // One extra header cell for the toggler.
    expect(h.queryAll('thead th').length).toBe(COLUMNS.length + 1);
    expect(h.query('button[aria-label="Toggle actions"]')).not.toBeNull();
  });

  it('renders the expansion template when the active row is selected', async () => {
    const h = await renderComponent(TemplatedHost);

    // Expansion now follows activeId, which follows rowSelect.
    h.queryAll<HTMLButtonElement>('button[aria-label="Toggle actions"]')[0]?.click();
    h.detectChanges();

    expect(h.text('.expanded')).toBe('tools for Zulu');
  });

  it('renders the expansion when the row itself is clicked', async () => {
    const h = await renderComponent(TemplatedHost);

    h.queryAll<HTMLElement>('tbody tr')[1]?.click();
    h.detectChanges();

    expect(h.text('.expanded')).toBe('tools for Alpha');
  });
});
