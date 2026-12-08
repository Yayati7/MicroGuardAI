import { Component, computed, input } from '@angular/core';
import {
  LayoutGrid, Plus, Folder, Wrench, LogOut, Menu, X, PanelLeft, ArrowRight, ChevronRight, ChevronDown, Shield, Copy,
  Download, Maximize2, ExternalLink, Search, Upload, FileText, Check, TriangleAlert, Info, BookOpen, Database, Server,
  Network, Code, KeyRound, Clock, Monitor, Cloud, Sparkles,
} from 'lucide';

const ICONS: Record<string, any> = {
  grid: LayoutGrid, plus: Plus, folder: Folder, wrench: Wrench, logout: LogOut, menu: Menu, close: X, panel: PanelLeft,
  arrow: ArrowRight, chevron: ChevronRight, down: ChevronDown, shield: Shield, copy: Copy, download: Download,
  expand: Maximize2, external: ExternalLink, search: Search, upload: Upload, file: FileText, check: Check,
  alert: TriangleAlert, info: Info, book: BookOpen, database: Database, server: Server, flow: Network, code: Code,
  key: KeyRound, clock: Clock, monitor: Monitor, cloud: Cloud, spark: Sparkles,
};

/** Lucide icon data rendered as real SVG elements (works during server rendering too). */
@Component({
  selector: 'mg-icon',
  host: { 'aria-hidden': 'true', class: 'icon' },
  template: `<svg viewBox="0 0 24 24" [attr.width]="size()" [attr.height]="size()" fill="none" stroke="currentColor"
    stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false">
    @for (n of nodes(); track $index) {
      @switch (n[0]) {
        @case ('path') { <svg:path [attr.d]="n[1].d" /> }
        @case ('circle') { <svg:circle [attr.cx]="n[1].cx" [attr.cy]="n[1].cy" [attr.r]="n[1].r" /> }
        @case ('ellipse') { <svg:ellipse [attr.cx]="n[1].cx" [attr.cy]="n[1].cy" [attr.rx]="n[1].rx" [attr.ry]="n[1].ry" /> }
        @case ('rect') { <svg:rect [attr.x]="n[1].x" [attr.y]="n[1].y" [attr.width]="n[1].width" [attr.height]="n[1].height" [attr.rx]="n[1].rx" /> }
        @case ('line') { <svg:line [attr.x1]="n[1].x1" [attr.y1]="n[1].y1" [attr.x2]="n[1].x2" [attr.y2]="n[1].y2" /> }
        @case ('polyline') { <svg:polyline [attr.points]="n[1].points" /> }
        @case ('polygon') { <svg:polygon [attr.points]="n[1].points" /> }
      }
    }
  </svg>`,
})
export class Icon {
  name = input.required<string>();
  size = input(18);
  nodes = computed<[string, any][]>(() => ICONS[this.name()] || []);
}
