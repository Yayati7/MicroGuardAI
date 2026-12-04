import { describe, it, expect } from 'vitest';
import { validateUpload, MAX_FILE_BYTES, UploadedFile } from './upload-validation';

describe('validateUpload', () => {
  it('accepts a normal yaml file', () => {
    expect(validateUpload('application.yml', 'a: b', 4, [])).toBeNull();
  });
  it('rejects executables and archives', () => {
    expect(validateUpload('run.exe', 'x', 1, [])).toContain('not allowed');
    expect(validateUpload('a.jar', 'x', 1, [])).toContain('not allowed');
    expect(validateUpload('deploy.sh', 'x', 1, [])).toContain('not allowed');
  });
  it('rejects .env files and hidden files', () => {
    expect(validateUpload('.env', 'K=V', 3, [])).not.toBeNull();
  });
  it('rejects oversized and binary content', () => {
    expect(validateUpload('A.java', 'x', MAX_FILE_BYTES + 1, [])).toContain('larger');
    expect(validateUpload('A.java', 'a\u0000b', 3, [])).toContain('UTF-8');
  });
  it('enforces count and duplicates', () => {
    const files: UploadedFile[] = Array.from({ length: 5 }, (_, i) => ({ name: `f${i}.java`, content: '', size: 1 }));
    expect(validateUpload('g.java', 'x', 1, files)).toContain('At most');
    expect(validateUpload('f0.java', 'x', 1, files.slice(0, 2))).toContain('already');
  });
});
