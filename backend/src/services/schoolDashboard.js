/**
 * School dashboard helpers — period ranges, deltas, query parsing.
 */
import { loggedAltTokens } from "../constants/aiAltRates.js";
import { addDays, dayKey } from "../utils/schoolTime.js";
import { tokensToAlts, TOKENS_PER_ALT } from "./aiUsageQuota.js";

const ALLOWED_PERIODS = new Set([7, 14, 30]);
const ALLOWED_SCOPES = new Set(["school", "academy"]);

/**
 * @param {unknown} rawPeriod
 * @param {unknown} rawScope
 * @returns {{ period: 7|14|30, scope: "school"|"academy" }}
 */
export const parseDashboardQuery = (rawPeriod, rawScope) => {
  const periodNum = Number(rawPeriod);
  const period = ALLOWED_PERIODS.has(periodNum) ? periodNum : 7;
  const scope =
    typeof rawScope === "string" && ALLOWED_SCOPES.has(rawScope)
      ? rawScope
      : "school";
  return { period, scope };
};

/** 그 역할로 등록된 사람 수. 두 학기에 등록된 사람도 한 명이다. */
const countPeople = (registrations, role) =>
  new Set(registrations.filter((r) => r.role === role).map((r) => String(r.user))).size;

/** @param {{ user: unknown, role: string }[]} registrations */
export const countStudentsAndTeachers = (registrations) => ({
  totalStudents: countPeople(registrations, "student"),
  totalTeachers: countPeople(registrations, "teacher"),
});

// 「1」과 「1학년」을 섞어 적은 학교에서 한 학년이 두 줄로 나왔다(2026-12-26 of-school-stats-real).
const gradeKeyOf = (grade) => String(grade || "").trim().replace(/^(\d+)\D*$/, "$1");

/** 앞 학기부터 차례로(학년도, 학기 이름). */
const bySeason = (a, b) =>
  String(a.year).localeCompare(String(b.year), "ko", { numeric: true }) ||
  String(a.term).localeCompare(String(b.term), "ko", { numeric: true });

/** 앞 학기부터 차례로. 시작일을 적은 학기끼리는 시작일로 견준다. */
const byStart = (a, b) =>
  (a.period?.start && b.period?.start && a.period.start.localeCompare(b.period.start)) || bySeason(a, b);

/**
 * 「지난 학기 대비」로 견줄 학기. 활성 학기보다 앞선 학기 가운데 가장 나중 것을 학교마다 하나씩 고른다.
 * 활성 학기가 둘이면(1·2학기) 그중 앞 학기보다도 앞선 것이다. 활성 학기가 없으면 가장 나중 학기의 앞 학기다.
 * @param {{ _id: unknown, school: unknown, year: string, term: string, isActivated?: boolean, period?: { start?: string } }[]} seasons
 * @returns {object[]}
 */
export const previousSeasonsOf = (seasons) => {
  const bySchool = new Map();
  for (const season of [...seasons].sort(byStart)) {
    const key = String(season.school);
    bySchool.set(key, [...(bySchool.get(key) || []), season]);
  }
  const hasActive = seasons.some((season) => season.isActivated);
  return [...bySchool.values()].flatMap((own) => {
    const at = hasActive ? own.findIndex((season) => season.isActivated) : own.length - 1;
    return at > 0 ? [own[at - 1]] : [];
  });
};

/**
 * 학년별 학생 수. 학년을 적지 않은 학생은 grade가 빈 글자다.
 * 여러 학기에 등록된 학생은 가장 나중 학기의 학년으로 한 번만 센다.
 * @param {{ season: unknown, user: unknown, role: string, grade?: string }[]} registrations
 * @param {{ _id: unknown, year: string, term: string }[]} seasons
 * @returns {{ grade: string, count: number }[]}
 */
