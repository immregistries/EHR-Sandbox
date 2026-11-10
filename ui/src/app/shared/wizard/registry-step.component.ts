import {ChangeDetectionStrategy, Component, computed, input, output, signal} from '@angular/core';
import {ButtonModule} from 'primeng/button';
import {TagModule} from 'primeng/tag';
import {ImmunizationRegistry} from '../../core/models';
import {RegistryFormComponent} from '../../features/settings/registry-form/registry-form.component';
import {RegistryCheckComponent} from '../../features/settings/registry-check/registry-check.component';

/**
 * The IIS connection step used by both the settings page and the global wizard.
 * Presents a `registry-list` nav (select, highlight, empty state) beside a
 * `registry-detail` that hosts `RegistryFormComponent` in edit/create/placeholder modes.
 *
 * The host owns persistence/navigation — this component owns only the browsing
 * state (`selectedId`/`draft`/`checking`), mirroring what `settings-page` already did.
 * Keeping it here removes the duplication between `vxu-steps` and `settings-page`.
 */
@Component({
  selector: 'app-registry-step',
  standalone: true,
  imports: [ButtonModule, TagModule, RegistryFormComponent, RegistryCheckComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="step-panel">
      <p>{{ description() }}</p>

      <div class="registry-step">
        <nav class="registry-list" aria-label="Registries">
          @for (registry of registries(); track registry.id) {
            <button type="button" class="registry" [class.registry--active]="selectedRegistryId() === registry.id" (click)="pickRegistry(registry)">
              <span class="registry-name">{{ registry.name || 'Unnamed registry' }}</span>
              @if (registry.default) { <p-tag value="default" severity="success" [rounded]="true" /> }
              <span class="registry-url">{{ registry.iisFhirUrl || registry.iisHl7Url || '—' }}</span>
            </button>
          } @empty {
            <p class="empty">{{ registriesLoading() ? 'Loading registries…' : 'No registries yet. Add one below, or skip to use whatever the IIS defaults to.' }}</p>
          }
        </nav>

        <div class="registry-detail">
          @if (editingRegistry(); as reg) {
            <app-registry-form [registry]="reg" (saved)="onRegistrySaved($event)" (checkRequested)="onRegistryCheck($event)" (duplicate)="duplicateRegistry()" (deleted)="onRegistryDelete($event)" />
          } @else if (creatingRegistry()) {
            <app-registry-form [registry]="draftRegistry()" (saved)="onRegistrySaved($event)" />
          } @else {
            <p-button label="New IIS connection" icon="pi pi-plus" severity="secondary" [outlined]="true" (onClick)="startNewRegistry()" />
          }
        </div>
      </div>

      @if (checkingRegistry(); as registry) {
        <app-registry-check [registry]="registry" />
      }

      <div class="step-actions">
        @if (showSkip()) {
          <p-button label="Skip — use default" severity="secondary" [text]="true" icon="pi pi-forward" (onClick)="skipped.emit()" />
        }
        @if (canContinue()) {
          <p-button label="Continue" icon="pi pi-arrow-right" (onClick)="continued.emit()" />
        }
      </div>
    </div>
  `,
  styles: `
    .step-panel { display: flex; flex-direction: column; gap: 1rem; padding: 1rem 0; }
    .step-actions { display: flex; gap: 0.5rem; flex-wrap: wrap; }
    .registry-step { display: grid; grid-template-columns: 220px 1fr; gap: 1rem; }
    @media (max-width: 640px) { .registry-step { grid-template-columns: 1fr; } }
    .registry-list { display: flex; flex-direction: column; gap: 0.5rem; }
    .registry { text-align: left; border: 1px solid var(--p-content-border-color); border-radius: 8px; padding: 0.6rem 0.75rem; background: transparent; cursor: pointer; display: flex; flex-direction: column; gap: 0.25rem; }
    .registry--active { border-color: var(--p-primary-color); background: color-mix(in srgb, var(--p-primary-color) 8%, transparent); }
    .registry-name { font-weight: 600; font-size: 0.9rem; }
    .registry-url { font-size: 0.78rem; color: var(--p-text-muted-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .registry-detail { min-width: 0; }
    .empty { color: var(--p-text-muted-color); font-size: 0.9rem; }
  `,
})
export class RegistryStepComponent {
  readonly registries = input.required<ImmunizationRegistry[]>();
  readonly registriesLoading = input(false);
  /** Human-readable lead above the split. */
  readonly description = input('Configure the remote IIS to send to. The default registry is used when this step is skipped.');
  /** Show Skip button (settings page may not want it). */
  readonly showSkip = input(true);
  /** Gate the Continue button (caller can hide it until a registry is picked, etc.). */
  readonly canContinue = input(true);

  readonly skipped = output<void>();
  readonly continued = output<void>();
  readonly registrySelected = output<ImmunizationRegistry>();

  readonly selectedRegistryId = signal<number | undefined>(undefined);
  readonly draftRegistry = signal<ImmunizationRegistry | undefined>(undefined);
  readonly checkingRegistry = signal<ImmunizationRegistry | undefined>(undefined);

  readonly creatingRegistry = computed(() => this.draftRegistry() !== undefined);
  readonly editingRegistry = computed(() => {
    const draft = this.draftRegistry();
    if (draft) return undefined;
    const id = this.selectedRegistryId();
    return id !== undefined ? this.registries().find(r => r.id === id) : undefined;
  });

  pickRegistry(registry: ImmunizationRegistry): void {
    this.draftRegistry.set(undefined);
    this.selectedRegistryId.set(registry.id);
    this.registrySelected.emit(registry);
  }

  startNewRegistry(): void {
    this.selectedRegistryId.set(undefined);
    this.draftRegistry.set({});
  }

  onRegistrySaved(registry: ImmunizationRegistry): void {
    this.draftRegistry.set(undefined);
    this.selectedRegistryId.set(registry.id);
  }

  onRegistryCheck(registry: ImmunizationRegistry): void {
    this.checkingRegistry.set(registry);
  }

  duplicateRegistry(): void {
    const current = this.editingRegistry();
    if (!current) return;
    this.selectedRegistryId.set(undefined);
    this.draftRegistry.set({...current, id: undefined, default: false, name: `${current.name ?? 'Registry'} copy`});
  }

  onRegistryDelete(id: number): void {
    // Deletion itself is host-owned (Store dispatch). This component just clears selection.
    this.selectedRegistryId.set(undefined);
  }
}
