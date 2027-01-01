/**
 * 설정 바꾸기 카드·결과 글의 「종류와 값」(다른 언어 화면용). 한국어 글은 지금까지와 같은 글자로 만들고 옆에 종류만 붙인다(core/say.js).
 * 설정 이름은 `say.setting.<id>`(점은 _), 값은 설정이 정한 보기 낱말이면 낱말 열쇠, 날짜·요일·수는 값이 낀 틀로 싣는다.
 * 대상(활동·학교·학기 이름)은 사용자 글이라 값 그대로다. 옮길 틀이 없는 값이면 종류를 붙이지 않는다(화면이 원문을 보인다).
 */
import { sayAs } from "../../core/say.js";
import { SAYINGS } from "../../core/sayings.js";
import { altLimitSay } from "./altLimitValue.js";

export const settingNameKey = (id) => `say.setting.${String(id || "").replace(/\./g, "_")}`;

// 설정의 show()가 내는 정해진 보기 글 → 낱말 열쇠(사용자 글이 오지 않는 자리다)
const WORDS = Object.fromEntries(
  ["switchOn", "switchOff", "none", "opened", "closed", "active", "inactive", "public", "private", "reveal.immediately", "reveal.afterDeadline", "reveal.never", "unknown", "allShown", "limitOff", "everyDay"].map(
    (name) => [SAYINGS[`say.word.${name}`], `say.word.${name}`]
  )
);
const HANGUL = /\p{Script=Hangul}/u; // 옮길 수 없는 값(한글이 든 값)인지만 본다 — 뜻을 가르는 판별이 아니다
const CALENDAR_KEYS = ["schoolCalendar", "personalCalendar", "enrollments", "mentorings", "memos"];

/** 값 하나의 종류: 낱말 열쇠(글자), 값이 낀 틀({ key, params }), 옮길 수 없으면 null. */
export const settingValueSay = (setting, value) => {
  const shown = String(setting.show(value));
  if (WORDS[shown]) return WORDS[shown];
  if (setting.id === "calendar.visibleDays" && Array.isArray(value)) {
    return { key: "say.value.wordList", params: { listSays: [...new Set(value)].sort((a, b) => a - b).map((day) => `say.word.day.${day}`).join(",") } };
  }
  if (setting.id === "calendar.shownCategories") {
    const keys = (on) => CALENDAR_KEYS.filter((key) => (value || []).includes(key) === on).map((key) => `say.word.calendar.${key}`).join(",");
    return { key: "say.value.onlyShown", params: { shownSays: keys(true), hiddenSays: keys(false) } };
  }
  if (["activity.closeAt", "activity.openAt"].includes(setting.id) && value && !Number.isNaN(new Date(value).getTime())) return { key: "say.value.at", params: { at: new Date(value).toISOString() } };
  if (setting.id === "activity.period" && value?.openAt && value?.closeAt) return { key: "say.value.atRange", params: { at: new Date(value.openAt).toISOString(), to: new Date(value.closeAt).toISOString() } };
  if (setting.id === "academy.aiDailyUserAlts" && value?.enabled) return altLimitSay(value);
  return HANGUL.test(shown) ? null : { key: "say.value.plain", params: { value: shown } };
};

// 활동 대상의 이름표 「제목」(보드)는 목록(findEditableActivities)이 만든 꼴이다 — 같은 글자일 때만 제목·보드를 값으로 나눠 싣는다.
const activityParams = (target) => {
  const params = { title: String(target.form?.title ?? ""), board: String(target.board?.name || target.board?.title || "보드") };
  return target.kind === "activity" && `「${params.title}」(${params.board})` === target.label ? { targetSay: { key: "say.value.activityOnBoard", params } } : null;
};
const targetParams = (target) =>
  activityParams(target) ||
  (target.kind === "academy" ? { targetSay: "say.word.wholeAcademy" } : SAYINGS["say.word.thisSeason"] === target.label ? { targetSay: "say.word.thisSeason" } : SAYINGS["say.word.thisSchool"] === target.label ? { targetSay: "say.word.thisSchool" } : { target: String(target.label || "") });

const tagged = (text, kind, setting, target, values) => {
  if (typeof SAYINGS[settingNameKey(setting.id)] !== "string" || Object.values(values).some((one) => !one)) return text;
  const own = target.kind === "self";
  return sayAs(text, `say.${kind}.${own ? "settingOwn" : "settingOf"}`, { settingSay: settingNameKey(setting.id), ...(own ? {} : targetParams(target)), ...values }).text;
};

/** 카드 요약의 첫 문장 「○○의 설정: 전 → 후.」 — 글은 받은 그대로, 종류만 붙인다. */
export const settingChangeSaid = (text, setting, target, current, next) =>
  tagged(text, "summary", setting, target, { beforeSay: settingValueSay(setting, current), afterSay: settingValueSay(setting, next) });

/** 저장 결과 글 「○○의 설정을 값으로 바꿨습니다.」 */
export const settingResultSaid = (text, setting, target, next) => tagged(text, "result", setting, target, { valueSay: settingValueSay(setting, next) });
