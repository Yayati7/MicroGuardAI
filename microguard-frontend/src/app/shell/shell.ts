import { Component, ElementRef, OnInit, PLATFORM_ID, inject, signal, viewChild } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../services/auth.service';
import { ApiService } from '../services/api.service';
import { ensureSession } from '../core/session';
import { Brand } from '../ui/brand';
import { Icon } from '../ui/icon';
import { Topbar } from '../core/topbar';
import { NgTemplateOutlet } from '@angular/common';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Brand, Icon, NgTemplateOutlet],
  templateUrl: './shell.html',
  host: { '(document:keydown.escape)': 'closeAll()', '(document:keydown)': 'shortcut($event)' },
})
export class Shell implements OnInit {
  private auth = inject(AuthService);
  private api = inject(ApiService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private browser = isPlatformBrowser(inject(PLATFORM_ID));
  private main = viewChild<ElementRef<HTMLElement>>('main');

  readonly groups = [
    { label: 'Workspace', items: [
      { path: '/dashboard', label: 'Overview', icon: 'grid' },
      { path: '/projects', label: 'Projects & history', icon: 'folder' },
      { path: '/fixes', label: 'Generated fixes', icon: 'wrench' },
    ] },
    { label: 'Create', items: [{ path: '/new', label: 'New analysis', icon: 'plus', key: 'N' }] },
  ];
  bar = inject(Topbar);
  collapsed = signal(this.browser && localStorage.getItem('mg_nav_collapsed') === '1');
  drawer = signal(false);
  menu = signal(false);
  crumbs = signal<string[]>([]);
  name = signal('');
  email = signal('');

  private lastPath = '';

  constructor() {
    this.router.events
      .pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => {
        const path = this.router.url.split('?')[0];
        if (path !== this.lastPath) { this.lastPath = path; this.readCrumbs(); this.closeAll(); }
      });
  }

  ngOnInit() {
    this.readCrumbs();
    if (!this.browser) return;
    ensureSession(this.auth, this.router).then(ok => {
      if (!ok) return;
      this.name.set(this.auth.getName());
      this.email.set(this.auth.getEmail());
      this.api.registerMe().catch(() => {});
    });
  }

  private readCrumbs() { this.crumbs.set(this.route.snapshot.firstChild?.data['crumbs'] || []); }

  toggleCollapsed() {
    this.collapsed.update(v => !v);
    if (this.browser) localStorage.setItem('mg_nav_collapsed', this.collapsed() ? '1' : '0');
  }

  closeAll() { this.drawer.set(false); this.menu.set(false); }
  /** A plain #main link would resolve against <base href="/"> and leave the page. */
  skip(event: Event) { event.preventDefault(); this.main()?.nativeElement.focus(); }
  /** "N" opens a new analysis, unless the user is typing or a dialog is open. */
  shortcut(event: KeyboardEvent) {
    if (event.key?.toLowerCase() !== 'n' || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest?.('input, textarea, select, [contenteditable], dialog') || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    this.router.navigate(['/new']);
  }

  logout() { this.auth.logout(); }
}
