'use client';

import React, { createContext, useContext, useEffect } from 'react';
import { setStored, useStored } from './storage';
import { syncIdentity } from './identity';
import { MANAGE_DICT } from './i18n-manage';

export type Lang = 'zh' | 'en';

const BASE_DICT = {
  // brand + nav
  brand: { zh: '下班搭子', en: 'Offhours' },
  navDiscover: { zh: '发现', en: 'Discover' },
  navClubs: { zh: '社团', en: 'Clubs' },
  navManage: { zh: '管理', en: 'Manage' },
  navDashboard: { zh: '数据看板', en: 'Dashboard' },
  switchUser: { zh: '切换身份', en: 'Switch' },
  signIn: { zh: '登录', en: 'Sign in' },
  signOut: { zh: '退出登录', en: 'Sign out' },
  signinTitle: { zh: '登录下班搭子', en: 'Sign in to Offhours' },
  signinPublicDemo: { zh: '这是公开演示站，人人都能用管理员身份。你的改动每晚 4 点（北京时间）会被重置。', en: 'This is a public demo and anyone can sign in as admin. Changes reset every night at 04:00 China time.' },
  signinLead: { zh: '这是一个演示站点。选一个身份进去看看：每个身份能看到和能做的事情不一样。', en: 'This is a demo. Pick a persona to look around — each one sees and can do different things.' },
  personaMember: { zh: '员工', en: 'Member' },
  personaMemberDesc: { zh: '浏览活动、报名、取消、转让名额，查看自己的出勤记录。', en: 'Browse, sign up, cancel or hand over a spot, see your attendance.' },
  personaLeader: { zh: '社长', en: 'Club leader' },
  personaLeaderDesc: { zh: '管理自己社团的活动和报名名单，抽签、代报名、提交报销。', en: 'Run your club: activities, sign-up lists, draws, proxy sign-ups, expense claims.' },
  personaAdmin: { zh: '管理员', en: 'Admin' },
  personaAdminDesc: { zh: '全部社团、数据看板、预算、黑名单和首页公告。', en: 'Every club, the dashboard, budgets, the blacklist and announcements.' },
  signinAs: { zh: '以此身份进入', en: 'Continue as {name}' },
  signinGithub: { zh: '用 GitHub 登录', en: 'Continue with GitHub' },
  signinOr: { zh: '或者', en: 'or' },
  signinCurrent: { zh: '当前登录：{name}', en: 'Signed in as {name}' },
  signinFailed: { zh: '登录失败，请重试', en: 'Sign-in failed. Try again.' },
  signinNeeded: { zh: '请先登录', en: 'Please sign in first' },
  profile: { zh: '我的', en: 'Profile' },

  // discover
  weekOf: { zh: '本周 · {date}起', en: 'Week of {date}' },
  heroTitle1: { zh: '下班后，', en: 'After work,' },
  heroTitle2: { zh: '这周去哪。', en: 'this week.' },
  statOpen: { zh: '正在报名', en: 'open for sign-up' },
  statSoon: { zh: '即将开放', en: 'opening soon' },
  statClubs: { zh: '个活跃社团', en: 'active clubs' },
  allCities: { zh: '全部地区', en: 'All cities' },
  allTypes: { zh: '全部类型', en: 'All types' },
  noActivities: { zh: '暂时没有符合条件的活动。换个城市或类型看看？', en: 'Nothing matches these filters. Try another city or type.' },
  pastActivities: { zh: '已结束的活动', en: 'Past activities' },
  showPast: { zh: '显示 {n} 个已结束的活动', en: 'Show {n} past activities' },
  hidePast: { zh: '收起已结束的活动', en: 'Hide past activities' },
  yourNext: { zh: '我的下一场', en: 'Your next' },
  nothingBooked: { zh: '还没有报名。挑一个活动试试吧。', en: 'Nothing booked yet. Pick something from the list.' },
  yourClubs: { zh: '我的社团', en: 'Your clubs' },
  announcements: { zh: '公告', en: 'Announcements' },
  upcomingN: { zh: '{n} 场即将开始', en: '{n} upcoming' },
  noShowsTitle: { zh: '已连续缺席 {n} 次', en: '{n} no-shows in a row' },
  noShowsBody: { zh: '再缺席 1 次将暂停报名 30 天。临时有事请在截止前取消。', en: 'Miss one more and sign-ups pause for 30 days. Cancel before the deadline if plans change.' },
  bannedTitle: { zh: '报名已暂停', en: 'Sign-ups paused' },
  bannedBody: { zh: '因连续缺席，你暂时无法报名活动。', en: 'Because of repeated no-shows you can’t sign up for now.' },

  // row actions
  actSignUp: { zh: '报名', en: 'Sign up' },
  actEnterDraw: { zh: '参加抽签', en: 'Enter draw' },
  actFull: { zh: '已满', en: 'Full' },
  actYoureIn: { zh: '已报名', en: 'You’re in' },
  actOpens: { zh: '{date} 开放', en: 'Opens {date}' },
  actClosed: { zh: '报名已截止', en: 'Closed' },
  actOngoing: { zh: '进行中', en: 'Happening now' },
  actEnded: { zh: '已结束', en: 'Ended' },
  full: { zh: '已满', en: 'Full' },
  spotsLeft: { zh: '剩 {n} 席', en: '{n} left' },
  unlimited: { zh: '不限名额', en: 'No limit' },
  internsN: { zh: '实习生 {n}', en: 'Interns {n}' },
  othersN: { zh: '非实习生 {n}', en: 'Others {n}' },

  // registration modes
  modeFirstCome: { zh: '先到先得', en: 'First come' },
  modeLottery: { zh: '随机抽签', en: 'Lottery' },
  modeUnlimited: { zh: '名额不限', en: 'No limit' },

  // statuses
  stPreparing: { zh: '准备中', en: 'Opening soon' },
  stRegistering: { zh: '报名中', en: 'Open' },
  stPending: { zh: '待开始', en: 'Sign-up closed' },
  stOngoing: { zh: '进行中', en: 'Happening now' },
  stEnded: { zh: '已结束', en: 'Ended' },

  // detail
  backToList: { zh: '← 返回活动列表', en: '← All activities' },
  notFound: { zh: '活动不存在或已被删除。', en: 'This activity doesn’t exist or was removed.' },
  about: { zh: '活动介绍', en: 'About' },
  noDescription: { zh: '组织者还没有写介绍。', en: 'The organiser hasn’t added a description.' },
  organisedBy: { zh: '组织者', en: 'Organised by' },
  viewClub: { zh: '查看社团 →', en: 'View club →' },
  spots: { zh: '{a} / {b} 席', en: '{a} / {b} spots' },
  registeredN: { zh: '已报名 {n} 人', en: '{n} signed up' },
  quotaSplit: { zh: '实习生 {a} 席 · 非实习生 {b} 席', en: 'Interns {a} · Others {b} spots' },
  signUpOpens: { zh: '报名开始', en: 'Sign-up opens' },
  signUpOpened: { zh: '报名已开始', en: 'Sign-up opened' },
  signUpCloses: { zh: '报名截止', en: 'Sign-up closes' },
  signUpClosed: { zh: '报名已截止', en: 'Sign-up closed' },
  cancelBy: { zh: '取消截止', en: 'Cancel by' },
  cancelHours: { zh: '活动前 {n} 小时', en: '{n} h before start' },
  transfer: { zh: '名额转让', en: 'Transfer' },
  transferAllowed: { zh: '允许', en: 'Allowed' },
  transferNo: { zh: '不允许', en: 'Not allowed' },
  checkIn: { zh: '签到', en: 'Check-in' },
  checkInHow: { zh: '到场扫组织者二维码', en: 'Scan the QR on arrival' },
  lotteryNote: { zh: '截止后随机抽取，结果会在“我的”里显示。', en: 'Places are drawn after sign-up closes. Results show in your profile.' },
  inDays: { zh: '还有 {n} 天', en: 'in {n} days' },
  inHours: { zh: '还有 {n} 小时', en: 'in {n} h' },
  btnSignUp: { zh: '报名', en: 'Sign up' },
  btnEnterDraw: { zh: '参加抽签', en: 'Enter the draw' },
  btnNotOpen: { zh: '报名未开始', en: 'Not open yet' },
  btnClosed: { zh: '报名已截止', en: 'Sign-up closed' },
  btnOngoing: { zh: '活动进行中', en: 'Happening now' },
  btnEnded: { zh: '活动已结束', en: 'This has ended' },
  btnFull: { zh: '名额已满', en: 'Full' },
  btnCancel: { zh: '取消报名', en: 'Cancel my spot' },
  btnCancelPassed: { zh: '已过取消截止', en: 'Too late to cancel' },
  btnTransfer: { zh: '转让名额', en: 'Transfer my spot' },
  btnCalendar: { zh: '加入日历', en: 'Add to calendar' },
  btnRemind: { zh: '开放时提醒我', en: 'Remind me when it opens' },
  btnReminded: { zh: '已设置提醒', en: 'Reminder set' },
  btnManage: { zh: '管理报名', en: 'Manage sign-ups' },
  myStatus: { zh: '我的报名', en: 'Your spot' },
  regPending: { zh: '已报名，截止后确认结果', en: 'Signed up — confirmed after sign-up closes' },
  regSuccess: { zh: '报名成功', en: 'Confirmed' },
  regAttended: { zh: '已签到', en: 'Checked in' },
  msgRegistered: { zh: '报名成功，截止后确认结果', en: 'You’re signed up. Results are confirmed after sign-up closes.' },
  msgRegisterFail: { zh: '报名失败', en: 'Couldn’t sign you up' },
  msgCancelled: { zh: '已取消报名', en: 'Your spot is cancelled' },
  msgCancelFail: { zh: '取消失败', en: 'Couldn’t cancel' },
  msgReminder: { zh: '已设置提醒，报名开放时会通知你', en: 'We’ll notify you when sign-up opens' },
  msgReminderFail: { zh: '设置提醒失败，请重试', en: 'Couldn’t set the reminder. Try again.' },
  confirmCancelTitle: { zh: '取消报名？', en: 'Cancel your spot?' },
  confirmCancelBody: { zh: '取消后名额会让给其他人，无法撤销。', en: 'Your spot goes to someone else. This can’t be undone.' },
  confirmCancelOk: { zh: '取消报名', en: 'Cancel spot' },
  keep: { zh: '保留', en: 'Keep it' },
  transferTitle: { zh: '转让名额', en: 'Transfer your spot' },
  transferHelp: { zh: '搜索同事姓名。转让后你的报名会自动取消。', en: 'Search for a colleague. Your own sign-up is cancelled once they get the spot.' },
  transferTo: { zh: '转让给', en: 'Give it to' },
  transferPick: { zh: '请搜索并选择同事', en: 'Search and pick a colleague' },
  transferSearch: { zh: '输入姓名搜索', en: 'Type a name' },
  transferConfirm: { zh: '确认转让', en: 'Transfer' },
  msgTransferred: { zh: '已转让给 {name}', en: 'Transferred to {name}' },
  msgTransferFail: { zh: '转让失败', en: 'Couldn’t transfer' },
  cancel: { zh: '取消', en: 'Cancel' },

  // clubs
  clubsTitle: { zh: '社团', en: 'Clubs' },
  clubsIntro: { zh: '每个社团由同事自发组织。', en: 'Every club is run by colleagues, for colleagues.' },
  members: { zh: '{n} 名成员', en: '{n} members' },
  upcomingEvents: { zh: '即将开始的活动', en: 'Upcoming activities' },
  noUpcoming: { zh: '这个社团暂时没有安排活动。', en: 'No activities planned right now.' },
  clubNotFound: { zh: '社团不存在。', en: 'This club doesn’t exist.' },
  allClubs: { zh: '← 全部社团', en: '← All clubs' },
  leaderLabel: { zh: '社长', en: 'Leader' },
  joined: { zh: '已加入', en: 'Joined' },
} as const;

