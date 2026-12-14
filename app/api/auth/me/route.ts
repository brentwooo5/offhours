import { NextResponse } from 'next/server';
import { getViewer, handle } from '@/lib/session';

export const dynamic = 'force-dynamic';

/** Who am I, according to the session. Signed-out callers get a plain employee shape with user: null. */
export const GET = handle('GET /api/auth/me', async () => {
  const v = await getViewer();
  if (!v) return NextResponse.json({ user: null, role: 'employee', managedClubIds: [], managedClubs: [], isAdmin: false, isLeader: false });
  return NextResponse.json({
    user: { id: v.id, name: v.name, name_en: v.name_en, email: v.email, image: v.image },
    role: v.role, isAdmin: v.isAdmin, isLeader: v.isLeader,
    managedClubIds: v.managedClubIds, managedClubs: v.managedClubs,
  });
});
