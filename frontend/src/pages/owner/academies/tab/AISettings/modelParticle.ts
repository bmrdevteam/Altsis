/**
 * 모델 이름 뒤 조사(을/를, 으로/로)에 맞는 온전한 문장의 사전 키를 고른다.
 * 조사를 문장에 끼워 넣지 않고 경우별 문장으로 나눴다. 여기 한글은 조사 규칙에 넘기는 값이지 화면 문구가 아니다.
 */
import { particle } from "utils/koParticle";

export const testUseKey = (model: string) =>
  particle(model, "을/를") === "을" ? ("owner:ai.test.useEul" as const) : ("owner:ai.test.useReul" as const);

export const testSwitchedKey = (model: string) =>
  particle(model, "으로/로") === "으로" ? ("owner:ai.test.switchedEuro" as const) : ("owner:ai.test.switchedRo" as const);
