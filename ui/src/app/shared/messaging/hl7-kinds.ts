import {Hl7Service} from '../../core/services/fhir/hl7.service';
import {MessageKindConfig} from './message-kind.config';

/**
 * Central HL7 kind configs. Callers import the factory they need and pass the
 * injected Hl7Service in:
 *
 *   private readonly hl7 = inject(Hl7Service);
 *   readonly vxuKind = vxuKind(this.hl7);
 *
 * Sharing the factory (instead of re-declaring `generate`/`send` lambdas in
 * every dashboard) keeps the URL shapes in one place.
 */

export function vxuKind(hl7: Hl7Service): MessageKindConfig {
  return {
    label: 'VXU',
    placeholder: 'VXU HL7v2 message — generated from patient/vaccinations or pasted',
    hint: 'VXU carries patient demographics and immunization events. Edit freely before sending.',
    generate: (ctx, vaccId) => vaccId ? hl7.getVXU(ctx, vaccId) : hl7.getVXUAll(ctx),
    send: (ctx, vaccId, body, regId) => hl7.postVXU(ctx, vaccId, body, regId),
  };
}

export function qbpKind(hl7: Hl7Service): MessageKindConfig {
  return {
    label: 'QBP',
    placeholder: 'QBP HL7v2 query — generated from patient or pasted',
    hint: 'QBP queries the IIS for a patient history. The response is an RSP.',
    generate: (ctx) => hl7.getQBP(ctx),
    send: (ctx, _vaccId, body, regId) => hl7.postQBP(ctx, body, regId),
  };
}
