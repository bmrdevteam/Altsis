/**
 * 이 학원 AI 기능이 지금 쓰는 모델 한 줄(#1356). 「우리 학교에서 선택된 AI 모델이 뭐야?」에 설정 찾기가
 * 맞는 설정이 없다고만 돌아와 답이 「확인 기능이 없다」고 했다. 모델은 학원 문서(aiProvider·aiModel)에 있고
 * Alter가 실제로 부르는 값과 같게 services/aiProvider의 규칙으로 읽는다. 바꾸지는 않는다(아카데미 관리 › 플랜).
 */

import { AI_PROVIDERS, resolveModel, resolveProvider } from "../../../services/aiProvider.js";

// 띄어쓰기를 지운 말에서 찾는 조각(정규식 대신 목록).
const ASKS_MODEL = ["ai모델", "인공지능모델", "에이아이모델", "모델이름", "모델종류", "무슨모델", "어떤모델", "제공자", "provider"];
const TEST_TAIL = "(테스트용)";

const asksModel = (text) => {
  const flat = String(text || "").toLowerCase().split(/\s+/).join("");
  return ASKS_MODEL.some((piece) => flat.includes(piece));
};

/** @returns {string} 모델을 묻지 않았거나 학원을 모르면 "" */
export const aiModelLine = (ctx, text) => {
  if (!asksModel(text) || !ctx?.academy) return "";
  const provider = resolveProvider(ctx.academy.aiProvider);
  const raw = String(AI_PROVIDERS[provider]?.label || provider).trim();
  const label = raw.endsWith(TEST_TAIL) ? raw.slice(0, -TEST_TAIL.length).trim() : raw;
  return `이 학원 AI 기능(Alter 포함)이 지금 쓰는 모델: ${label} · ${resolveModel(provider, ctx.academy.aiModel)}. 학원 설정이라 Alter는 바꾸지 않고, 바꾸는 곳은 아카데미 관리의 플랜 화면입니다.`;
};
