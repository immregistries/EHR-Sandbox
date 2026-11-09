import {ChangeDetectionStrategy, Component, computed, effect, inject, input, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {CheckboxModule} from 'primeng/checkbox';
import {MessageModule} from 'primeng/message';
import {ProgressBarModule} from 'primeng/progressbar';
import {SelectModule} from 'primeng/select';
import {AcknowledgementObject, Feedback, ImmunizationRegistry} from '../../core/models';
import {ImmunizationRegistryService} from '../../core/services/immunization-registry.service';
import {MessagingContext} from '../../core/services/fhir/messaging.service';
import {AckDisplayComponent} from './ack-display.component';
import {Hl7EditorComponent} from './hl7-editor.component';
import {MessageKindConfig} from './message-kind.config';

/**
 * Generic HL7 send shell. The caller supplies:
 *   - context (tenant/facility/patient ids)
 *   - kind (VXU vs QBP vs …) — one MessageKindConfig per kind
 *   - optional vaccinationId (for VXU of a single shot)
 *   - optional msh6 override
 *
 * The composer handles: pre-fill via kind.generate, editable HL7,
 * registry-aware MSH-6 rewrite, POST via kind.send, loading/error/ack.
 * Every future message type is a new MessageKindConfig, not a new component.
 */
@Component({
  selector: 'app-message-composer',
  standalone: true,
  imports: [FormsModule, ButtonModule, CheckboxModule, MessageModule, ProgressBarModule, SelectModule, Hl7EditorComponent, AckDisplayComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="composer">
      @if (loadingMessage()) {
        <p-progressbar mode="indeterminate" [style]="{height: '3px'}" />
      }

      @if (showRegistryControls()) {
        <div class="composer-options">
          <div class="composer-registry">
            <label for="composer-registry">Target IIS</label>
            <p-select
              inputId="composer-registry"
              [options]="registryOptions()"
              optionLabel="name"
              optionValue="id"
              [ngModel]="selectedRegistryId()"
              (ngModelChange)="selectedRegistryId.set($event)"
              placeholder="Default registry"
              [showClear]="true"
              styleClass="w-full"
            />
          </div>
          <div class="composer-msh6">
            <p-checkbox inputId="composer-msh6" [binary]="true" [(ngModel)]="rewriteMsh6" />
            <label for="composer-msh6">Update MSH-6 on registry change</label>
          </div>
        </div>
      }

      <app-hl7-editor [(hl7)]="hl7" [placeholder]="kind().placeholder" [hint]="kind().hint" [loading]="loadingMessage()" />

      <div class="composer-actions">
        <p-button label="Send" icon="pi pi-send" [loading]="sending()" [disabled]="!hl7().trim()" (onClick)="send()" />
        <p-button label="Reset" severity="secondary" [text]="true" (onClick)="reset()" />
      </div>

      @if (error()) {
        <p-message severity="error" [text]="error()!" />
      }

      @if (ack()) {
        <app-ack-display [ack]="ack()" />
      }
    </div>
  `,
  styles: `
    .composer { display: flex; flex-direction: column; gap: 1rem; }
    .composer-options { display: flex; flex-wrap: wrap; gap: 1rem; align-items: flex-end; }
    .composer-registry { min-width: 220px; flex: 1; }
    .composer-registry label { display: block; font-size: 0.8rem; font-weight: 500; margin-bottom: 0.25rem; }
    .composer-msh6 { display: flex; align-items: center; gap: 0.5rem; font-size: 0.85rem; }
    .composer-actions { display: flex; gap: 0.5rem; }
  `,
})
export class MessageComposerComponent {
  private readonly registryService = inject(ImmunizationRegistryService);

  readonly context = input.required<MessagingContext>();
  readonly kind = input.required<MessageKindConfig>();
  readonly vaccinationId = input<number | undefined>(undefined);
  readonly initialHl7 = input<string | undefined>(undefined);
  /** Hides the Target IIS + MSH-6 controls (VXU wizard owns its own IIS step). */
  readonly showRegistryControls = input(true);

  readonly hl7 = signal('');
  readonly sending = signal(false);
  readonly loadingMessage = signal(false);
  readonly error = signal<string | null>(null);
  readonly ack = signal<AcknowledgementObject<Feedback> | undefined>(undefined);
  readonly rewriteMsh6 = signal(true);

  // Registry selection (optional override)
  readonly registries = signal<ImmunizationRegistry[]>([]);
  readonly selectedRegistryId = signal<number | undefined>(undefined);
  readonly registryOptions = computed(() =>
    this.registries().map((r) => ({id: r.id, name: r.name ?? `Registry ${r.id}`})),
  );

  constructor() {
    // Load registries once
    this.registryService.readImmRegistries().subscribe({
      next: (regs) => this.registries.set(regs),
      error: () => {
      },
    });

    // Pre-fill from kind.generate or initialHl7 when kind/context changes
    effect(() => {
      const kind = this.kind();
      const ctx = this.context();
      const vaccId = this.vaccinationId();
      const initial = this.initialHl7();
      if (initial !== undefined) {
        this.hl7.set(initial);
        return;
      }
      if (!kind.generate) {
        this.hl7.set('');
        return;
      }
      this.loadingMessage.set(true);
      this.error.set(null);
      kind.generate(ctx, vaccId).subscribe({
        next: (msg) => {
          this.hl7.set(this.applyMsh6(msg));
          this.loadingMessage.set(false);
        },
        error: (err) => {
          this.error.set(err?.error?.message ?? err?.message ?? 'Could not load HL7 message');
          this.loadingMessage.set(false);
        },
      });
    });

    // Rewrite MSH-6 when registry changes (if enabled)
    effect(() => {
      const id = this.selectedRegistryId();
      if (!this.rewriteMsh6() || id === undefined) return;
      const reg = this.registries().find((r) => r.id === id);
      if (reg?.receivingFacility) {
        this.hl7.set(this.updateMsh6(this.hl7(), reg.receivingFacility));
      }
    });
  }

  send(): void {
    const kind = this.kind();
    const ctx = this.context();
    const vaccId = this.vaccinationId();
    const registryId = this.selectedRegistryId();
    this.sending.set(true);
    this.error.set(null);
    this.ack.set(undefined);
    kind.send(ctx, vaccId, this.hl7(), registryId).subscribe({
      next: (a) => {
        this.ack.set(a);
        this.sending.set(false);
      },
      error: (err) => {
        const msg = err?.error?.error ?? err?.error?.message ?? err?.message ?? 'Send failed';
        this.error.set(typeof err?.error === 'string' ? err.error : msg);
        this.sending.set(false);
      },
    });
  }

  reset(): void {
    this.error.set(null);
    this.ack.set(undefined);
    // Re-trigger generate by re-setting hl7 from kind
    const kind = this.kind();
    const ctx = this.context();
    const vaccId = this.vaccinationId();
    if (kind.generate) {
      this.loadingMessage.set(true);
      kind.generate(ctx, vaccId).subscribe({
        next: (msg) => {
          this.hl7.set(this.applyMsh6(msg));
          this.loadingMessage.set(false);
        },
        error: () => this.loadingMessage.set(false),
      });
    } else {
      this.hl7.set('');
    }
  }

  private applyMsh6(msg: string): string {
    const id = this.selectedRegistryId();
    if (!this.rewriteMsh6() || id === undefined) return msg;
    const reg = this.registries().find((r) => r.id === id);
    return reg?.receivingFacility ? this.updateMsh6(msg, reg.receivingFacility) : msg;
  }

  /** Replace MSH-6 (field 6, 1-indexed after segment name) with the registry's receiving facility. */
  private updateMsh6(message: string, receivingFacility: string): string {
    if (!message.startsWith('MSH|^~\\&|')) return message;
    let count = 0, start = 0;
    while (count++ < 5) start = message.indexOf('|', start + 1);
    const end = message.indexOf('|', start + 1);
    if (start < 0 || end < 0) return message;
    return message.substring(0, start + 1) + receivingFacility + message.substring(end);
  }
}
