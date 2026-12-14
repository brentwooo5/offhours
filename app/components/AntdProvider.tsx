'use client';

import React from 'react';
import { ConfigProvider, App } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import enUS from 'antd/locale/en_US';
import { useI18n } from '@/lib/i18n';

const FONT = "Inter, 'PingFang SC', 'Noto Sans SC', 'Microsoft YaHei', system-ui, sans-serif";

export default function AntdProvider({ children }: { children: React.ReactNode }) {
  const { lang } = useI18n();
  return (
    <ConfigProvider
      locale={lang === 'zh' ? zhCN : enUS}
      theme={{
        token: {
          colorPrimary: '#C2410C',
          colorLink: '#111111',
          colorLinkHover: '#C2410C',
          colorText: '#111111',
          colorTextSecondary: '#5C5C5C',
          colorBorder: '#D0D0D0',
          colorBorderSecondary: '#E4E4E4',
          colorBgLayout: '#FFFFFF',
          colorError: '#B42318',
          colorWarning: '#B54708',
          colorSuccess: '#16794A',
          borderRadius: 2,
          borderRadiusLG: 2,
          borderRadiusSM: 2,
          fontFamily: FONT,
          controlHeight: 40,
        },
        components: {
          Button: { primaryColor: '#ffffff', fontWeight: 600, defaultBorderColor: '#111111' },
          Card: { boxShadowTertiary: 'none' },
          Table: { headerBg: '#F7F7F7' },
        },
      }}
    >
      <App>{children}</App>
    </ConfigProvider>
  );
}
