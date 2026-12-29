/**
 * 「창의융합 프로젝트처럼 … 수업 개설 초안」처럼 기준 수업을 대면, 그 수업의 개설 칸과 고르는 칸을 초안에 베껴 넣는다(#907).
 *
 * 수업 개설 화면의 「불러오기」가 같은 학교 수업을 통째로 가져오는 것과 같은 범위다. 다만 시간·강의실은
 * 기준 수업과 겹쳐 저장이 막히므로(CLASSROOM_IN_USE) 베끼지 않고, 학점은 화면이 시간 수로 맞춘다.
 * 글 칸은 베끼지 않고 초안 모델이 참고할 글로만 건넨다.
 */

import { Syllabus } from "../models/index.js";
import { extractSyllabusChoiceFields, extractSyllabusInputFields } from "./aiPromptPolicy.js";

const BASE_MARK_RE = /\s*(?:처럼|같이|과\s*같게|와\s*같게|과\s*비슷하게|와\s*비슷하게|을\s*참고해|를\s*참고해|을\s*본떠|를\s*본떠|기준으로)/u;
const QUOTED_RE = /['‘"“「『]([^'’"”」』\n]{2,60})['’"”」』]\s*$/u;
const SCAN = 50;
const REFERENCE_CHARS = 2500;

const squash = (s) => String(s || "").replace(/\s+/g, "");
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * 기준 수업을 가리키는 말: 「X처럼」 앞의 글(따옴표면 그 안). 없으면 null.
 * @returns {{ quoted: string, before: string, lastWord: string } | null}
 */
export const baseCourseMention = (message = "") => {
  const text = String(message || "");
  const mark = BASE_MARK_RE.exec(text);
  if (!mark) return null;
  const before = text.slice(Math.max(0, mark.index - 40), mark.index);
  const quoted = QUOTED_RE.exec(before)?.[1]?.trim() || "";
  const tail = before.split(/['’"”」』,.!?\n]/).pop().trim();
  const lastWord = (quoted || tail).split(/\s+/).pop() || "";
  if (squash(lastWord).length < 2) return null;
  return { quoted, before: quoted || tail, lastWord };
};

/**
 * 말한 기준 수업 고르기: 따옴표 이름은 같은 이름, 아니면 「X처럼」 앞 글이 수업명으로 끝나는 것 중 가장 긴 이름.
 * 같은 이름이 여럿이면 이번 학기, 그다음 최근 것.
 */
export const pickBaseCourse = (rows = [], mention, seasonId = "") => {
  if (!mention) return null;
  const said = squash(mention.before);
  const fits = rows.filter((row) => {
    const title = squash(row?.classTitle);
    if (title.length < 2) return false;
    return mention.quoted ? title === squash(mention.quoted) : said.endsWith(title);
  });
  if (!fits.length) return null;
  const longest = Math.max(...fits.map((row) => squash(row.classTitle).length));
  const same = fits.filter((row) => squash(row.classTitle).length === longest);
  return same.find((row) => String(row.season) === String(seasonId)) || same[0];
};

/** 같은 학교 수업 중 말한 기준 수업. 못 찾으면 null. */
export const loadBaseCourse = async ({ academyId, schoolId, seasonId, message }) => {
  const mention = baseCourseMention(message);
  if (!mention || !schoolId) return null;
  const rows = await Syllabus(academyId)
    .find({ school: schoolId, classTitle: { $regex: escapeRe(mention.lastWord) } })
    .select("classTitle subject limit info season")
    .sort({ _id: -1 })
    .limit(SCAN)
    .lean();
  return pickBaseCourse(rows, mention, seasonId);
};

/**
 * 기준 수업에서 초안에 넣을 칸. 교과·수강정원과, 초안이 값을 정하지 않은 고르는 칸(선택지 글).
 * @returns {{ items: {field: string, value: string}[], reference: string }}
 */
export const baseCourseDraft = ({ base, formSyllabus, items = [] }) => {
  if (!base) return { items: [], reference: "" };
  const info = base.info && typeof base.info === "object" ? base.info : {};
  const set = new Set(items.filter((it) => String(it?.value || "").trim()).map((it) => it.field));
  const out = [];
  if (Array.isArray(base.subject) && base.subject.length) out.push({ field: "교과", value: base.subject.join(" > ") });
  if (Number(base.limit) > 0) out.push({ field: "수강정원", value: String(base.limit) });
  for (const field of extractSyllabusChoiceFields(formSyllabus)) {
    if (set.has(field.name)) continue;
    const saved = String(info[field.id] ?? info[field.name] ?? "");
    const option = field.options.find((o) => o.value === saved) || field.options.find((o) => o.text === saved);
    if (saved && option) out.push({ field: field.name, value: option.text });
  }
  const lines = [];
  for (const field of extractSyllabusInputFields(formSyllabus)) {
    const value = String(info[field.id] ?? info[field.name] ?? "").trim();
    if (value) lines.push(`- ${field.name}: ${value.replace(/\s+/g, " ").slice(0, 300)}`);
  }
  const reference = lines.length
    ? `기준 수업 「${base.classTitle}」의 강의계획서(짜임과 분량만 참고하고 새 수업에 맞게 새로 쓰세요):\n${lines.join("\n")}`.slice(0, REFERENCE_CHARS)
    : "";
  return { items: out, reference };
};
