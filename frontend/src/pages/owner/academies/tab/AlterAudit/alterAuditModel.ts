import i18n from "i18n";
import { intlLocale } from "i18n/format";
import { TAlterAuditRecord } from "types/alterAudits";

/** 판정 값(화면 말은 사전 owner:audit.decision.*에서 찾는다). 모르는 값은 그대로 보인다. */
export const DECISIONS = [
  "allow",
  "execute",
  "propose",
  "needs_confirmation",
  "cancel",
  "deny",
  "view",
  // 에이전트가 "할 수 없다"고 답한 대화. 빠진 기능 후보로 모은다.
  "cannot",
  // 내용을 건네면서 일부만 확인할 수 없다고 짚은 답(#964).
  "partial",
  // 모델 라우터 그림자 호출의 규칙 결과 비교(#871). 사용자 응답에는 쓰지 않았다.
  "shadow",
  // 저장 뒤 확인되지 않은 쓰기를 사용자가 다시 확인한 기록(#879).
  "recheck",
] as const;
type TDecision = (typeof DECISIONS)[number];

/** 기록 종류로 거르기(#879 Q3). 거절과 확인 안 됨은 종류와 상관없이 판정·확인 결과로 고른다. */
export const KIND_FILTERS = [
  { value: "", key: "all" },
  { value: "read", key: "read" },
  { value: "write", key: "write" },
  { value: "deny", key: "deny" },
  { value: "unconfirmed", key: "unconfirmed" },
] as const;

export const kindLabel = (key: (typeof KIND_FILTERS)[number]["key"]) => i18n.t(`owner:audit.kind.${key}` as const);

const matchesKind = (row: TAlterAuditRecord, kind: string) => {
  if (kind === "deny") return row.decision === "deny";
  if (kind === "unconfirmed") return row.check === "failed" || row.check === "error";
  if (kind === "read" || kind === "write") return row.kind === kind;
  return true;
};

/** 저장 뒤 다시 읽은 결과를 화면 말로. 확인할 방법이 없던 저장(none)과 빈 값은 보이지 않는다. */
export const checkLabel = (check?: string) =>
  check === "failed"
    ? i18n.t("owner:audit.check.failed")
    : check === "error"
    ? i18n.t("owner:audit.check.error")
    : check === "ok"
    ? i18n.t("owner:audit.check.ok")
    : "";

export const decisionLabel = (decision?: string) =>
  decision && (DECISIONS as readonly string[]).includes(decision)
    ? i18n.t(`owner:audit.decision.${decision as TDecision}` as const)
    : decision || "-";

/**
 * Alter 도구 id → 화면 이름. 이름은 사전(owner:audit.tool.<id>)에 두고 백엔드 도구 정의의 label과 같게 둔다.
 * 사전에 없는 id는 그대로 보인다.
 */
const toolName = (id: string) => {
  const key = `owner:audit.tool.${id}`;
  return i18n.exists(key) ? i18n.t(key as "owner:audit.tool.web_search") : id;
};

/** `mcp:<도구>`는 외부 AI 연결로 부른 도구다. */
export const skillLabel = (skillId?: string) => {
  const id = String(skillId || "");
  if (!id) return "-";
  if (id.startsWith("mcp:")) return i18n.t("owner:audit.externalAi", { name: toolName(id.slice(4)) });
  return toolName(id);
};

/** 날짜 칸(YYYY-MM-DD, 내 시간대)을 API 쿼리로. 빈 값은 보내지 않고, 끝 날짜는 그날 끝까지. */
export const auditQuery = (input: { academyId?: string; fromDay?: string; toDay?: string }) => {
  const query: { academyId?: string; from?: string; to?: string } = {};
  if (input.academyId) query.academyId = input.academyId;
  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (input.fromDay && day.test(input.fromDay)) {
    query.from = new Date(`${input.fromDay}T00:00:00`).toISOString();
  }
  if (input.toDay && day.test(input.toDay)) {
    query.to = new Date(`${input.toDay}T23:59:59.999`).toISOString();
  }
  return query;
};

