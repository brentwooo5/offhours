'use client';

import React, { useRef, useState } from 'react';
import { App, Drawer, Form, Input, InputNumber, Popconfirm, Switch, Upload } from 'antd';
import ReactCrop, { centerCrop, makeAspectCrop, type Crop, type PixelCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { useI18n } from '@/lib/i18n';
import { useFetch } from '@/lib/useFetch';
import { EmptyNote, Pill } from '@/app/components/manage/ui';

interface Banner { id: number; title: string | null; title_en: string | null; image_url: string; image_url_en: string | null; link_url: string | null; sort_order: number; enabled: number }

const ASPECT = 16 / 5;

export default function AdminBanners() {
  const { t, lang } = useI18n();
  const { message } = App.useApp();
  const list = useFetch<Banner[]>('/api/banners?raw=1', (j) => (j as { banners?: Banner[] }).banners ?? [], []);
  const [editor, setEditor] = useState<{ open: boolean; banner: Banner | null; n: number }>({ open: false, banner: null, n: 0 });

  const patch = async (b: Banner, body: Partial<Banner>) => {
    const res = await fetch(`/api/banners/${b.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return message.error(d.error || t('failed'));
    list.reload();
  };

  const remove = async (b: Banner) => {
    const res = await fetch(`/api/banners/${b.id}`, { method: 'DELETE' });
    if (!res.ok) return message.error(t('failed'));
    message.success(t('deleted'));
    list.reload();
  };

  const banners = list.data;
  const openNew = () => setEditor((e) => ({ open: true, banner: null, n: e.n + 1 }));

  return (
    <>
      <div className="mg-toolbar">
        <p className="muted" style={{ fontSize: 14, margin: 0, maxWidth: 560 }}>{t('annHelp')}</p>
        <span className="grow" />
        <button type="button" className="btn btn-primary" onClick={openNew}>{t('newAnnouncement')}</button>
      </div>

      {list.loading ? <div className="skel" style={{ height: 160 }} /> : banners.length === 0 ? (
        <EmptyNote action={<button type="button" className="btn btn-primary" onClick={openNew}>{t('newAnnouncement')}</button>}>{t('annEmpty')}</EmptyNote>
      ) : (
        <ol className="ann-list">
          {banners.map((b) => (
            <li key={b.id} className={b.enabled ? '' : 'row-off'}>
              <span className="num ann-order">{b.sort_order}</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={(lang === 'en' && b.image_url_en) || b.image_url} alt="" className="ann-img" />
              <div className="ann-body">
                <div className="cell-title">{(lang === 'en' && b.title_en) || b.title || '—'}</div>
                <div className="cell-meta" style={{ wordBreak: 'break-all' }}>{b.link_url || '—'}</div>
                <div style={{ marginTop: 8 }}><Pill tone={b.enabled ? 'ok' : 'muted'}>{b.enabled ? t('annShown') : t('annHidden')}</Pill></div>
              </div>
              <div className="ann-actions">
                <Switch size="small" checked={b.enabled === 1} onChange={(on) => patch(b, { enabled: on ? 1 : 0 })} aria-label={t('fAnnEnabled')} />
                <button type="button" className="btn-link" onClick={() => setEditor((e) => ({ open: true, banner: b, n: e.n + 1 }))}>{t('edit')}</button>
                <Popconfirm title={t('confirmDeleteAnn')} okText={t('del')} cancelText={t('cancel')} okButtonProps={{ danger: true }} onConfirm={() => remove(b)}>
                  <button type="button" className="btn-link btn-link-danger">{t('del')}</button>
                </Popconfirm>
              </div>
            </li>
          ))}
        </ol>
      )}

      <style>{`
        .ann-list { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--ink); }
        .ann-list li { display: grid; grid-template-columns: 40px 256px minmax(0, 1fr) auto; gap: 20px; align-items: center; padding: 16px 0; border-bottom: 1px solid var(--rule); }
        .ann-order { font-size: 20px; font-weight: 600; font-family: var(--font-display); }
        .ann-img { width: 256px; aspect-ratio: 16 / 5; object-fit: cover; display: block; background: #EDEDED; }
        .ann-actions { display: flex; align-items: center; gap: 16px; }
        @media (max-width: 760px) {
          .ann-list li { grid-template-columns: 32px minmax(0, 1fr); }
          .ann-img { width: 100%; grid-column: 2; }
          .ann-body, .ann-actions { grid-column: 2; }
        }
      `}</style>

      <BannerEditor key={editor.n} open={editor.open} banner={editor.banner} nextOrder={Math.max(0, ...banners.map((b) => b.sort_order)) + 1}
        onClose={() => setEditor((e) => ({ ...e, open: false }))}
        onSaved={() => { setEditor((e) => ({ ...e, open: false })); list.reload(); }} />
    </>
  );
}

function cropToBlob(img: HTMLImageElement, c: PixelCrop): Promise<Blob | null> {
  const sx = img.naturalWidth / img.width, sy = img.naturalHeight / img.height;
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(c.width * sx);
  canvas.height = Math.floor(c.height * sy);
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.drawImage(img, c.x * sx, c.y * sy, c.width * sx, c.height * sy, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
}

interface BannerValues { title?: string; title_en?: string; link_url?: string; sort_order: number; enabled: boolean }

function BannerEditor({ open, banner, nextOrder, onClose, onSaved }: { open: boolean; banner: Banner | null; nextOrder: number; onClose: () => void; onSaved: () => void }) {
  const { t } = useI18n();
  const { message } = App.useApp();
  const [form] = Form.useForm<BannerValues>();
  const [imageUrl, setImageUrl] = useState<string | null>(banner?.image_url ?? null);
  const [source, setSource] = useState<string | null>(null); // local image being cropped
  const [crop, setCrop] = useState<Crop>();
  const [done, setDone] = useState<PixelCrop>();
  const [busy, setBusy] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const [initialValues] = useState<BannerValues>(() => ({
    title: banner?.title ?? '', title_en: banner?.title_en ?? '', link_url: banner?.link_url ?? '', sort_order: banner?.sort_order ?? nextOrder, enabled: banner ? banner.enabled === 1 : true,
  }));

  const pickFile = (file: File) => {
    if (source) URL.revokeObjectURL(source);
    setSource(URL.createObjectURL(file));
    setCrop(undefined);
    return false; // handled locally; uploaded after cropping
  };

  const applyCrop = async () => {
    if (!imgRef.current || !done?.width) return;
    setBusy(true);
    try {
      const blob = await cropToBlob(imgRef.current, done);
      if (!blob) return message.error(t('uploadFailed'));
      const fd = new FormData();
      fd.append('file', new File([blob], 'announcement.jpg', { type: 'image/jpeg' }));
      const res = await fetch('/api/upload', { method: 'POST', body: fd });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return message.error(d.error || t('uploadFailed'));
      setImageUrl(d.url);
      if (source) URL.revokeObjectURL(source);
      setSource(null);
    } finally { setBusy(false); }
  };

  const submit = async () => {
    let v: BannerValues;
    try { v = await form.validateFields(); } catch { return; }
    if (!imageUrl) return message.error(t('imageNeeded'));
    setBusy(true);
    try {
      const body = { title: v.title || null, title_en: v.title_en || null, link_url: v.link_url || null, sort_order: v.sort_order ?? 0, enabled: v.enabled ? 1 : 0, image_url: imageUrl };
      const res = await fetch(banner ? `/api/banners/${banner.id}` : '/api/banners', { method: banner ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return message.error(d.error || t('failed'));
      message.success(banner ? t('saved') : t('created'));
      onSaved();
    } finally { setBusy(false); }
  };

  return (
    <Drawer open={open} onClose={onClose} size={640} title={banner ? t('editAnnouncement') : t('newAnnouncement')}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn" onClick={onClose}>{t('cancel')}</button>
          <button type="button" className="btn btn-primary" onClick={submit} disabled={busy || !!source}>{busy ? t('loading') : banner ? t('saveChanges') : t('publish')}</button>
        </div>
      }>
      <Form form={form} layout="vertical" requiredMark={false} initialValues={initialValues}>
        <Form.Item label={t('fAnnImage')} extra={source ? t('cropHelp') : t('fAnnImageHelp')} required>
          {source ? (
            <div>
              <ReactCrop crop={crop} onChange={(_, pc) => setCrop(pc)} onComplete={setDone} aspect={ASPECT} keepSelection minWidth={80}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img ref={imgRef} src={source} alt={t('cropTitle')} style={{ maxWidth: '100%', display: 'block' }}
                  onLoad={(e) => {
                    const { width, height } = e.currentTarget;
                    const c = centerCrop(makeAspectCrop({ unit: '%', width: 100 }, ASPECT, width, height), width, height);
                    setCrop(c);
                    setDone({ unit: 'px', x: (c.x / 100) * width, y: (c.y / 100) * height, width: (c.width / 100) * width, height: (c.height / 100) * height });
                  }} />
              </ReactCrop>
              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <button type="button" className="btn btn-sm btn-primary" onClick={applyCrop} disabled={busy}>{busy ? t('loading') : t('cropApply')}</button>
                <button type="button" className="btn btn-sm" onClick={() => { URL.revokeObjectURL(source); setSource(null); }}>{t('cancel')}</button>
              </div>
            </div>
          ) : (
            <div>
              {imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={imageUrl} alt="" style={{ width: '100%', aspectRatio: '16 / 5', objectFit: 'cover', display: 'block', background: '#EDEDED', marginBottom: 12 }} />
              ) : null}
              <Upload.Dragger accept="image/jpeg,image/png,image/webp" showUploadList={false} beforeUpload={pickFile} style={{ padding: imageUrl ? 0 : 16 }}>
                <span style={{ fontSize: 14 }}>{imageUrl ? t('replaceImage') : t('dropImage')}</span>
              </Upload.Dragger>
            </div>
          )}
        </Form.Item>
        <Form.Item name="title" label={t('fAnnTitle')}><Input maxLength={60} /></Form.Item>
        <Form.Item name="title_en" label={t('fAnnTitleEn')} extra={t('secEnglishHelp')}><Input maxLength={80} /></Form.Item>
        <Form.Item name="link_url" label={t('fAnnLink')} rules={[{ pattern: /^(\/|https?:\/\/)/, message: t('fAnnLinkPh') }]}><Input placeholder={t('fAnnLinkPh')} /></Form.Item>
        <div className="form-grid">
          <Form.Item name="sort_order" label={t('fAnnOrder')}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="enabled" label={t('fAnnEnabled')} valuePropName="checked"><Switch /></Form.Item>
        </div>
      </Form>
    </Drawer>
  );
}
