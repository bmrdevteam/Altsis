/**
 * 모델이 본문 없이 끝낸 답은 한 번 다시 받는다. 단원평가지를 써 달라는 말에 79초를 기다린 끝에 「생성 가능한 문서 초안이 없습니다」만
 * 나왔다(2026-12-30 sk-doc-test, 세 번 가운데 한 번). 두 번째도 비면 부른 쪽이 예전처럼 오류로 알린다.
 */
import { takeCheck } from "./told.js";
import { mergeTokenUsage } from "../../kernel/generation.js";

const CONTENT_MARK = "<<<CONTENT>>>";
const END_MARK = "<<<END>>>";

const isEmpty = (text) => !takeCheck(text).text.split(CONTENT_MARK).at(-1).split(END_MARK)[0].trim();

export const writeFilled = async (write) => {
  const first = await write();
  if (!isEmpty(first?.text)) return first;
  const again = await write();
  return { ...again, tokenUsage: mergeTokenUsage(first?.tokenUsage, again?.tokenUsage) };
};
