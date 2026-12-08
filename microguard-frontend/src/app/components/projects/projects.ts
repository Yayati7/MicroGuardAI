import { Component, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { DatePipe, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { ensureSession } from '../../core/session';
import { countSeverities, latestByProject, newestFirst } from '../../core/analysis-utils';
import { Icon } from '../../ui/icon';
import { StatusBadge } from '../../ui/badges';
import { Skeleton, StateBlock } from '../../ui/states';
import { Topbar, TopbarActions } from '../../core/topbar';

/** Project list and analysis history: one row per project with its latest analysis. */
@Component({
  selector: 'app-projects',
  imports: [DatePipe, RouterLink, Icon, StatusBadge, Skeleton, StateBlock, TopbarActions],
  templateUrl: './projects.html',
})
export class ProjectsComponent implements OnInit {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private browser = isPlatformBrowser(inject(PLATFORM_ID));

  private bar = inject(Topbar);
  loading = signal(true);
  error = signal(false);
  query = signal(this.route.snapshot.queryParamMap.get('q') || '');
  sort = signal(this.route.snapshot.queryParamMap.get('sort') || 'newest');
  private projects = signal<any[]>([]);
  private analyses = signal<Map<string, any>>(new Map());

  total = computed(() => this.projects().length);
  rows = computed(() => {
    const q = this.query().trim().toLowerCase();
    const rows = this.projects()
      .filter(p => !q || `${p.projectName} ${p.projectId}`.toLowerCase().includes(q))
      .map(p => {
        const a = this.analyses().get(p.projectId);
        const counts = a?.structuredReport ? countSeverities(a.structuredReport.risks) : null;
        return { ...p, analysis: a, counts };
      });
    const sort = this.sort();
    if (sort === 'name') rows.sort((a, b) => String(a.projectName).localeCompare(String(b.projectName)));
    if (sort === 'oldest') rows.reverse();
    return rows;
  });

  ngOnInit() {
    if (!this.browser) return;
    ensureSession(this.auth, this.router).then(ok => { if (ok) this.load(); });
  }

  load() {
    this.loading.set(true);
    this.error.set(false);
    this.api.getProjects()
      .then(res => {
        this.projects.set(newestFirst<any>(res.data || []));
        this.bar.projectCount.set(this.projects().length);
      })
      .catch(() => this.error.set(true))
      .finally(() => this.loading.set(false));
    this.api.getUserAnalyses(this.auth.getUserId())
      .then(res => this.analyses.set(latestByProject(res.data || [])))
      .catch(() => {});
  }

  setFilter(key: 'q' | 'sort', value: string) {
    (key === 'q' ? this.query : this.sort).set(value);
    this.router.navigate([], { queryParams: { [key]: value || null }, queryParamsHandling: 'merge', replaceUrl: true });
  }
}
