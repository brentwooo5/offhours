'use client';

import React, { useEffect, useState } from 'react';
import { App, DatePicker, Drawer, Form, Input, InputNumber, Select, Switch, Upload } from 'antd';
import { type Dayjs } from 'dayjs';
import { fromPicker, toPicker } from '@/lib/tz-picker';
import { useI18n } from '@/lib/i18n';
import type { ViewerInfo } from '@/lib/useViewer';

export const CATEGORIES = ['运动', '兴趣', '户外', '益智', '亲子'];
export const CITIES = ['上海', '北京', '深圳', '线上'];

export interface EditableActivity {
  id: number;
  title: string;
  category: string;
  location: string;
  address?: string | null;
  start_time: string;
  end_time: string;
  capacity: number;
  description: string;
  organizer_name: string;
  status: string;
  cancel_deadline_hours: number;
  allow_transfer: number;
  registration_mode: string;
  club_id?: number | null;
  intern_quota?: number | null;
  registration_start_time?: string | null;
  registration_deadline?: string | null;
  cover_image?: string | null;
  title_en?: string | null;
  description_en?: string | null;
  address_en?: string | null;
  organizer_name_en?: string | null;
}

export interface ClubOption { id: number; name: string; location: string }

interface Values {
  title: string; category: string; club_id?: number | null; organizer_name: string; description?: string;
  location: string; address?: string;
  title_en?: string; description_en?: string; address_en?: string; organizer_name_en?: string;
  registration_start_time?: Dayjs | null; registration_deadline?: Dayjs | null; start_time: Dayjs; end_time: Dayjs;
  registration_mode?: string; capacity?: number; intern_quota?: number; allow_transfer?: boolean; cancel_deadline_hours: number;
}

