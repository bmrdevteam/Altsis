/**
 * 학기 기간(학기 설정의 period)을 턴 앞 사실로 둔다.
 *
 * 2026-12-12 피클 측정(#801): 화면 머리에 「2026 2학기 (2026.9.1 ~ 2027.2.12)」가 떠 있는데 "이번 학기 시작일과 종료일"을 물으니
 * 학사 검색과 학교 일정을 18단계 뒤지고 "정보 없음"이라 답했다. 학기 기간은 검색 자료(일정·명단)가 아니라 학기 설정 값이라
 * 어떤 도구도 돌려주지 않았다. 이미 들고 있는 값이니 학기 날짜를 물으면 코드가 바로 건넨다.
 */

import { koDateLabel } from "../../core/koDates.js";

const ASKS_TERM_DATES =
  /(?:학기|학년도|개학|종업|종강|방학)[^.?!\n]{0,20}(?:시작|종료|끝|마지막|마치|언제|기간|며칠|날짜|첫날|남았)|(?:시작|종료|끝나|끝내|마치)[^.?!\n]{0,10}(?:학기|학년도)/;

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

const dayLabel = (value) => {
  const text = String(value || "").trim();
  if (!DAY.test(text)) return "";
  const t = Date.parse(`${text}T00:00:00Z`);
  return Number.isFinite(t) ? `${text.slice(0, 4)}년 ${koDateLabel(t)}` : "";
};

/** 학기 날짜를 묻는 말인가. */
export const asksTermDates = (message = "") => ASKS_TERM_DATES.test(String(message || ""));

/** 학기 날짜를 물으면 이번 학기 기간 한 줄. 묻지 않았거나 기간이 비어 있으면 "". */
export const seasonPeriodNote = (message, season) => {
  if (!asksTermDates(message)) return "";
  const start = dayLabel(season?.period?.start);
  const end = dayLabel(season?.period?.end);
  if (!start && !end) return "";
  const name = [season?.year, season?.term].map((part) => String(part || "").trim()).filter(Boolean).join(" ") || "이번 학기";
  return [
    `이번 학기 「${name}」 기간(학기 설정 값, 화면 머리에 보이는 값과 같음): 시작 ${start || "비어 있음"}, 끝 ${end || "비어 있음"}.`,
    "학기 시작·종료일은 이 값으로 바로 답하세요(검색하지 않아도 됩니다). 방학식·개학식 같은 행사 날짜는 학교 일정 도구 결과에 있을 때만 말하세요.",
  ].join(" ");
};
