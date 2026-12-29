/**
 * 학원 추가 화면의 「시작 양식」(#2798)이 쓰는 셈: 화면의 값에서 서버에 보낼 값을 만들고, 틀린 칸을 찾는다.
 * 화면 없이 시험할 수 있게 따로 둔다.
 */
import i18n from "i18n";
import { todayKey } from "i18n/schoolTime";
import { validate } from "functions/functions";
import { PACK_PARTS, TPackPart, TStarterAsk } from "types/template";

/** 화면에서 고르고 적은 값. 학교 칸을 비우면 학원의 ID·이름을 쓴다 */
export type TStarterDraft = {
  /** 고른 「전체」 꾸러미의 _id */
  template: string;
  parts: TPackPart[];
  schoolId: string;
  schoolName: string;
  year: string;
  term: string;
};

/** 학교 칸을 비웠을 때 쓰는 값(학원의 ID·이름) */
export type TStarterFallback = { schoolId: string; schoolName: string };

/** 서버가 받는 학년도·학기 이름의 길이(services/academyStarter.js) */
export const SEASON_NAME_MAX = 40;

/** 꾸러미를 처음 골랐을 때의 값: 갈래는 전부, 첫 학기는 올해 1학기 */
export const newStarterDraft = (template: string): TStarterDraft => ({
  template,
  parts: [...PACK_PARTS],
  schoolId: "",
  schoolName: "",
  year: i18n.t("owner:starter.defaultYear", { year: todayKey().slice(0, 4) }),
  term: i18n.t("owner:starter.defaultTerm"),
});

/** 서버에 보낼 값. 갈래는 들어가는 순서로 */
export const starterAskOf = (
  draft: TStarterDraft,
  fallback: TStarterFallback,
): TStarterAsk => ({
  template: draft.template,
  parts: PACK_PARTS.filter((part) => draft.parts.includes(part)),
  school: {
    schoolId: draft.schoolId.trim() || fallback.schoolId,
    schoolName: draft.schoolName.trim() || fallback.schoolName,
  },
  season: { year: draft.year.trim(), term: draft.term.trim() },
});

/** 틀린 칸의 문구 키. 다 맞으면 null */
export const starterProblem = (
  ask: TStarterAsk,
):
  | "owner:starter.invalid.schoolId"
  | "owner:starter.invalid.schoolName"
  | "owner:starter.invalid.year"
  | "owner:starter.invalid.term"
  | null => {
  if (!validate("schoolId", ask.school.schoolId))
    return "owner:starter.invalid.schoolId";
  if (!validate("schoolName", ask.school.schoolName))
    return "owner:starter.invalid.schoolName";
  if (!ask.season.year || ask.season.year.length > SEASON_NAME_MAX)
    return "owner:starter.invalid.year";
  if (!ask.season.term || ask.season.term.length > SEASON_NAME_MAX)
    return "owner:starter.invalid.term";
  return null;
};
