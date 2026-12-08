import { Component, ElementRef, computed, input, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import hljs from 'highlight.js/lib/core';
import java from 'highlight.js/lib/languages/java';
import kotlin from 'highlight.js/lib/languages/kotlin';
import yaml from 'highlight.js/lib/languages/yaml';
import xml from 'highlight.js/lib/languages/xml';
import json from 'highlight.js/lib/languages/json';
import properties from 'highlight.js/lib/languages/properties';
import python from 'highlight.js/lib/languages/python';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import sql from 'highlight.js/lib/languages/sql';
import gradle from 'highlight.js/lib/languages/gradle';
import { diffLines, foldDiff, splitRows } from '../core/diff';
import { downloadText } from '../core/analysis-utils';
import { Icon } from './icon';

Object.entries({ java, kotlin, yaml, xml, json, properties, python, javascript, typescript, sql, gradle })
  .forEach(([name, lang]) => hljs.registerLanguage(name, lang));

const BY_EXTENSION: Record<string, string> = {
  java: 'java', kt: 'kotlin', kts: 'kotlin', yml: 'yaml', yaml: 'yaml', xml: 'xml', json: 'json',
  properties: 'properties', conf: 'properties', toml: 'properties', py: 'python', js: 'javascript',
  ts: 'typescript', sql: 'sql', gradle: 'gradle',
};

/**
 * One proposed file. A line diff is shown only when the backend returned the user's complete original
 * and the proposal is a whole file; otherwise nothing is presented as "removed".
 */
@Component({
  selector: 'mg-code',
  imports: [Icon, NgTemplateOutlet],
  template: `
    <div class="code-bar">
      <span class="code-name"><mg-icon name="file" [size]="15" /> {{ change().fileName }}</span>
      <span class="code-meta">{{ language() }}@if (change().partial) { · changed section only }@if (change().isExample) { · example }</span>
      <span class="code-actions">
        @if (hasDiff()) {
          <span class="segmented small" role="group" aria-label="Code view">
            <button type="button" [attr.aria-pressed]="view() === 'diff'" (click)="view.set('diff')">Unified</button>
            <button type="button" [attr.aria-pressed]="view() === 'split'" (click)="view.set('split')">Split</button>
            <button type="button" [attr.aria-pressed]="view() === 'after'" (click)="view.set('after')">Proposed</button>
          </span>
        }
        <button type="button" class="btn ghost sm" (click)="copy()"><mg-icon [name]="copied() ? 'check' : 'copy'" [size]="15" />{{ copied() ? 'Copied' : 'Copy' }}</button>
        <button type="button" class="btn ghost sm" (click)="download()"><mg-icon [name]="saved() ? 'check' : 'download'" [size]="15" />{{ saved() ? 'Saved' : 'Download' }}</button>
        <button type="button" class="btn ghost sm" (click)="expand()" aria-label="Expand code"><mg-icon name="expand" [size]="15" /></button>
      </span>
    </div>
    <span class="sr-only" aria-live="polite">{{ copied() ? 'Code copied' : saved() ? 'File downloaded' : '' }}</span>

    <ng-template #body>
      @if (view() === 'diff' && diff()) {
        <div class="code-scroll" tabindex="0" role="region" [attr.aria-label]="'Changes to ' + change().fileName">
          <table class="diff">
            <tbody>
              @for (l of rows(); track $index) {
                @if (l.type === 'fold') {
                  <tr class="fold"><td colspan="4"><button type="button" (click)="open(l.start)">⋯ Show {{ l.count }} unchanged lines</button></td></tr>
                } @else {
                  <tr [attr.data-type]="l.type">
                    <td class="no">{{ l.oldNo }}</td><td class="no">{{ l.newNo }}</td>
                    <td class="mark">{{ l.type === 'add' ? '+' : l.type === 'del' ? '−' : '' }}</td>
                    <td class="line"><code class="hljs" [innerHTML]="l.html"></code></td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      } @else if (view() === 'split' && diff()) {
        <div class="code-scroll" tabindex="0" role="region" [attr.aria-label]="'Side by side changes to ' + change().fileName">
          <table class="diff side">
            <tbody>
              @for (row of sides(); track $index) {
                @if (row.fold) {
                  <tr class="fold"><td colspan="4"><button type="button" (click)="open(row.fold.start)">⋯ Show {{ row.fold.count }} unchanged lines</button></td></tr>
                } @else {
                  <tr>
                    <td class="no">{{ $any(row.left)?.oldNo }}</td>
                    <td class="line" [attr.data-type]="row.left?.type"><code class="hljs" [innerHTML]="$any(row.left)?.html || ''"></code></td>
                    <td class="no">{{ $any(row.right)?.newNo }}</td>
                    <td class="line" [attr.data-type]="row.right?.type"><code class="hljs" [innerHTML]="$any(row.right)?.html || ''"></code></td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      } @else {
        <div class="code-panes" [class.two]="change().before && !hasDiff()">
          @if (change().before && !hasDiff()) {
            <div><h4>Your file (secrets redacted)</h4>
              <pre class="code-scroll" tabindex="0"><code class="hljs" [innerHTML]="beforeHtml()"></code></pre></div>
          }
          <div>
            @if (change().before && !hasDiff()) { <h4>Suggested</h4> }
            <pre class="code-scroll" tabindex="0"><code class="hljs" [innerHTML]="afterHtml()"></code></pre>
          </div>
        </div>
      }
    </ng-template>

    @if (!expanded()) { <ng-container [ngTemplateOutlet]="body" /> }

    <dialog #dialog class="code-dialog" (close)="expanded.set(false)" [attr.aria-label]="change().fileName">
      <div class="code-bar">
        <span class="code-name">{{ change().fileName }}</span>
        <span class="code-actions"><button type="button" class="btn ghost sm" (click)="dialog.close()"><mg-icon name="close" [size]="15" />Close</button></span>
      </div>
      @if (expanded()) { <ng-container [ngTemplateOutlet]="body" /> }
    </dialog>
  `,
  host: { class: 'codeview', translate: 'no' },
})
export class CodeView {
  change = input.required<any>();
  view = signal<'diff' | 'split' | 'after'>('diff');
  private opened = signal<ReadonlySet<number>>(new Set());
  copied = signal(false);
  expanded = signal(false);
  saved = signal(false);
  private dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  private grammar = computed(() => {
    const ext = String(this.change().fileName || '').split('.').pop()?.toLowerCase() || '';
    return BY_EXTENSION[ext] || (hljs.getLanguage(this.change().language || '') ? this.change().language : '');
  });
  language = computed(() => this.grammar() || this.change().language || 'text');
  diff = computed(() => {
    const c = this.change();
    if (!c.before || c.partial) return null;
    return diffLines(c.before, c.after || '')?.map(l => ({ ...l, html: this.highlight(l.text) })) ?? null;
  });
  hasDiff = computed(() => !!this.diff());
  rows = computed(() => foldDiff(this.diff() || [], this.opened()) as any[]);
  sides = computed(() => splitRows(this.rows()));
  open(start: number) { this.opened.update(s => new Set(s).add(start)); }
  afterHtml = computed(() => this.highlight(this.change().after || ''));
  beforeHtml = computed(() => this.highlight(this.change().before || ''));

  /** highlight.js escapes its input, and Angular sanitises the [innerHTML] binding as well. */
  private highlight(code: string): string {
    const language = this.grammar();
    if (language) return hljs.highlight(code, { language, ignoreIllegals: true }).value;
    return code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  async copy() {
    try {
      await navigator.clipboard.writeText(this.change().after || '');
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1500);
    } catch { /* clipboard unavailable */ }
  }

  download() {
    downloadText(this.change().fileName, this.change().after);
    this.saved.set(true);
    setTimeout(() => this.saved.set(false), 1500);
  }
  expand() { this.expanded.set(true); this.dialog().nativeElement.showModal(); }
}
