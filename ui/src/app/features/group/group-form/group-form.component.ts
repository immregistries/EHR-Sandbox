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
import {FormGroup, ReactiveFormsModule} from '@angular/forms';
import {Store} from '@ngrx/store';
import {ButtonModule} from 'primeng/button';
import {MessageModule} from 'primeng/message';
import {EhrGroup, ImmunizationRegistry} from '../../../core/models';
import {GroupService} from '../../../core/services/group.service';
import {selectRouteFacilityId, selectRouteTenantId} from '../../../core/store/router.selectors';
import {RegistryActions} from '../../../core/store/registry/registry.actions';
import {selectAllRegistries, selectCurrentRegistry} from '../../../core/store/registry/registry.selectors';
import {FormConfig} from '../../../shared/forms/form-config';
import {FormEngineService} from '../../../shared/forms/form-engine.service';
import {EntityFormComponent} from '../../../shared/forms/entity-form.component';
import {FormFooterComponent} from '../../../shared/forms/form-footer.component';
import {GROUP_FORM_CONFIG} from './group-form.config';

@Component({
  selector: 'app-group-form',
  standalone: true,
  imports: [ReactiveFormsModule, ButtonModule, MessageModule, EntityFormComponent, FormFooterComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="group-form" [formGroup]="form()" (ngSubmit)="submit()">
      <div class="form-dialog-body">
        <app-entity-form [config]="resolvedConfig()" [form]="form()" [liftRequired]="liftRequired()" (jsonChange)="applyJson($event)" />
        @if (saveError(); as error) {
          <p-message severity="error" [text]="error" styleClass="full-width" />
        }
      </div>
      <app-form-footer [allowRandom]="isCreating()" [(liftRequired)]="liftRequired" (fillRandom)="fillRandom()">
        <ng-container actions>
          <p-button label="Cancel" severity="secondary" [text]="true" (onClick)="cancelled.emit()" />
          <p-button type="submit" [label]="group() ? 'Save changes' : 'Create group'" icon="pi pi-check" [loading]="saving()" />
        </ng-container>
      </app-form-footer>
    </form>
  `,
  styleUrl: './group-form.component.scss',
})
export class GroupFormComponent {
  private readonly store = inject(Store);
  private readonly engine = inject(FormEngineService);
  private readonly groupService = inject(GroupService);

  readonly group = input<EhrGroup | undefined>(undefined);
  readonly saved = output<EhrGroup | number>();
  readonly cancelled = output<void>();

  readonly GROUP_FORM_CONFIG = GROUP_FORM_CONFIG;
  readonly isCreating = computed(() => this.group() === undefined);
  readonly saving = signal(false);
  readonly liftRequired = signal(false);
  readonly saveError = signal<string | null>(null);

  private readonly tenantId = this.store.selectSignal(selectRouteTenantId);
  private readonly facilityId = this.store.selectSignal(selectRouteFacilityId);
  private readonly registries = this.store.selectSignal(selectAllRegistries);
  private readonly currentRegistry = this.store.selectSignal(selectCurrentRegistry);

  readonly resolvedConfig = computed<FormConfig<EhrGroup>>(() => {
    const options = this.registries().map((r) => ({
      code: String(r.id),
      display: r.name ?? `Registry ${r.id}`,
    }));
    return GROUP_FORM_CONFIG.map((card) => {
      if (card.title !== 'Group definition') return card;
      return {
        ...card,
        fields: card.fields.map((field) =>
          field.attributeName === 'immunizationRegistry' ? {...field, options} : field,
        ),
      };
    });
  });

  readonly form = linkedSignal<FormConfig<EhrGroup>, FormGroup>({
    source: () => this.resolvedConfig(),
    computation: (config, previous) =>
      this.engine.build(
        config,
        (previous?.value?.getRawValue() as Partial<EhrGroup>) ?? this.normalise(this.group()),
      ),
  });

  constructor() {
    // Prime the registry list so the IIS select has options even when the
    // user lands directly on /groups without visiting a wizard or settings.
    this.store.dispatch(RegistryActions.loadRegistries());
    effect(() => {
      this.engine.reset(this.form(), this.resolvedConfig(), this.normalise(this.group()));
    });
  }

  fillRandom(): void {
    const tid = this.tenantId();
    const fid = this.facilityId();
    if (tid <= 0 || fid <= 0) return;
    this.groupService.getRandom(tid, fid).subscribe((random) => {
      // Keep the current registry if one is selected.
      const keep = this.group()?.immunizationRegistry ?? this.currentRegistry();
      if (keep) random.immunizationRegistry = keep;
      this.engine.reset(this.form(), this.resolvedConfig(), this.normalise(random));
    });
  }

  applyJson(value: Record<string, unknown>): void {
    this.engine.reset(this.form(), this.resolvedConfig(), this.normalise(value as Partial<EhrGroup>));
  }

  private normalise(group: Partial<EhrGroup> | undefined): Partial<EhrGroup> {
    if (!group) return {};
    const reg = group.immunizationRegistry;
    const regId = reg && typeof reg === 'object' ? String((reg as ImmunizationRegistry).id) : (reg as unknown as string | undefined);
    return {...group, immunizationRegistry: regId as unknown as ImmunizationRegistry};
  }

  private denormalise(raw: Partial<EhrGroup>): Partial<EhrGroup> {
    const regRaw = raw.immunizationRegistry as unknown as string | null | undefined;
    const immunizationRegistry = regRaw ? ({id: Number(regRaw)} as unknown as ImmunizationRegistry) : undefined;
    return {...raw, immunizationRegistry};
  }

  submit(): void {
    if (this.form().invalid) {
      this.form().markAllAsTouched();
      return;
    }
    const raw = this.engine.toEntity<EhrGroup>(this.form(), this.resolvedConfig());
    const value = this.denormalise(raw) as EhrGroup;
    const existing = this.group();
    this.saving.set(true);
    this.saveError.set(null);
    const tid = this.tenantId();
    const fid = this.facilityId();

    const onError = (error: { error?: { message?: string }; message?: string }) => {
      this.saving.set(false);
      this.saveError.set(error?.error?.message ?? error?.message ?? 'Could not save the group');
    };

    if (existing?.id) {
      this.groupService.putGroup(tid, fid, {...value, id: existing.id}).subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.saved.emit(saved);
        },
        error: onError,
      });
      return;
    }
    this.groupService.postGroup(tid, fid, value).subscribe({
      next: (response) => {
        this.saving.set(false);
        this.saved.emit(Number(response.body));
      },
      error: onError,
    });
  }
}

