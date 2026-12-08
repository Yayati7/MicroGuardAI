import { Component, computed, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

const split = (v: string) => v.split(/[,;]+/).map(s => s.trim()).filter(Boolean);
const clip = (s: string, n: number) => s.length > n ? s.slice(0, n - 1) + '…' : s;

interface Node { x: number; y: number; kind: string; label: string; full: string; empty?: boolean }

const W = 170, H = 50, GAP = 18, COL = 48;

function layout(groups: { title: string; kind: string; items: string[] }[], vertical: boolean) {
  const nodes: Node[] = [], zones: { x: number; y: number; w: number; h: number; title: string }[] = [], edges: string[] = [];
  const lists = groups.map(g => g.items.length ? g.items : ['']);
  const heights = lists.map(l => l.length * (H + GAP) - GAP + 36);
  const tallest = Math.max(...heights);
  let y = 28;
  lists.forEach((list, g) => {
    const x = vertical ? 12 : 12 + g * (W + 24 + COL);
    const top = vertical ? y : 28 + (tallest - heights[g]) / 2;
    zones.push({ x, y: top, w: W + 24, h: heights[g], title: groups[g].title + (groups[g].items.length ? ' · ' + groups[g].items.length : '') });
    list.forEach((item, i) => nodes.push({
      x: x + 12, y: top + 18 + i * (H + GAP), kind: groups[g].kind, full: item,
      label: item ? clip(item, 19) : 'None listed', empty: !item,
    }));
    y = top + heights[g] + 48;
  });
  // Group connectors only: the user never states which service talks to which store.
  for (let g = 0; g < zones.length - 1; g++) {
    const a = zones[g], b = zones[g + 1];
    if (vertical) edges.push(`M${a.x + a.w / 2} ${a.y + a.h} L${b.x + b.w / 2} ${b.y}`);
    else edges.push(`M${a.x + a.w} ${a.y + a.h / 2} C${a.x + a.w + 24} ${a.y + a.h / 2} ${b.x - 24} ${b.y + b.h / 2} ${b.x} ${b.y + b.h / 2}`);
  }
  return { nodes, zones, edges, width: vertical ? W + 48 : 3 * (W + 24) + 2 * COL + 24, height: vertical ? y - 36 : tallest + 40 };
}

@Component({
  selector: 'mg-topology',
  imports: [NgTemplateOutlet],
  template: `
    <ng-template #svg let-d let-cls="cls">
      <svg [class]="cls" [attr.viewBox]="'0 0 ' + d.width + ' ' + d.height" [style.max-width.px]="d.width" role="img" [attr.aria-label]="summary()">
        @for (z of d.zones; track $index) {
          <svg:rect class="zone" [attr.x]="z.x" [attr.y]="z.y" [attr.width]="z.w" [attr.height]="z.h" rx="12" />
          <svg:text class="zone-title" [attr.x]="z.x + 4" [attr.y]="z.y - 8">{{ z.title }}</svg:text>
        }
        @for (e of d.edges; track $index) { <svg:path class="edge" [attr.d]="e" /> }
        @for (n of d.nodes; track n.kind + n.full) {
          <svg:g class="topo-node" [class.empty]="n.empty">
            <svg:title>{{ n.full || n.label }}</svg:title>
            <svg:rect [attr.x]="n.x" [attr.y]="n.y" width="170" height="50" rx="8" />
            <svg:text class="kind" [attr.x]="n.x + 14" [attr.y]="n.y + 20">{{ n.kind }}</svg:text>
            <svg:text class="name" [attr.x]="n.x + 14" [attr.y]="n.y + 38">{{ n.label }}</svg:text>
          </svg:g>
        }
      </svg>
    </ng-template>
    @if (empty()) {
      <p class="faint topo-empty">Add services, databases or communication patterns and they appear here.</p>
    } @else {
      <ng-container [ngTemplateOutlet]="svg" [ngTemplateOutletContext]="{ $implicit: wide(), cls: 'topo wide' }" />
      <ng-container [ngTemplateOutlet]="svg" [ngTemplateOutletContext]="{ $implicit: tall(), cls: 'topo tall' }" />
      <p class="topo-note">Lines join the groups only. Which service calls which is not specified, so it is not drawn.</p>
    }`,
  host: { class: 'topology' },
})
export class Topology {
  services = input<string[]>([]);
  database = input('');
  communication = input('');
  private groups = computed(() => [
    { title: 'SERVICES', kind: 'SERVICE', items: this.services() },
    { title: 'COMMUNICATION', kind: 'CHANNEL', items: split(this.communication()) },
    { title: 'DATA STORES', kind: 'DATA STORE', items: split(this.database()) },
  ]);
  empty = computed(() => this.groups().every(g => !g.items.length));
  wide = computed(() => layout(this.groups(), false));
  tall = computed(() => layout(this.groups(), true));
  summary = computed(() => this.groups().map(g => `${g.title.toLowerCase()}: ${g.items.join(', ') || 'none'}`).join('; '));
}
