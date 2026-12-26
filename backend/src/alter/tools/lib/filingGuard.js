/**
 * 신청서·기안을 써 달라는 턴에서 낼 양식을 찾기 전에 문서를 쓰거나 되묻는 일을 한 번 돌려보낸다.
 * 프롬프트 규칙을 늘리지 않고, 순서를 코드가 지킨다(2026-12-11 측정: 현장체험학습 신청서에 날짜부터 물음).
 * 한 턴에 한 번만 돌려보내므로 find_my_form이 없는 대화에서도 막히지 않는다.
 */

import { isFilingRequest } from "../../routing/rules/intent.js";
import { DOC_RE } from "./pageRecordGuard.js";

export const FILING_FIRST =
  "신청서·기안은 학교에 이미 있는 양식에 내는 글입니다. 먼저 find_my_form으로 사용자가 낼 수 있는 양식을 찾으세요. 맞는 양식이 없을 때만 문서로 쓰거나 필요한 내용을 물으세요.";

/** 돌려보낼 때는 도구 결과를, 아니면 null을 준다. */
export const filingFirst = (ctx = {}) => {
  const facts = ctx.turnFacts;
  if (!facts || facts.formLookedUp || facts.filingRedirected) return null;
  const said = ctx.userMessage ?? ctx.message ?? "";
  // 「기안 문서로 만들어 줘」처럼 문서를 달라고 분명히 말했으면 쓴 본문을 버리지 않는다(#2861).
  if (!isFilingRequest(said) || DOC_RE.test(said)) return null;
  facts.filingRedirected = true;
  return { summary: FILING_FIRST, error: FILING_FIRST, redo: true, display: "낼 양식을 먼저 찾는 중" };
};
