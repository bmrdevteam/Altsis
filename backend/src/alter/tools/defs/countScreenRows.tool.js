/**
 * 지금 화면 목록에서 조건이 겹치는 항목을 코드가 센다(기준선 r10·r11 ct-screen-filter-count, 2026-12-17).
 *
 * 화면 데이터를 턴 앞에 실은 뒤(agent/screenPreread.js) 「1학년 중 8점 이상」처럼 조건 둘이 겹치는 셈을 모델이 표에서 다시 세다
 * 두 회차 연속 틀렸다(정답 2명에 3명, 괄호에 2학년 학생을 넣었다 뺌). 값별 수(screenGroups)는 칸 하나씩만 세므로,
 * 겹치는 조건은 모델이 칸 이름과 값만 고르고 세는 일은 이 도구가 한다. 화면이 보낸 항목만 읽고 서버에서 새로 불러오지 않는다.
 */

import { shownAs } from "../../core/sayLine.js";
import { z } from "zod";
import { defineTool } from "../defineTool.js";
import { chatOnly } from "../lib/chatOnly.js";
import { screenOf } from "../../core/screenContext.js";
import { count, withMustSay } from "../../core/counts.js";

const NUMBER_RE = /^-?\d+(?:\.\d+)?$/;
// 숫자 하나 뒤에 숫자 없는 끝말(「1학년」「9점」「3반」). 끝말 낱말을 늘어놓지 않고 꼴로 뗀다(.github 한국어 낱말 래칫).
// 「2학년 3반」처럼 숫자가 둘이면 떼지 않고 글자 그대로 견준다.
const NUMBER_TAIL_RE = /^(-?\d+(?:\.\d+)?)\D+$/;
const NAMES_MAX = 30;

const squash = (value) => String(value ?? "").replace(/\s+/g, "").toLowerCase();
const bare = (value) => {
  const flat = squash(value).replace(/,/g, "");
  const tail = flat.match(NUMBER_TAIL_RE);
  return tail ? tail[1] : flat;
};
const numberOf = (value) => {
  const flat = bare(value);
  return NUMBER_RE.test(flat) ? Number(flat) : null;
};
const blank = (value) => !String(value ?? "").trim() || String(value).trim() === "-";

/** 조건 하나를 읽을 수 있는 말로. */
const conditionText = (c) =>
  [
    c.equals != null ? `${c.field} = ${c.equals}` : "",
    c.atLeast != null ? `${c.field} ${c.atLeast} 이상` : "",
    c.atMost != null ? `${c.field} ${c.atMost} 이하` : "",
    c.blank === true ? `${c.field} 빈 칸` : "",
    c.blank === false ? `${c.field} 값 있음` : "",
  ]
    .filter(Boolean)
    .join(", ");

const matches = (raw, c) => {
  if (c.blank === true && !blank(raw)) return false;
  if (c.blank === false && blank(raw)) return false;
  if (c.equals != null && bare(raw) !== bare(c.equals)) return false;
  if (c.atLeast != null || c.atMost != null) {
    const n = numberOf(raw);
    if (n == null) return false;
    if (c.atLeast != null && n < c.atLeast) return false;
    if (c.atMost != null && n > c.atMost) return false;
  }
  return true;
};

/**
 * @param {{ items: Array<{ title: string, fields: Record<string, string> }> }} view screenOf 결과
 * @param {Array<{ field: string, equals?: string, atLeast?: number, atMost?: number, blank?: boolean }>} where
 * @returns {{ error?: string, fields?: string[], hits?: Array<{ title: string, values: string[] }>, conditions?: string[] }}
 */
