import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';
import { handle, HttpError, requireViewer } from '@/lib/session';
import { E } from '@/lib/errors';
import { isPublicDemo } from '@/lib/demo';

export const dynamic = 'force-dynamic';

const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
const MAX_MB = 5;

/** Image upload for leaders/admins (covers, banners, receipts). Vercel Blob when configured, else public/uploads. */
export const POST = handle('POST /api/upload', async (request: NextRequest) => {
  const v = await requireViewer();
  if (!v.isAdmin && !v.isLeader) throw new HttpError(403, E.forbidden);
  // Everyone can be admin in the public demo; don't turn it into a free image host.
  if (isPublicDemo()) throw new HttpError(403, E.demoNoUploads);

  const file = (await request.formData()).get('file');
  if (!(file instanceof File)) throw new HttpError(400, E.noFile);
  const ext = TYPES[file.type];
  if (!ext) throw new HttpError(400, E.badFileType);
  if (file.size > MAX_MB * 1024 * 1024) throw new HttpError(400, E.fileTooBig(MAX_MB));

  // Extension comes from the checked MIME type, never from the client's filename.
  const name = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const { put } = await import('@vercel/blob');
    const blob = await put(`uploads/${name}`, file, { access: 'public', contentType: file.type });
    return NextResponse.json({ url: blob.url });
  }

  const dir = path.join(process.cwd(), 'public', 'uploads');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
  return NextResponse.json({ url: `/uploads/${name}` });
});
