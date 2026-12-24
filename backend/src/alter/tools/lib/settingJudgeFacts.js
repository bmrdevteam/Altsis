/**
 * change_setting이 「사용자가 시켰는가」 판단기(routing/writeJudge.js)에 내놓는 닫힌 설명(#2727).
 *
 * change_setting은 도구 하나가 설정 목록의 모든 설정을 바꾸는데, 어느 설정을 무엇으로 바꾸는지를 적는 칸(setting·value)이
 * 스키마에서는 자유 글이다. 그래서 판단기는 「설정 하나를 바꿉니다」만 보고 정해야 했고, 영어 「Unpublish …」·
 * 「Extend the deadline …」처럼 사용자가 시킨 일이 막혔다. 여기서 서버가 목록에서 푼 것만 돌려준다.
 *
 * 돌려주는 글은 모두 서버가 정해 둔 글이다(모델이 쓴 글자는 한 글자도 싣지 않는다):
 *  - setting: 도구가 실제로 바꿀 설정(도구와 같은 풀이 settingFromArg)의 이름·id·영역·대상 종류. 목록에서 풀리지 않으면 아무것도 없다.
 *  - value: 값이 그 설정의 정해진 보기(켜짐/꺼짐, 공개/비공개, 「없음」 등)로 읽히면 그 보기의 서버 이름(setting.show).
 *    날짜·시각·수·목록 같은 자유 값은 값이 아니라 종류(목록의 valueHint)만 싣는다. 형식 검증을 통과한 날짜·수에는 지시를 숨길 수
 *    없지만 싣지 않는다: 「다음 주 금요일」을 모델이 날짜로 바꾼 값은 사용자 말과 글자가 달라 판단을 흔들 뿐이고(막을 까닭이 아님),
 *    값이 맞는지는 사용자가 확인 카드의 「지금 값 → 바뀔 값」에서 본다. 「자유 값은 싣지 않는다」는 원칙도 예외 없이 남는다.
 * 대상(target)은 읽은 글에서 온 이름일 수 있어 싣지 않는다.
 */
import { settingFromArg } from "./settingsCandidates.js";

const TARGET_WORDS = { self: "내 설정", activity: "활동 하나", season: "이번 학기 전체", school: "학교 전체", academy: "아카데미 전체" };

/** 이 값이 이 설정의 정해진 보기인가: 참거짓, 지움(null), 목록이 적어 둔 보기(setting.choices). */
const isChoice = (setting, value) => typeof value === "boolean" || value === null || (Array.isArray(setting.choices) && setting.choices.includes(value));

/**
 * @param {{ setting?: string, value?: string }} input change_setting 입력(검증 전일 수 있다)
 * @returns {{ key: string, value: string, about: string }[]} 판단기에 실을 줄. 풀리지 않으면 빈 배열.
 */
export const settingJudgeFacts = (input) => {
  const setting = settingFromArg(input?.setting);
  if (!setting) return [];
  const facts = [{ key: "setting", value: `${setting.label} (${setting.id})`, about: `${setting.area} 설정, 바뀌는 범위: ${TARGET_WORDS[setting.target] || "알 수 없음"}` }];
  if (typeof input?.value !== "string" || !input.value.trim()) return facts;
  const parsed = setting.parse(input.value);
  if (!parsed || parsed.error) return facts;
  if (isChoice(setting, parsed.value)) {
    const raw = parsed.value === null ? "" : ` (${String(parsed.value)})`;
    facts.push({ key: "value", value: `${setting.show(parsed.value)}${raw}`, about: "" });
  } else {
    facts.push({ key: "value", value: "(값은 싣지 않음)", about: `값의 종류: ${setting.valueHint || "자유 값"}` });
  }
  return facts;
};
