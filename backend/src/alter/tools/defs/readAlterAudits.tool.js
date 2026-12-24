/**
 * Alter 감사 로그 읽기(#1098). 「오늘 관리자 작업 감사 로그 확인해 줘」에 읽을 도구가 없어 못 한다고 답했다.
 * 화면(관리자 › AI 설정 › Alter 감사 로그)과 같은 viewAlterAudits로 읽어 권한·보존 규칙·열람 기록이 같다.
 * 학원 관리자는 자기 학원 기록만, 소유자도 이 도구로는 지금 학원만 본다. 질문 원문은 싣지 않는다.
 * 날짜는 한국 시각(UTC+9) 하루 단위다.
 */

import { readParts } from "../../core/sayLine.js";
import { auditPieces } from "../lib/readParts.js";
import { z } from "zod";
import { viewAlterAudits } from "../../../services/alterAudit.js";
import { viewAlterConfirmations } from "../../../services/alterConfirmations.js";
import { confirmationSummary, shortStamp } from "../lib/confirmationLines.js";
import { wallDateTime, wallParts, wallRangeEdge } from "../lib/wallTime.js";
import { addDays, dayKey } from "../../core/time.js";
import { defineTool } from "../defineTool.js";
import { chatOnly } from "../lib/chatOnly.js";

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const ROW_CAP = 40;

const DECISIONS = {
  allow: "허용",
  execute: "실행",
  propose: "제안",
  needs_confirmation: "확인 대기",
  cancel: "취소",
  deny: "거절",
  view: "열람",
  cannot: "못 한다고 답함",
  partial: "일부만 답함",
  recheck: "다시 확인",
  apply: "카드 눌러 반영",
};
const WRITE_DECISIONS = new Set(["propose", "execute", "cancel", "needs_confirmation", "recheck", "apply"]);
const FILTERS = {
  all: () => true,
  write: (row) => WRITE_DECISIONS.has(row.decision),
  deny: (row) => row.decision === "deny",
  unconfirmed: (row) => row.check === "failed" || row.check === "error",
};


/** 날짜 범위: day(없으면 오늘)부터 days일. */
export const auditRange = ({ day, days = 1 } = {}, now = new Date(), at = undefined) => {
  const start = DAY_RE.test(String(day || "")) ? String(day) : wallParts(now, at).date;
  // 2월 30일처럼 넘치는 날은 전처럼 다음 달로 넘겨 읽는다(달이 틀리면 틀린 날짜).
  const [y, m, d] = start.split("-").map(Number);
  const key = m >= 1 && m <= 12 && d >= 1 && d <= 31 ? dayKey(Date.UTC(y, m - 1, d), "UTC") : "";
  const from = (key && wallDateTime(key, "00:00", at)) || new Date(NaN);
  // 끝은 마지막 날의 마지막 순간이다(24시간을 더하면 서머타임이 바뀌는 날에 한 시간 어긋난다. 서울은 같다).
  const to = (key && wallRangeEdge(addDays(key, Math.min(Math.max(Number(days) || 1, 1), 31) - 1), "end", at)) || new Date(NaN);
  return { from, to, label: days > 1 ? `${start}부터 ${days}일` : start };
};

