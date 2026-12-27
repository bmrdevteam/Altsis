/**
 * Audit-log shape for Q7.
 * A record lives until the school year after its own school year ends.
 * Example: a 2026 school-year record expires at the end of school year 2027.
 * The default year starts on 1 March when an academy has no year boundary.
 */

import { cleanProbe } from "./turnProbe.js";

export const DEFAULT_SCHOOL_YEAR_START = Object.freeze({ month: 3, day: 1 });

export const AUDIT_LOG_FIELDS = Object.freeze([
  "createdAt",
  "expiresAt",
  "academyId",
  "userId",
  "role",
  "skillId",
  "kind",
  "decision",
  "reasonCode",
  "conversationId",
  "confirmationId",
  "costEstimate",
  "compare",
  "viewAcademyId",
  "viewFrom",
  "viewTo",
  "taskId",
  "stepId",
  "tokenId",
  "clientIp",
  "check",
  // 턴 기록(#875, decision "trace"): 단계 줄과 붙은 턴 노트 id. 소유자만 본다.
  "stages",
  "noteIds",
  // 턴 살핌(core/turnProbe.js): 앞 문서·도구 이름과 인자 길이·끊김·초안 출처. 글은 없다.
  "probe",
]);

/** 남기지 않는 것. 사람이 쓴 글은 가려도 이름이 남아, 질문은 앞부분도 받지 않는다. 무엇을 했는지는 이름·판정·id로 본다. */
export const AUDIT_OMITTED = Object.freeze([
  "query",
  "prompt",
  "modelResponse",
  "studentPii",
]);

/** owner sees every academy and every field. admin sees one academy, summary only. */
export const AUDIT_VIEW = Object.freeze({
  owner: Object.freeze({ scope: "all-academies", fields: "full" }),
  admin: Object.freeze({
    scope: "own-academy",
    // kind·taskId·stepId: 감사 화면의 읽기/쓰기 거르기와 작업별 묶기(#879 Q3). 질문 원문이 아니라 id다.
    fields: Object.freeze(["createdAt", "userId", "role", "skillId", "kind", "decision", "reasonCode", "compare", "taskId", "stepId", "check"]),
  }),
  manager: Object.freeze({ scope: "none", fields: Object.freeze([]) }),
});

const asDate = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date;
};

/** School year label for an instant. March is the default start. */
export const schoolYearOf = (value, start = DEFAULT_SCHOOL_YEAR_START) => {
  const date = asDate(value);
  if (!date) return null;
  const month = start?.month || DEFAULT_SCHOOL_YEAR_START.month;
  const year = date.getUTCFullYear();
  const current = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const startDay = start?.day || 1;
  if (current > month || (current === month && day >= startDay)) return year;
  return year - 1;
};

/** Last UTC millisecond of February in the calendar year after `schoolYear`. */
export const schoolYearEndsAt = (schoolYear) => {
  const year = Number(schoolYear);
  if (!Number.isInteger(year)) return null;
  return new Date(Date.UTC(year + 1, 2, 0, 23, 59, 59, 999));
};

/** End of the following school year. */
export const auditExpiresAt = (createdAt, start = DEFAULT_SCHOOL_YEAR_START) => {
  const schoolYear = schoolYearOf(createdAt, start);
  if (schoolYear == null) return null;
  return schoolYearEndsAt(schoolYear + 1);
};

export const auditIsExpired = (record, now = new Date()) => {
  const expires = asDate(record?.expiresAt);
  const at = asDate(now);
  if (!expires || !at) return false;
  return expires.getTime() <= at.getTime();
};

/** 저장 뒤 다시 읽은 결과의 값(#879, tools/lib/verifySaved.js). */
export const SAVE_CHECKS = Object.freeze(["ok", "failed", "error", "none"]);

const textOf = (value, max = 160) => String(value || "").replace(/\s+/g, " ").trim().slice(0, max);

/**
 * 감사 기록에 남기는 접속 주소. 어느 망에서 왔는지만 알 만큼 남긴다: IPv4는 마지막 칸을 0으로,
 * IPv6은 앞 세 칸만. 그 밖의 값은 남기지 않는다.
 */
export const maskClientIp = (value) => {
  const ip = String(value || "").trim().replace(/^::ffff:/i, "");
  const v4 = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/);
  if (v4) return `${v4[1]}.${v4[2]}.${v4[3]}.0`;
  if (/^[0-9a-f:]+$/i.test(ip) && ip.includes(":")) return `${ip.split(":").slice(0, 3).join(":")}::`;
  return "";
};

/** 턴 기록에 남기는 단계·노트 수의 한도. 한 턴은 보통 단계 15개, 노트 10개 안팎이다. */
export const TRACE_ROW_LIMIT = 40;
const count = (value) => (Number.isFinite(Number(value)) ? Math.max(0, Math.round(Number(value))) : 0);

/** 단계 줄: 이름·시작(턴 기준 ms)·소요·모델 호출 수·오류 코드·건너뜀만 남긴다(agent/turnTrace.js). */
const traceStages = (stages) =>
  (Array.isArray(stages) ? stages : [])
    .slice(0, TRACE_ROW_LIMIT)
    .map((row) => ({
      name: textOf(row?.name, 40),
      at: count(row?.at),
      ms: count(row?.ms),
      modelCalls: count(row?.modelCalls),
      ...(row?.error ? { error: textOf(row.error, 40) } : {}),
      ...(row?.skipped ? { skipped: true } : {}),
    }))
    .filter((row) => row.name);

