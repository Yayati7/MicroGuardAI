import { Component, computed, input } from '@angular/core';
import { SEVERITIES, SeverityCounts, severityOf } from '../core/analysis-utils';

@Component({
  selector: 'mg-severity',
  template: `<span class="sev" [attr.data-sev]="level()">{{ level() }}</span>`,
})
export class SeverityBadge {
  value = input<string>('');
  level = computed(() => severityOf(this.value()));
}

/** Severity distribution of one report: proportional bar plus a text legend (never colour alone). */
@Component({
  selector: 'mg-severity-bar',
  template: `
    <div class="sevbar" aria-hidden="true">
      @for (s of list(); track s.name) { <span [attr.data-sev]="s.name" [style.flex-grow]="s.count"></span> }
    </div>
    <ul class="sevlegend">
      @for (s of all(); track s.name) {
        <li [class.zero]="!s.count"><span class="dot" [attr.data-sev]="s.name"></span>{{ s.count }} {{ s.name }}</li>
      }
    </ul>`,
})
export class SeverityBar {
  counts = input.required<SeverityCounts>();
  all = computed(() => SEVERITIES.map(name => ({ name, count: this.counts()[name] })));
  list = computed(() => this.all().filter(s => s.count));
}

const STATUS: Record<string, [string, string]> = {
  COMPLETED: ['ok', 'Completed'],
  FALLBACK: ['warn', 'Standard analysis'],
  FAILED: ['bad', 'Failed'],
  PENDING: ['wait', 'Pending'],
};

@Component({
  selector: 'mg-status',
  template: `<span class="status" [attr.data-tone]="info()[0]">{{ info()[1] }}</span>`,
})
export class StatusBadge {
  value = input<string | null | undefined>('');
  info = computed(() => STATUS[this.value() || ''] || ['ok', 'Completed']);
}