/** Create or edit an activity. Publishes, or saves as a draft. */
export default function ActivityEditor({ open, activity, clubs, viewer, onClose, onSaved }: {
  open: boolean; activity: EditableActivity | null; clubs: ClubOption[]; viewer: ViewerInfo;
  onClose: () => void; onSaved: () => void;
}) {
  const { t, cat, city } = useI18n();
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  // Mounted fresh (keyed) for every open. When editing, load the stored text (?raw=1): the list
  // shows English titles to English readers, and saving those would overwrite the original.
  const [raw, setRaw] = useState<EditableActivity | null>(null);
  const [cover, setCover] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [limit, setLimit] = useState(false);
  const [saving, setSaving] = useState<'draft' | 'publish' | null>(null);

  useEffect(() => {
    if (!activity) return;
    let cancelled = false;
    fetch(`/api/activities/${activity.id}?raw=1`).then((r) => r.json()).then((d) => {
      if (cancelled || !d.activity) return;
      setRaw(d.activity);
      setCover(d.activity.cover_image ?? null);
      setLimit(d.activity.capacity > 0);
    }).catch(() => message.error(t('loadFailed')));
    return () => { cancelled = true; };
  }, [activity, message, t]);

  const initialValues = (a: EditableActivity | null): Partial<Values> => {
    if (a) {
      return {
        ...a,
        club_id: a.club_id ?? undefined,
        address: a.address ?? undefined,
        title_en: a.title_en ?? undefined, description_en: a.description_en ?? undefined,
        address_en: a.address_en ?? undefined, organizer_name_en: a.organizer_name_en ?? undefined,
        intern_quota: a.intern_quota ?? 0,
        registration_start_time: a.registration_start_time ? toPicker(a.registration_start_time) : null,
        registration_deadline: a.registration_deadline ? toPicker(a.registration_deadline) : null,
        start_time: toPicker(a.start_time),
        end_time: toPicker(a.end_time),
        allow_transfer: a.allow_transfer === 1,
      };
    }
    const club = !viewer.isAdmin ? clubs[0] : undefined; // leaders start in their own club
    return {
      club_id: club?.id, location: club ? club.location.split(',')[0] : undefined,
      organizer_name: viewer.user?.name ?? '',
      cancel_deadline_hours: 24, allow_transfer: true, registration_mode: 'first_come', intern_quota: 0,
    };
  };

  const submit = async (asDraft: boolean) => {
    let values: Values;
    try {
      values = asDraft
        ? { ...form.getFieldsValue(true), ...(await form.validateFields(['title', 'category', 'location', 'start_time', 'end_time'])) }
        : await form.validateFields();
    } catch { return; }

    const regStart = values.registration_start_time ?? null;
    const regEnd = values.registration_deadline ?? null;
    const { start_time: start, end_time: end } = values;
    if (regStart && regEnd && regStart.isAfter(regEnd)) return message.error(t('errRegOrder'));
    if (regEnd && regEnd.isAfter(start)) return message.error(t('errRegBeforeStart'));
    if (regStart && regStart.isAfter(start)) return message.error(t('errOpenBeforeStart'));
    if (!start.isBefore(end)) return message.error(t('errStartEnd'));

    const capacity = limit ? Number(values.capacity ?? 0) : 0;
    const intern = limit ? Math.min(capacity, Number(values.intern_quota ?? 0)) : 0;
    const payload = {
      title: values.title, category: values.category, club_id: values.club_id ?? null, organizer_name: values.organizer_name,
      description: values.description ?? '', location: values.location, address: values.address ?? null,
      title_en: values.title_en ?? null, description_en: values.description_en ?? null,
      address_en: values.address_en ?? null, organizer_name_en: values.organizer_name_en ?? null,
      status: asDraft ? 'draft' : 'published',
      // Times are picked in China time (lib/tz-picker.ts).
      registration_start_time: regStart ? fromPicker(regStart) : null,
      registration_deadline: regEnd ? fromPicker(regEnd) : null,
      start_time: fromPicker(start), end_time: fromPicker(end),
      capacity, intern_quota: intern, non_intern_quota: Math.max(0, capacity - intern),
      registration_mode: limit ? values.registration_mode || 'first_come' : 'first_come',
      allow_transfer: limit ? (values.allow_transfer ? 1 : 0) : 0,
      cancel_deadline_hours: values.cancel_deadline_hours,
      cover_image: cover,
    };

    setSaving(asDraft ? 'draft' : 'publish');
    try {
      const res = await fetch(activity ? `/api/activities/${activity.id}` : '/api/activities', {
        method: activity ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return message.error(data.error || t('failed'));
      message.success(asDraft ? t('draftSaved') : activity ? t('saved') : t('created'));
      onSaved();
    } finally {
      setSaving(null);
    }
  };

  const clubOptions = clubs.map((c) => ({ value: c.id, label: c.name }));
  const leaderLocked = !viewer.isAdmin && clubs.length === 1;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size={640}
      title={activity ? t('editActivity') : t('newActivity')}
      destroyOnHidden
      footer={
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={() => submit(true)} disabled={!!saving}>{saving === 'draft' ? t('loading') : t('saveDraft')}</button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn" onClick={onClose}>{t('cancel')}</button>
            <button type="button" className="btn btn-primary" onClick={() => submit(false)} disabled={!!saving}>
              {saving === 'publish' ? t('loading') : activity?.status === 'published' ? t('saveChanges') : t('publish')}
            </button>
          </div>
        </div>
      }
    >
      {activity && !raw ? <div className="skel" style={{ height: 480 }} /> : <Form
        form={form}
        initialValues={initialValues(raw)}
        layout="vertical"
        requiredMark={false}
        onValuesChange={(changed: Partial<Values>) => {
          if (changed.club_id !== undefined) {
            const club = clubs.find((c) => c.id === changed.club_id);
            if (club) form.setFieldValue('location', club.location.split(',')[0]);
          }
        }}
      >
        <section className="form-sec">
          <h3>{t('secBasics')}</h3>
          <Form.Item name="title" label={t('fTitle')} rules={[{ required: true, message: t('fTitleReq') }]}>
            <Input maxLength={80} />
          </Form.Item>
          <div className="form-grid">
            <Form.Item name="category" label={t('fCategory')} rules={[{ required: true, message: t('fCategoryReq') }]}>
              <Select options={CATEGORIES.map((c) => ({ value: c, label: cat(c) }))} />
            </Form.Item>
            <Form.Item name="club_id" label={t('fClub')}>
              <Select options={clubOptions} allowClear={viewer.isAdmin} disabled={leaderLocked} placeholder={t('fNoClub')} />
            </Form.Item>
          </div>
          <Form.Item name="organizer_name" label={t('fOrganizer')} rules={[{ required: true, message: t('fOrganizerReq') }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label={t('fDescription')}>
            <Input.TextArea rows={4} placeholder={t('fDescriptionPh')} />
          </Form.Item>
          <Form.Item label={t('fCover')} extra={t('fCoverHelp')}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              {cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cover} alt="" style={{ width: 160, aspectRatio: '16 / 9', objectFit: 'cover', display: 'block', background: '#EDEDED' }} />
              ) : null}
              <Upload
                accept="image/jpeg,image/png,image/webp,image/gif"
                showUploadList={false}
                customRequest={async ({ file, onSuccess, onError }) => {
                  setUploading(true);
                  try {
                    const fd = new FormData();
                    fd.append('file', file as Blob);
                    const res = await fetch('/api/upload', { method: 'POST', body: fd });
                    const data = await res.json();
                    if (res.ok) { setCover(data.url); onSuccess?.(data); }
                    else { onError?.(new Error(data.error)); message.error(data.error || t('uploadFailed')); }
                  } catch (e) { onError?.(e as Error); message.error(t('uploadFailed')); }
                  finally { setUploading(false); }
                }}
              >
                <button type="button" className="btn btn-sm" disabled={uploading}>{uploading ? t('loading') : cover ? t('fCoverReplace') : t('fCoverUpload')}</button>
              </Upload>
              {cover ? <button type="button" className="btn-link btn-link-danger" onClick={() => setCover(null)}>{t('remove')}</button> : null}
            </div>
          </Form.Item>
        </section>

        <section className="form-sec">
          <h3>{t('secWhere')}</h3>
          <div className="form-grid">
            <Form.Item name="location" label={t('fCity')} rules={[{ required: true, message: t('fCityReq') }]}>
              <Select options={CITIES.map((c) => ({ value: c, label: city(c) }))} />
            </Form.Item>
            <Form.Item name="address" label={t('fAddress')}>
              <Input placeholder={t('fAddressPh')} />
            </Form.Item>
          </div>
        </section>

        <section className="form-sec">
          <h3>{t('secWhen')}</h3>
          <p className="form-note">{t('fTimeOrder')}</p>
          <div className="form-grid">
            <Form.Item name="registration_start_time" label={t('fRegOpens')}>
              <DatePicker showTime={{ format: 'HH:mm' }} format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} placeholder={t('fRegOpensPh')} />
            </Form.Item>
            <Form.Item name="registration_deadline" label={t('fRegCloses')}>
              <DatePicker showTime={{ format: 'HH:mm' }} format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} placeholder={t('fRegClosesPh')} />
            </Form.Item>
            <Form.Item name="start_time" label={t('fStart')} rules={[{ required: true, message: t('fStartReq') }]}>
              <DatePicker showTime={{ format: 'HH:mm' }} format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="end_time" label={t('fEnd')} rules={[{ required: true, message: t('fEndReq') }]}>
              <DatePicker showTime={{ format: 'HH:mm' }} format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} />
            </Form.Item>
          </div>
          <Form.Item name="cancel_deadline_hours" label={t('fCancelHours')} rules={[{ required: true }]}>
            <InputNumber min={0} max={720} style={{ width: 200 }} suffix={t('fHours')} />
          </Form.Item>
        </section>

        <section className="form-sec">
          <h3>{t('secSpots')}</h3>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: limit ? 16 : 4, cursor: 'pointer' }}>
            <Switch checked={limit} onChange={setLimit} />
            <span style={{ fontWeight: 500 }}>{t('fLimit')}</span>
          </label>
          {!limit ? <p className="form-note" style={{ marginTop: 4 }}>{t('fLimitOff')}</p> : (
            <>
              <div className="form-grid">
                <Form.Item name="capacity" label={t('fCapacity')} rules={[{ required: true, message: t('fCapacityReq') }]}>
                  <InputNumber min={1} max={9999} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name="intern_quota" label={t('fIntern')} rules={[{ required: true, message: t('fInternReq') }]}>
                  <InputNumber min={0} max={9999} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name="registration_mode" label={t('fMode')}>
                  <Select options={[{ value: 'first_come', label: t('modeFirstCome') }, { value: 'lottery', label: t('modeLottery') }]} />
                </Form.Item>
                <Form.Item name="allow_transfer" label={t('fTransfer')} valuePropName="checked">
                  <Switch />
                </Form.Item>
              </div>
            </>
          )}
        </section>

        <section className="form-sec">
          <h3>{t('secEnglish')}</h3>
          <p className="form-note">{t('secEnglishHelp')}</p>
          <Form.Item name="title_en" label={t('fTitleEn')}><Input maxLength={100} /></Form.Item>
          <Form.Item name="description_en" label={t('fDescriptionEn')}><Input.TextArea rows={3} /></Form.Item>
          <div className="form-grid">
            <Form.Item name="address_en" label={t('fAddressEn')}><Input /></Form.Item>
            <Form.Item name="organizer_name_en" label={t('fOrganizerEn')}><Input /></Form.Item>
          </div>
        </section>
      </Form>}
    </Drawer>
  );
}
