import { NextRequest } from 'next/server';
import { createAvatar } from '@dicebear/core';
import { notionistsNeutral } from '@dicebear/collection';

/** Deterministic illustrated avatar for a seed (DiceBear "Notionists Neutral", CC0). No real faces. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ seed: string }> }) {
  const seed = decodeURIComponent((await params).seed).slice(0, 64);
  const svg = createAvatar(notionistsNeutral, { seed, backgroundColor: ['f2f2f2'] }).toString();
  return new Response(svg, {
    headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=31536000, immutable' },
  });
}
