import { Component, computed, input, model, signal } from '@angular/core';
import { Icon } from './icon';

/** Chips over a comma-separated string, so the value sent to the API keeps its existing shape. */
@Component({
  selector: 'mg-tags',
  imports: [Icon],
  template: `
    <div class="tags-box">
      @for (t of tags(); track t) {
        <span class="chip">{{ t }}<button type="button" (click)="remove(t)" [attr.aria-label]="'Remove ' + t"><mg-icon name="close" [size]="13" /></button></span>
      }
      <input [id]="inputId()" [name]="inputId()" [value]="draft()" autocomplete="off" spellcheck="false" [placeholder]="tags().length ? '' : placeholder()"
             (input)="typed($any($event.target))" (keydown.enter)="$event.preventDefault(); commit()" (blur)="commit()">
    </div>
    <div class="ideas">
      @for (i of ideas(); track i) { <button type="button" (click)="add(i)">+ {{ i }}</button> }
    </div>`,
})
export class TagInput {
  value = model('');
  inputId = input.required<string>();
  placeholder = input('');
  ideas = input<string[]>([]);
  draft = signal('');
  tags = computed(() => this.value().split(',').map(s => s.trim()).filter(Boolean));

  add(text: string) {
    const extra = text.split(',').map(s => s.trim()).filter(Boolean);
    this.value.set([...new Set([...this.tags(), ...extra])].join(', ').slice(0, 200));
  }

  remove(tag: string) { this.value.set(this.tags().filter(t => t !== tag).join(', ')); }

  typed(el: HTMLInputElement) {
    this.draft.set(el.value);
    if (el.value.includes(',')) { this.commit(); el.value = ''; }
  }

  commit() {
    if (this.draft().trim()) this.add(this.draft());
    this.draft.set('');
  }
}