export const countStudentsByGrade = (registrations, seasons) => {
  const order = new Map([...seasons].sort(bySeason).map((season, at) => [String(season._id), at]));
  const latest = new Map();
  for (const registration of registrations) {
    if (registration.role !== "student") continue;
    const at = order.get(String(registration.season)) ?? -1;
    const known = latest.get(String(registration.user));
    if (!known || at > known.at) latest.set(String(registration.user), { at, grade: gradeKeyOf(registration.grade) });
  }
  const counts = new Map();
  for (const { grade } of latest.values()) counts.set(grade, (counts.get(grade) || 0) + 1);
  return [...counts]
    .map(([grade, count]) => ({ grade, count }))
    .sort((a, b) => !a.grade - !b.grade || a.grade.localeCompare(b.grade, "ko", { numeric: true }));
};

const dayKeysFrom = (first, count) => Array.from({ length: count }, (_, i) => addDays(first, i));

/**
 * 오늘까지 `period`일의 날짜 열쇠(YYYY-MM-DD, 오늘 포함).
 * @param {number} period
 * @param {string} zone 날짜를 가르는 시간대. 기록 하나하나의 시각이 있으면 학교 시간대, 이미 UTC 날짜로 쌓인 RequestStat은 "UTC"
 * @param {Date} [now]
 * @returns {string[]}
 */
export const getDateKeys = (period, zone, now = new Date()) =>
  dayKeysFrom(addDays(dayKey(now, zone), 1 - period), period);

/** getDateKeys 바로 앞의 같은 길이 기간. */
export const getPreviousDateKeys = (period, zone, now = new Date()) =>
  dayKeysFrom(addDays(dayKey(now, zone), 1 - period * 2), period);

/**
 * Absolute change; null when previous is unavailable.
 * @param {number} current
 * @param {number|null|undefined} previous
 * @returns {number|null}
 */
export const absoluteDelta = (current, previous) => {
  if (previous === null || previous === undefined) return null;
  return current - previous;
};

/**
 * Percent change rounded to 1 decimal; null when previous is 0 or missing.
 * @param {number} current
 * @param {number|null|undefined} previous
 * @returns {number|null}
 */
