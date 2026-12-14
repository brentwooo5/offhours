'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n';
import { useViewer, type ViewerInfo } from '@/lib/useViewer';
import { Gate, ManageHeader, type TabDef } from '@/app/components/manage/ui';

const TABS: TabDef[] = [
  { href: '/leader', label: 'tabActivities', exact: true },
  { href: '/leader/budget', label: 'tabExpenses' },
];

/** Gate + title + tabs for the leader console. Children get the signed-in viewer. */
export default function LeaderFrame({ actions, children }: { actions?: (v: ViewerInfo) => React.ReactNode; children: (v: ViewerInfo) => React.ReactNode }) {
  const { t, lang } = useI18n();
  const viewer = useViewer();
  const sub = viewer.isAdmin
    ? t('allClubsAdmin')
    : viewer.managedClubs.length > 0 ? t('youRun', { names: viewer.managedClubs.map((c) => c.name).join(lang === 'en' ? ', ' : '、') }) : null;
  return (
    <Gate viewer={viewer} need="manager">
      <div className="wrap">
        <ManageHeader title={t('mgManage')} sub={sub} tabs={TABS} actions={actions?.(viewer)} />
        <div className="mg-body" key={viewer.user?.id}>{children(viewer)}</div>
      </div>
    </Gate>
  );
}