/** 화면 기록 한 줄을 모델에 줄 한 줄로(이름·시각·작업·판정·사유·확인, 질문 원문 없음). 작업은 화면 이름으로(#1924: get_current_screen이 그대로 나옴). */
export const auditLine = (row, label = (name) => name, at = undefined) =>
  [
    shortStamp(row.createdAt, at),
    row.userName || "이름 없음",
    row.role || "",
    label(row.skillId || row.kind || ""),
    DECISIONS[row.decision] || row.decision || "",
    row.reasonCode || "",
    row.check && row.check !== "none" ? `저장 확인 ${row.check}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

export default defineTool({
  name: "read_alter_audits", mcp: "off",
  label: "Alter 감사 로그",
  activity: "Alter 감사 로그 읽는 중",
  description:
    "이 학원의 Alter 감사 로그(누가 언제 어떤 작업을 했고 허용·실행·거절됐는지)와 확인 요청(확인 카드 대기·승인·취소·기한 지남)을 하루 단위로 읽습니다. 학원 관리자만. 질문 원문은 주지 않습니다.",
  input: z
    .object({
      day: z.string().trim().max(10).optional().describe("시작 날짜 YYYY-MM-DD(한국 시각). 비우면 오늘"),
      days: z.number().int().min(1).max(31).optional().describe("며칠 치(기본 1)"),
      filter: z.enum(["all", "write", "deny", "unconfirmed"]).optional().describe("all 전부, write 쓰기(제안·실행), deny 거절, unconfirmed 저장 확인 안 됨"),
      mine: z.boolean().optional().describe("true면 내 기록만"),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  promptHints: ["Alter 감사 로그·작업 기록·확인 요청은 read_alter_audits로 읽고 counts·rows·confirmations로만 답하세요(학원 관리자만)."],
  // 업무 갈래 정규식은 동결이라(skills.js) 갈래로 묶지 않는다. 학원 관리자 채팅 턴에만 싣는다(runAlterAgent auditReader).
  include: (deps = {}) => deps.auditReader === true && chatOnly(deps),
  async handler(ctx, args = {}) {
    if (!["owner", "admin"].includes(String(ctx.user?.auth || ""))) {
      return { error: "Alter 감사 로그는 학원 관리자만 볼 수 있습니다.", summary: "Alter 감사 로그는 학원 관리자만 볼 수 있습니다." };
    }
    const range = auditRange(args, new Date(), ctx);
    const view = await (ctx.deps?.viewAlterAudits || viewAlterAudits)({
      user: ctx.user,
      academyId: ctx.academyId,
      queryAcademyId: ctx.academyId,
      from: range.from.toISOString(),
      to: range.to.toISOString(),
      skipViews: true,
      tally: true,
      ...(args.mine ? { tallyUserId: String(ctx.user?._id || "") } : {}),
    });
    // 확인 요청은 감사 로그가 아니라 확인 카드 저장소에서 읽는다(#1098 재검증). 못 읽어도 감사 로그는 답한다.
    const confirm = await (ctx.deps?.viewAlterConfirmations || viewAlterConfirmations)({ academyId: ctx.academyId, from: range.from, to: range.to })
      .then((view) => confirmationSummary(view, range.label, ctx))
      .catch(() => ({ confirmations: { unread: true }, line: "확인 요청 기록은 읽지 못했습니다(없다고 말하지 마세요)." }));
    // 이 도구가 남긴 열람 기록은 세지 않는다.
    const me = String(ctx.user?._id || "");
    const rows = (view.records || []).filter((row) => row.decision !== "view" && (!args.mine || String(row.userId || "") === me)).filter(FILTERS[args.filter || "all"]);
    const { getTool } = ctx.deps?.getTool ? ctx.deps : await import("../registry.js");
    const label = (name) => getTool(name)?.label || name;
    const counts = {};
    // 총계·판정별 수는 기간 전체를 센 값(tally)으로: 목록은 최근 200건까지라 그 수로 세면 읽을 때마다 흔들렸다(#1924).
    const filter = FILTERS[args.filter || "all"];
    const tallied = view.tally && args.filter !== "unconfirmed" ? Object.entries(view.tally).filter(([decision]) => filter({ decision })) : null;
    if (tallied) for (const [decision, n] of tallied) counts[DECISIONS[decision] || decision] = (counts[DECISIONS[decision] || decision] || 0) + n;
    else for (const row of rows) counts[DECISIONS[row.decision] || row.decision] = (counts[DECISIONS[row.decision] || row.decision] || 0) + 1;
    const total = tallied ? tallied.reduce((sum, [, n]) => sum + n, 0) : rows.length;
    const people = new Set(rows.map((row) => row.userName || row.userId).filter(Boolean));
    const countText = Object.entries(counts).map(([label, n]) => `${label} ${n}`).join(", ");
    const asOf = shortStamp(new Date(), ctx).slice(6);
    const byDecision = Object.fromEntries(Object.entries(counts).map(([label, n]) => [Object.keys(DECISIONS).find((id) => DECISIONS[id] === label) || label, n]));
    return {
      range: range.label,
      total,
      counts,
      rows: rows.slice(0, ROW_CAP).map((row) => auditLine(row, label, ctx)),
      ...(total > ROW_CAP ? { more: total - Math.min(rows.length, ROW_CAP) } : {}),
      confirmations: confirm.confirmations,
      summary: readParts(`${
        total
          ? `${range.label}${args.mine ? " 내" : ""} Alter 감사 기록 ${total}건(${countText}, ${asOf} 기준), 최근 기록의 사용자 ${people.size}명. 최근 ${Math.min(rows.length, ROW_CAP)}건은 rows에 있습니다. Alter에게 물을 때마다 그 요청도 기록에 더해져, 앞서 답한 수보다 늘어난 것은 그 사이 쌓인 기록입니다(앞 답이 틀린 것이 아님).`
          : `${range.label}에는 Alter 감사 기록이 없습니다.`
      } ${confirm.line}`, total ? `${range.label}${args.mine ? " 내" : ""} Alter 감사 기록 ${total}건(${countText}, ${asOf} 기준), 최근 기록의 사용자 ${people.size}명` : `${range.label}에는 Alter 감사 기록이 없습니다`, total ? auditPieces({ day: range.label.slice(0, 10), days: range.label.length > 10 ? Number(args.days) : 1, mine: Boolean(args.mine), n: total, counts: byDecision, time: asOf, users: people.size }) : [range.label.length > 10 ? null : ["read.auditsNone", { day: range.label }]]),
    };
  },
});
