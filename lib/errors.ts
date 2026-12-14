/** User-facing API messages in both languages. Routes throw these; `handle()` picks the caller's language. */
export type Msg = { zh: string; en: string };
export type Lang = 'zh' | 'en';

const m = (zh: string, en: string): Msg => ({ zh, en });

export const E = {
  // generic
  signIn: m('请先登录', 'Please sign in.'),
  forbidden: m('没有权限执行这个操作', 'You don’t have permission to do that.'),
  adminsOnly: m('仅限管理员', 'Admins only.'),
  notYourClub: m('你不是这个社团的管理者', 'You don’t manage this club.'),
  badParam: m('参数无效', 'Invalid parameter.'),
  badTime: (v: string) => m(`时间格式无效：${v}`, `Invalid time: ${v}`),
  missingFields: m('缺少必填字段', 'Some required fields are missing.'),
  nothingToUpdate: m('没有可更新的字段', 'Nothing to update.'),
  notFound: m('内容不存在', 'Not found.'),
  serverError: m('出了点问题，请稍后再试', 'Something went wrong. Try again in a moment.'),

  // activities
  activityNotFound: m('活动不存在', 'This activity doesn’t exist.'),
  endBeforeStart: m('结束时间需晚于开始时间', 'The end time must be after the start time.'),
  notPublished: m('活动未开放报名', 'This activity isn’t open for sign-up.'),
  alreadyStarted: m('活动已开始，无法报名', 'This activity has already started.'),
  notOpenYet: m('报名尚未开始', 'Sign-up hasn’t opened yet.'),
  closed: m('报名已截止', 'Sign-up has closed.'),
  lotteryClosed: m('报名已截止，抽签通道已关闭', 'Sign-up has closed, so the draw is no longer open.'),
  alreadyRegistered: m('你已报名此活动', 'You’re already signed up.'),
  full: m('活动名额已满', 'This activity is full.'),
  blacklisted: m('你已被暂停报名，请联系管理员', 'Your sign-ups are paused. Contact an admin.'),
  bannedUntil: (when: string) => m(`因多次缺席，报名暂停至 ${when}`, `Because of repeated no-shows, sign-ups are paused until ${when}.`),
  tooManyAbsences: m('缺席已达 3 次，报名暂停 30 天', 'Three no-shows: sign-ups are paused for 30 days.'),
  cancelTooLate: (h: number) => m(`已过取消截止时间（活动开始前 ${h} 小时）`, `Too late to cancel: the cutoff is ${h} h before the start.`),
  registrationNotFound: m('没有找到报名记录', 'No sign-up found.'),
  notRegistered: m('你没有报名这个活动', 'You’re not signed up for this activity.'),

  // transfers & proxy sign-up
  transferNotAllowed: m('此活动不允许转让名额', 'This activity doesn’t allow transfers.'),
  userNotFound: (who: string) => m(`没有找到用户 ${who}（对方需要先登录一次）`, `No user ${who}. They need to sign in once first.`),
  transferToSelf: m('不能转让给自己', 'You can’t transfer a spot to yourself.'),
  targetBanned: m('对方的报名已被暂停', 'That person’s sign-ups are paused.'),
  targetAbsences: m('对方缺席次数过多，无法接受转让', 'That person has too many no-shows to take a spot.'),
  targetBlacklisted: m('对方在黑名单中，无法接受转让', 'That person is on the blacklist.'),
  nothingToTransfer: m('没有可以转让的名额', 'There’s no confirmed spot to transfer.'),
  targetAlreadyIn: m('对方已经报名了这个活动', 'That person is already signed up.'),
  personBlacklisted: (name: string) => m(`${name} 在黑名单中，无法报名`, `${name} is on the blacklist and can’t be signed up.`),
  personAlreadyIn: (name: string) => m(`${name} 已经报名了`, `${name} is already signed up.`),

  // lottery & registrations
  notLottery: m('这个活动不是抽签模式', 'This activity doesn’t use a draw.'),
  nothingToDraw: m('没有待抽签的报名', 'There are no entries waiting for the draw.'),
  badStatus: m('报名状态无效', 'Invalid sign-up status.'),
  duplicateLive: m('这个人已经有一条有效报名', 'This person already has an active sign-up.'),

  // check-in
  badCheckinLink: m('活动不存在或签到链接无效', 'This check-in link isn’t valid.'),
  checkinTooEarly: m('签到在活动开始前 2 小时开放', 'Check-in opens 2 hours before the start.'),
  checkinClosed: m('这场活动的签到已经结束', 'Check-in for this activity has closed.'),

  // clubs, budgets, claims, banners, uploads
  clubRequired: m('社团名称和城市必填', 'A club needs a name and a city.'),
  clubNotFound: m('社团不存在', 'This club doesn’t exist.'),
  badBudget: m('请填写有效的年度预算', 'Enter a valid annual budget.'),
  claimRequired: m('社团、活动名称、日期和金额必填', 'Club, activity, date and amount are required.'),
  claimNotFound: m('报销申请不存在', 'This claim doesn’t exist.'),
  claimReviewAdmin: m('只有管理员可以审核或修改已审核的申请', 'Only admins can review claims or change reviewed ones.'),
  claimDeletePending: m('只能删除待审核的申请', 'Only pending claims can be deleted.'),
  imageRequired: m('请上传图片', 'Upload an image first.'),
  noFile: m('没有收到文件', 'No file received.'),
  demoNoUploads: m('公开演示站不支持上传图片，可以先用现有的封面。', 'Uploads are off in the public demo. Keep the current image for now.'),
  badFileType: m('仅支持 JPG、PNG、WebP、GIF', 'Only JPG, PNG, WebP or GIF.'),
  fileTooBig: (mb: number) => m(`文件不能超过 ${mb}MB`, `Files must be ${mb} MB or smaller.`),
} as const;

/** Language from the `lang` cookie the client sets, falling back to Accept-Language. */
export function requestLang(req: unknown): Lang {
  const headers = (req as { headers?: Headers } | undefined)?.headers;
  if (!headers || typeof headers.get !== 'function') return 'zh';
  const cookie = headers.get('cookie') ?? '';
  const c = /(?:^|;\s*)lang=(zh|en)/.exec(cookie)?.[1];
  if (c === 'zh' || c === 'en') return c;
  return 'zh'; // the client writes the cookie on load; until then match the UI's default language
}
