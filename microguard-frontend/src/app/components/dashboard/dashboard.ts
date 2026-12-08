import { Component, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { DatePipe, isPlatformBrowser } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { ensureSession } from '../../core/session';
import { SeverityCounts, SEVERITIES, countSeverities, latestByProject, newestFirst, severityOf } from '../../core/analysis-utils';
import { Icon } from '../../ui/icon';
import { SeverityBadge, SeverityBar, StatusBadge } from '../../ui/badges';
import { Skeleton, StateBlock } from '../../ui/states';
import { Topbar, TopbarActions } from '../../core/topbar';

@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, RouterLink, Icon, SeverityBadge, SeverityBar, StatusBadge, Skeleton, StateBlock, TopbarActions],
  templateUrl: './dashboard.html',
  host: { '(document:keydown.escape)': 'menuFor.set("")', '(document:click)': 'menuFor.set("")' },
})
export class DashboardComponent implements OnInit {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private router = inject(Router);
  private browser = isPlatformBrowser(inject(PLATFORM_ID));

  name = signal('');
  loading = signal(true);
  error = signal(false);
  projects = signal<any[]>([]);
  analyses = signal<Map<string, any> | null>(null);

  private bar = inject(Topbar);
  menuFor = signal('');

  rows = computed(() => this.projects().slice(0, 8).map(p => {
    const analysis = this.analyses()?.get(p.projectId);
    const risks: any[] = analysis?.structuredReport?.risks || [];
    return { ...p, analysis, score: analysis?.structuredReport?.score as number | undefined,
      counts: analysis?.structuredReport ? countSeverities(risks) : null };
  }));

  /** The eight most recently assessed projects that have a score. */
  plot = computed(() => this.latestReports()
    .slice()
    .sort((a, b) => String(this.analyses()!.get(b.project.projectId).createdAt).localeCompare(String(this.analyses()!.get(a.project.projectId).createdAt)))
    .slice(0, 8)
    .map(x => ({ id: x.project.projectId, name: x.project.projectName, score: x.report.score,
      worst: SEVERITIES.find(s => (x.report.risks || []).some((r: any) => severityOf(r.severity) === s)) || 'Low' })));

  /** Assessments and generated fixes, newest first. */
  activity = computed(() => {
    const names = new Map(this.projects().map(p => [p.projectId, p.projectName]));
    const assessments = [...(this.analyses()?.values() || [])].filter(a => names.has(a.projectId)).map(a => ({
      id: a.id, createdAt: a.createdAt, tone: a.status === 'FAILED' ? 'bad' : a.status === 'FALLBACK' ? 'warn' : 'ok',
      title: a.status === 'FAILED' ? 'Assessment failed' : a.status === 'FALLBACK' ? 'Standard analysis completed' : 'Assessment completed',
      detail: names.get(a.projectId), link: ['/analysis', a.projectId], query: {},
    }));
    const fixes = (this.fixes() || []).map(f => ({
      id: f.id, createdAt: f.createdAt, tone: f.status === 'FAILED' ? 'bad' : f.status === 'PENDING' ? 'warn' : 'ok',
      title: f.status === 'FAILED' ? 'Fix failed' : f.status === 'PENDING' ? 'Fix pending' : 'Fix generated',
      detail: f.riskTitle, link: ['/analysis', f.projectId, 'fix', f.riskId], query: { version: f.id },
    }));
    return newestFirst<any>([...assessments, ...fixes]).slice(0, 7);
  });

  toggleMenu(event: Event, id: string) {
    event.stopPropagation();
    this.menuFor.set(this.menuFor() === id ? '' : id);
  }

  copyId(id: string) { navigator.clipboard?.writeText(id).catch(() => {}); }

  /** Totals over the latest structured report of each listed project. */
  risk = computed(() => {
    const map = this.analyses();
    if (!map) return null;
    const reports = this.projects().map(p => map.get(p.projectId)?.structuredReport).filter(Boolean);
    const counts: SeverityCounts = countSeverities(reports.flatMap(r => r.risks || []));
    return { counts, reports: reports.length, findings: counts.Critical + counts.High + counts.Medium + counts.Low };
  });

  /** null while loading or if none of the requests succeeded. */
  fixes = signal<any[] | null>(null);
  fixesFailed = signal(false);

  private latestReports = computed(() => this.projects()
    .map(p => ({ project: p, report: this.analyses()?.get(p.projectId)?.structuredReport }))
    .filter(x => x.report));

  averageScore = computed(() => {
    const scores = this.latestReports().map(x => x.report.score).filter((s: unknown) => typeof s === 'number');
    return scores.length ? Math.round(scores.reduce((a: number, b: number) => a + b, 0) / scores.length) : null;
  });

  priority = computed(() => this.latestReports()
    .flatMap(x => (x.report.risks || []).map((risk: any) => ({ risk, project: x.project })))
    .filter(x => ['Critical', 'High'].includes(severityOf(x.risk.severity)))
    .sort((a, b) => SEVERITIES.indexOf(severityOf(a.risk.severity)) - SEVERITIES.indexOf(severityOf(b.risk.severity)))
    .slice(0, 5));

  /** Fix history is per project, so only the newest projects are asked. */
  private loadFixes(projects: any[]) {
    Promise.allSettled(projects.slice(0, 6).map(p => this.api.getFixHistory(p.projectId)
      .then(res => (res.data || []).map((f: any) => ({ ...f, projectName: p.projectName })))))
      .then(results => {
        const ok = results.flatMap(r => r.status === 'fulfilled' ? [r.value] : []);
        this.fixesFailed.set(ok.length < results.length);
        this.fixes.set(newestFirst<any>(ok.flat()).slice(0, 5));
      });
  }

  ngOnInit() {
    if (!this.browser) return;
    ensureSession(this.auth, this.router).then(ok => {
      if (!ok) return;
      this.name.set(this.auth.getName());
      this.load();
    });
  }

  load() {
    this.loading.set(true);
    this.error.set(false);
    this.api.getProjects()
      .then(res => {
        this.projects.set(newestFirst<any>(res.data || []));
        this.bar.projectCount.set(this.projects().length);
        this.loadFixes(this.projects());
      })
      .catch(() => this.error.set(true))
      .finally(() => this.loading.set(false));
    this.api.getUserAnalyses(this.auth.getUserId())
      .then(res => this.analyses.set(latestByProject(res.data || [])))
      .catch(() => this.analyses.set(null));
  }
}
