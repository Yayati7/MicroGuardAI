/**
 * Client-side validation for optional code/config uploads (Advanced mode).
 * Mirrors the server-side rules in architectureservice (UploadValidator) — the server is authoritative.
 * Files are read as TEXT only; they are never executed or uploaded as binaries.
 */
export const ALLOWED_EXTENSIONS = [
  'java', 'kt', 'yml', 'yaml', 'properties', 'xml', 'json', 'gradle', 'kts',
  'toml', 'py', 'js', 'ts', 'conf', 'sql'
];
export const MAX_FILE_BYTES = 100 * 1024;
export const MAX_TOTAL_BYTES = 200 * 1024;
export const MAX_FILES = 5;

export interface UploadedFile { name: string; content: string; size: number; }

export function extensionOf(name: string): string {
  const i = name.lastIndexOf('.');
  return i < 0 ? '' : name.substring(i + 1).toLowerCase();
}

/** Returns an error message, or null when the file is acceptable. */
export function validateUpload(
  name: string, content: string, size: number, existing: UploadedFile[]
): string | null {
  const base = name.split(/[\\/]/).pop() || '';
  if (!base || base.startsWith('.')) return `${name}: hidden or unnamed files are not allowed`;
  const ext = extensionOf(base);
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return `${base}: file type ".${ext}" is not allowed (allowed: ${ALLOWED_EXTENSIONS.map(e => '.' + e).join(' ')})`;
  }
  if (size > MAX_FILE_BYTES) return `${base}: larger than ${MAX_FILE_BYTES / 1024} KB`;
  if (existing.length >= MAX_FILES) return `At most ${MAX_FILES} files may be attached`;
  if (existing.some(f => f.name === base)) return `${base}: already attached`;
  const total = existing.reduce((s, f) => s + f.size, 0) + size;
  if (total > MAX_TOTAL_BYTES) return `Total upload size exceeds ${MAX_TOTAL_BYTES / 1024} KB`;
  if (content.includes('\u0000') || content.includes('�')) {
    return `${base}: does not look like a UTF-8 text file`;
  }
  return null;
}
