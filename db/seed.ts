import crypto from 'crypto';
import { fakerZH_CN } from '@faker-js/faker';
import { sql } from 'drizzle-orm';
import type { Db } from './index';
import { fromWall, wall } from '../lib/tz';
import {
  appMeta, users, clubs, userClubs, activities, registrations, banners, clubBudgets, budgetClaims, blacklist,
} from './schema';

// Everything here is fictional: generated Chinese names (with pinyin for the English UI), reserved example.com emails,
// DiceBear avatars and Unsplash cover photos (credits in public/covers/CREDITS.md).
export const DEMO_PERSONAS = [
  { key: 'member', name: '张三', name_en: 'Zhang San', email: 'zhangsan@example.com', role: 'employee' },
  { key: 'leader', name: '李社长', name_en: 'Leader Li', email: 'li.leader@example.com', role: 'employee' },
  { key: 'admin', name: '王管理', name_en: 'Admin Wang', email: 'wang.admin@example.com', role: 'admin' },
] as const;

const SEED = 20261213; // same people, clubs and history on every reset; only dates follow "now"
const MEMBERS = 160;
const HISTORY_DAYS = 270;

export const avatarFor = (email: string) => `/api/avatar/${encodeURIComponent(email.split('@')[0])}`;

/** Seed demo data once. Safe under concurrent cold starts: only the transaction that
 * inserts the 'seeded' marker does the work. Set SEED_DEMO=0 to skip. */
/** Public demo: wipe everything and seed fresh data dated around today (run nightly by cron). */
export async function resetDemo(db: Db) {
  await db.transaction(async (tx) => {
    await tx.execute(sql`TRUNCATE users, clubs, activities, registrations, transfers, user_clubs, club_budgets, budget_claims, blacklist, banners, app_meta RESTART IDENTITY CASCADE`);
    await tx.insert(appMeta).values({ key: 'seeded', value: new Date().toISOString() });
    await seedDemo(tx as unknown as Db);
  });
}

export async function ensureSeeded(db: Db) {
  if (process.env.SEED_DEMO === '0') return;
  await db.transaction(async (tx) => {
    const won = await tx.insert(appMeta).values({ key: 'seeded', value: new Date().toISOString() })
      .onConflictDoNothing().returning();
    if (won.length === 0) return;
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(users);
    if (n > 0) return; // existing data — leave it alone
    await seedDemo(tx as unknown as Db);
  });
}

// ── Time helpers: China wall-clock times (lib/tz.ts), so a 19:00 event is 19:00 in Shanghai on any server ──
const H = 3600_000, D = 24 * H;
function at(dayOffset: number, hour: number, minute = 0) {
  const t = wall(Date.now());
  return fromWall(t.y, t.m, t.d + dayOffset, hour, minute);
}

async function insertChunked<T>(rows: T[], size: number, insert: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += size) await insert(rows.slice(i, i + size));
}

