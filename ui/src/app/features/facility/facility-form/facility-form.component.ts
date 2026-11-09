import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import {FormGroup, FormsModule, ReactiveFormsModule} from '@angular/forms';
import {Store} from '@ngrx/store';
import {ButtonModule} from 'primeng/button';
import {CheckboxModule} from 'primeng/checkbox';
import {MessageModule} from 'primeng/message';
import {Facility} from '../../../core/models';
import {FacilityService} from '../../../core/services';
import {selectRouteTenantId} from '../../../core/store/router.selectors';
import {selectAllFacilities} from '../../../core/store/facility/facility.selectors';
import {FacilityActions} from '../../../core/store/facility/facility.actions';
import {EntityFormComponent} from '../../../shared/forms/entity-form.component';
import {FormFooterComponent} from '../../../shared/forms/form-footer.component';
import {FormConfig} from '../../../shared/forms/form-config';
import {FormEngineService} from '../../../shared/forms/form-engine.service';
import {FACILITY_FORM_CONFIG} from './facility-form.config';

/**
 * Facility create / edit form, built on the shared form engine.
 * Mirrors the old EHR-sandbox-UI facility-form but using PrimeNG and the
 * new declarative FormConfig.
 */
@Component({
  selector: 'app-facility-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    FormsModule,
    ButtonModule,
    CheckboxModule,
    MessageModule,
    EntityFormComponent,
    FormFooterComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="facility-form" [formGroup]="form()" (ngSubmit)="submit()">
      <div class="form-dialog-body">
        <app-entity-form
          [config]="resolvedConfig()"
          [form]="form()"
          [liftRequired]="liftRequired()"
          (jsonChange)="applyJson($event)"
        />

        @if (isCreating()) {
          <div class="populate-option">
            <p-checkbox
              inputId="populate"
              [binary]="true"
              [(ngModel)]="populate"
              [ngModelOptions]="{standalone: true}"
            />
            <label for="populate">Populate with random patients</label>
          </div>
        }

        @if (saveError(); as error) {
          <p-message severity="error" [text]="error" styleClass="full-width" />
        }
      </div>

      <app-form-footer
        [allowRandom]="isCreating()"
        [(liftRequired)]="liftRequired"
        (fillRandom)="fillRandom()"
      >
        <ng-container actions>
          <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="cancelled.emit()" />
          <p-button
            type="submit"
            [label]="facility() ? 'Save changes' : 'Create facility'"
            icon="pi pi-check"
            [loading]="saving()"
          />
        </ng-container>
      </app-form-footer>
    </form>
  `,
  styleUrl: './facility-form.component.scss',
})
export class FacilityFormComponent {
  private readonly store = inject(Store);
  private readonly engine = inject(FormEngineService);
  private readonly facilityService = inject(FacilityService);

  readonly facility = input<Facility | undefined>(undefined);
  /** Override for global routes (VXU wizard) where no tenantId lives in the url. */
  readonly tenantId = input<number | undefined>(undefined);

  readonly saved = output<Facility>();
  readonly cancelled = output<void>();

  readonly saving = signal(false);
  readonly liftRequired = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly populate = signal(false);

  private readonly routeTenantId = this.store.selectSignal(selectRouteTenantId);
  /** Effective tenantId — explicit input wins, otherwise the route. */
  readonly effectiveTenantId = computed(() => this.tenantId() ?? this.routeTenantId());
  private readonly facilities = this.store.selectSignal(selectAllFacilities);

  readonly isCreating = computed(() => this.facility() === undefined);

  /**
   * Injects the current facility list as select options for the parent
   * field — the config itself ships with no options because the list is
   * only known at runtime.
   */
  readonly resolvedConfig = computed<FormConfig<Facility>>(() => {
    const options = this.facilities()
      .filter((f) => f.id !== this.facility()?.id)
      .map((f) => ({code: String(f.id), display: f.nameDisplay ?? `Facility ${f.id}`}));
    return FACILITY_FORM_CONFIG.map((card) => {
      if (card.title !== 'Parent facility') return card;
      return {
        ...card,
        fields: card.fields.map((field) => ({...field, options})),
      };
    });
  });

  readonly form = linkedSignal<FormConfig<Facility>, FormGroup>({
    source: () => this.resolvedConfig(),
    computation: (config, previous) =>
      this.engine.build(
        config,
        (previous?.value?.getRawValue() as Partial<Facility>) ?? this.normalise(this.facility()),
      ),
  });

  constructor() {
    effect(() => {
      this.engine.reset(this.form(), this.resolvedConfig(), this.normalise(this.facility()));
    });
  }

  fillRandom(): void {
    this.facilityService
      .getRandom(this.effectiveTenantId())
      .subscribe((facility) => this.engine.reset(this.form(), this.resolvedConfig(), this.normalise(facility)));
  }

  applyJson(value: Record<string, unknown>): void {
    this.engine.reset(this.form(), this.resolvedConfig(), value as Partial<Facility>);
  }

  submit(): void {
    if (this.form().invalid) {
      this.form().markAllAsTouched();
      return;
    }
    const raw = this.engine.toEntity<Facility>(this.form(), this.resolvedConfig());
    const value = this.denormalise(raw);
    const existing = this.facility();
    this.saving.set(true);
    this.saveError.set(null);

    const request = existing?.id
      ? this.facilityService.putFacility(this.effectiveTenantId(), {...value, id: existing.id} as Facility)
      : this.facilityService.postFacility(this.effectiveTenantId(), value as Facility, this.populate());

    request.subscribe({
      next: (response) => {
        const saved = (response as { body?: Facility }).body ?? (response as unknown as Facility);
        this.saving.set(false);
        this.saved.emit(saved);
        this.store.dispatch(FacilityActions.refresh());
      },
      error: (error: { error?: { message?: string; error?: string }; message?: string }) => {
        this.saving.set(false);
        this.saveError.set(
          error?.error?.message ?? (error?.error as {
            error?: string
          })?.error ?? error?.message ?? 'Could not save the facility',
        );
      },
    });
  }

  /**
   * Normalise for the form: parentFacility may arrive as a number, a stub
   * { id }, or a full Facility — the select works with a plain id string.
   */
  private normalise(facility: Facility | undefined): Partial<Facility> {
    if (!facility) return {};
    const parent = facility.parentFacility;
    const parentId =
      typeof parent === 'number' ? String(parent) : parent ? String((parent as Facility).id) : null;
    return {...facility, parentFacility: parentId as unknown as Facility};
  }

  /**
   * Denormalise for the API: the select stores a plain id string, the API
   * expects { id } or absent.
   */
  private denormalise(raw: Partial<Facility>): Partial<Facility> {
    const parentRaw = raw.parentFacility as unknown as string | null | undefined;
    const parentFacility = parentRaw ? ({id: Number(parentRaw)} as unknown as Facility) : undefined;
    return {...raw, parentFacility};
  }
}
