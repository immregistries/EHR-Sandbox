import {Observable} from 'rxjs';
import {AcknowledgementObject, Feedback} from '../../core/models';
import {MessagingContext} from '../../core/services/fhir/messaging.service';

/**
 * Declarative description of one sendable message kind.
 * Every kind (VXU, VXU-all, QBP, BYO-HL7 …) is one object of this shape;
 * the generic <app-message-composer> renders from it. Adding a new kind
 * means adding one config — no new component.
 */
export interface MessageKindConfig {
  /** Shown in the card header and the registry/audit trail. */
  label: string;
  /** Placeholder inside the HL7 textarea. */
  placeholder: string;
  /** Which endpoint to call. */
  send: (
    ctx: MessagingContext,
    vaccinationId: number | undefined,
    hl7: string,
    registryId?: number,
  ) => Observable<AcknowledgementObject<Feedback>>;
  /** How to pre-fill the editor, if any. Undefined = BYO (blank). */
  generate?: (
    ctx: MessagingContext,
    vaccinationId: number | undefined,
  ) => Observable<string>;
  /** Short hint rendered under the editor. */
  hint?: string;
}