// ── Clubs and what they typically run ──────────────────────────────
type ClubDef = {
  name: string; city: '上海' | '北京'; category: string; description: string; leader: string; co: string;
  outdoor?: boolean; covers: string[]; titles: string[]; blurbs: string[];
};
const CLUBS: ClubDef[] = [
  { name: '放课后桌游社', city: '上海', category: '益智', description: 'UNO、德国心脏病、阿瓦隆……桌游零门槛，来了就能玩', leader: '阿哲', co: '小满',
    covers: ['boardgame'], titles: ['桌游夜：阿瓦隆新手局', '桌游夜：卡坦岛', '德国心脏病大乱斗', '周末桌游马拉松', '剧本杀体验局'],
    blurbs: ['每周四的固定局。没玩过也没关系，规则五分钟讲完。', '带上好胜心就行，桌游和零食社里准备。'] },
  { name: '上海骑行社', city: '上海', category: '运动', description: '用另一种时速探索上海', leader: '浦饭', co: '', outdoor: true,
    covers: ['cycling'], titles: ['滨江夜骑 20 公里', '周末骑行：淀山湖环线', '新手骑行团', '城市骑行：老洋房路线'],
    blurbs: ['匀速慢骑，有领骑和收尾，掉队不存在。请自备头盔。', '共享单车也能来，路线以平路为主。'] },
  { name: '午休瑜伽社', city: '上海', category: '运动', description: '一周两次，午休时间舒展一下', leader: '洛洛', co: '望舒',
    covers: ['yoga'], titles: ['午休流瑜伽', '周三阴瑜伽', '肩颈放松瑜伽', '冥想与呼吸'],
    blurbs: ['四十分钟，不出汗也能舒展。瑜伽垫社里有，衣服宽松就行。'] },
  { name: '萌探探店社', city: '上海', category: '兴趣', description: '探索上海所有好玩的小店', leader: '喷火', co: '原雅',
    covers: ['citynight', 'baking'], titles: ['武康路咖啡探店', '古着店寻宝', '菜市场早餐巡礼', '弄堂小馆聚餐'],
    blurbs: ['走走停停，吃吃喝喝。费用 AA，路线报名后发。'] },
  { name: '周三篮球社', city: '上海', category: '运动', description: '热爱篮球，定期活动+友谊赛', leader: '皮丘', co: '长谷',
    covers: ['basketball', 'running'], titles: ['周三篮球局', '半场 3v3 友谊赛', '投篮训练营'],
    blurbs: ['分队轮换上场，水平不限。场地费社团出。'] },
  { name: '在野露营社', city: '上海', category: '户外', description: '挖掘更多露营地点', leader: '星仔', co: '子荻', outdoor: true,
    covers: ['hiking', 'camping'], titles: ['莫干山徒步', '溪边露营一晚', '崇明岛露营', '佘山轻徒步'],
    blurbs: ['统一大巴出发，装备可以租。量力而行，安全第一。'] },
  { name: '狼人杀研究所', city: '上海', category: '益智', description: '天黑请闭眼', leader: '月半', co: '清浅',
    covers: ['cards'], titles: ['狼人杀之夜', '12 人标准局', '新手狼人杀教学局'],
    blurbs: ['两桌 12 人局，新手有法官带，结束后复盘。'] },
  { name: '上海有个宠物社', city: '上海', category: '兴趣', description: '铲屎官集合', leader: '韩诺', co: '紫苏', outdoor: true,
    covers: ['dog'], titles: ['狗狗公园日', '猫咖下午茶', '宠物摄影日'],
    blurbs: ['带上毛孩子，或者只带自己来吸。'] },
  { name: '北京篮球社', city: '北京', category: '运动', description: '职场突围靠报表，球场胜负看兄弟', leader: '欧文', co: '马克',
    covers: ['basketball'], titles: ['周四篮球局', '全场友谊赛', '投篮训练营'],
    blurbs: ['全场 5v5，打满两个小时。'] },
  { name: '北京电影社', city: '北京', category: '兴趣', description: '每周一部电影，散场后聊聊', leader: '宁天', co: '明睿',
    covers: ['cinema', 'books'], titles: ['周五电影夜', '经典老片放映', '导演作品回顾', '读书分享会'],
    blurbs: ['放映结束后留半小时聊聊，不想发言听着也行。'] },
  { name: '花谷露营社', city: '北京', category: '户外', description: '露营是给成年人的过家家', leader: '段誉', co: '清隆', outdoor: true,
    covers: ['camping', 'hiking'], titles: ['京郊露营一晚', '长城脚下徒步', '怀柔溪谷露营'],
    blurbs: ['周六出发周日回，帐篷和炉具社里有。'] },
  { name: '北京周末足球社', city: '北京', category: '运动', description: '每周一次不会被鸽的足球局', leader: '桑尼', co: '苍鹭', outdoor: true,
    covers: ['football'], titles: ['周六足球局', '7 人制友谊赛', '新手足球日'],
    blurbs: ['7 人制，按报名顺序分队，记得带深浅两件上衣。'] },
];
// English twins, index-aligned with CLUBS (titles and blurbs too).
const CLUBS_EN: { name: string; description: string; leader: string; co: string; titles: string[]; blurbs: string[] }[] = [
  { name: 'After-School Board Games', description: 'UNO, Halli Galli, Avalon… no experience needed, just turn up and play', leader: 'Azhe', co: 'Xiaoman',
    titles: ['Board game night: Avalon for beginners', 'Board game night: Catan', 'Halli Galli free-for-all', 'Weekend board game marathon', 'Murder mystery taster'],
    blurbs: ['Our regular Thursday table. Never played? The rules take five minutes.', 'Bring your competitive streak. Games and snacks are on the club.'] },
  { name: 'Shanghai Cycling Club', description: 'See Shanghai at a different speed', leader: 'Pufan', co: '',
    titles: ['Riverside night ride, 20 km', 'Weekend ride: Dianshan Lake loop', 'Beginner ride', 'City ride: old villa route'],
    blurbs: ['Steady pace with a lead and a sweep rider, so nobody gets left behind. Bring a helmet.', 'Shared bikes welcome; the route is mostly flat.'] },
  { name: 'Lunch Break Yoga', description: 'Twice a week, stretch out over lunch', leader: 'Luoluo', co: 'Wangshu',
    titles: ['Lunchtime flow yoga', 'Wednesday yin yoga', 'Neck and shoulder release', 'Meditation and breathing'],
    blurbs: ['Forty minutes, no sweat required. Mats provided; just wear something loose.'] },
  { name: 'Little Finds Club', description: 'Finding every fun little shop in Shanghai', leader: 'Blaze', co: 'Yuanya',
    titles: ['Wukang Road café crawl', 'Vintage shop treasure hunt', 'Wet market breakfast tour', 'Lane-house dinner'],
    blurbs: ['Wander, stop, eat, repeat. We split the bill; the route comes after you sign up.'] },
  { name: 'Wednesday Basketball', description: 'Regular runs plus friendly games', leader: 'Piqiu', co: 'Hase',
    titles: ['Wednesday pickup basketball', 'Half-court 3v3 friendly', 'Shooting clinic'],
    blurbs: ['Teams rotate in and every level is welcome. Court fees are on the club.'] },
  { name: 'Into the Wild Camping', description: 'Finding more places to pitch a tent', leader: 'Xingzai', co: 'Zidi',
    titles: ['Moganshan hike', 'A night by the stream', 'Chongming Island camping', 'Sheshan easy hike'],
    blurbs: ['We go by coach and gear is available to rent. Go at your own pace; safety first.'] },
  { name: 'Werewolf Institute', description: 'Night falls. Close your eyes.', leader: 'Yueban', co: 'Qingqian',
    titles: ['Werewolf night', 'Standard 12-player game', 'Werewolf for beginners'],
    blurbs: ['Two tables of 12. A moderator guides new players and we talk it through afterwards.'] },
  { name: 'Shanghai Pet Club', description: 'Calling all pet parents', leader: 'Hannuo', co: 'Zisu',
    titles: ['Dog park day', 'Cat café afternoon tea', 'Pet photo day'],
    blurbs: ['Bring your furry friend, or just come for the cuddles.'] },
  { name: 'Beijing Basketball', description: 'Spreadsheets at work, teammates on the court', leader: 'Owen', co: 'Mark',
    titles: ['Thursday pickup basketball', 'Full-court friendly', 'Shooting clinic'],
    blurbs: ['Full-court 5v5 for two solid hours.'] },
  { name: 'Beijing Film Club', description: 'A film a week, then a chat', leader: 'Ningtian', co: 'Mingrui',
    titles: ['Friday movie night', 'Classic film screening', 'Director retrospective', 'Book club'],
    blurbs: ['We stay for half an hour after the screening to talk. Just listening is fine too.'] },
  { name: 'Flower Valley Camping', description: 'Camping is playing house for grown-ups', leader: 'Duan Yu', co: 'Qinglong',
    titles: ['A night camping outside Beijing', 'Hike beneath the Great Wall', 'Huairou valley camping'],
    blurbs: ['Out on Saturday, back on Sunday. Tents and stoves are on the club.'] },
  { name: 'Beijing Weekend Football', description: 'A weekly game nobody flakes on', leader: 'Sunny', co: 'Heron',
    titles: ['Saturday football', '7-a-side friendly', 'Beginner football day'],
    blurbs: ['7-a-side, teams by sign-up order. Bring a light and a dark shirt.'] },
];