const DICT = { ...BASE_DICT, ...MANAGE_DICT };
export type DictKey = keyof typeof DICT;

const CATEGORY_EN: Record<string, string> = { '运动': 'Sports', '兴趣': 'Interests', '户外': 'Outdoors', '益智': 'Games', '亲子': 'Family' };
const CITY_EN: Record<string, string> = { '上海': 'Shanghai', '北京': 'Beijing', '深圳': 'Shenzhen', '线上': 'Online', '杭州': 'Hangzhou', '广州': 'Guangzhou' };

interface I18nValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: DictKey, vars?: Record<string, string | number>) => string;
  cat: (zh: string) => string;
  city: (zh: string) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const lang: Lang = useStored('lang') === 'en' ? 'en' : 'zh';

  useEffect(() => {
    // During hydration `lang` is briefly the server default ('zh'); don't let that moment overwrite
    // the reader's cookie, or requests fired right then come back in the wrong language.
    if ((localStorage.getItem('lang') === 'en' ? 'en' : 'zh') !== lang) return;
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    // The API answers in this language too (see lib/errors.ts, lib/localize.ts).
    document.cookie = `lang=${lang}; path=/; max-age=31536000; samesite=lax`;
  }, [lang]);

  const setLang = (l: Lang) => {
    document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`;
    setStored('lang', l);
    syncIdentity().catch(() => {}); // the header shows the English name in English
  };

  const t = (key: DictKey, vars?: Record<string, string | number>) => {
    let s: string = DICT[key][lang];
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
    return s;
  };
  const cat = (zh: string) => (lang === 'en' ? CATEGORY_EN[zh] ?? zh : zh);
  const city = (zh: string) => (lang === 'en' ? CITY_EN[zh] ?? zh : zh);

  return <I18nContext.Provider value={{ lang, setLang, t, cat, city }}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const v = useContext(I18nContext);
  if (!v) throw new Error('useI18n must be used inside I18nProvider');
  return v;
}
