/**
 * Bilingual content. Any text column `x` may have an optional English twin `x_en`
 * (activities.title_en, clubs.name_en, users.name_en, …). For English readers the API
 * answers with `x` replaced by `x_en` when one exists; the `_en` keys stay so editors can show them.
 * Editors ask for `?raw=1` to get the stored values untouched.
 */
export function localizeDeep<T>(value: T): T {
  if (Array.isArray(value)) return value.map(localizeDeep) as T;
  if (!value || typeof value !== 'object' || value instanceof Date) return value;
  const src = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(src)) out[k] = localizeDeep(v);
  for (const k of Object.keys(src)) {
    if (!k.endsWith('_en')) continue;
    const base = k.slice(0, -3);
    const en = src[k];
    if (base in src && typeof en === 'string' && en.trim() !== '') out[base] = en;
  }
  return out as T;
}

/** Re-serialise a JSON response with English content swapped in. Non-JSON responses pass through. */
export async function localizeResponse(res: Response): Promise<Response> {
  if (!(res.headers.get('content-type') ?? '').includes('application/json')) return res;
  const data = await res.clone().json().catch(() => undefined);
  if (data === undefined) return res;
  const headers = new Headers(res.headers);
  headers.delete('content-length');
  return new Response(JSON.stringify(localizeDeep(data)), { status: res.status, headers });
}
