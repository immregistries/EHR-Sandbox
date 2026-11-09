import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {Store} from '@ngrx/store';
import {TabsModule} from 'primeng/tabs';
import {Hl7Service} from '../../core/services/fhir/hl7.service';
import {MessagingContext} from '../../core/services/fhir/messaging.service';
import {selectRouteFacilityId, selectRoutePatientId, selectRouteTenantId} from '../../core/store/router.selectors';
import {MessageComposerComponent} from '../../shared/messaging/message-composer.component';
import {MessageKindConfig} from '../../shared/messaging/message-kind.config';

/**
 * Standalone messaging center: VXU tab + QBP tab.
 * Each tab is one <app-message-composer> with its own MessageKindConfig;
 * adding BYO/FHIR later is one more tab + one more config.
 * Route: /t/:tenantId/f/:facilityId/messaging  and also
 *        /t/:tenantId/f/:facilityId/dashboard/patients/:patientId/messaging (optional patient context)
 */
@Component({
  selector: 'app-messaging',
  standalone: true,
  imports: [TabsModule, MessageComposerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page messaging-page">
      <header class="page-header">
        <h1>HL7 Messaging</h1>
        <span class="subtitle">Edit and send HL7v2 messages to the IIS</span>
      </header>

      <p-tabs [value]="activeTab()" (valueChange)="activeTab.set($event as string)">
        <p-tablist>
          <p-tab value="vxu">VXU — vaccination update</p-tab>
          <p-tab value="qbp">QBP — query by parameter</p-tab>
        </p-tablist>
        <p-tabpanels>
          <p-tabpanel value="vxu">
            <app-message-composer
              [context]="ctx()"
              [kind]="vxuKind"
              [vaccinationId]="vaccinationId()"
            />
          </p-tabpanel>
          <p-tabpanel value="qbp">
            <app-message-composer
              [context]="ctx()"
              [kind]="qbpKind"
            />
          </p-tabpanel>
        </p-tabpanels>
      </p-tabs>
    </div>
  `,
  styles: `
    .messaging-page { max-width: 960px; }
    .page-header { margin-bottom: 1rem; }
    .page-header h1 { margin: 0; font-size: 1.35rem; }
    .subtitle { color: var(--p-text-muted-color); font-size: 0.9rem; }
  `,
})
export class MessagingComponent {
  private readonly store = inject(Store);
  private readonly hl7 = inject(Hl7Service);

  readonly activeTab = signal('vxu');

  readonly tenantId = this.store.selectSignal(selectRouteTenantId);
  readonly facilityId = this.store.selectSignal(selectRouteFacilityId);
  readonly patientId = this.store.selectSignal(selectRoutePatientId);

  readonly ctx = computed<MessagingContext>(() => ({
    tenantId: this.tenantId(),
    facilityId: this.facilityId(),
    patientId: this.patientId() ?? -1,
  }));

  readonly vaccinationId = computed<number | undefined>(() => {
    const pid = this.patientId();
    return pid && pid > 0 ? undefined : undefined;
  });

  readonly vxuKind: MessageKindConfig = {
    label: 'VXU',
    placeholder: 'VXU HL7v2 message — generated from patient/vaccinations or pasted',
    hint: 'VXU carries patient demographics and immunization events. Edit freely before sending.',
    generate: (ctx) => ctx.patientId > 0 ? this.hl7.getVXUAll(ctx) : this.hl7.getVXUAll(ctx),
    send: (ctx, vaccId, hl7, regId) => this.hl7.postVXU(ctx, vaccId, hl7, regId),
  };

  readonly qbpKind: MessageKindConfig = {
    label: 'QBP',
    placeholder: 'QBP HL7v2 query — generated from patient or pasted',
    hint: 'QBP queries the IIS for a patient history. The response is an RSP.',
    generate: (ctx) => this.hl7.getQBP(ctx),
    send: (ctx, _vaccId, hl7, regId) => this.hl7.postQBP(ctx, hl7, regId),
  };
}
