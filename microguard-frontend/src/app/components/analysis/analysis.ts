import { Component, OnDestroy, OnInit, PLATFORM_ID, computed, effect, inject, signal, untracked } from '@angular/core';
import { DatePipe, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { ensureSession } from '../../core/session';
import { RemediationStore } from '../../core/remediation.store';
import { SEVERITIES, countSeverities, newestFirst, severityOf } from '../../core/analysis-utils';
import { Icon } from '../../ui/icon';
import { SeverityBadge, SeverityBar, StatusBadge } from '../../ui/badges';
import { Evidence } from '../../ui/evidence';
import { Skeleton, StateBlock } from '../../ui/states';
import { Topology } from '../../ui/topology';
import { toSignal } from '@angular/core/rxjs-interop';
import { Topbar, TopbarActions } from '../../core/topbar';
import { downloadText, reportMarkdown } from '../../core/analysis-utils';

@Component({
  selector: 'app-analysis',
  imports: [DatePipe, RouterLink, Icon, SeverityBadge, SeverityBar, StatusBadge, Evidence, Skeleton, StateBlock, Topology, TopbarActions],
  templateUrl: './analysis.html',
})
export class AnalysisComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private router = inject(Router);
  private browser = isPlatformBrowser(inject(PLATFORM_ID));
  store = inject(RemediationStore);

  projectId = this.route.snapshot.paramMap.get('id') || '';
  projectName = signal('');
  loading = signal(true);
  analysis = signal<any>(null);
  /** Plain-text result: legacy analyses, fallback analyses and the stored copy. */
  text = signal('');
  private query = toSignal(this.route.queryParamMap);
  private bar = inject(Topbar);
  tab = computed(() => this.query()?.get('tab') || 'findings');
  filter = signal('All');
  /** The finding shown in the detail pane; on narrow screens it replaces the list once chosen. */
  selected = computed(() => this.visible().find(r => r.id === this.query()?.get('finding')) || this.visible()[0] || null);
  picked = computed(() => !!this.query()?.get('finding'));
  evidenceOpen = signal(false);
  exported = signal(false);
  readonly tabs = [['findings', 'Findings'], ['summary', 'Summary'], ['architecture', 'Architecture'], ['fixes', 'Fix history']];
  fixes = signal<any[]>([]);
  copied = signal(false);

  report = computed(() => this.analysis()?.structuredReport || null);
  risks = computed<any[]>(() => this.report()?.risks || []);
  counts = computed(() => countSeverities(this.risks()));
  filters = computed(() => ['All', ...SEVERITIES.filter(s => this.counts()[s])]);
  visible = computed(() => this.filter() === 'All' ? this.risks() : this.risks().filter(r => severityOf(r.severity) === this.filter()));
  warnings = computed<string[]>(() => [...new Set<string>([...(this.analysis()?.warnings || []), ...(this.report()?.warnings || [])])]);
  failed = computed(() => this.analysis()?.status === 'FAILED');

  /** What the user submitted, as stored with the analysis (file contents are never stored). */
  architecture = computed(() => {
    try {
      const a = JSON.parse(this.analysis()?.architectureJson || '');
      const text = (v: unknown) => typeof v === 'string' ? v : '';
      const result = {
        services: Array.isArray(a.services) ? a.services.map(String) : [],
        database: text(a.database),
        communication: text(a.communication),
        files: Array.isArray(a.fileNames) ? a.fileNames.map(String) : [],
      };
      return result.services.length || result.database || result.communication ? result : null;
    } catch { return null; }
  });

  countFor(filter: string): number {
    return filter === 'All' ? this.risks().length : this.counts()[filter as keyof ReturnType<typeof this.counts>];
  }

  private timer: ReturnType<typeof setTimeout> | undefined;
  private destroyed = false;

  constructor() {
    effect(() => this.bar.context.set(this.projectName()));
    // Reload saved fixes whenever a generation finishes.
    effect(() => { if (this.store.finished()) untracked(() => { if (this.report()) this.loadFixes(); }); });
  }

  ngOnInit() {
    if (!this.browser || !this.projectId) return;
    ensureSession(this.auth, this.router).then(ok => {
      if (!ok) return;
      this.loadName();
      this.fetchAnalysisWithRetry();
    });
  }

  ngOnDestroy() {
    this.destroyed = true;
    clearTimeout(this.timer);
    this.bar.context.set('');
  }

  private loadName() {
    this.api.getProjects()
      .then(res => this.projectName.set((res.data || []).find((p: any) => p.projectId === this.projectId)?.projectName || ''))
      .catch(() => {});
  }

  /** Polls until the analysis document exists (RAG analysis can take up to ~2 minutes). */
  fetchAnalysisWithRetry(retries = 45) {
    if (this.destroyed) return;
    this.api.getAnalysis(this.projectId).then(res => {
      if (res.data && res.data.length > 0) {
        this.apply(newestFirst<any>(res.data)[0]);
        return;
      }
      if (retries > 0) {
        this.timer = setTimeout(() => this.fetchAnalysisWithRetry(retries - 1), 3000);
      } else {
        this.fallbackToStoredResult();
      }
    }).catch(() => this.fallbackToStoredResult());
  }

  /** Same behaviour as 1.0: use the text stored with the project in PostgreSQL. */
  private fallbackToStoredResult() {
    this.api.getProjects().then(res => {
      const match = (res.data || []).find((p: any) => p.projectId === this.projectId);
      if (match?.aiResult) this.text.set(match.aiResult);
      this.loading.set(false);
    }).catch(() => this.loading.set(false));
  }

  private apply(doc: any) {
    this.analysis.set(doc);
    this.text.set(doc.result || '');
    this.loading.set(false);
    // A just-submitted project may not have been saved yet when the page first asked for its name.
    if (!this.projectName()) this.loadName();
    if (doc.structuredReport) this.loadFixes();
  }

  retry() {
    this.loading.set(true);
    this.fetchAnalysisWithRetry();
  }

  loadFixes() {
    this.api.getFixHistory(this.projectId).then(res => this.fixes.set(res.data || [])).catch(() => {});
  }

  show(params: Record<string, string | null>) {
    this.evidenceOpen.set(false);
    this.router.navigate([], { relativeTo: this.route, queryParams: params, queryParamsHandling: 'merge', replaceUrl: true });
  }

  setFilter(value: string) {
    this.filter.set(value);
    this.show({ finding: null });
  }

  exportReport() {
    const name = this.projectName() || this.projectId;
    downloadText(`assessment-${name.replace(/[^\w.-]+/g, '-')}.md`, reportMarkdown(name, this.analysis()));
    this.exported.set(true);
    setTimeout(() => this.exported.set(false), 1500);
  }

  latestFix(riskId: string): any {
    return this.fixes().find(f => f.riskId === riskId && f.status === 'COMPLETED') || null;
  }

  /** Starts the generation and opens the remediation workspace. */
  generate(riskId: string) {
    this.store.generate(this.projectId, riskId);
    this.router.navigate(['/analysis', this.projectId, 'fix', riskId]);
  }

  async copyText() {
    try {
      await navigator.clipboard.writeText(this.text());
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1500);
    } catch { /* clipboard unavailable */ }
  }
}