export const filterScreenRows = (view, where = []) => {
  const fields = [...new Set(view.items.flatMap((item) => Object.keys(item.fields)))];
  const keyOf = (name) => fields.find((key) => key === name) || fields.find((key) => squash(key) === squash(name));
  const resolved = where.map((c) => ({ ...c, key: keyOf(c.field) }));
  const unknown = resolved.filter((c) => !c.key).map((c) => c.field);
  if (unknown.length) return { error: `화면 목록에 없는 칸: ${unknown.join(", ")}`, fields };
  const hits = view.items
    .filter((item) => resolved.every((c) => matches(item.fields[c.key], c)))
    .map((item) => ({ title: item.title, values: resolved.map((c) => `${c.key} ${String(item.fields[c.key] ?? "").trim() || "빈 칸"}`) }));
  return { hits, conditions: resolved.map((c) => conditionText({ ...c, field: c.key })) };
};

const condition = z
  .object({
    field: z.string().min(1).max(40).describe("화면 목록의 칸 이름"),
    equals: z.string().max(60).optional().describe("이 값과 같음"),
    atLeast: z.number().optional().describe("이 수 이상"),
    atMost: z.number().optional().describe("이 수 이하"),
    blank: z.boolean().optional().describe("true 빈 칸, false 값 있음"),
  })
  .strict();

export default defineTool({
  name: "count_screen_rows", mcp: "off", studentData: true, needsScreen: true,
  label: "화면 목록 세기",
  description: "지금 화면 목록에서 조건(칸 값 같음·수 이상/이하·빈 칸)이 모두 맞는 항목을 코드로 세고 이름을 돌려줍니다.",
  input: z
    .object({
      where: z.array(condition).min(1).max(4),
      unit: z.string().max(2).optional().describe("세는 말, 사람이면 명"),
    })
    .strict(),
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: ["화면 목록에서 조건 둘 이상이 겹치는 수(「1학년 중 8점 이상」)는 직접 세지 말고 count_screen_rows로 세세요."],
  // 화면이 목록 항목을 보낸 채팅 턴에만 싣는다(deps.screenRows, agent/runAlterAgent.js).
  include: (deps = {}) => chatOnly(deps) && deps.screenRows === true,
  async handler(ctx, args = {}) {
    const view = screenOf(ctx?.pageContext);
    if (!view.items.length) return { summary: "지금 화면이 보낸 목록이 없습니다.", display: "화면 목록 없음" };
    const out = filterScreenRows(view, Array.isArray(args.where) ? args.where : []);
    if (out.error) {
      return { summary: `${out.error}. 있는 칸: ${out.fields.join(", ")}. 이 칸 이름으로 다시 부르세요.`, display: "화면 칸 이름 다시 고르기" };
    }
    const unit = args.unit || "개";
    const cond = out.conditions.join(" 그리고 ");
    const scope = view.partial ? `화면에 보이는 항목 ${view.shown}${unit}(전체 ${view.total}${unit}) 중` : `화면 항목 ${view.shown}${unit} 중`;
    const listed = out.hits.slice(0, NAMES_MAX).map((hit) => `${hit.title || "(이름 없음)"}(${hit.values.join(", ")})`);
    const more = out.hits.length > NAMES_MAX ? ` 외 ${out.hits.length - NAMES_MAX}${unit}` : "";
    return {
      summary: `${scope} 조건(${cond})이 모두 맞는 항목 ${out.hits.length}${unit}${listed.length ? `: ${listed.join(", ")}${more}` : ""}. 코드가 센 수이니 이 수로 답하세요.`,
      display: shownAs(`조건 맞는 항목 ${out.hits.length}${unit}`, "read.rowsHit", { n: out.hits.length }),
      count: out.hits.length,
      // 세는 말을 안 받았으면 답이 「2명」「2개」 어느 쪽으로 말해도 맞게 숫자만 본다(r11 #1661 뒤: 「2개」로 적어 「2명」 답을 다시 쓰게 해 4.19 Alt).
      ...withMustSay([count({ what: `조건(${cond})에 맞는 항목`, n: out.hits.length, unit: args.unit || "", names: out.hits.map((hit) => hit.title).filter(Boolean) })]),
    };
  },
});
