/**
 * 설정을 바꿔 달라는 말에 맞는 설정이 하나로 정해지면 그 id를 턴 앞에 알린다(기준선 r9 fd-goal-toggle, 2026-12-17).
 *
 * 「학교 목표 기능을 꺼 줘」가 find_settings(찾기) → change_setting(카드) 두 단계라 모델 호출이 셋이었고 상한 4 Alt를 넘었다.
 * 카드가 지금 값과 바뀔 값을 보여 주므로, 설정이 하나로 정해지면 찾기 단계 없이 바로 카드를 만들어도 된다.
 * 여럿이 맞거나, 교사·학생 짝(누구 것인지 물어야 함)이거나, 보드에도 같은 이름 설정이 있으면 알리지 않고 예전처럼 찾게 둔다.
 */
import { boardTwinOf, matchSettings } from "./settingsCatalog.js";

/** 교사·학생 짝 설정(id가 .teacher·.student로 끝남, 라벨은 「…권한(교사)」). */
const ROLE_ID = /\.(teacher|student)$/;

/** @returns {{ id: string, label: string, valueHint: string } | null} */
export const soleSetting = (message) => {
  const found = matchSettings(String(message || ""));
  if (found.length !== 1) return null;
  const [setting] = found;
  if (boardTwinOf(setting.id) || ROLE_ID.test(String(setting.id || ""))) return null;
  return setting;
};

export const settingCandidateNote = (message) => {
  const setting = soleSetting(message);
  if (!setting) return "";
  return `이 말에 맞는 설정은 ${setting.id}(「${setting.label}」, 값: ${setting.valueHint}) 하나입니다(코드가 설정 목록에서 찾음). find_settings 없이 change_setting으로 바로 확인 카드를 만드세요. 카드가 지금 값과 바뀔 값을 보여 줍니다.`;
};