const traceNoteIds = (ids) =>
  (Array.isArray(ids) ? ids : []).map((id) => textOf(id, 40)).filter(Boolean).slice(0, TRACE_ROW_LIMIT);

/** 라우터 비교 요약의 한 칸(runners/chat/shadowRoute.js): 스킬·갈래 이름이나 수. 이 꼴이 아닌 글은 버린다. */
const COMPARE_PART = /^(?:(?:rules|model|missing|extra)=[\w:,-]{1,80}|(?:ms|tokens)=\d{1,9})$/;

const compareOf = (decision, value) =>
  decision === "shadow" ? textOf(value, 300).split(" ").filter((part) => COMPARE_PART.test(part)).join(" ") : "";

/** Stored row. What people or the model wrote (AUDIT_OMITTED) is dropped. */
export const toAuditRecord = (input = {}, now = new Date()) => {
  const createdAt = asDate(input.createdAt) || now;
  const record = {
    createdAt,
    expiresAt: auditExpiresAt(createdAt),
    academyId: textOf(input.academyId, 80),
    userId: textOf(input.userId, 80),
    role: textOf(input.role, 32),
    skillId: textOf(input.skillId, 80),
    kind: textOf(input.kind, 32),
    decision: textOf(input.decision, 32),
    reasonCode: textOf(input.reasonCode, 64),
    conversationId: textOf(input.conversationId, 80),
    confirmationId: textOf(input.confirmationId, 80),
    viewAcademyId: textOf(input.viewAcademyId, 80),
    viewFrom: textOf(input.viewFrom, 40),
    viewTo: textOf(input.viewTo, 40),
    // 쓰기의 작업·단계(#879). 남은 단계 계획의 id와 그 안의 단계 번호. 계획 없는 쓰기는 빈 값.
    taskId: textOf(input.taskId, 80),
    stepId: textOf(input.stepId, 16),
    // 저장 뒤 다시 읽은 결과(#879): ok, failed(다시 읽으니 다름), error(읽지 못함), none(읽는 법이 없는 도구).
    check: SAVE_CHECKS.includes(input.check) ? input.check : "",
    // MCP 호출(#2117 다음): 어느 토큰으로, 어느 망에서 불렀는지. 채팅 기록은 빈 값.
    tokenId: textOf(input.tokenId, 80),
    clientIp: maskClientIp(input.clientIp),
  };
  if (Number.isFinite(Number(input.costEstimate))) {
    record.costEstimate = Number(input.costEstimate);
  }
  const compare = compareOf(record.decision, input.compare);
  if (compare) record.compare = compare;
  const stages = traceStages(input.stages);
  if (stages.length) record.stages = stages;
  const noteIds = traceNoteIds(input.noteIds);
  if (noteIds.length) record.noteIds = noteIds;
  const probe = cleanProbe(input.probe);
  if (probe) record.probe = probe;
  return record;
};

/** owner: every field. admin: summary. manager and below: nothing. */
export const projectAudit = (record, role) => {
  const view = AUDIT_VIEW[role] || AUDIT_VIEW.manager;
  if (!view || view.scope === "none") return null;
  const fields = view.fields === "full" ? AUDIT_LOG_FIELDS : view.fields;
  const projected = {};
  for (const field of fields) {
    // 전에는 비교 요약을 maskedQuery 칸에 적었다. 그 칸의 질문 글(다른 판정의 옛 기록)은 누구에게도 내보내지 않는다.
    const value = field === "compare" ? compareOf(record?.decision, record?.compare || record?.maskedQuery) : record?.[field];
    if (value == null || value === "" || (Array.isArray(value) && !value.length)) continue;
    projected[field] = value;
  }
  return projected;
};

/** 호출·거절로 세지 않는 판정: 열람, 라우터 그림자 비교(#871), 턴 기록(#875). */
export const NOT_CALLS = Object.freeze(["view", "shadow", "trace"]);

/** Skill calls and denials. */
export const summarizeAudits = (records, { includeCost = false } = {}) => {
  const rows = (records || []).filter((row) => row && !NOT_CALLS.includes(row.decision));
  const calls = rows.length;
  const denies = rows.filter((row) => row.decision === "deny").length;
  const bySkill = {};
  for (const row of rows) {
    const id = row.skillId || "unknown";
    if (!bySkill[id]) bySkill[id] = { calls: 0, denies: 0, denyRate: 0 };
    bySkill[id].calls += 1;
    if (row.decision === "deny") bySkill[id].denies += 1;
  }
  for (const bucket of Object.values(bySkill)) {
    bucket.denyRate = bucket.calls ? bucket.denies / bucket.calls : 0;
  }
  const metrics = {
    calls,
    denies,
    denyRate: calls ? denies / calls : 0,
    bySkill,
  };
  if (includeCost) {
    metrics.costEstimate = rows.reduce((sum, row) => sum + (Number(row.costEstimate) || 0), 0);
  }
  return metrics;
};
