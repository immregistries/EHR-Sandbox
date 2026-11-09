import {ChangeDetectionStrategy, Component, computed, input} from '@angular/core';
import {ButtonModule} from 'primeng/button';
import {MessageModule} from 'primeng/message';
import {TabsModule} from 'primeng/tabs';
import {TagModule} from 'primeng/tag';
import {TooltipModule} from 'primeng/tooltip';
import {AcknowledgementObject, Feedback} from '../../core/models';
import {FeedbackTableComponent} from '../components/feedback-table/feedback-table.component';

function bucketLabel(msa: string | undefined): {text: string; severity: string} {
  switch (msa) {
    case 'AA': return {text: 'Accepted', severity: 'success'};
    case 'AE': return {text: 'Error — not accepted', severity: 'danger'};
    case 'AW': return {text: 'Warning — not accepted', severity: 'warn'};
    case 'AR': return {text: 'Rejected', severity: 'danger'};
    default:   return {text: msa ?? 'Unknown', severity: 'secondary'};
  }
}

@Component({
  selector: 'app-ack-display',
  standalone: true,
  imports: [ButtonModule, MessageModule, TabsModule, TagModule, TooltipModule, FeedbackTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (ack(); as a) {
      <div class="ack">
        <div class="ack-header">
          @if (a.msa_2) {
            <p-tag [value]="bucket().text" [severity]="bucket().severity as any" />
            <span class="ack-msa">MSA-1: {{ a.msa_2 }}</span>
          }
          @if (a.messageId) {
            <span class="ack-id">Message ID: {{ a.messageId }}</span>
          }
          <span class="spacer"></span>
          <p-button icon="pi pi-copy" [text]="true" size="small" pTooltip="Copy raw ACK" (onClick)="copy(a.rawResult ?? '')" />
        </div>

        <p-tabs value="plain">
          <p-tablist>
            <p-tab value="plain">Plain text</p-tab>
            <p-tab value="raw">Raw ACK</p-tab>
            <p-tab value="errors">Errors ({{ a.sortedResult.errors.length }})</p-tab>
            <p-tab value="warnings">Warnings ({{ a.sortedResult.warnings.length }})</p-tab>
            <p-tab value="notices">Notices ({{ a.sortedResult.notices.length }})</p-tab>
            <p-tab value="source">Raw source</p-tab>
          </p-tablist>
          <p-tabpanels>
            <p-tabpanel value="plain">
              <pre class="ack-plain">{{ plainText() }}</pre>
            </p-tabpanel>
            <p-tabpanel value="raw">
              <pre class="ack-raw">{{ a.rawResult ?? '—' }}</pre>
            </p-tabpanel>
            <p-tabpanel value="errors">
              <app-feedback-table [feedbacks]="a.sortedResult.errors" />
            </p-tabpanel>
            <p-tabpanel value="warnings">
              <app-feedback-table [feedbacks]="a.sortedResult.warnings" />
            </p-tabpanel>
            <p-tabpanel value="notices">
              <app-feedback-table [feedbacks]="a.sortedResult.notices" />
            </p-tabpanel>
            <p-tabpanel value="source">
              <pre class="ack-raw">{{ a.rawSource ?? '—' }}</pre>
            </p-tabpanel>
          </p-tabpanels>
        </p-tabs>
      </div>
    }
  `,
  styles: `
    .ack-header { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.75rem; }
    .ack-msa, .ack-id { font-size: 0.82rem; color: var(--p-text-muted-color); }
    .spacer { flex: 1; }
    .ack-plain, .ack-raw {
      white-space: pre-wrap; word-break: break-word;
      font-family: 'Cascadia Code', 'Fira Code', monospace; font-size: 0.8rem; line-height: 1.5;
      background: var(--p-content-background); border: 1px solid var(--p-content-border-color);
      border-radius: 6px; padding: 0.75rem; max-height: 40vh; overflow: auto;
    }
  `,
})
export class AckDisplayComponent {
  readonly ack = input<AcknowledgementObject<Feedback> | undefined>(undefined);

  readonly bucket = computed(() => bucketLabel(this.ack()?.msa_2));
  readonly plainText = computed(() => {
    const a = this.ack();
    if (!a) return '';
    const parts: string[] = [];
    if (a.msa_2) parts.push(`MSA-1: ${a.msa_2} — ${bucketLabel(a.msa_2).text}`);
    if (a.messageId) parts.push(`Message ID: ${a.messageId}`);
    if (a.sender) parts.push(`Sender: ${a.sender}`);
    if (a.destination) parts.push(`Destination: ${a.destination}`);
    if (a.timestamp) parts.push(`Timestamp: ${a.timestamp}`);
    parts.push('');
    const s = a.sortedResult;
    for (const [label, bucket] of [['Errors', s.errors], ['Warnings', s.warnings], ['Notices', s.notices], ['Infos', s.infos]] as const) {
      if (bucket.length) {
        parts.push(`${label} (${bucket.length}):`);
        for (const f of bucket) parts.push(`  • ${f.content ?? f.code ?? ''}`);
        parts.push('');
      }
    }
    if (!s.errors.length && !s.warnings.length && !s.notices.length && !s.infos.length) {
      parts.push('No errors, warnings, or notices.');
    }
    return parts.join('\n');
  });

  copy(text: string): void { navigator.clipboard.writeText(text); }
}
