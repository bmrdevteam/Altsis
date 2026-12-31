/**
 * 학교가 정하는 AI 대화 보관 기간(School.aiConfig.retention)의 셈. 마지막으로 쓴 날부터 센다.
 *  - alter: Alter 대화, formChat: 활동 챗봇 대화. 값은 { months, since }이고, 없으면 기한 없이 둔다(「계속」).
 *  - since: 이 기간으로 정한 때. 정하고 30일이 지나야 지우기 시작해, 잘못 골랐으면 그 안에 되돌릴 수 있다.
 */
export const RETENTION_KINDS = Object.freeze(["alter", "formChat"]);
export const RETENTION_MONTHS = Object.freeze([6, 12, 36]);
export const RETENTION_NOTICE_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;
const NOTICE_MS = RETENTION_NOTICE_DAYS * DAY_MS;

/**
 * 실제로 지우는 서버인가. 시험 서버는 운영과 같은 DB를 쓰므로(.github/workflows의 DB_URL), 켜 둔 서버에서만 지운다.
 * 켜는 값은 운영 배포(backend-pipeline.yml)에만 적는다.
 */
export const isRetentionServer = () => String(process.env.AI_CHAT_RETENTION || "").trim() === "on";

/** 달을 더한다. 없는 날(2월 31일)은 그달의 마지막 날로 맞춘다. */
export const addMonths = (date, months) => {
  const at = new Date(date);
  const day = at.getUTCDate();
  at.setUTCDate(1);
  at.setUTCMonth(at.getUTCMonth() + months);
  at.setUTCDate(Math.min(day, new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).getUTCDate()));
  return at;
};

/** 쓸 수 있는 규칙이면 그대로, 아니면 null(지우지 않는다). 모르는 값은 모두 「계속」이다. */
export const retentionRule = (raw) => {
  const since = raw?.since ? new Date(raw.since) : null;
  if (!RETENTION_MONTHS.includes(raw?.months) || !since || Number.isNaN(since.getTime())) return null;
  return { months: raw.months, since };
};

/** 받은 { alter, formChat }(달 수, 0은 「계속」)을 지금 값에 얹는다. 기간이 그대로면 since도 그대로 둔다. */
export const nextRetention = (current, patch, now = new Date()) => {
  const next = {};
  for (const kind of RETENTION_KINDS) {
    const kept = retentionRule(current?.[kind]);
    const months = patch && kind in patch ? patch[kind] : kept?.months;
    if (!RETENTION_MONTHS.includes(months)) continue;
    next[kind] = kept?.months === months ? kept : { months, since: now };
  }
  return Object.keys(next).length ? next : undefined;
};

/** 마지막으로 쓴 때가 이보다 앞선 대화를 지운다. 규칙이 없거나 정한 지 30일이 안 됐으면 null. */
export const retentionCutoff = (raw, now = new Date()) => {
  const rule = retentionRule(raw);
  if (!rule || now.getTime() - rule.since.getTime() < NOTICE_MS) return null;
  return addMonths(now, -rule.months);
};

/** 30일 안에 지워질 대화의 마지막으로 쓴 때의 위쪽 끝. 규칙이 없으면 null. */
export const retentionSoonCutoff = (raw, now = new Date()) => retentionCutoff(raw && { ...raw, since: new Date(0) }, new Date(now.getTime() + NOTICE_MS));

/** 30일 안에 지워질 대화면 지워질 때, 아니면 null. */
export const retentionExpiry = (raw, lastMessageAt, now = new Date()) => {
  const rule = retentionRule(raw);
  const last = lastMessageAt ? new Date(lastMessageAt) : null;
  if (!rule || !last || Number.isNaN(last.getTime())) return null;
  const at = new Date(Math.max(addMonths(last, rule.months).getTime(), rule.since.getTime() + NOTICE_MS, now.getTime()));
  return at.getTime() - now.getTime() <= NOTICE_MS ? at : null;
};
