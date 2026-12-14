export interface DisplayStatus {
  key: 'preparing' | 'registering' | 'pending_start' | 'ongoing' | 'ended';
  label: string;
  color: string;
}

/**
 * 五种状态：
 *  preparing    — 准备中（草稿 or 报名未开始）
 *  registering  — 报名中
 *  pending_start— 待开始（报名已截止，活动未开始）
 *  ongoing      — 进行中
 *  ended        — 已结束
 */
export function getDisplayStatus(activity: {
  status: string;
  start_time: string;
  end_time: string;
  registration_start_time?: string | null;
  registration_deadline?: string | null;
}): DisplayStatus {
  // 手动标记为已结束
  if (activity.status === 'ended') return { key: 'ended', label: '已结束', color: '#bbb' };

  const now = new Date();
  const start = new Date(activity.start_time);
  const end = new Date(activity.end_time);

  // 活动已过结束时间
  if (now >= end) return { key: 'ended', label: '已结束', color: '#bbb' };

  // 活动进行中
  if (now >= start) return { key: 'ongoing', label: '进行中', color: '#52c41a' };

  // 草稿（准备中）
  if (activity.status === 'draft') return { key: 'preparing', label: '准备中', color: '#faad14' };

  // 报名截止时间：有则用，无则用活动开始时间
  const deadline = activity.registration_deadline
    ? new Date(activity.registration_deadline)
    : start;

  // 报名开始时间：有则用，无则视为立即开始报名
  const regStart = activity.registration_start_time
    ? new Date(activity.registration_start_time)
    : null;

  // 报名未开始
  if (regStart && now < regStart) return { key: 'preparing', label: '准备中', color: '#faad14' };

  // 报名已截止但活动未开始
  if (now >= deadline) return { key: 'pending_start', label: '待开始', color: '#722ed1' };

  // 报名中
  return { key: 'registering', label: '报名中', color: '#1677ff' };
}

/** 是否当前可以报名 */
export function canRegister(activity: Parameters<typeof getDisplayStatus>[0]): boolean {
  return getDisplayStatus(activity).key === 'registering';
}
