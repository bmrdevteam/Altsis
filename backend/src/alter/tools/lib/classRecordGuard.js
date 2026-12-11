/**
 * 지난 수업 활동을 바탕으로 쓰는 교과 문서(수업 계획안 등)는 그 수업 기록을 먼저 읽게 한다.
 * 2026-12-11 하루 평가 9번: "지난 시간엔 학교 주변 생태계 관찰 결과를 나눴어. 수업 계획안 써 줘"에
 * 기록을 한 번도 보지 않고 써서, 예상 답이 "○○ 장소에서 △△를 관찰했다" 같은 빈칸으로 남았다.
 * 학생들이 실제로 관찰한 내용(수행평가 기록)이 Altsis에 있었는데도 쓰지 않았다.
 * 프롬프트 규칙을 늘리지 않고 순서를 코드가 지킨다. 한 턴에 한 번만 돌려보내므로 기록이 없어도 막히지 않는다.
 */

import { contractFor } from "../../core/docContracts.js";

// 이번 수업 전에 학생들이 한 활동을 가리키는 말.
const PRIOR_CLASS =
  /(지난|저번|앞|이전|전)\s*(시간|수업|차시|주\s*수업)[^.?!\n]{0,40}(결과|발표|관찰|조사|활동|실험|토의|토론|과제|보고서|나눴|했|만들)/;

export const CLASS_RECORD_FIRST =
  "이 문서는 지난 수업에서 학생들이 한 활동을 바탕으로 합니다. 먼저 get_course_evaluations에 그 수업 이름(course)과 includeText: true를 넣어 수업 기록을 읽으세요. 학생들이 실제로 관찰·조사한 내용(대상·장소·사례·자주 나온 어려움)을 학생 이름 없이 묶어 계획안의 예시·발문·예상 답에 넣고 write_document를 다시 부르세요. 관련 기록이 없으면 그대로 다시 부르면 됩니다.";

/** 돌려보낼 때는 도구 결과를, 아니면 null을 준다. */
export const classRecordFirst = (ctx = {}, { title = "" } = {}) => {
  const facts = ctx.turnFacts;
  if (!facts || facts.courseTextRead || facts.classRecordRedirected) return null;
  const message = String(ctx.userMessage ?? ctx.message ?? "");
  if (!PRIOR_CLASS.test(message)) return null;
  if (!contractFor({ title, request: message })?.knowledge) return null;
  facts.classRecordRedirected = true;
  return { summary: CLASS_RECORD_FIRST, error: CLASS_RECORD_FIRST, display: "지난 수업 기록을 먼저 읽는 중" };
};
