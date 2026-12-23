/**
 * 활동 양식 「조건부 표시」 연산자(#2586). 모델(models/AltForm.js)·서버 계산(services/altForms.evaluateCondition)이 이 목록을 쓰고,
 * 화면(frontend types/altForm.ts TDisplayConditionOperator)과 같은지는 tests/services/displayConditionOperators.test.js가 본다.
 * 예전에는 모델 목록에 before·after가 없어 날짜 「이전」「이후」 조건이 저장되지 않았다.
 */
export const DISPLAY_CONDITION_OPERATORS = ["equals", "notEquals", "contains", "before", "after", "isEmpty", "isNotEmpty"];
