import { Component, OnInit, NgZone, ChangeDetectorRef, Inject, PLATFORM_ID } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-analysis',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './analysis.html',
  styleUrls: ['./analysis.css']
})
export class AnalysisComponent implements OnInit {

  projectId: string = '';
  /** Legacy shape kept for the plain-text view: [{ result: '...' }] */
  result: any[] = [];
  loading = true;

  // ── 2.0 ──
  analysis: any = null;            // latest ai_analysis document
  report: any = null;              // structured RAG report (analysis.structuredReport) or null for legacy results
  expanded = new Set<string>();
  generating = new Set<string>();
  fixErrors: Record<string, string> = {};
  fixes: any[] = [];               // fix history (newest first)
  openFixId: string | null = null; // fix opened from the history list
  copied = '';

  constructor(
    private route: ActivatedRoute,
    private api: ApiService,
    private zone: NgZone,
    private auth: AuthService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngOnInit() {
    if (!isPlatformBrowser(this.platformId)) return;

    const id = this.route.snapshot.paramMap.get('id');
    if (!id) { console.error('❌ PROJECT ID is null'); return; }
    this.projectId = id;

    // A reload / direct link starts with no Keycloak session object: restore it first (the dashboard does the same).
    this.auth.init().then(authenticated => {
      if (!(authenticated || this.auth.isLoggedIn())) { this.router.navigate(['/login']); return; }
      this.fetchAnalysisWithRetry();
    }).catch(() => {
      if (this.auth.isLoggedIn()) this.fetchAnalysisWithRetry(); else this.router.navigate(['/login']);
    });
  }

  /** Polls until the analysis document exists (RAG analysis can take up to ~2 minutes). */
  fetchAnalysisWithRetry(retries = 45) {
    this.api.getAnalysis(this.projectId).then(res => {
      if (res.data && res.data.length > 0) {
        const docs = [...res.data].sort((a: any, b: any) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        this.zone.run(() => {
          this.applyAnalysis(docs[0]);
          this.loading = false;
          this.cdr.detectChanges();
        });
        this.loadFixes();
        return;
      }
      if (retries > 0) {
        setTimeout(() => this.fetchAnalysisWithRetry(retries - 1), 3000);
      } else {
        this.fallbackToStoredResult();
      }
    }).catch(() => this.fallbackToStoredResult());
  }

  /** Same behaviour as 1.0: use the text stored with the project in PostgreSQL. */
  private fallbackToStoredResult() {
    this.api.getProjects().then(res => {
      const match = (res.data || []).find((p: any) => p.projectId === this.projectId);
      this.zone.run(() => {
        if (match && match.aiResult) this.result = [{ result: match.aiResult }];
        this.loading = false;
        this.cdr.detectChanges();
      });
    }).catch(() => this.zone.run(() => { this.loading = false; this.cdr.detectChanges(); }));
  }

  private applyAnalysis(doc: any) {
    this.analysis = doc;
    this.report = doc.structuredReport || null;
    this.result = [{ result: doc.result }];
    if (this.report?.risks?.length) this.expanded.add(this.report.risks[0].id);
  }

  loadFixes() {
    if (!this.report) return;
    this.api.getFixHistory(this.projectId).then(res => {
      this.zone.run(() => { this.fixes = res.data || []; this.cdr.detectChanges(); });
    }).catch(() => {});
  }

  toggle(riskId: string) {
    this.expanded.has(riskId) ? this.expanded.delete(riskId) : this.expanded.add(riskId);
  }

  latestFix(riskId: string): any {
    return this.fixes.find(f => f.riskId === riskId && f.status === 'COMPLETED') || null;
  }

  async generateFix(risk: any) {
    this.generating.add(risk.id);
    delete this.fixErrors[risk.id];
    this.cdr.detectChanges();
    try {
      const res = await this.api.generateFix(this.projectId, risk.id);
      this.zone.run(() => { this.fixes = [res.data, ...this.fixes]; });
    } catch (e: any) {
      this.zone.run(() => {
        this.fixErrors[risk.id] = e?.response?.data?.message || 'Could not generate a fix. Please try again.';
      });
      this.loadFixes();
    } finally {
      this.zone.run(() => { this.generating.delete(risk.id); this.cdr.detectChanges(); });
    }
  }

  openFix(id: string) { this.openFixId = this.openFixId === id ? null : id; }

  severityClass(sev: string): string { return 'sev-' + (sev || 'medium').toLowerCase(); }

  /** Only http(s) links are rendered as anchors. */
  safeUrl(u: string): string { return /^https?:\/\//i.test(u || '') ? u : ''; }

  async copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text || '');
      this.copied = key;
      setTimeout(() => { this.copied = ''; this.cdr.detectChanges(); }, 1500);
      this.cdr.detectChanges();
    } catch { /* clipboard unavailable */ }
  }

  download(fileName: string, text: string) {
    const safe = (fileName || 'fix.txt').replace(/[^\w.\-]/g, '_');
    const url = URL.createObjectURL(new Blob([text || ''], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = safe; a.click();
    URL.revokeObjectURL(url);
  }

  /** Whole proposal as one Markdown file (for review / PR description). */
  downloadAll(fix: any) {
    const r = fix.result || {};
    let md = `# Fix proposal: ${fix.riskTitle}\n\n> AI-generated suggestion for human review. Not compiled, tested or applied.\n\n`;
    md += `## Problem\n${r.originalProblem || ''}\n\n## Root cause\n${r.rootCause || ''}\n\n## Solution\n${r.suggestedSolution || ''}\n\n`;
    if (r.dependencies?.length) md += `## Dependencies\n${r.dependencies.map((d: string) => '- ' + d).join('\n')}\n\n`;
    for (const c of r.changes || []) {
      md += `## ${c.fileName}\n${c.description || ''}\n\n\`\`\`${c.language || ''}\n${c.after}\n\`\`\`\n\n`;
    }
    if (r.implementationSteps?.length) md += `## Steps\n${r.implementationSteps.map((s: string, i: number) => `${i + 1}. ${s}`).join('\n')}\n\n`;
    if (r.testingRecommendations?.length) md += `## Testing\n${r.testingRecommendations.map((s: string) => '- ' + s).join('\n')}\n`;
    this.download(`fix-${fix.riskId}.md`, md);
  }
}