type Pair = readonly [string, string];
const DISTRICTS: Record<'上海' | '北京', readonly Pair[]> = {
  上海: [['徐汇', 'Xuhui'], ['静安', 'Jing’an'], ['黄浦', 'Huangpu'], ['长宁', 'Changning'], ['浦东', 'Pudong']],
  北京: [['朝阳', 'Chaoyang'], ['海淀', 'Haidian'], ['东城', 'Dongcheng']],
};
const STREETS: Record<'上海' | '北京', readonly Pair[]> = {
  上海: [['淮海中路', 'Middle Huaihai Rd'], ['南京西路', 'West Nanjing Rd'], ['衡山路', 'Hengshan Rd'], ['愚园路', 'Yuyuan Rd'], ['长乐路', 'Changle Rd'], ['复兴中路', 'Middle Fuxing Rd'], ['世纪大道', 'Century Ave'], ['龙腾大道', 'Longteng Ave']],
  北京: [['三里屯路', 'Sanlitun Rd'], ['工体北路', 'North Gongti Rd'], ['中关村大街', 'Zhongguancun St'], ['建国路', 'Jianguo Rd'], ['东四北大街', 'North Dongsi St']],
};

// Names come with their pinyin so English readers see "Chen Jiayi", not characters.
const SURNAMES = [['王', 'Wang'], ['李', 'Li'], ['张', 'Zhang'], ['刘', 'Liu'], ['陈', 'Chen'], ['杨', 'Yang'], ['黄', 'Huang'], ['赵', 'Zhao'], ['吴', 'Wu'], ['周', 'Zhou'],
  ['徐', 'Xu'], ['孙', 'Sun'], ['马', 'Ma'], ['朱', 'Zhu'], ['胡', 'Hu'], ['郭', 'Guo'], ['何', 'He'], ['林', 'Lin'], ['罗', 'Luo'], ['高', 'Gao'],
  ['梁', 'Liang'], ['宋', 'Song'], ['唐', 'Tang'], ['邓', 'Deng'], ['冯', 'Feng'], ['韩', 'Han'], ['曹', 'Cao'], ['彭', 'Peng'], ['谢', 'Xie'], ['沈', 'Shen']] as const;
