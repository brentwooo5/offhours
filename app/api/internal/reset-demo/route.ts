import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { resetDemo } from '@/db/seed';
import { handle, HttpError } from '@/lib/session';
import { E } from '@/lib/errors';
import { isPublicDemo } from '@/lib/demo';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Public demo only: put the demo data back (anyone can sign in as admin there) and move its dates
 * up to today, so "this week" never goes stale. Called nightly by Vercel Cron with Bearer CRON_SECRET.
 */
export const GET = handle('reset-demo', async (request: NextRequest) => {
  if (!isPublicDemo()) throw new HttpError(404, E.notFound);
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) throw new HttpError(401, E.signIn);
  const t0 = Date.now();
  await resetDemo(await getDb());
  return NextResponse.json({ ok: true, ms: Date.now() - t0 });
});
