/**
 * 칸으로 된 초안(스타일 문서의 doc, 홈페이지의 site·ops)의 글 손질. No DB.
 * 화면은 칸을 그리므로 대화에 남는 글(draft.content)만 고치면 보이는 문서는 그대로다
 * (2026-12-27 스킬 측정 sk-letter-trip: 틀린 요일과 섞인 한자가 문서에 남음).
 */
import { fixStrayScript, strayWords } from "../alter/agent/strayScript.js";
import { fixWrongWeekdays } from "../alter/core/koDates.js";
import { mapTexts } from "./aiDrafts/kernel/blocks.js";
import { styledText } from "./aiDrafts/skills/document/styledText.js";

/** 이름표이거나(kind·op·look) 지금 있는 글자 그대로여야 하는 칸(from). */
const KEEP = new Set(["kind", "op", "look", "from"]);
const FIELDS = ["doc", "site", "ops"];
const LINE = "\n";

export const hasFields = (draft) => FIELDS.some((key) => draft?.[key]);

/** 칸의 글을 한 번에 모아 섞인 다른 문자 낱말을 고친다. 줄 수가 달라지면 받지 않는다. */
const withoutStray = async (value, { message, generate, keep = KEEP }) => {
  const said = [];
  mapTexts(value, (one) => (said.push(one), one), keep);
  const before = said.join(LINE);
  const after = await fixStrayScript({ text: before, message, generate });
  const lines = after.split(LINE);
  if (after === before || lines.length !== before.split(LINE).length) return value;
  return mapTexts(value, (one) => lines.splice(0, one.split(LINE).length).join(LINE), keep);
};

/**
 * @param {object} draft
 * @param {{ message: string, known?: string, generate: Function, now: Date, zone?: string }} options known: 사용자가 준 글. 거기 있는 낱말은 그대로 둔다
 */
export const fixDraftFields = async (draft, { message, known = "", generate, now, zone }) => {
  const out = { ...draft };
  for (const key of FIELDS.filter((name) => draft[name])) {
    const fixed = await withoutStray(draft[key], { message: `${message}${LINE}${known}`, generate });
    // 다듬기는 말하지 않은 줄을 건드리지 않는다. 틀린 요일은 답에서 알린다(alterSkillChecks.js).
    out[key] = draft.writeMode === "refine" ? fixed : mapTexts(fixed, (one) => fixWrongWeekdays(one, now, zone, `${message}${LINE}${known}`).text, KEEP);
  }
  return out.doc ? { ...out, title: out.doc.title || out.title, content: styledText(out.doc) } : out;
};

/** 활동 초안에서 글인 칸만. 이름표와 번호표는 그대로 둔다. */
const ACTIVITY_KEEP = new Set(["_id", "type", "permission", "gradingMethod", "rubricIds", "links", "approvalLine", "circulation"]);
const ACTIVITY_TEXTS = ["title", "description", "fields", "rubrics"];
/** 한두 낱말만 섞인 것이 실수다. 더 많으면 외국어·한문 수업의 문항이라 두고, 정답이 보기에서 사라지면 받지 않는다. */
const STRAY_SLIPS = 2;
const answersIn = (fields = []) =>
  fields.every(({ options, correctAnswer }) => !options?.length || correctAnswer == null || [correctAnswer].flat().every((one) => options.includes(one)));

export const fixActivityWords = async (draft, { message, generate }) => {
  const body = Object.fromEntries(ACTIVITY_TEXTS.filter((key) => draft[key]).map((key) => [key, draft[key]]));
  const said = [];
  mapTexts(body, (one) => (said.push(one), one), ACTIVITY_KEEP);
  const count = strayWords(said.join(LINE), message).length;
  if (!count || count > STRAY_SLIPS) return draft;
  const fixed = await withoutStray(body, { message, generate, keep: ACTIVITY_KEEP });
  return answersIn(draft.fields) && !answersIn(fixed.fields) ? draft : { ...draft, ...fixed };
};