const GIVEN = [['子涵', 'Zihan'], ['欣怡', 'Xinyi'], ['梓轩', 'Zixuan'], ['浩然', 'Haoran'], ['雨桐', 'Yutong'], ['思远', 'Siyuan'], ['佳怡', 'Jiayi'], ['俊杰', 'Junjie'],
  ['一诺', 'Yinuo'], ['宇航', 'Yuhang'], ['诗涵', 'Shihan'], ['明轩', 'Mingxuan'], ['晓彤', 'Xiaotong'], ['志强', 'Zhiqiang'], ['婉清', 'Wanqing'], ['天佑', 'Tianyou'],
  ['文博', 'Wenbo'], ['静怡', 'Jingyi'], ['嘉宁', 'Jianing'], ['若曦', 'Ruoxi'], ['鹏飞', 'Pengfei'], ['晨阳', 'Chenyang'], ['可欣', 'Kexin'], ['建华', 'Jianhua'],
  ['海燕', 'Haiyan'], ['子墨', 'Zimo'], ['思琪', 'Siqi'], ['博文', 'Bowen'], ['雅婷', 'Yating'], ['家豪', 'Jiahao'], ['梦瑶', 'Mengyao'], ['凯', 'Kai'],
  ['伟', 'Wei'], ['芳', 'Fang'], ['敏', 'Min'], ['静', 'Jing'], ['磊', 'Lei'], ['洋', 'Yang'], ['杰', 'Jie'], ['涛', 'Tao'], ['婷', 'Ting'], ['昊', 'Hao'],
  ['悦', 'Yue'], ['琳', 'Lin'], ['帆', 'Fan'], ['阳', 'Yang'], ['雪', 'Xue'], ['宁', 'Ning']] as const;
const COSTS = [['场地费 + 饮料', 'Venue + drinks'], ['场地租金', 'Venue hire'], ['物料与零食', 'Supplies and snacks'], ['大巴 + 门票', 'Coach + tickets'], ['器材租赁', 'Equipment hire']] as const;

