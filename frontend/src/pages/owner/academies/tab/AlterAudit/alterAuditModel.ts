import { TAlterAuditRecord } from "types/alterAudits";

/** 판정 값을 화면 말로. 모르는 값은 그대로 보인다. */
export const DECISION_LABELS: Record<string, string> = {
  allow: "허용",
  execute: "실행",
  propose: "제안",
  needs_confirmation: "확인 대기",
  cancel: "취소",
  deny: "거절",
  view: "열람",
};

export const decisionLabel = (decision?: string) =>
  (decision && DECISION_LABELS[decision]) || decision || "-";

/** `mcp:<도구>`는 외부 AI 연결로 부른 도구다. */
export const skillLabel = (skillId?: string) => {
  const id = String(skillId || "");
  if (!id) return "-";
  if (id.startsWith("mcp:")) return `외부 AI · ${id.slice(4)}`;
  return id;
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

export type TAuditFilter = { decision: string; text: string };

/** 판정과 글자(사람·스킬·사유·질문)로 거른다. 열람 기록은 판정을 「열람」으로 고를 때만 보인다. */
export const filterAudits = (records: TAlterAuditRecord[], filter: TAuditFilter) => {
  const text = filter.text.trim().toLowerCase();
  return records.filter((row) => {
    if (filter.decision) {
      if (row.decision !== filter.decision) return false;
    } else if (row.decision === "view") {
      return false;
    }
    if (!text) return true;
    return [row.userName, row.userId, row.skillId, row.reasonCode, row.maskedQuery]
      .some((value) => String(value || "").toLowerCase().includes(text));
  });
};

export const percent = (rate: number) => `${Math.round((Number(rate) || 0) * 100)}%`;

export const formatAuditTime = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("ko-KR", {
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
