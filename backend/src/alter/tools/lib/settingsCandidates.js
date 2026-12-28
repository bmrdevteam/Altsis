/**
 * 설정을 바꿔 달라는 말에 맞는 설정이 하나로 정해지면 그 id를 턴 앞에 알린다(기준선 r9 fd-goal-toggle, 2026-12-17).
 *
 * 「학교 목표 기능을 꺼 줘」가 find_settings(찾기) → change_setting(카드) 두 단계라 모델 호출이 셋이었고 상한 4 Alt를 넘었다.
 * 카드가 지금 값과 바뀔 값을 보여 주므로, 설정이 하나로 정해지면 찾기 단계 없이 바로 카드를 만들어도 된다.
 * 여럿이 맞거나, 교사·학생 짝(누구 것인지 물어야 함)이거나, 보드에도 같은 이름 설정이 있으면 알리지 않고 예전처럼 찾게 둔다.
 */
import { SETTINGS, boardTwinOf, getSetting, matchSettings } from "./settingsCatalog.js";

/** 교사·학생 짝 설정(id가 .teacher·.student로 끝남, 라벨은 「…권한(교사)」). */
const ROLE_ID = /\.(teacher|student)$/;

const SETTING = "설정";
/**
 * 설정을 두고 하는 말인가: 「설정」이라고 했거나 그 설정의 이름을 낱말마다 말했다. 찾기(find_settings)의 별칭은 「요일」·「정답」처럼
 * 느슨해서, 「매주 수요일」 운영안과 「정답과 해설도」 문항에 「바로 설정 카드를 만들라」고 알렸다(2026-12-29 chain 50개 중 16개, 부탁하지 않은 카드 9번).
 */
const speaksOf = (setting, message) => message.includes(SETTING) || setting.label.replace(/\(.*?\)/g, "").trim().split(/\s+/).every((word) => message.includes(word));

/** @returns {{ id: string, label: string, valueHint: string } | null} */
export const soleSetting = (message) => {
  const found = matchSettings(String(message || ""));
  if (found.length !== 1) return null;
  const [setting] = found;
  if (!speaksOf(setting, String(message))) return null;
  if (boardTwinOf(setting.id) || ROLE_ID.test(String(setting.id || ""))) return null;
  return setting;
};

export const settingCandidateNote = (message) => {
  const setting = soleSetting(message);
  if (!setting) return "";
  return `이 말에 맞는 설정은 ${setting.id}(「${setting.label}」, 값: ${setting.valueHint}) 하나입니다(코드가 설정 목록에서 찾음). find_settings 없이 change_setting으로 바로 확인 카드를 만드세요. 카드가 지금 값과 바뀔 값을 보여 줍니다.`;
};

/**
 * change_setting이 받은 setting 값을 카탈로그 설정으로 읽는다(기준선 r10 fd-goal-toggle, 2026-12-17).
 * id가 정확하면 그것, 아니면 id 끝 부분(goalsEnabled)·이름(학교 목표 기능)으로 하나만 맞을 때 그것.
 * 여럿이 맞거나 교사·학생 짝이면 정하지 않는다(누구 것인지는 find_settings·ask_user 몫).
 */
export const settingFromArg = (arg) => {
  const text = String(arg || "").trim();
  const exact = getSetting(text);
  if (exact || !text) return exact;
  const byTail = matchTail(text);
  if (byTail) return byTail;
  const found = matchSettings(text);
  return found.length === 1 && !ROLE_ID.test(String(found[0].id || "")) ? found[0] : null;
};

const matchTail = (text) => {
  const tail = `.${text.replace(/^\.+/, "")}`;
  const hits = SETTINGS.filter((s) => s.id.endsWith(tail));
  return hits.length === 1 ? hits[0] : null;
};
