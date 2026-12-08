import { diffLines, foldDiff, splitRows } from './diff';

describe('diffLines', () => {
  it('marks removed and added lines and keeps line numbers', () => {
    const d = diffLines('a\nb\nc\n', 'a\nB\nc\n')!;
    expect(d.map(l => l.type)).toEqual(['same', 'del', 'add', 'same']);
    expect(d[3]).toEqual({ type: 'same', text: 'c', oldNo: 3, newNo: 3 });
  });
});

describe('foldDiff and splitRows', () => {
  const before = Array.from({ length: 20 }, (_, i) => 'line' + i).join('\n');
  const after = before.replace('line10', 'changed');

  it('folds unchanged runs and can reopen one', () => {
    const lines = diffLines(before, after)!;
    const folded = foldDiff(lines, new Set());
    expect(folded.filter(r => r.type === 'fold').length).toBe(2);
    expect(foldDiff(lines, new Set([0])).filter(r => r.type === 'fold').length).toBe(1);
  });

  it('places a removed line beside its replacement', () => {
    const row = splitRows(diffLines(before, after)!).find(r => r.left?.type === 'del');
    expect(row?.right?.type).toBe('add');
  });
});
