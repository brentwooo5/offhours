'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';

export interface Claim {
  id: number;
  club_id: number;
  club_name?: string | null;
  activity_id: number | null;
  activity_title: string;
  activity_title_en?: string | null;
  cost_detail_en?: string | null;
  activity_date: string;
  oa_number: string | null;
  total_cost: number;
  registered_count: number;
  actual_count: number;
  cost_detail: string | null;
  photos: string | null;
  status: string;
  submitter_email: string | null;
  created_at: string;
}

export interface BudgetClub { id: number; name: string; category: string; annual_budget: number; used: number; remaining: number; pending_count: number }
export interface ClubActivity { id: number; title: string; title_en?: string | null; start_time: string; end_time: string; status: string; registered_count: number; registration_start_time?: string | null; registration_deadline?: string | null }

export function parsePhotos(p: string | null): string[] {
  if (!p) return [];
  try { const a = JSON.parse(p); return Array.isArray(a) ? a.filter(Boolean) : [String(a)]; } catch { return p.split(',').map((s) => s.trim()).filter(Boolean); }
}

/** Receipt thumbnails + breakdown, shown when a claim row is expanded. */
export function ClaimDetail({ claim }: { claim: Claim }) {
  const { t } = useI18n();
  const photos = parsePhotos(claim.photos);
  return (
    <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', padding: '4px 0' }}>
      <div style={{ minWidth: 220, flex: '1 1 260px' }}>
        <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>{t('fCostDetail')}</div>
        <div style={{ fontSize: 14, whiteSpace: 'pre-wrap' }}>{claim.cost_detail || '—'}</div>
        {claim.submitter_email ? <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>{claim.submitter_email}</div> : null}
      </div>
      {photos.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {photos.map((src) => (
            <a key={src} href={src} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" style={{ width: 72, height: 72, objectFit: 'cover', display: 'block', background: '#EDEDED' }} />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
