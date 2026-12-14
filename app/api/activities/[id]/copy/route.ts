import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getDb } from '@/db';
import { activities } from '@/db/schema';
import { handle, num, requireActivityManager } from '@/lib/session';
import { requestLang } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export const POST = handle('POST /api/activities/[id]/copy', async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const db = await getDb();
  const { activity: a } = await requireActivityManager(db, num((await params).id));
  // Copy everything a leader configured (club, quotas, mode, cover); the copy starts as a draft with its own check-in code.
  const omit = new Set(['id', 'created_at', 'checkin_token', 'registered_count']);
  const rest = Object.fromEntries(Object.entries(a).filter(([k]) => !omit.has(k))) as Omit<typeof a, 'id' | 'created_at' | 'checkin_token' | 'registered_count'>;
  const [activity] = await db.insert(activities).values({
    ...rest,
    title: requestLang(req) === 'en' && !a.title_en ? `${a.title} (copy)` : `${a.title}（副本）`,
    title_en: a.title_en ? `${a.title_en} (copy)` : null,
    status: 'draft',
    checkin_token: crypto.randomBytes(16).toString('hex'),
  }).returning();
  return NextResponse.json({ activity }, { status: 201 });
});
