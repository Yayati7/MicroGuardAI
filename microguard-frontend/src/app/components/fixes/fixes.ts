import { Component, OnInit, PLATFORM_ID, inject, signal } from '@angular/core';
import { DatePipe, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { Topbar } from '../../core/topbar';
import { ensureSession } from '../../core/session';
import { newestFirst } from '../../core/analysis-utils';
import { SeverityBadge, StatusBadge } from '../../ui/badges';
import { Skeleton, StateBlock } from '../../ui/states';

/** Saved proposals, one project at a time (the backend lists fixes per project). */
@Component({
  selector: 'app-fixes',
  imports: [DatePipe, RouterLink, SeverityBadge, StatusBadge, Skeleton, StateBlock],
  templateUrl: './fixes.html',
})
export class FixesComponent implements OnInit {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private browser = isPlatformBrowser(inject(PLATFORM_ID));

  private bar = inject(Topbar);
  loading = signal(true);
  loadingFixes = signal(false);
  error = signal('');
  projects = signal<any[]>([]);
  selected = signal('');
  fixes = signal<any[]>([]);

  ngOnInit() {
    if (!this.browser) return;
    ensureSession(this.auth, this.router).then(ok => { if (ok) this.load(); });
  }

  load() {
    this.loading.set(true);
    this.error.set('');
    this.api.getProjects().then(res => {
      const projects = newestFirst<any>(res.data || []);
      this.projects.set(projects);
      this.bar.projectCount.set(projects.length);
      this.loading.set(false);
      const wanted = this.route.snapshot.queryParamMap.get('project');
      const first = projects.find(p => p.projectId === wanted) || projects[0];
      if (first) this.select(first.projectId);
    }).catch(() => {
      this.loading.set(false);
      this.error.set('Your projects could not be loaded.');
    });
  }

  select(projectId: string) {
    this.selected.set(projectId);
    this.fixes.set([]);
    this.error.set('');
    this.loadingFixes.set(true);
    this.router.navigate([], { queryParams: { project: projectId }, replaceUrl: true });
    this.api.getFixHistory(projectId).then(res => {
      if (this.selected() !== projectId) return;
      this.fixes.set(res.data || []);
      this.loadingFixes.set(false);
    }).catch(() => {
      if (this.selected() !== projectId) return;
      this.error.set('Saved fixes for this project could not be loaded.');
      this.loadingFixes.set(false);
    });
  }
}
