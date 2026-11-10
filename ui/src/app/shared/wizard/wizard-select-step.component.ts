import {ChangeDetectionStrategy, Component, input, output} from '@angular/core';
import {ButtonModule} from 'primeng/button';
import {DataTableComponent} from '../components/data-table/data-table.component';
import {DataColumn, DataRow} from '../components/data-table/data-table.model';

/**
 * One "select or create" step panel. Wraps the repeated shape in vxu-steps:
 * description + "New {Entity}" button, optional "Selected: …" / "Pick {parent} first"
 * hint, and a `DataTableComponent` wired to `rowSelect`.
 *
 * The actual `p-dialog` + form lives in the consumer — this is presentation only,
 * so the caller retains control over when the dialog is created and what context
 * it receives (explicit `tenantId/facilityId` inputs on the global route).
 */
@Component({
  selector: 'app-wizard-select-step',
  standalone: true,
  imports: [ButtonModule, DataTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="step-panel">
      <div class="step-header-row">
        <p>{{ description() }}</p>
        @if (createLabel() && !blocked()) {
          <p-button [label]="createLabel()!" icon="pi pi-plus" severity="secondary" [outlined]="true" size="small" (onClick)="createClick.emit()" />
        }
      </div>

      @if (chosenLabel()) {
        <p class="chosen">Selected: <strong>{{ chosenLabel() }}</strong></p>
      }

      @if (blocked()) {
        <p class="hint">{{ hint() }}</p>
      } @else {
        <app-data-table [rows]="rows()" [columns]="columns()" [loading]="false" (rowSelect)="rowSelect.emit($event)" />
        @if (extraActions()) {
          <div class="step-actions">
            <ng-content />
          </div>
        }
      }
    </div>
  `,
  styles: `
    .step-panel { display: flex; flex-direction: column; gap: 1rem; padding: 1rem 0; }
    .step-header-row { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
    .step-header-row p { margin: 0; }
    .step-actions { display: flex; gap: 0.5rem; flex-wrap: wrap; }
    .chosen { font-size: 0.9rem; }
    .hint { color: var(--p-text-muted-color); font-size: 0.9rem; }
  `,
})
export class WizardSelectStepComponent {
  readonly description = input.required<string>();
  /** When set, shows the "New X" button in the header. Omit to hide it. */
  readonly createLabel = input<string | undefined>(undefined);
  /** When `blocked()` is true, the table is replaced by this hint. */
  readonly hint = input<string | undefined>(undefined);
  /** When set, shows "Selected: …" under the header. */
  readonly chosenLabel = input<string | undefined>(undefined);
  /** Hides the table and shows `hint()` instead (e.g. "Pick an environment first"). */
  readonly blocked = input(false);

  readonly rows = input.required<DataRow[]>();
  readonly columns = input.required<readonly DataColumn[]>();

  /** Whether to render the projected `step-actions` slot (e.g. Skip/Continue). */
  readonly extraActions = input(false);

  readonly createClick = output<void>();
  readonly rowSelect = output<DataRow>();
}