/** 오늘 포함 n일 전의 날짜 칸 값. */
export const dayInput = (daysAgo: number, now = new Date()) => {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export type TAuditFilter = { decision: string; text: string; kind?: string };

/** 판정과 글자(사람·스킬·사유·질문)로 거른다. 열람·라우터 비교 기록은 그 판정을 고를 때만 보인다. */
export const filterAudits = (records: TAlterAuditRecord[], filter: TAuditFilter) => {
  const text = filter.text.trim().toLowerCase();
  return records.filter((row) => {
    if (filter.decision) {
      if (row.decision !== filter.decision) return false;
    } else if (row.decision === "view" || row.decision === "shadow") {
      return false;
    }
    if (filter.kind && !matchesKind(row, filter.kind)) return false;
    if (!text) return true;
    return [row.userName, row.userId, row.skillId, skillLabel(row.skillId), row.reasonCode, row.maskedQuery]
      .some((value) => String(value || "").toLowerCase().includes(text));
  });
};

export const percent = (rate: number) => `${Math.round((Number(rate) || 0) * 100)}%`;

export const formatAuditTime = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString(intlLocale(), {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

/** 스킬별 호출 수 많은 순. */
export const skillRows = (bySkill: Record<string, { calls: number; denies: number; denyRate: number }>) =>
  Object.entries(bySkill || {})
    .map(([id, row]) => ({ id, ...row }))
    .sort((a, b) => b.calls - a.calls || a.id.localeCompare(b.id));

/** 기록 목록을 한 번에 보이는 수. 「더 보기」로 이만큼씩 늘린다. */
export const AUDIT_PAGE_SIZE = 10;

/** 스킬·도구별 표를 접었을 때 보이는 줄 수. */
export const SKILL_PREVIEW_COUNT = 5;

/** 기간 빠른 선택(오늘 포함 n일). */
export const RANGE_PRESETS = [
  { days: 1, key: "today" },
  { days: 7, key: "d7" },
  { days: 30, key: "d30" },
] as const;

export const presetLabel = (key: (typeof RANGE_PRESETS)[number]["key"]) => i18n.t(`owner:audit.range.${key}` as const);

/** 날짜 칸 값이 오늘 기준 n일 프리셋과 같은지. */
export const matchesPreset = (fromDay: string, toDay: string, days: number, now = new Date()) =>
  fromDay === dayInput(days - 1, now) && toDay === dayInput(0, now);

const dayKey = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** 기록을 내 시간대 날짜별로 묶는다(들어온 순서 유지). 시각을 읽을 수 없으면 「날짜 없음」. */
export const groupAuditsByDay = (records: TAlterAuditRecord[]) => {
  const groups: Array<{ day: string; rows: TAlterAuditRecord[] }> = [];
  records.forEach((row) => {
    const day = dayKey(row.createdAt) || i18n.t("owner:audit.noDate");
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.rows.push(row);
    else groups.push({ day, rows: [row] });
  });
  return groups;
};

export const formatAuditClock = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleTimeString(intlLocale(), { hour: "2-digit", minute: "2-digit" });
};

export const formatAuditDay = (day: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return day;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.toLocaleDateString(intlLocale(), { month: "long", day: "numeric", weekday: "short" });
};

/**
 * 단계 계획이 있는 기록을 작업(taskId)별로 묶는다(#879 Q3). 최근에 움직인 작업이 먼저고,
 * 한 작업 안에서는 단계를 한 순서(오래된 것부터)로 보인다. 작업이 없는 기록은 빠진다.
 */
export const groupAuditsByTask = (records: TAlterAuditRecord[]) => {
  const groups = new Map<string, TAlterAuditRecord[]>();
  records.forEach((row) => {
    const task = String(row.taskId || "");
    if (!task) return;
    if (!groups.has(task)) groups.set(task, []);
    groups.get(task)!.push(row);
  });
  const time = (row: TAlterAuditRecord) => new Date(row.createdAt).getTime() || 0;
  return Array.from(groups.entries()).map(([taskId, rows]) => ({
    taskId,
    rows: [...rows].sort((a, b) => time(a) - time(b)),
  }));
};
