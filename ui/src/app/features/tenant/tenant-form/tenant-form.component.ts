import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal
} from '@angular/core';
import {FormGroup, FormsModule, ReactiveFormsModule} from '@angular/forms';
import {Store} from '@ngrx/store';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {ListboxModule} from 'primeng/listbox';
import {MessageModule} from 'primeng/message';
import {TagModule} from 'primeng/tag';
import {TooltipModule} from 'primeng/tooltip';
import {Flavor, Tenant} from '../../../core/models';
import {TenantService} from '../../../core/services';
import {selectFlavors} from '../../../core/store/tenant/tenant.selectors';
import {EntityFormComponent} from '../../../shared/forms/entity-form.component';
import {FormFooterComponent} from '../../../shared/forms/form-footer.component';
import {FormConfig} from '../../../shared/forms/form-config';
import {FormEngineService} from '../../../shared/forms/form-engine.service';
import {TENANT_FORM_CONFIG} from './tenant-form.config';

/**
 * Tenant create dialog. Uses the shared FormConfig/FormEngine for the name +
 * alias fields, and — like the IIS Sandbox — shows a selectable flavor listbox
 * beside the form. Active flavors are derived from segments of nameDisplay; the
 * sparkle button fills a random name that avoids flavor words.
 */
@Component({
  selector: 'app-tenant-form',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, ButtonModule, InputTextModule, ListboxModule, MessageModule, TagModule, TooltipModule, EntityFormComponent, FormFooterComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="tenant-form" [formGroup]="form()" (ngSubmit)="submit()">
      <div class="form-dialog-body tenant-layout">
        <div class="tenant-form-side">
          <app-entity-form [config]="config" [form]="form()" [allowLift]="false" [allowRandom]="false" (jsonChange)="applyJson($event)" />
          @if (saveError(); as error) {
            <p-message severity="error" [text]="error" styleClass="full-width" />
          }
        </div>

        @if (availableFlavors().length) {
          <div class="tenant-flavors-side">
            <label class="flavors-label">
              Processing flavors
              <p-tag value="?" [rounded]="true" severity="info" pTooltip="Words appearing in the tenant name activate special processing rules that simulate specific IIS behavior." tooltipPosition="left" />
            </label>
            <p-listbox
              [options]="availableFlavors()"
              optionLabel="key"
              [filter]="true"
              filterBy="key,description"
              filterPlaceholder="Search flavors…"
              [multiple]="true"
              [checkbox]="true"
              [ngModel]="selectedFlavors()"
              (ngModelChange)="onFlavorsChange($event)"
              [ngModelOptions]="{standalone: true}"
              [listStyle]="{'max-height': '300px'}"
              styleClass="tenant-flavor-listbox"
            >
              <ng-template let-flavor pTemplate="item">
                <div class="flavor-item" [class.flavor-item--active]="isActive(flavor)">
                  <div class="flavor-header">
                    <span class="flavor-key">{{ flavor.key }}</span>
                    @if (isActive(flavor)) { <p-tag value="Active" severity="success" [rounded]="true" /> }
                  </div>
                  <p class="flavor-desc">{{ flavor.description }}</p>
                </div>
              </ng-template>
            </p-listbox>
          </div>
        }
      </div>

      <app-form-footer [allowLift]="false" [allowRandom]="isCreating()" [(liftRequired)]="liftRequired" (fillRandom)="fillRandom()">
        <ng-container actions>
          <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="cancelled.emit()" />
          <p-button type="submit" label="Create tenant" icon="pi pi-check" [loading]="saving()" [disabled]="form().invalid" />
        </ng-container>
      </app-form-footer>
    </form>
  `,
  styleUrl: './tenant-form.component.scss',
})
export class TenantFormComponent {
  private readonly store = inject(Store);
  private readonly engine = inject(FormEngineService);
  private readonly tenantService = inject(TenantService);

  readonly tenant = input<Tenant | undefined>(undefined);
  readonly saved = output<Tenant>();
  readonly cancelled = output<void>();

  readonly config: FormConfig<Tenant> = TENANT_FORM_CONFIG;
  readonly saving = signal(false);
  readonly liftRequired = signal(false);
  readonly saveError = signal<string | null>(null);

  private readonly allFlavors = this.store.selectSignal(selectFlavors);
  readonly availableFlavors = computed(() => this.allFlavors().filter(f => !f.hidden));

  readonly isCreating = computed(() => !this.tenant());

  readonly form = linkedSignal<FormConfig<Tenant>, FormGroup>({
    source: () => this.config,
    computation: (config, previous) =>
      this.engine.build(config, (previous?.value?.getRawValue() as Partial<Tenant>) ?? this.tenant() ?? {}),
  });

  /** Flavors whose key appears as a whitespace/underscore segment of the name. */
  readonly activeFlavors = computed<Set<string>>(() => {
    const name: string = this.form().get('nameDisplay')?.value ?? '';
    const segments = new Set(name.split(/[\s_]+/).map(s => s.toLowerCase()).filter(Boolean));
    const active = new Set<string>();
    for (const f of this.availableFlavors()) {
      if (segments.has(f.key.toLowerCase())) active.add(f.key);
    }
    return active;
  });

  readonly selectedFlavors = computed<Flavor[]>(() => {
    const active = this.activeFlavors();
    return this.availableFlavors().filter(f => active.has(f.key));
  });

  private readonly randomAdjectives = ['Sunny', 'Green', 'Blue', 'Silver', 'Golden', 'Bright', 'Clear', 'Swift', 'Grand', 'Noble'];
  private readonly randomNouns = ['Valley', 'Ridge', 'Creek', 'Harbor', 'Meadow', 'Summit', 'Grove', 'Lake', 'Pines', 'Vista'];

  constructor() {
    effect(() => {
      this.engine.reset(this.form(), this.config, this.tenant() ?? {});
    });
  }

  isActive(flavor: Flavor): boolean {
    return this.activeFlavors().has(flavor.key);
  }

  onFlavorsChange(selected: Flavor[]): void {
    const raw: string = this.form().get('nameDisplay')?.value ?? '';
    const flavorKeys = new Set(this.availableFlavors().map(f => f.key.toLowerCase()));
    // Keep non-flavor segments as the base name.
    const baseSegments = raw.split(/[_]/).filter(s => !flavorKeys.has(s.toLowerCase()));
    let base = baseSegments.join('_').trim();
    if (!base) base = raw.split('_')[0]?.trim() || raw.trim() || 'Tenant';
    const next = selected.length ? `${base}_${selected.map(f => f.key).join('_')}` : base;
    this.form().get('nameDisplay')?.setValue(next);
    this.form().get('nameDisplay')?.markAsDirty();
  }

  fillRandom(): void {
    this.tenantService.getRandom().subscribe({
      next: tenant => this.engine.reset(this.form(), this.config, tenant),
      error: () => this.fillRandomLocal(),
    });
  }

  private fillRandomLocal(): void {
    const pick = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const num = Math.floor(Math.random() * 900) + 100;
    const name = `${pick(this.randomAdjectives)}${pick(this.randomNouns)}${num}`;
    this.form().get('nameDisplay')?.setValue(name);
  }

  applyJson(value: Record<string, unknown>): void {
    this.engine.reset(this.form(), this.config, value as Partial<Tenant>);
  }

  submit(): void {
    if (this.form().invalid) {
      this.form().markAllAsTouched();
      return;
    }
    const value = this.engine.toEntity<Tenant>(this.form(), this.config);
    this.saving.set(true);
    this.saveError.set(null);
    this.tenantService.postTenant(value as Tenant).subscribe({
      next: response => {
        this.saving.set(false);
        this.saved.emit(response.body ?? (value as Tenant));
      },
      error: (err: { error?: { message?: string; error?: string }; message?: string }) => {
        this.saving.set(false);
        this.saveError.set(err?.error?.message ?? (err?.error as {
          error?: string
        })?.error ?? err?.message ?? 'Could not create tenant');
      },
    });
  }
}
