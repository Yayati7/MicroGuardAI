import { Component, input } from '@angular/core';
import { Icon } from './icon';

/** Empty and error states. Actions are projected. */
@Component({
  selector: 'mg-state',
  imports: [Icon],
  template: `
    <mg-icon [name]="icon()" [size]="28" />
    <h2>{{ title() }}</h2>
    @if (text()) { <p>{{ text() }}</p> }
    <div class="row center"><ng-content /></div>`,
  host: { class: 'state' },
})
export class StateBlock {
  icon = input('info');
  title = input.required<string>();
  text = input('');
}

@Component({
  selector: 'mg-skeleton',
  template: `<span class="sr-only">Loading…</span>@for (r of [1, 2, 3, 4]; track r) { <span class="skeleton"></span> }`,
  host: { class: 'skeletons', role: 'status' },
})
export class Skeleton {}
