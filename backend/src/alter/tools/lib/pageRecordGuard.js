/**
 * 강의계획서 화면에서 "3주차 학습내용을 ○○로 바꿔 줘"는 화면의 계획서 칸을 고치라는 말이다.
 * 바로 앞에 점검 문서를 만들었으면 문서 도구가 그 문서를 고치고 "반영했습니다"라고 답해,
 * 계획서는 그대로인데 바뀐 줄로 알게 했다(#732). 문서 도구를 한 번 돌려보내 계획서 저장 도구로 가게 한다.
 * 사용자가 문서·점검표·출력물을 말하면 문서가 맞으므로 막지 않는다. 한 턴에 한 번만 돌려보낸다.
 */

import { extractSyllabusChoiceFields, extractSyllabusInputFields } from "../../../services/aiPromptPolicy.js";

const SYLLABUS_PAGES = new Set(["syllabus"]);
const FIELD_RE =
  /\d+\s*주\s*차|학습\s*(내용|목표|활동)|평가\s*(방법|비율|계획|기준)|등급\s*기준|가치\s*분야|역량\s*분야|수강\s*대상|수업\s*(목표|개요|내용)|(강의\s*)?계획서/;
const CHANGE_RE = /(바꿔|바꾸|고쳐|고치|수정|변경|넣어|채워|저장|반영)/;
export const DOC_RE = /(문서|점검\s*(표|결과|문서)|보고서|안내문|가정\s*통신|통신문|출력|배포|인쇄|PDF|pdf|한\s*장|프린트)/;

export const PAGE_RECORD_FIRST =
  "지금 화면의 강의계획서 칸을 고치는 요청입니다. 문서를 쓰지 말고 save_syllabus_info로 그 칸의 새 값을 넣는 확인 카드를 만드세요. 카드를 누르기 전에는 저장되지 않았다고 답하세요.";

/** 돌려보낼 때는 도구 결과를, 아니면 null을 준다. */
export const pageRecordFirst = (ctx = {}) => {
  const facts = ctx.turnFacts;
  if (!facts || facts.pageRecordRedirected) return null;
  if (!SYLLABUS_PAGES.has(String(ctx.pageContext?.pageType || ""))) return null;
  const text = String(ctx.userMessage ?? ctx.message ?? "");
  if (!FIELD_RE.test(text) || !CHANGE_RE.test(text) || DOC_RE.test(text)) return null;
  facts.pageRecordRedirected = true;
  return { summary: PAGE_RECORD_FIRST, error: PAGE_RECORD_FIRST, redo: true, redoWith: "save_syllabus_info", display: "화면의 계획서를 고치려고 다시 고르는 중" };
};

const squash = (text) => String(text ?? "").replace(/\s+/g, "").toLowerCase();

/** 말이 강의계획서 칸을 가리키는가. 화면이 준 양식이 있으면 그 칸 이름(입력·고르는 칸)으로도 본다. */
export const namesSyllabusField = (ctx = {}, text = "") => {
  if (FIELD_RE.test(text)) return true;
  const form = ctx.pageContext?.formSyllabus;
  if (!form) return false;
  const said = squash(text);
  return [...extractSyllabusInputFields(form), ...extractSyllabusChoiceFields(form)].some((field) => {
    const name = squash(field.name);
    return name.length >= 2 && said.includes(name);
  });
};

const SETTING_WORD_RE = /권한|설정|기간|공개|알림|활성|열어|닫아|켜|꺼/;
const ON_EDIT =
  "지금 화면의 강의계획서 칸을 고치는 요청입니다. 학기·학교 설정이 아닙니다. 수업 개설·수정 화면이므로 use_skill로 syllabus-draft를 불러 그 칸의 새 값(고르는 칸은 선택지 하나)을 만드세요. 결과 카드의 반영 버튼이 화면 칸에 넣고, 사용자가 화면의 저장 버튼으로 저장합니다.";
const ON_VIEW =
  "지금 화면의 강의계획서 칸을 고치는 요청입니다. 학기·학교 설정이 아닙니다. save_syllabus_info로 그 칸의 새 값(고르는 칸은 선택지 하나)을 넣는 확인 카드를 만드세요.";

/**
 * 강의계획서 화면에서 "등급기준을 P/F로 바꿔 줘"가 설정 찾기로 가 "누구의 수업 개설 권한인가요?"를 물었다(#732).
 * 칸 이름과 바꾸라는 말이 있고 권한·설정을 말하지 않았으면 설정 도구를 한 번 돌려보낸다.
 */
export const syllabusFieldNotSetting = (ctx = {}) => {
  const facts = ctx.turnFacts;
  if (!facts || facts.syllabusSettingRedirected) return null;
  const pageType = String(ctx.pageContext?.pageType || "");
  if (pageType !== "syllabus" && pageType !== "syllabus-edit") return null;
  const text = String(ctx.userMessage ?? ctx.message ?? "");
  if (!CHANGE_RE.test(text) || SETTING_WORD_RE.test(text) || !namesSyllabusField(ctx, text)) return null;
  facts.syllabusSettingRedirected = true;
  const summary = pageType === "syllabus-edit" ? ON_EDIT : ON_VIEW;
  return {
    summary,
    error: summary,
    redo: true,
    redoWith: pageType === "syllabus-edit" ? "use_skill" : "save_syllabus_info",
    display: "화면의 계획서 칸을 고치려고 다시 고르는 중",
  };
};
