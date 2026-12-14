/**
 * 학원 Alter 기능 스위치(이미지 생성·웹 검색 등)를 말했는데 학교·학기 AI 전체 끄기 카드를 만들지 않게 한다(#1027).
 * 2026-12-14 햇살중 측정: 플랜 화면에서 "'이미지 생성' 기능을 꺼 줘"가 학교 AI 기능(학교 전체 Alter 중단) 카드가 됐다.
 * 기능 스위치는 Alter가 바꾸는 설정이 아니다. 어느 쪽인지는 모델이 아니라 여기서 정한다(settingsCatalog BOARD_TWINS와 같은 방식).
 */

import { particle } from "../../core/particle.js";

/** 플랜 화면 'AI 기능'의 스위치 이름(frontend alterFeatures.ts)과 모델 선택. */
const FEATURE_NAMES = [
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
  "AI 모델",
];

/** 학교·학기 AI 전체를 바꾸는 설정. */
const WHOLE_AI_SETTINGS = new Set(["school.aiEnabled", "season.aiEnabled"]);

/** 말에 학교·학기 AI 전체를 바꾸려는 뜻이 있는가("학교 AI 꺼 줘", "Alter 전체 끄기"). */
const SAYS_WHOLE = /(학교|학기|전교)\s*(의\s*)?(AI|에이아이|인공지능|알터|Alter)|(AI|에이아이|인공지능|알터|Alter)\s*(기능\s*)?(전체|전부|모두|자체|다\s)/i;

const compact = (text) => String(text || "").replace(/\s+/g, "");

/** 말에 나온 기능 스위치 이름. 학교·학기 AI 전체를 말했으면 빈 배열. */
export const namedAiFeatures = (ctx = {}) => {
  const text = String(ctx.userMessage || "");
  if (SAYS_WHOLE.test(text)) return [];
  const said = compact(text).toLowerCase();
  const names = FEATURE_NAMES.filter((name) => said.includes(compact(name).toLowerCase()));
  // "외부 MCP"가 맞으면 "MCP"는 따로 세지 않는다.
  return names.filter((name) => !names.some((other) => other !== name && other.includes(name)));
};

/** 이 설정이 이번 말에서 기능 스위치 대신 잘못 잡힌 학교·학기 AI 전체 설정인가. */
export const wrongWholeAi = (setting, ctx) => Boolean(setting && WHOLE_AI_SETTINGS.has(setting.id) && namedAiFeatures(ctx).length);

/** 도구 결과에 싣는 사실 한 줄. */
export const aiFeatureLine = (ctx) => {
  const named = namedAiFeatures(ctx);
  const names = named.map((n) => `'${n}'`).join(", ");
  return `${names}${particle(named[named.length - 1] || "", "은/는")} 학원 Alter 기능 스위치라 Alter가 바꿀 수 없습니다. 아카데미 관리자 > 플랜 화면의 'AI 기능'에서 직접 바꿉니다. 학교 AI 기능·이번 학기 AI 사용은 학교·학기 전체에서 Alter를 끄는 다른 설정이므로 이 요청에 쓰지 않습니다.`;
};
