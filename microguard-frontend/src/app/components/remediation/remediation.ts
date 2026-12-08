import { Component, OnInit, PLATFORM_ID, computed, effect, inject, signal, untracked } from '@angular/core';
import { DatePipe, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { ensureSession } from '../../core/session';
import { RemediationStore } from '../../core/remediation.store';
import { downloadText, fixMarkdown, newestFirst } from '../../core/analysis-utils';
import { Icon } from '../../ui/icon';
import { SeverityBadge, StatusBadge } from '../../ui/badges';
import { CodeView } from '../../ui/code-view';
import { Evidence } from '../../ui/evidence';
import { Skeleton, StateBlock } from '../../ui/states';
import { diffLines } from '../../core/diff';
import { Topbar, TopbarActions } from '../../core/topbar';

@Component({
  selector: 'app-remediation',
  imports: [DatePipe, RouterLink, Icon, SeverityBadge, StatusBadge, CodeView, Evidence, Skeleton, StateBlock, TopbarActions],
  templateUrl: './remediation.html',
})
export class RemediationComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private browser = isPlatformBrowser(inject(PLATFORM_ID));
  store = inject(RemediationStore);

  readonly projectId = this.route.snapshot.paramMap.get('id') || '';
  readonly riskId = this.route.snapshot.paramMap.get('riskId') || '';
  private query = toSignal(this.route.queryParamMap);

  loading = signal(true);
  loadError = signal(false);
  projectName = signal('');
  risk = signal<any>(null);
  private all = signal<any[]>([]);

  versions = computed(() => this.all().filter(f => f.riskId === this.riskId));
  generating = computed(() => this.store.isGenerating(this.projectId, this.riskId));
  error = computed(() => this.store.errorFor(this.projectId, this.riskId));
  fix = computed(() => {
    const versions = this.versions();
    const wanted = this.query()?.get('version');
    return versions.find(f => f.id === wanted) || versions.find(f => f.status === 'COMPLETED') || versions[0] || null;
  });
  title = computed(() => this.fix()?.riskTitle || this.risk()?.title || this.riskId);
  severity = computed(() => this.fix()?.riskSeverity || this.risk()?.severity || '');

  private bar = inject(Topbar);
  fileIndex = signal(0);
  saved = signal(false);

  /** Added and removed line counts, only where a real original exists to compare with. */
  files = computed<any[]>(() => (this.fix()?.result?.changes || []).map((c: any) => {
    const lines = c.before && !c.partial ? diffLines(c.before, c.after || '') : null;
    return { change: c, added: lines?.filter(l => l.type === 'add').length, removed: lines?.filter(l => l.type === 'del').length };
  }));
  current = computed(() => this.files()[this.fileIndex()] || this.files()[0] || null);

  private ready = false;

  constructor() {
    effect(() => this.bar.context.set(this.projectName()));
    effect(() => { this.fix()?.id; untracked(() => this.fileIndex.set(0)); });
    effect(() => { this.store.finished(); untracked(() => { if (this.ready) this.loadFixes(); }); });
  }

  ngOnInit() {
    if (!this.browser) return;
    ensureSession(this.auth, this.router).then(ok => {
      if (!ok) return;
      this.ready = true;
      this.load();
    });
  }

  load() {
    this.loading.set(true);
    this.loadError.set(false);
    this.loadFixes();
    this.api.getAnalysis(this.projectId).then(res => {
      const doc = newestFirst<any>(res.data || []).find(d => d.structuredReport);
      this.risk.set(doc?.structuredReport?.risks?.find((r: any) => r.id === this.riskId) || null);
    }).catch(() => {});
    this.api.getProjects()
      .then(res => this.projectName.set((res.data || []).find((p: any) => p.projectId === this.projectId)?.projectName || ''))
      .catch(() => {});
  }

  private loadFixes() {
    this.api.getFixHistory(this.projectId)
      .then(res => { this.all.set(res.data || []); this.loadError.set(false); })
      .catch(() => this.loadError.set(true))
      .finally(() => this.loading.set(false));
  }

  generate() {
    // Drop any pinned version so the newest result is shown when it arrives.
    this.router.navigate([], { queryParams: {}, replaceUrl: true });
    this.store.generate(this.projectId, this.riskId);
  }

  downloadAll() {
    downloadText(`fix-${this.fix().riskId}.md`, fixMarkdown(this.fix()));
    this.saved.set(true);
    setTimeout(() => this.saved.set(false), 1500);
  }
}
