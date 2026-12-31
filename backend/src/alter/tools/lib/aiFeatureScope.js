/**
 * 학원 Alter 기능 스위치(이미지 생성·웹 검색 등)를 말했는데 학교 AI 전체 끄기 카드를 만들지 않게 한다(#1027).
 * 2026-12-14 햇살중 측정: 플랜 화면에서 "'이미지 생성' 기능을 꺼 줘"가 학교 AI 기능(학교 전체 Alter 중단) 카드가 됐다.
 * 기능 스위치는 Alter가 바꾸는 설정이 아니다. 어느 쪽인지는 모델이 아니라 여기서 정한다(settingsCatalog BOARD_TWINS와 같은 방식).
 */

import { particle } from "../../core/particle.js";

const MODEL = "AI 모델";
/** 플랜 화면 'AI 기능'의 스위치 이름(frontend alterFeatures.ts)과 모델 선택. */
const FEATURE_NAMES = [
  "에이전트 모드",
  "예약 실행",
  "이벤트 예약",
  "외부 AI 연결",
  "외부 MCP",
  "MCP",
  "학생 모드",
  "1:1 메시지",
  "구글 캘린더",
  "구글 드라이브",
  "웹 검색",
  "이미지 생성",
  MODEL,
];

/** 학교 AI 전체를 바꾸는 설정. */
const WHOLE_AI_SETTINGS = new Set(["school.aiEnabled"]);

/** 말에 학교 AI 전체를 바꾸려는 뜻이 있는가("학교 AI 꺼 줘", "Alter 전체 끄기"). */
const SAYS_WHOLE = /(학교|학기|전교)\s*(의\s*)?(AI|에이아이|인공지능|알터|Alter)|(AI|에이아이|인공지능|알터|Alter)\s*(기능\s*)?(전체|전부|모두|자체|다\s)/i;

const compact = (text) => String(text || "").replace(/\s+/g, "");

/** 말에 나온 기능 스위치 이름. 학교 AI 전체를 말했으면 빈 배열. */
export const namedAiFeatures = (ctx = {}) => {
  const text = String(ctx.userMessage || "");
  if (SAYS_WHOLE.test(text)) return [];
  const said = compact(text).toLowerCase();
  const names = FEATURE_NAMES.filter((name) => said.includes(compact(name).toLowerCase()));
  // "외부 MCP"가 맞으면 "MCP"는 따로 세지 않는다.
  return names.filter((name) => !names.some((other) => other !== name && other.includes(name)));
};

/** 이 설정이 이번 말에서 기능 스위치 대신 잘못 잡힌 학교 AI 전체 설정인가. */
export const wrongWholeAi = (setting, ctx) => Boolean(setting && WHOLE_AI_SETTINGS.has(setting.id) && namedAiFeatures(ctx).length);

/** 기능 이름과 학원 문서의 칸. 지금 켜졌는지 함께 말한다. */
const FIELD_OF = {
  "에이전트 모드": "alterAgentEnabled",
  "이벤트 예약": "alterEventTriggersEnabled",
  "외부 MCP": "alterExternalMcpEnabled",
  "학생 모드": "alterStudentModeEnabled",
  "1:1 메시지": "alterDmEnabled",
  "구글 캘린더": "alterGoogleCalendarEnabled",
  "구글 드라이브": "alterGoogleDriveEnabled",
  "웹 검색": "webSearchEnabled",
  "이미지 생성": "imageGenEnabled",
};
/** 처음부터 켜져 있는 칸. 저장하지 않은 학원은 켜진 것이다 */
const ON_AT_FIRST = "alterAgentEnabled";
/** 아카데미 관리자도 켜는 스위치(services/academyAiFlags.js ADMIN_ON). 나머지는 끄기만 한다. */
const ADMIN_ON = new Set(["alterAgentEnabled", "imageGenEnabled", "alterEventTriggersEnabled"]);
const isOn = (academy, field) => (field === ON_AT_FIRST ? academy[field] !== false : academy[field] === true);
const whoTurns = (names) => (names.every((name) => ADMIN_ON.has(FIELD_OF[name])) ? "아카데미 관리자가 「플랜」의 「Alter 기능」에서 켜고 끕니다." : "학원 소유자가 아카데미의 「AI」에 있는 「Alter 기능」에서 켜고 끕니다(끄기는 아카데미 관리자도 「플랜」에서 합니다).");
const stateOf = (academy, name) => (academy && FIELD_OF[name] ? `(지금 ${isOn(academy, FIELD_OF[name]) ? "켜짐" : "꺼짐"})` : "");

/**
 * 도구 결과에 싣는 사실 한 줄. 켜는 곳은 관리 안내서(admin-guide/ai-settings.md 「Alter 기능 더 켜기」)와 같은 이름이다.
 * #3223 98~100묶음: 「웹 검색 켜 줄 수 있어?」에 켜는 곳을 말하지 못하고 「설정을 찾지 못했다」로 끝난 것이 일곱 번 가운데 여섯 번.
 */
export const aiFeatureLine = (ctx) => {
  const said = namedAiFeatures(ctx);
  if (!said.length) return "";
  const named = said.filter((name) => name !== MODEL);
  const switches = named.length
    ? `${named.map((n) => `'${n}'${stateOf(ctx.academy, n)}`).join(", ")}${particle(named[named.length - 1], "은/는")} 학원 Alter 기능 스위치라 Alter가 바꿀 수 없습니다. ${whoTurns(named)} 답에 지금 상태와 이 위치를 그대로 말합니다. `
    : "";
  const model = said.includes(MODEL) ? "AI 모델은 아카데미 관리자의 「플랜」에서 고르고, Alter는 바꾸지 않습니다. " : "";
  return `${switches}${model}학교 AI 기능은 학교 전체에서 Alter를 끄는 다른 설정이므로 이 요청에 쓰지 않습니다.`;
};

/**
 * 학원 스위치 하나만 말했는가. 모델이 줄여 쓴 찾는 말(「공개 웹 검색」)이 아니라 사용자 말로 본다. 그 말로 찾으면 활동 공개 설정이 잡혀
 * 「바꿀 수 있는 것은 활동 공개 여부뿐」이라고 답했다. 스위치 이름을 뺀 나머지 말에 다른 설정이 있으면 원래대로 찾는다.
 * AI 모델은 스위치가 아니라 고르는 값이고, 지금 값은 aiModelLine이 말한다.
 */
export const onlyAiSwitch = (ctx, matchSettings) => {
  const named = namedAiFeatures(ctx);
  if (!named.length || named.includes(MODEL)) return false;
  const rest = named.reduce((text, name) => text.split(compact(name).toLowerCase()).join(" "), compact(ctx.userMessage).toLowerCase());
  return !matchSettings(rest).length;
};
