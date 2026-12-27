/**
 * 문서 종류와, 기본 모델에게 줄 기본 틀. No domain imports.
 * 틀은 재서 나아진 종류에만 둔다. 2026-12-26 기본 모델로 틀 없이 두 번, 틀을 넣고 두 번 쟀다:
 * 수행평가 계획은 한 번은 안내문만 나오던 것이 두 번 다 온전해졌다. 수업안·시험·활동지는 달라진 것이 없었고,
 * 회의록은 메모에 없는 담당자를 칸에 맞춰 채워 나빠졌다.
 * 학교에 저장된 템플릿이 있으면 그것이 먼저다(tools/lib/docTemplate.js).
 */
import { contractFor } from "./docContracts.js";

/** 이름에 이 말이 있으면 이 종류다. 위에서부터 먼저 맞는 것(「수행평가 계획」은 계획서가 아니라 평가 계획). */
const NAMED = Object.freeze([
  { kind: "assessment-plan", word: "수행평가", also: "계획" },
  { kind: "assessment-plan", word: "평가계획", also: "" },
  { kind: "exam", word: "시험지", also: "" },
  { kind: "exam", word: "형성평가", also: "문항" },
  { kind: "exam", word: "지필", also: "문항" },
  { kind: "exam", word: "객관식", also: "문항" },
  { kind: "worksheet", word: "활동지", also: "" },
  { kind: "worksheet", word: "학습지", also: "" },
]);

const KIND_NAME = Object.freeze({
  minutes: "회의록",
  "lesson-plan": "수업 계획안",
  "assessment-plan": "수행평가 계획",
  exam: "시험 문항",
  worksheet: "활동지",
});

/** 이 글(요청이나 템플릿 이름)이 가리키는 문서 종류. 모르면 "". */
export const docKindOf = (text) => {
  const said = String(text || "").replace(/\s+/g, "");
  const named = NAMED.find((one) => said.includes(one.word) && said.includes(one.also));
  return named?.kind || contractFor({ request: String(text || "") })?.id || "";
};

const SKELETONS = Object.freeze({
  "assessment-plan": `## 1. 평가 개요
| 과제 | 대상 | 만점 | 제출 방법과 기한 |
|---|---|---|---|

## 2. 평가 요소와 배점
| 평가 요소 | 배점 | 보는 것 |
|---|---|---|

## 3. 채점 기준표
(수준 수만큼 열을 둔다. 칸마다 점수와 눈으로 가를 수 있는 모습)
| 평가 요소(배점) | 가장 높은 수준 | … | 가장 낮은 수준 |
|---|---|---|---|

## 4. 진행 순서
| 차시 | 할 일 | 모으는 것 |
|---|---|---|

## 5. 학생 안내문

## 6. 미제출과 규칙을 어긴 글의 처리`,
});

/**
 * 지필과 수행을 함께 말한 한 학기 평가 계획의 틀. 과제 하나의 틀로 쓰면 영역마다 요소는 글로만 늘어놓고 배점이 없었고,
 * 제목도 「수행평가 계획」이 됐다(2026-12-27 측정 tw-eval-plan).
 */
const TERM_PLAN = `## 1. 반영 비율
| 구분 | 영역 | 비율 | 시기 |
|---|---|---|---|

## 2. 수행평가
### (영역 이름) (비율)
(영역마다 이 표를 되풀이한다. 요소는 서너 개, 배점의 합은 그 영역의 비율과 같게)
| 평가 요소 | 배점 | 보는 것 |
|---|---|---|

## 3. 지필평가
| 시험 | 비율 | 범위 | 시기 |
|---|---|---|---|

## 4. 결시와 미제출
(지필과 수행을 나눠, 무엇을 언제까지 어떻게 하는지 학교가 정할 수 있는 안으로 쓴다)

시기를 받지 못했으면 달이나 주로 제안하고, 제안이라고 답에서 밝힌다.`;
const isTermPlan = (kind, said) => kind === "assessment-plan" && said.includes("지필") && said.includes("수행");

/** 종류의 기본 틀과 이름. 없으면 틀은 "". */
export const skeletonFor = (kind, request = "") =>
  isTermPlan(kind, String(request)) ? { name: "학기 평가 계획", text: TERM_PLAN } : { name: KIND_NAME[kind] || "", text: SKELETONS[kind] || "" };