export const percentDelta = (current, previous) => {
  if (previous === null || previous === undefined || previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
};

/**
 * Aggregate traffic rows into totals used for period comparison.
 * @param {{ requests: number, avgResponseTime: number, dataOut: number, uniqueUsers: number }[]} stats
 */
export const aggregateTraffic = (stats) => {
  const totalRequests = stats.reduce((s, d) => s + (d.requests || 0), 0);
  const totalDataOut = stats.reduce((s, d) => s + (d.dataOut || 0), 0);
  const totalUniqueUsers = stats.reduce((s, d) => s + (d.uniqueUsers || 0), 0);
  const avgResponseTime =
    totalRequests > 0
      ? Math.round(
          stats.reduce(
            (s, d) => s + (d.avgResponseTime || 0) * (d.requests || 0),
            0
          ) / totalRequests
        )
      : 0;
  return {
    requests: totalRequests,
    avgResponseTime,
    dataOut: totalDataOut,
    uniqueUsers: totalUniqueUsers,
  };
};

/**
 * @param {{ requests: number, totalTokens: number }[]} daily
 */
export const aggregateAiDaily = (daily) => {
  return {
    requests: daily.reduce((s, d) => s + (d.requests || 0), 0),
    totalTokens: daily.reduce((s, d) => s + (d.totalTokens || 0), 0),
    altTokens: daily.reduce((s, d) => s + loggedAltTokens(d), 0),
  };
};

/**
 * Build delta object with absolute + percent for each numeric field.
 * @param {Record<string, number>} current
 * @param {Record<string, number>|null} previous
 * @returns {Record<string, { absolute: number|null, percent: number|null }>}
 */
export const buildFieldDeltas = (current, previous) => {
  const out = {};
  for (const key of Object.keys(current)) {
    const prevVal = previous ? previous[key] : null;
    out[key] = {
      absolute: absoluteDelta(current[key], prevVal),
      percent: percentDelta(current[key], prevVal),
    };
  }
  return out;
};

/**
 * Aggregate period AI logs into top users and feature breakdown (Alt units).
 * @param {Array<{ userId?: string, userName?: string, feature?: string, totalTokens?: number, altTokens?: number }>} logs
 * @param {number} [topN=10]
 * @param {Set<string>|null} [nameable] 사용자 순위에 이름을 적을 사람의 _id. null이면 모두. 합계·기능별은 늘 모든 기록으로 센다.
 */
export const aggregateAiPeriodDetails = (logs = [], topN = 10, nameable = null) => {
  const byUser = new Map();
  const byFeature = new Map();
  let altTokens = 0;

  for (const log of logs) {
    const tokens = log.totalTokens || 0;
    const alt = loggedAltTokens(log);
    altTokens += alt;

    if (!nameable || nameable.has(String(log.user))) {
      const uid = log.userId || String(log.user || "unknown");
      const existingUser = byUser.get(uid) || {
        userId: uid,
        userName: log.userName || uid,
        requests: 0,
        totalTokens: 0,
        altTokens: 0,
      };
      existingUser.requests += 1;
      existingUser.totalTokens += tokens;
      existingUser.altTokens += alt;
      if (log.userName) existingUser.userName = log.userName;
      byUser.set(uid, existingUser);
    }

    const feature = log.feature || "unknown";
    const existingFeature = byFeature.get(feature) || {
      feature,
      requests: 0,
      totalTokens: 0,
      altTokens: 0,
    };
    existingFeature.requests += 1;
    existingFeature.totalTokens += tokens;
    existingFeature.altTokens += alt;
    byFeature.set(feature, existingFeature);
  }

  const withAlts = (row) => ({
    ...row,
    totalAlts: tokensToAlts(row.altTokens),
  });

  const topUsers = [...byUser.values()]
    .map(withAlts)
    .sort(
      (a, b) =>
        b.altTokens - a.altTokens || b.requests - a.requests
    )
    .slice(0, topN);

  const byFeatureList = [...byFeature.values()]
    .map((row) => ({ ...withAlts(row), label: aiFeatureLabel(row.feature) })) // 화면 말은 서버 표 하나로(#2572)
    .sort((a, b) => b.altTokens - a.altTokens);

  return {
    totalAlts: tokensToAlts(altTokens),
    tokensPerAlt: TOKENS_PER_ALT,
    topUsers,
    byFeature: byFeatureList,
  };
};

/** AI 사용 기록의 기능 값을 화면 말로(frontend dashboardFormat.ts AI_FEATURE_LABELS와 같은 표). 모르는 값은 그대로. */
const AI_FEATURE_LABELS = {
  chat: "Alter 대화",
  agent: "Alter 에이전트",
  search: "학사 검색",
  "alter-web-search": "웹 검색",
  "alter-image-gen": "이미지 생성",
  prompt_refine: "프롬프트 다듬기", // 없앤 기능. 지난 사용 기록의 이름으로만 남긴다
  "form-ai-chat": "양식 AI 대화",
  form_draft: "양식 초안",
  form_response_draft: "양식 응답 초안",
  syllabus_draft: "강의계획서 초안",
  syllabus_review: "강의계획서 검토",
  guidelines_template: "작성 지침 템플릿",
  evaluation_draft: "평가 초안",
  assessment_grade: "평가 채점",
  archive_draft: "기록 초안",
  document_draft: "문서 초안",
  document_review: "문서 검토",
  talk_notes: "대화 정리",
  meeting_minutes: "대화 정리", // talk_notes의 옛 이름. 지난 사용 기록에만 있다
  deck_draft: "발표 초안",
  sheet_draft: "시트 초안",
  site_draft: "홈페이지 초안",
  activity_draft: "활동 초안",
  skill_review: "스킬 결과 점검",
  unknown: "기타",
};

/** @param {string} feature */
export const aiFeatureLabel = (feature) => AI_FEATURE_LABELS[feature] || feature || "기타";
