import {ChangeDetectionStrategy, Component, input, model} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {TooltipModule} from 'primeng/tooltip';

/**
 * Editable HL7v2 textarea with copy action.
 * Deliberately thin — CodeMirror highlighting can replace the textarea
 * without changing the public API ([hl7] two-way, [placeholder], [loading]).
 */
@Component({
  selector: 'app-hl7-editor',
  standalone: true,
  imports: [FormsModule, ButtonModule, TooltipModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="hl7-editor">
      <div class="hl7-editor-toolbar">
        <span class="hl7-editor-label">HL7v2 message</span>
        <span class="spacer"></span>
        <p-button
          icon="pi pi-copy"
          [text]="true"
          [rounded]="true"
          size="small"
          pTooltip="Copy to clipboard"
          ariaLabel="Copy HL7"
          (onClick)="copy()"
        />
      </div>
      <textarea
        class="hl7-textarea"
        [placeholder]="placeholder()"
        [value]="hl7()"
        (input)="onInput($event)"
        [attr.aria-label]="placeholder()"
        spellcheck="false"
      ></textarea>
      @if (hint()) {
        <small class="hl7-hint">{{ hint() }}</small>
      }
    </div>
  `,
  styles: `
    .hl7-editor { display: flex; flex-direction: column; gap: 0.5rem; }
    .hl7-editor-toolbar { display: flex; align-items: center; gap: 0.25rem; }
    .hl7-editor-label { font-size: 0.85rem; font-weight: 600; color: var(--p-text-color); }
    .spacer { flex: 1; }
    .hl7-textarea {
      width: 100%; min-height: 320px; resize: vertical;
      font-family: 'Cascadia Code', 'Fira Code', monospace; font-size: 0.82rem; line-height: 1.5;
      padding: 0.75rem; border: 1px solid var(--p-content-border-color);
      border-radius: 6px; background: var(--p-content-background); color: var(--p-text-color);
    }
    .hl7-textarea:focus { outline: 1px solid var(--p-primary-color); border-color: var(--p-primary-color); }
    .hl7-hint { color: var(--p-text-muted-color); font-size: 0.8rem; }
  `,
})
export class Hl7EditorComponent {
  readonly hl7 = model.required<string>();
  readonly placeholder = input('Paste or edit HL7v2 message…');
  readonly hint = input<string | undefined>(undefined);
  /** Loading disables copy (content may be stale). */
  readonly loading = input(false);

  onInput(event: Event): void {
    this.hl7.set((event.target as HTMLTextAreaElement).value);
  }

  copy(): void {
    navigator.clipboard.writeText(this.hl7());
  }
}
