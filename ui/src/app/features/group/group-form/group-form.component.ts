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
import {EhrGroup} from '../../../core/models';
import {GroupService} from '../../../core/services/group.service';
import {selectRouteFacilityId, selectRouteTenantId} from '../../../core/store/router.selectors';
import {selectCurrentRegistry} from '../../../core/store/registry/registry.selectors';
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
        <app-entity-form [config]="GROUP_FORM_CONFIG" [form]="form()" [liftRequired]="liftRequired()" (jsonChange)="applyJson($event)" />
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
  private readonly currentRegistry = this.store.selectSignal(selectCurrentRegistry);

  readonly form = linkedSignal<FormConfig<EhrGroup>, FormGroup>({
    source: () => GROUP_FORM_CONFIG,
    computation: (config, previous) =>
      this.engine.build(config, (previous?.value?.getRawValue() as Partial<EhrGroup>) ?? this.group() ?? {}),
  });

  constructor() {
    effect(() => {
      this.engine.reset(this.form(), GROUP_FORM_CONFIG, this.group() ?? {});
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
      this.engine.reset(this.form(), GROUP_FORM_CONFIG, random);
    });
  }

  applyJson(value: Record<string, unknown>): void {
    this.engine.reset(this.form(), GROUP_FORM_CONFIG, value as Partial<EhrGroup>);
  }

  submit(): void {
    if (this.form().invalid) {
      this.form().markAllAsTouched();
      return;
    }
    const value = this.engine.toEntity<EhrGroup>(this.form(), GROUP_FORM_CONFIG);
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

