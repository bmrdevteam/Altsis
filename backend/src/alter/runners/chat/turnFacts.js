/**
 * 코드가 미리 셈해 둔 사실(해·요일·학년도·금액 합·횟수·등급 구간)을 스킬에도 준다.
 *
 * 이 안내는 에이전트의 지시문에만 붙어, 일을 스킬에 맡기자 1월 행사 안내문이 「2027학년도」로 나왔다(2026-12-30 fn1 of-notice-pack).
 * 목록과 조건은 agent/turnNotes/notes.js 하나를 함께 쓴다. 여기서는 스킬이 쓸 수 있는 것만 고른다.
 */
import { TURN_NOTES, buildTurnNotes } from "../../agent/turnNotes/index.js";
import { zoneOf } from "../../core/time.js";
import { SHEET_NOTE, sheetBlock } from "../../tools/lib/schoolSheet.js";

const RUN_CODE = "run_code";
const FACTS = new Set([
  "head-tag", "relative-dates", "given-years", "wrong-weekday", "weekday-span", "next-week-same", "school-year", "year-shift",
  "trip-sums", "given-sums", "paid-hours", "people-sum", "turn-gaps", "report-budget", "doc-slips",
  "score-scale", "score-bands", "score-cap", "points", "rubric", "feedback", "choice-rounds", "shared-times",
  "asked-lines", "asked-steps", "spoken-length", "table-sides", "rename-fits", "filled-blank", "two-receivers", "per-whom",
  "personal-letter", "from-record", "masked-names",
]);
const NOTES = TURN_NOTES.filter((note) => FACTS.has(note.id));
/** 다른 도구를 부르라는 안내는 스킬이 따를 수 없다. */
const namesTool = (text) => /[a-z]+_[a-z_]+/.test(text);

/** 이번 말에 붙는 사실들. 없으면 "". */
export const turnFactsFor = (prepared, { priorDoc = null } = {}) => {
  const { ctx = {}, input = {} } = prepared;
  const message = String(input.message || "");
  const turn = { message, input, ctx, priorDoc, mode: "chat", now: ctx.now ? new Date(ctx.now) : new Date(), timeZone: zoneOf(ctx), runnable: [{ name: RUN_CODE }] };
  const lines = NOTES.map((note) => buildTurnNotes(turn, [note]).text.replaceAll(RUN_CODE, "코드")).filter((text) => text && !namesTool(text));
  const sheet = sheetBlock(ctx.schoolSheet);
  if (sheet) lines.push(SHEET_NOTE);
  return lines.length ? [`[이번 말에서 코드가 셈한 사실과 지킬 것]\n${lines.join("\n")}`, sheet].filter(Boolean).join("\n\n") : "";
};