async function seedDemo(db: Db) {
  const f = fakerZH_CN;
  f.seed(SEED);
  const now = Date.now();
  const year = wall(now).y;

  // ── People ───────────────────────────────────────────────────────
  const personaIds = (await db.insert(users).values(DEMO_PERSONAS.map((p) => ({
    name: p.name, name_en: p.name_en, email: p.email, role: p.role, image: avatarFor(p.email),
  }))).returning({ id: users.id })).map((r) => r.id);
  const [memberId, leaderId] = personaIds;

  const memberDefs = Array.from({ length: MEMBERS }, (_, i) => {
    const email = `member${String(i + 1).padStart(3, '0')}@example.com`;
    const city = f.helpers.weightedArrayElement([{ weight: 60, value: '上海' }, { weight: 35, value: '北京' }, { weight: 5, value: '深圳' }]) as '上海' | '北京' | '深圳';
    const [sz, se] = f.helpers.arrayElement(SURNAMES), [gz, ge] = f.helpers.arrayElement(GIVEN);
    return { name: sz + gz, name_en: `${se} ${ge}`, email, image: avatarFor(email), city };
  });
  const memberRows = await db.insert(users).values(memberDefs.map(({ name, name_en, email, image }) => ({ name, name_en, email, image }))).returning({ id: users.id, name: users.name });
  const members = memberRows.map((r, i) => ({ ...r, city: memberDefs[i].city }));

  // ── Clubs and memberships ────────────────────────────────────────
  const memberships = new Map<number, { id: number; name: string }[]>(); // club index → members
  CLUBS.forEach((_, i) => memberships.set(i, []));
  for (const m of members) {
    const home = CLUBS.map((c, i) => ({ c, i })).filter(({ c }) => c.city === (m.city === '北京' ? '北京' : '上海'));
    for (const { i } of f.helpers.arrayElements(home, { min: 1, max: 3 })) memberships.get(i)!.push(m);
  }
  const personaName = (id: number) => DEMO_PERSONAS[personaIds.indexOf(id)].name;
  memberships.get(0)!.push({ id: memberId, name: personaName(memberId) }, { id: leaderId, name: personaName(leaderId) });
  memberships.get(4)!.push({ id: memberId, name: personaName(memberId) });

  const clubIds = (await db.insert(clubs).values(CLUBS.map((c, i) => ({
    name: c.name, name_en: CLUBS_EN[i].name, location: c.city, category: c.category, description: c.description, description_en: CLUBS_EN[i].description,
    leader_name: c.leader, leader_name_en: CLUBS_EN[i].leader, co_leader_names: c.co, co_leader_names_en: CLUBS_EN[i].co || null,
    member_count: memberships.get(i)!.length,
    leader_emails: i === 0 ? DEMO_PERSONAS[1].email : null, // the leader persona runs the board-game club
  }))).returning({ id: clubs.id })).map((r) => r.id);

  await db.insert(userClubs).values(CLUBS.flatMap((_, i) => memberships.get(i)!.map((m) => ({
    user_id: m.id, club_id: clubIds[i],
    role: i === 0 && m.id === leaderId ? 'leader' : 'member',
  }))));

  await db.insert(clubBudgets).values(clubIds.map((id) => ({
    club_id: id, year, annual_budget: f.helpers.arrayElement([14000, 16000, 18000, 20000, 24000]),
  })));

  const address = (city: keyof typeof DISTRICTS) => {
    const [dz, de] = f.helpers.arrayElement(DISTRICTS[city]), [sz, se] = f.helpers.arrayElement(STREETS[city]), no = f.number.int({ min: 1, max: 999 });
    return { zh: `${dz} · ${sz} ${no} 号`, en: `${de} · ${no} ${se}` };
  };
  const token = () => crypto.randomBytes(16).toString('hex');
  const cityPool = (city: string) => city === '线上' ? members : members.filter((m) => m.city === city);

  type Reg = { activity_id: number; user_id: number; user_name: string; reg_status: string; created_at: Date };
  const regs: Reg[] = [];

  // ── History: ~9 months of past activities per club ───────────────
  type Past = { club: number; start: Date; hours: number; capacity: number; title: string; titleEn: string; cover: string; city: string; desc: string; descEn: string };
  const past: Past[] = [];
  CLUBS.forEach((c, ci) => {
    let day = -HISTORY_DAYS + f.number.int({ min: 0, max: 12 });
    while (day < -3) {
      const start = c.outdoor ? at(day, 9) : at(day, 19);
      const ti = f.number.int({ max: c.titles.length - 1 }), bi = f.number.int({ max: c.blurbs.length - 1 });
      past.push({
        club: ci, start, hours: c.outdoor ? f.number.int({ min: 4, max: 7 }) : f.helpers.arrayElement([2, 2, 3]),
        capacity: f.helpers.arrayElement([12, 16, 20, 24, 30]), title: c.titles[ti], titleEn: CLUBS_EN[ci].titles[ti],
        cover: f.helpers.arrayElement(c.covers), city: c.city, desc: c.blurbs[bi], descEn: CLUBS_EN[ci].blurbs[bi],
      });
      day += f.number.int({ min: 9, max: 21 });
    }
  });
  past.push({ club: -1, start: at(-2, 10), hours: 24, capacity: 50, title: '线上编程马拉松', titleEn: 'Online hackathon', cover: 'hackathon', city: '线上',
    desc: '24 小时组队编程挑战，解决一个真实的小问题。', descEn: '24 hours of team coding on one small, real problem.' });

  const organizer = (club: number) => club === 0 ? ['李社长', 'Leader Li'] : club >= 0 ? [CLUBS[club].leader, CLUBS_EN[club].leader] : ['技术委员会', 'Tech Committee'];

  const pastIds = (await db.insert(activities).values(past.map((p) => {
    const addr = p.city === '线上' ? null : address(p.city as '上海' | '北京');
    return {
    title: p.title, title_en: p.titleEn, category: p.club >= 0 ? CLUBS[p.club].category : '兴趣', location: p.city,
    address: addr?.zh ?? null, address_en: addr?.en ?? null,
    start_time: p.start, end_time: new Date(p.start.getTime() + p.hours * H),
    capacity: p.capacity, description: p.desc, description_en: p.descEn,
    organizer_name: organizer(p.club)[0], organizer_name_en: organizer(p.club)[1],
    status: 'published', cancel_deadline_hours: 24, allow_transfer: 1, registration_mode: 'first_come',
    club_id: p.club >= 0 ? clubIds[p.club] : null, intern_quota: 0, non_intern_quota: 0,
    cover_image: `/covers/${p.cover}.jpg`, checkin_token: token(), created_at: new Date(p.start.getTime() - 14 * D),
    };
  })).returning({ id: activities.id })).map((r) => r.id);

  const outcome = () => f.helpers.weightedArrayElement([{ weight: 82, value: 'attended' }, { weight: 10, value: 'absent' }, { weight: 8, value: 'cancelled' }]);
  past.forEach((p, i) => {
    const clubPool = p.club >= 0 ? memberships.get(p.club)!.filter((m) => !personaIds.includes(m.id)) : [];
    const pool = [...f.helpers.shuffle(clubPool), ...f.helpers.shuffle(cityPool(p.city).filter((m) => !clubPool.includes(m)))];
    const n = Math.min(pool.length, Math.round(p.capacity * f.number.float({ min: 0.55, max: 1 })));
    for (const m of pool.slice(0, n)) {
      regs.push({ activity_id: pastIds[i], user_id: m.id, user_name: m.name, reg_status: outcome(), created_at: new Date(p.start.getTime() - f.number.int({ min: 1, max: 10 }) * D) });
    }
    // Personas: the leader goes to every board-game night; the member goes to about half of their clubs' events.
    if (p.club === 0) regs.push({ activity_id: pastIds[i], user_id: leaderId, user_name: '李社长', reg_status: 'attended', created_at: new Date(p.start.getTime() - 5 * D) });
    if ((p.club === 0 || p.club === 4) && f.datatype.boolean()) {
      regs.push({ activity_id: pastIds[i], user_id: memberId, user_name: '张三', reg_status: 'attended', created_at: new Date(p.start.getTime() - 3 * D) });
    }
  });

  // The member's most recent event was a no-show, so the profile shows a gentle warning.
  const startOf = (r: Reg) => past[pastIds.indexOf(r.activity_id)]?.start.getTime() ?? 0;
  const latest = regs.filter((r) => r.user_id === memberId).sort((a, b) => startOf(b) - startOf(a))[0];
  if (latest) latest.reg_status = 'absent';

  // One member skipped their last three events in a row → on the blacklist, so the admin page has a case.
  const byUser = new Map<number, Reg[]>();
  for (const r of regs) if (r.reg_status !== 'cancelled' && !personaIds.includes(r.user_id)) byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r]);
  const [noShowUser, noShowRegs] = [...byUser.entries()].sort((a, b) => b[1].length - a[1].length)[0];
  noShowRegs.sort((a, b) => startOf(b) - startOf(a)).slice(0, 3).forEach((r) => { r.reg_status = 'absent'; });

  // ── Upcoming (hand-written so the demo always shows each state) ──
  type Up = {
    title: string; titleEn: string; addrEn?: string; descEn: string; club: number; city: string; addr?: string; start: Date; hours: number; capacity: number; cover: string;
    description: string; cancel: number; transfer: 0 | 1; mode?: 'lottery'; deadline?: Date; opens?: Date;
    intern: number; filled: number;
  };
  const up: Up[] = [
    { title: '桌游夜：阿瓦隆新手局', titleEn: 'Board game night: Avalon for beginners', addrEn: 'Xuhui · Office 3F lounge', descEn: 'Our regular Thursday table. Never played? The rules take five minutes.', club: 0, city: '上海', addr: '徐汇 · 公司 3F 休息区', start: at(1, 19), hours: 3, capacity: 16, cover: 'boardgame',
      description: '每周四的固定局。没玩过也没关系，规则五分钟讲完。', cancel: 4, transfer: 1, intern: 4, filled: 9 },
    { title: '羽毛球友谊赛', titleEn: 'Badminton friendly', addrEn: 'Nanshan · Sports Centre badminton hall', descEn: 'Round-robin doubles with rackets and shuttles provided, and prizes for the top three. Beginners welcome.', club: 4, city: '深圳', addr: '南山 · 体育中心羽毛球馆', start: at(2, 19), hours: 3, capacity: 32, cover: 'badminton',
      description: '双打循环赛，提供球拍和球，前三名有奖品。新手也欢迎。', cancel: 12, transfer: 0, intern: 15, filled: 28 },
    { title: '狼人杀新手教学局', titleEn: 'Werewolf for beginners', addrEn: 'Jing’an · Board game bar', descEn: '12 to a table, with a moderator explaining as we go. Ideal for a first game.', club: 6, city: '上海', addr: '静安 · 桌游吧', start: at(2, 19, 30), hours: 3, capacity: 12, cover: 'cards',
      description: '12 人一桌，法官全程讲解。第一次玩最合适。', cancel: 24, transfer: 1, intern: 4, filled: 10 },
    { title: '晨跑健身挑战赛', titleEn: 'Morning run challenge', addrEn: 'Xuhui Riverside · Longteng Ave entrance', descEn: 'Meet at 7am and run 5 km along the river. Get fit and meet people; finishers get a small prize.', club: 4, city: '上海', addr: '徐汇滨江 · 龙腾大道入口', start: at(3, 7), hours: 2, capacity: 30, cover: 'running',
      description: '早上 7 点集合，沿滨江跑 5 公里，强身健体，结交志同道合的朋友！完成者有小奖品。', cancel: 24, transfer: 1, deadline: at(3, 5), intern: 10, filled: 18 },
    { title: '周五电影夜', titleEn: 'Friday movie night', addrEn: 'Chaoyang · Community screening room', descEn: 'An old Hong Kong film this week, with half an hour to chat afterwards.', club: 9, city: '北京', addr: '朝阳 · 社区放映厅', start: at(3, 19), hours: 3, capacity: 40, cover: 'cinema',
      description: '这周放一部老港片，放完留半小时聊聊。', cancel: 6, transfer: 1, intern: 10, filled: 26 },
    { title: '读书分享会：《原则》', titleEn: 'Book club: Principles', descEn: 'The most useful ideas in Principles and how to use them at work and at home. Online; the link comes after you sign up.', club: 9, city: '线上', start: at(4, 20), hours: 2, capacity: 100, cover: 'books',
      description: '聊聊《原则》里最有用的几条，以及怎么用到工作和生活里。线上会议，链接报名后发送。', cancel: 2, transfer: 1, intern: 50, filled: 45 },
    { title: '周四篮球局', titleEn: 'Thursday pickup basketball', addrEn: 'Haidian · Indoor basketball court', descEn: 'Full-court 5v5 for two solid hours.', club: 8, city: '北京', addr: '海淀 · 室内篮球馆', start: at(4, 19), hours: 2, capacity: 20, cover: 'basketball',
      description: '全场 5v5，打满两个小时。', cancel: 12, transfer: 1, intern: 5, filled: 16 },
    { title: '周六足球局', titleEn: 'Saturday football', addrEn: 'Chaoyang · 7-a-side pitch', descEn: '7-a-side, teams by sign-up order. Bring a light and a dark shirt.', club: 11, city: '北京', addr: '朝阳 · 七人制球场', start: at(5, 15), hours: 2, capacity: 22, cover: 'football',
      description: '7 人制，按报名顺序分队，记得带深浅两件上衣。', cancel: 12, transfer: 1, intern: 6, filled: 14 },
    { title: '城市光影摄影漫步', titleEn: 'City lights photo walk', addrEn: 'The Bund · meet at Chen Yi Square', descEn: 'Walk the Bund and North Bund with other photographers, talking composition and night light. Phone or camera both work.', club: 3, city: '上海', addr: '外滩 · 陈毅广场集合', start: at(5, 19), hours: 3, capacity: 20, cover: 'citynight',
      description: '跟着摄影爱好者走外滩和北外滩，聊聊构图和夜景光线。手机或相机都可以。', cancel: 48, transfer: 1, intern: 5, filled: 13 },
    { title: '瑜伽冥想工作坊', titleEn: 'Yoga and meditation workshop', addrEn: 'Changning · Yoga studio', descEn: 'A yoga teacher leads a session of yoga and meditation to help you unwind. Spots are drawn by lottery.', club: 2, city: '上海', addr: '长宁 · 瑜伽工作室', start: at(6, 19), hours: 2, capacity: 15, cover: 'yoga',
      description: '瑜伽老师带大家体验瑜伽和冥想，释放压力。名额抽签决定。', cancel: 24, transfer: 1, mode: 'lottery', deadline: at(1, 23), intern: 5, filled: 22 },
    { title: '狗狗公园日', titleEn: 'Dog park day', addrEn: 'Pudong · Century Park Gate 7', descEn: 'Bring your furry friend, or just come for the cuddles. Please bring a lead and poop bags.', club: 7, city: '上海', addr: '浦东 · 世纪公园 7 号门', start: at(6, 10), hours: 3, capacity: 20, cover: 'dog',
      description: '带上毛孩子，或者只带自己来吸。请自备牵引绳和拾便袋。', cancel: 24, transfer: 1, intern: 5, filled: 11 },
    { title: '户外露营 · 星空观测', titleEn: 'Camping and stargazing', addrEn: 'Huairou · campsite details after sign-up', descEn: 'A night in the hills outside Beijing to look at the stars. Tents and basic gear provided; bring a sleeping bag. Spots are drawn by lottery.', club: 10, city: '北京', addr: '怀柔 · 营地地址报名后通知', start: at(7, 15), hours: 24, capacity: 25, cover: 'camping',
      description: '去京郊山里露营一晚，看看星星。提供帐篷和基础装备，睡袋自备。名额抽签决定。', cancel: 72, transfer: 1, mode: 'lottery', deadline: at(1, 23), intern: 8, filled: 31 },
    { title: '烘焙体验课：法式甜点', titleEn: 'Baking class: French pastries', addrEn: 'Jing’an · Baking studio', descEn: 'A pastry chef shows you macarons and choux step by step. You cover the ingredients and take everything home.', club: 3, city: '上海', addr: '静安 · 烘焙教室', start: at(8, 14), hours: 3, capacity: 12, cover: 'baking',
      description: '甜点师手把手教做马卡龙和泡芙，材料费自理，做完可以带走。', cancel: 48, transfer: 1, intern: 4, filled: 12 },
    { title: '周末骑行：滨江 30 公里', titleEn: 'Weekend ride: riverside 30 km', addrEn: 'Xuhui Riverside · Longhua Harbour Bridge', descEn: 'Steady pace with a lead and a sweep rider. Bring a helmet; shared bikes welcome.', club: 1, city: '上海', addr: '徐汇滨江 · 龙华港桥', start: at(9, 8), hours: 4, capacity: 25, cover: 'cycling',
      description: '匀速慢骑，有领骑和收尾。请自备头盔，共享单车也能来。', cancel: 24, transfer: 1, opens: at(2, 12), intern: 5, filled: 0 },
    { title: '徒步穿越：莫干山', titleEn: 'Hike: Moganshan', addrEn: 'Meet at Shanghai Stadium, coach both ways', descEn: 'About 15 km over roughly 6 hours. You need a fair level of fitness; bring water and snacks.', club: 5, city: '上海', addr: '上海体育场集合，大巴往返', start: at(10, 7), hours: 12, capacity: 20, cover: 'hiking',
      description: '全程约 15 公里，预计 6 小时。需要一定体力，记得带水和简单补给。', cancel: 48, transfer: 1, intern: 5, filled: 8 },
  ];

  const upIds = (await db.insert(activities).values(up.map((a) => ({
    title: a.title, title_en: a.titleEn, category: CLUBS[a.club].category, location: a.city, address: a.addr ?? null, address_en: a.addrEn ?? null,
    start_time: a.start, end_time: new Date(a.start.getTime() + a.hours * H),
    capacity: a.capacity, description: a.description, description_en: a.descEn,
    organizer_name: organizer(a.club)[0], organizer_name_en: organizer(a.club)[1],
    status: 'published', cancel_deadline_hours: a.cancel, allow_transfer: a.transfer,
    registration_mode: a.mode ?? 'first_come', registration_deadline: a.deadline ?? null, registration_start_time: a.opens ?? null,
    club_id: clubIds[a.club], intern_quota: a.intern, non_intern_quota: a.capacity - a.intern,
    cover_image: `/covers/${a.cover}.jpg`, checkin_token: token(), created_at: new Date(now - f.number.int({ min: 3, max: 20 }) * D),
  }))).returning({ id: activities.id })).map((r) => r.id);

  up.forEach((a, i) => {
    const pool = f.helpers.shuffle(cityPool(a.city).length >= a.filled ? cityPool(a.city) : members);
    pool.slice(0, a.filled).forEach((m, k) => regs.push({
      activity_id: upIds[i], user_id: m.id, user_name: m.name, reg_status: 'pending',
      created_at: new Date(now - (a.filled - k) * 37 * 60_000 - 2 * D),
    }));
  });
  // The member has two things coming up: the morning run and the online book talk.
  for (const t of ['晨跑健身挑战赛', '读书分享会：《原则》']) {
    regs.push({ activity_id: upIds[up.findIndex((a) => a.title === t)], user_id: memberId, user_name: '张三', reg_status: 'pending', created_at: new Date(now - D) });
  }

  await insertChunked(regs, 1000, (chunk) => db.insert(registrations).values(chunk));
  await db.insert(blacklist).values({ user_id: noShowUser, reason: 'auto' });

  // ── Expense claims for past club activities this year ────────────
  const attendedBy = new Map<number, number>();
  for (const r of regs) if (r.reg_status === 'attended') attendedBy.set(r.activity_id, (attendedBy.get(r.activity_id) ?? 0) + 1);
  const claims = past.map((p, i) => ({ p, id: pastIds[i] }))
    .filter(({ p }) => p.club >= 0 && wall(p.start).y === year && f.number.float() < 0.7)
    .map(({ p, id }, k) => {
      const actual = attendedBy.get(id) ?? 0;
      const ageDays = (now - p.start.getTime()) / D;
      return {
        club_id: clubIds[p.club], activity_id: id, activity_title: p.title, activity_title_en: p.titleEn,
        activity_date: ((w) => `${w.y}-${String(w.m).padStart(2, '0')}-${String(w.d).padStart(2, '0')}`)(wall(p.start)),
        oa_number: `OA-${year}-${String(k + 1).padStart(4, '0')}`,
        total_cost: Math.round((actual * f.number.int({ min: 25, max: 90 })) / 10) * 10,
        registered_count: regs.filter((r) => r.activity_id === id && r.reg_status !== 'cancelled').length,
        actual_count: actual,
        ...(([zh, en]) => ({ cost_detail: zh, cost_detail_en: en }))(f.helpers.arrayElement(COSTS)),
        status: ageDays < 21 ? 'pending' : f.number.float() < 0.05 ? 'rejected' : 'approved',
        submitter_email: p.club === 0 ? DEMO_PERSONAS[1].email : null,
        created_at: new Date(p.start.getTime() + 2 * D),
      };
    });
  await insertChunked(claims, 500, (chunk) => db.insert(budgetClaims).values(chunk));

  // ── Announcement ─────────────────────────────────────────────────
  await db.insert(banners).values({
    title: '新社团招募中 · 想组局就来开一个', title_en: 'New clubs welcome · Want to run something? Start one',
    image_url: '/banners/welcome.svg', image_url_en: '/banners/welcome-en.svg', link_url: '/clubs', sort_order: 1, enabled: 1,
  });
}
