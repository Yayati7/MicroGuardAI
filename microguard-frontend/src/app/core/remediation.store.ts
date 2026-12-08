import { Injectable, inject, signal } from '@angular/core';
import { ApiService } from '../services/api.service';

/** Keeps in-flight "Generate fix" calls alive while the user moves between the report and the workspace. */
@Injectable({ providedIn: 'root' })
export class RemediationStore {
  private api = inject(ApiService);
  private running = signal<ReadonlySet<string>>(new Set());
  private errors = signal<Record<string, string>>({});
  /** Bumped whenever a generation ends so open pages can reload the saved history. */
  readonly finished = signal(0);

  private key(projectId: string, riskId: string) { return `${projectId}/${riskId}`; }
  isGenerating(projectId: string, riskId: string) { return this.running().has(this.key(projectId, riskId)); }
  errorFor(projectId: string, riskId: string) { return this.errors()[this.key(projectId, riskId)] || ''; }

  async generate(projectId: string, riskId: string): Promise<void> {
    const key = this.key(projectId, riskId);
    if (this.running().has(key)) return;
    this.running.update(s => new Set(s).add(key));
    this.errors.update(e => ({ ...e, [key]: '' }));
    try {
      await this.api.generateFix(projectId, riskId);
    } catch (e: any) {
      const message = e?.response?.data?.message || 'Could not generate a fix. Please try again.';
      this.errors.update(x => ({ ...x, [key]: message }));
    } finally {
      this.running.update(s => { const n = new Set(s); n.delete(key); return n; });
      this.finished.update(n => n + 1);
    }
  }
}
