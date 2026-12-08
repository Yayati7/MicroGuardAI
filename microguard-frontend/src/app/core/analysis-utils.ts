/** Presentation helpers over the existing API response shapes. No request logic lives here. */
export const SEVERITIES = ['Critical', 'High', 'Medium', 'Low'] as const;
export type Severity = (typeof SEVERITIES)[number];
export type SeverityCounts = Record<Severity, number>;

export function severityOf(value: string | undefined): Severity {
  return SEVERITIES.find(s => s.toLowerCase() === (value || '').toLowerCase()) ?? 'Medium';
}

export function countSeverities(risks: any[] | undefined): SeverityCounts {
  const counts: SeverityCounts = { Critical: 0, High: 0, Medium: 0, Low: 0 };
  for (const r of risks || []) counts[severityOf(r.severity)]++;
  return counts;
}

export function newestFirst<T extends { createdAt?: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

/** Latest analysis document per projectId. */
export function latestByProject(docs: any[]): Map<string, any> {
  const map = new Map<string, any>();
  for (const d of newestFirst(docs)) if (!map.has(d.projectId)) map.set(d.projectId, d);
  return map;
}

/** Only http(s) links are rendered as anchors. */
export function safeUrl(u: string | undefined): string {
  return /^https?:\/\//i.test(u || '') ? (u as string) : '';
}

export function downloadText(fileName: string, text: string): void {
  const safe = (fileName || 'fix.txt').replace(/[^\w.\-]/g, '_');
  const url = URL.createObjectURL(new Blob([text || ''], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = safe;
  a.click();
  URL.revokeObjectURL(url);
}

/** Whole proposal as one Markdown file (for review / PR description). */
export function fixMarkdown(fix: any): string {
  const r = fix.result || {};
  let md = `# Fix proposal: ${fix.riskTitle}\n\n> AI-generated suggestion for human review. Not compiled, tested or applied.\n\n`;
  md += `## Problem\n${r.originalProblem || ''}\n\n## Root cause\n${r.rootCause || ''}\n\n## Solution\n${r.suggestedSolution || ''}\n\n`;
  if (r.dependencies?.length) md += `## Dependencies\n${r.dependencies.map((d: string) => '- ' + d).join('\n')}\n\n`;
  for (const c of r.changes || []) {
    md += `## ${c.fileName}\n${c.description || ''}\n\n\`\`\`${c.language || ''}\n${c.after}\n\`\`\`\n\n`;
  }
  if (r.implementationSteps?.length) md += `## Steps\n${r.implementationSteps.map((s: string, i: number) => `${i + 1}. ${s}`).join('\n')}\n\n`;
  if (r.testingRecommendations?.length) md += `## Testing\n${r.testingRecommendations.map((s: string) => '- ' + s).join('\n')}\n`;
  return md;
}

/** Markdown export of a structured report, built only from fields the backend returned. */
export function reportMarkdown(name: string, analysis: any): string {
  const r = analysis.structuredReport;
  const out = [`# ${name}`, '', `Score: ${r.score}/100`, `Status: ${analysis.status || 'COMPLETED'}`, `Date: ${analysis.createdAt || ''}`, '', r.summary || '', ''];
  for (const w of new Set<string>([...(analysis.warnings || []), ...(r.warnings || [])])) out.push(`> Warning: ${w}`, '');
  for (const risk of r.risks || []) {
    out.push(`## ${risk.id} [${risk.severity}] ${risk.title}`, '', `Category: ${risk.category || ''}`, '', risk.description || '', '',
      `**Root cause:** ${risk.rootCause || ''}`, '', `**Why it exists:** ${risk.whyItExists || ''}`, '', `**Impact:** ${risk.impact || ''}`, '',
      `**Recommended action:** ${risk.recommendedSolution || ''}`, '');
    for (const ref of risk.references || []) out.push(`- ${ref.source || ''}: ${ref.title || ''} ${safeUrl(ref.url) || ''}`);
    out.push('');
  }
  out.push('_AI-generated assessment. Verify before acting on it._');
  return out.join('\n');
}
