export interface DiffLine { type: 'same' | 'add' | 'del'; text: string; oldNo?: number; newNo?: number; }

const MAX_CELLS = 4_000_000;

/** Line diff (longest common subsequence). Returns null when the inputs are too large to compare cheaply. */
export function diffLines(before: string, after: string): DiffLine[] | null {
  const a = before.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
  const b = after.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
  if (a.length * b.length > MAX_CELLS) return null;
  const lcs = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      out.push({ type: 'same', text: a[i], oldNo: ++i, newNo: ++j });
    } else if (i < a.length && (j >= b.length || lcs[i + 1][j] >= lcs[i][j + 1])) {
      out.push({ type: 'del', text: a[i], oldNo: ++i });
    } else {
      out.push({ type: 'add', text: b[j], newNo: ++j });
    }
  }
  return out;
}

export type FoldRow = DiffLine | { type: 'fold'; count: number; start: number };

/** Collapses long unchanged runs, keeping `context` lines around each change. */
export function foldDiff(lines: DiffLine[], opened: ReadonlySet<number>, context = 3): FoldRow[] {
  const near = lines.map((_, i) => lines.slice(Math.max(0, i - context), i + context + 1).some(l => l.type !== 'same'));
  const out: FoldRow[] = [];
  for (let i = 0; i < lines.length;) {
    if (near[i]) { out.push(lines[i++]); continue; }
    let end = i;
    while (end < lines.length && !near[end]) end++;
    if (end - i < 3 || opened.has(i)) out.push(...lines.slice(i, end));
    else out.push({ type: 'fold', count: end - i, start: i });
    i = end;
  }
  return out;
}

export interface SplitRow<T extends FoldRow = FoldRow> { left?: T; right?: T; fold?: { count: number; start: number } }

/** Pairs removed and added lines side by side. */
export function splitRows<T extends FoldRow>(rows: T[]): SplitRow<T>[] {
  const out: SplitRow<T>[] = [];
  let dels: T[] = [], adds: T[] = [];
  const flush = () => {
    for (let i = 0; i < Math.max(dels.length, adds.length); i++) out.push({ left: dels[i], right: adds[i] });
    dels = []; adds = [];
  };
  for (const row of rows) {
    if (row.type === 'del') dels.push(row);
    else if (row.type === 'add') adds.push(row);
    else {
      flush();
      if (row.type === 'fold') out.push({ fold: row as { type: 'fold'; count: number; start: number } });
      else out.push({ left: row, right: row });
    }
  }
  flush();
  return out;
}
