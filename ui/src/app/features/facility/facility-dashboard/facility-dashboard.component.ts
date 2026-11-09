import {ChangeDetectionStrategy, Component, computed, effect, inject, signal} from '@angular/core';
import {Router} from '@angular/router';
import {Store} from '@ngrx/store';
import {MessageService} from 'primeng/api';
import {ButtonModule} from 'primeng/button';
import {TagModule} from 'primeng/tag';
import {TooltipModule} from 'primeng/tooltip';
import {Facility} from '../../../core/models';
import {FacilityFormComponent} from '../facility-form/facility-form.component';
import {FacilityActions} from '../../../core/store/facility/facility.actions';
import {
  selectAllFacilities,
  selectCurrentFacility,
  selectFacilitiesLoading,
} from '../../../core/store/facility/facility.selectors';
import {FeedbackActions} from '../../../core/store/feedback/feedback.actions';
import {PatientActions} from '../../../core/store/patient/patient.actions';
import {selectFeedbackLoading, selectFeedbacks,} from '../../../core/store/feedback/feedback.selectors';
import {selectRouteFacilityId, selectRouteTenantId,} from '../../../core/store/router.selectors';
import {DialogModule} from 'primeng/dialog';
import {DataTableComponent} from '../../../shared/components/data-table/data-table.component';
import {DataColumn, DataRow} from '../../../shared/components/data-table/data-table.model';
import {FeedbackTableComponent} from '../../../shared/components/feedback-table/feedback-table.component';
import {DashboardPanelComponent} from '../../dashboard/dashboard-panel/dashboard-panel.component';

interface ChildRow extends DataRow {
  facility: Facility;
  name: string;
  type: string;
  issues: number;
}

/**
 * Everything about one facility: actions, its place in the facility tree,
 * its children, and the issues reported against it.
 */
