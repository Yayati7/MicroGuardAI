import { Directive, Injectable, OnDestroy, OnInit, TemplateRef, inject, signal } from '@angular/core';

/** Lets a page contribute actions and context to the shell's top bar. */
@Injectable({ providedIn: 'root' })
export class Topbar {
  readonly actions = signal<TemplateRef<unknown> | null>(null);
  readonly context = signal('');
  /** Set by pages that already loaded the project list; no extra request is made for it. */
  readonly projectCount = signal<number | null>(null);
}

@Directive({ selector: 'ng-template[mgActions]' })
export class TopbarActions implements OnInit, OnDestroy {
  private bar = inject(Topbar);
  private template = inject<TemplateRef<unknown>>(TemplateRef);
  ngOnInit() { this.bar.actions.set(this.template); }
  ngOnDestroy() { if (this.bar.actions() === this.template) this.bar.actions.set(null); }
}
