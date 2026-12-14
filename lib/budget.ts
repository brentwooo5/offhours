/** "a.jpg, b.jpg" (old form input) or an array → JSON array string. */
export function photosJson(p: unknown): string | null {
  const arr = Array.isArray(p) ? p : typeof p === 'string' && p.trim() && !p.trim().startsWith('[') ? p.split(',') : null;
  if (typeof p === 'string' && p.trim().startsWith('[')) return p;
  return arr ? JSON.stringify(arr.map((s) => String(s).trim()).filter(Boolean)) : null;
}
