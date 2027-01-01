/**
 * 수업계획서(Syllabus.info)를 모델이 읽을 짧은 글로 바꾼다.
 * 계획·진도를 물어도 Alter는 수업의 시간·강의실만 보고 계획서는 읽지 못해, 교사가 써 둔 단원·성취기준과 상관없는
 * 일반 활동으로 22차시를 채웠다(2026-12-12 햇살중 새 질문 "방학 전까지 남은 과학 수업 계획 세워 줘").
 * info는 학기 수업계획서 양식(season.formSyllabus)의 칸 id로 저장되므로 양식에서 칸 이름을 찾아 붙인다.
 */

import { Season } from "../../../models/index.js";
import { extractSyllabusInputFields, readSyllabusInfoValue } from "../../../services/aiPromptPolicy.js";
import { conn } from "../../../_database/mongodb/index.js";

const PLAN_RE = /(계획|진도|수업안|지도안|차시|단원|성취\s*기준|수업\s*내용|평가\s*(?:계획|방법|기준)|남은\s*수업|방학\s*전|학기\s*(?:끝|말))/;

/** 수업계획서가 답에 쓸모 있는 요청인가. */
export const asksCoursePlan = (text = "") => PLAN_RE.test(String(text));

/** 칸 값 하나를 글로: 문자열은 태그를 걷고, 배열·객체는 안의 글을 잇는다. */
export const infoText = (value, depth = 0) => {
  if (value == null || depth > 3) return "";
  if (typeof value === "string") return value.replace(/<[^<>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map((v) => infoText(v, depth + 1)).filter(Boolean).join(", ");
  if (typeof value === "object") return Object.values(value).map((v) => infoText(v, depth + 1)).filter(Boolean).join(", ");
  return "";
};

/**
 * 수업계획서를 "칸 이름: 내용 / ..." 한 줄로. 양식이 없으면 info의 키를 그대로 이름으로 쓴다. 비면 "".
 * @param {object} info Syllabus.info
 * @param {{ id: string, name: string }[]} fields 양식 칸
 */
export const coursePlanText = (info, fields = [], max = 900) => {
  if (!info || typeof info !== "object") return "";
  const list = fields.length ? fields : Object.keys(info).map((k) => ({ id: k, name: k }));
  const parts = [];
  for (const field of list) {
    const text = infoText(readSyllabusInfoValue(info, field));
    if (!text) continue;
    parts.push(`${String(field.name || field.id).slice(0, 30)}: ${text}`);
  }
  const line = parts.join(" / ");
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

/** 학기의 기간과 수업계획서 양식. ctx.season에 있으면 그것, 아니면 DB. 실패하면 null. */
export const loadSeasonForCourses = async (ctx) => {
  if (ctx?.loadSeason) return (await ctx.loadSeason()) || null;
  if (ctx?.season?.period && ctx?.season?.formSyllabus) return ctx.season;
  const seasonId = String(ctx?.seasonId || ctx?.season?._id || "");
  if (!/^[a-f0-9]{24}$/i.test(seasonId) || !conn[ctx?.academyId]) return ctx?.season || null;
  return Season(ctx.academyId).findById(seasonId).select("period formSyllabus").lean();
};

export const syllabusFields = (season) => extractSyllabusInputFields(season?.formSyllabus);
