import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { autoConfirmRegistrations } from '@/db/rules';
import { getViewer, handle, HttpError } from '@/lib/session';
import { E } from '@/lib/errors';

export const dynamic = 'force-dynamic';

/** Settles every activity past its sign-up deadline. Called by Vercel Cron (Bearer CRON_SECRET) or an admin. */
async function run(request: NextRequest) {
  const db = await getDb();
  const secret = process.env.CRON_SECRET;
  const bearer = request.headers.get('authorization');
  const fromCron = !!secret && bearer === `Bearer ${secret}`;
  if (!fromCron && !(await getViewer(db))?.isAdmin) throw new HttpError(401, E.signIn);
  await autoConfirmRegistrations(db);
  return NextResponse.json({ ok: true, time: new Date().toISOString() });
}

export const GET = handle('confirm-registrations', run);
export const POST = handle('confirm-registrations', run);
