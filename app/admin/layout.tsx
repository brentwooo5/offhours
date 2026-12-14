'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { useViewer } from '@/lib/useViewer';
import { Gate, ManageHeader, type TabDef } from '@/app/components/manage/ui';

const TABS: TabDef[] = [
  { href: '/admin', label: 'tabOverview', exact: true },
  { href: '/admin/clubs', label: 'tabClubs' },
  { href: '/admin/budget', label: 'tabBudgets' },
  { href: '/admin/blacklist', label: 'tabBlacklist' },
  { href: '/admin/banners', label: 'tabAnnouncements' },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const viewer = useViewer();
  return (
    <Gate viewer={viewer} need="admin">
      <div className="wrap">
        <ManageHeader title={t('mgAdmin')} tabs={TABS} />
        <div className="mg-body" key={viewer.user?.id}>{children}</div>
      </div>
    </Gate>
  );
}
