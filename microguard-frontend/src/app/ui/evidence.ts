import { Component, input } from '@angular/core';
import { safeUrl } from '../core/analysis-utils';
import { Icon } from './icon';

/** Passages that were really retrieved from the knowledge base. Nothing here is written by the model. */
@Component({
  selector: 'mg-evidence',
  imports: [Icon],
  template: `
    @if (references()?.length) {
      <ol class="evidence">
        @for (ref of references(); track $index) {
          <li>
            <div class="ev-head">
              <span class="ev-source">{{ ref.source }}</span>
              @if (url(ref.url); as href) {
                <a [href]="href" target="_blank" rel="noopener noreferrer">{{ ref.title }} <mg-icon name="external" [size]="14" /></a>
              } @else {
                <span>{{ ref.title }}</span>
              }
            </div>
            @if (ref.section) { <div class="ev-section">{{ ref.section }}</div> }
            @if (ref.excerpt) { <blockquote>{{ ref.excerpt }}…</blockquote> }
          </li>
        }
      </ol>
    } @else {
      <p class="faint">No supporting documentation was matched for this item.</p>
    }`,
})
export class Evidence {
  references = input<any[] | undefined>([]);
  url = safeUrl;
}