@Component({
  selector: 'app-facility-dashboard',
  standalone: true,
  imports: [
    ButtonModule,
    DialogModule,
    TagModule,
    TooltipModule,
    DashboardPanelComponent,
    DataTableComponent,
    FeedbackTableComponent,
    FacilityFormComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-header">
        <div class="page-title">
          <h1>{{ facility()?.nameDisplay ?? 'Facility' }}</h1>
          @if (facility()?.type; as type) {
            <p-tag [value]="type" severity="secondary" [rounded]="true" />
          }
        </div>
        <div class="header-actions">
          <p-button
            label="Patients"
            icon="pi pi-users"
            severity="secondary"
            [outlined]="true"
            (onClick)="openPatients()"
          />
          <p-button
            label="All facilities"
            icon="pi pi-arrow-left"
            severity="secondary"
            [text]="true"
            (onClick)="openFacilities()"
          />
        </div>
      </header>

      <div class="grid">
        <app-dashboard-panel class="panel panel--tools" title="Actions" icon="pi pi-wrench">
          <div class="tools">
            <p-button
              label="Edit facility"
              icon="pi pi-pencil"
              size="small"
              [outlined]="true"
              severity="secondary"
              (onClick)="formOpen.set(true)"
            />
            <p-button
              label="Populate"
              icon="pi pi-sparkles"
              size="small"
              [outlined]="true"
              severity="secondary"
              pTooltip="Fill this facility with random patients"
              tooltipPosition="top"
              (onClick)="populate()"
            />
            <p-button
              label="FHIR resource"
              icon="pi pi-share-alt"
              size="small"
              [outlined]="true"
              severity="secondary"
              (onClick)="notImplemented('FHIR resource')"
            />
          </div>
        </app-dashboard-panel>

        <app-dashboard-panel
          class="panel panel--parent"
          title="Parent facility"
          icon="pi pi-sitemap"
        >
          @if (parent(); as parentFacility) {
            <div class="parent">
              <span class="parent-name">{{ parentFacility.nameDisplay }}</span>
              <p-button
                icon="pi pi-external-link"
                [text]="true"
                size="small"
                severity="secondary"
                pTooltip="Open this facility"
                tooltipPosition="top"
                ariaLabel="Open parent facility"
                (onClick)="open(parentFacility)"
              />
            </div>
          } @else {
            <p class="placeholder">This is a top-level facility.</p>
          }
        </app-dashboard-panel>

        <app-dashboard-panel
          class="panel panel--children"
          title="Child facilities"
          icon="pi pi-share-alt"
          [count]="children().length"
          [loading]="facilitiesLoading()"
        >
          <app-data-table
            [rows]="children()"
            [columns]="childColumns"
            [loading]="facilitiesLoading()"
            [paginated]="false"
            [searchFields]="['name', 'type']"
            searchPlaceholder="Search child facilities"
            emptyMessage="No child facilities."
            (rowSelect)="open($event.facility)"
          >
            <ng-template #cell let-row let-column="column">
              @switch (column.field) {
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
          </app-data-table>
        </app-dashboard-panel>

        <app-dashboard-panel
          class="panel panel--issues"
          title="Issues for this facility"
          icon="pi pi-exclamation-triangle"
          [count]="feedbacks().length"
          [loading]="feedbackLoading()"
        >
          <app-feedback-table
            [feedbacks]="feedbacks()"
            [loading]="feedbackLoading()"
            [paginated]="false"
          />
        </app-dashboard-panel>
      </div>

      <p-dialog
        header="Edit facility"
        [visible]="formOpen()"
        (visibleChange)="formOpen.set($event)"
        [modal]="true"
        [draggable]="false"
        styleClass="form-dialog"
      >
        @if (formOpen()) {
          <app-facility-form [facility]="facility()" (saved)="onSaved()" (cancelled)="formOpen.set(false)" />
        }
      </p-dialog>
    </div>
  `,
  styleUrl: './facility-dashboard.component.scss',
})
export class FacilityDashboardComponent {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);

  readonly tenantId = this.store.selectSignal(selectRouteTenantId);
  readonly facilityId = this.store.selectSignal(selectRouteFacilityId);

  readonly facility = this.store.selectSignal(selectCurrentFacility);
  private readonly facilities = this.store.selectSignal(selectAllFacilities);
  readonly facilitiesLoading = this.store.selectSignal(selectFacilitiesLoading);
  readonly feedbacks = this.store.selectSignal(selectFeedbacks);
  readonly feedbackLoading = this.store.selectSignal(selectFeedbackLoading);

  readonly formOpen = signal(false);

  readonly childColumns: DataColumn[] = [
    {field: 'name', header: 'Name'},
    {field: 'type', header: 'Type'},
    {field: 'issues', header: 'Issues', width: '7rem'},
  ];

  /** The parent may arrive as an id or an expanded facility. */
  readonly parent = computed<Facility | undefined>(() => {
    const parent = this.facility()?.parentFacility;
    if (!parent) {
      return undefined;
    }
    const id = typeof parent === 'number' ? parent : parent.id;
    return this.facilities().find((candidate) => candidate.id === id);
  });

  readonly children = computed<ChildRow[]>(() => {
    const currentId = this.facilityId();
    return this.facilities()
      .filter((candidate) => {
        const parent = candidate.parentFacility;
        const parentId = typeof parent === 'number' ? parent : parent?.id;
        return parentId === currentId;
      })
      .map((candidate) => ({
        facility: candidate,
        id: candidate.id ?? -1,
        name: candidate.nameDisplay ?? '',
        type: candidate.type ?? '',
        issues: candidate.feedbacksCount ?? 0,
      }));
  });

  constructor() {
    effect(() => {
      const tenantId = this.tenantId();
      const facilityId = this.facilityId();
      if (tenantId > 0 && facilityId > 0) {
        this.store.dispatch(FacilityActions.loadFacilities({tenantId}));
        this.store.dispatch(FeedbackActions.loadFacilityFeedback({tenantId, facilityId}));
      }
    });
  }

  open(facility: Facility): void {
    this.router.navigate(['/t', this.tenantId(), 'f', facility.id, 'facility']);
  }

  openPatients(): void {
    this.router.navigate(['/t', this.tenantId(), 'f', this.facilityId(), 'dashboard']);
  }

  openFacilities(): void {
    this.router.navigate(['/t', this.tenantId(), 'facilities']);
  }

  /** Seeds the facility with random patients. */
  populate(): void {
    this.store.dispatch(
      PatientActions.populateFacility({
        tenantId: this.tenantId(),
        facilityId: this.facilityId(),
      }),
    );
  }

  onSaved(): void {
    this.formOpen.set(false);
    this.store.dispatch(FacilityActions.refresh());
  }

  notImplemented(feature: string): void {
    this.messageService.add({
      severity: 'info',
      summary: `${feature} is not available yet`,
      detail: 'This dialog has not been migrated to the new UI yet.',
      life: 3500,
    });
  }
}
