/**
 * 자주 쓰는 학교 문서의 기본 틀. No domain imports.
 * 기본 모델은 꼴까지 스스로 정하면 실행마다 항목이 빠지거나 문서에 들어갈 말이 아닌 것을 섞었다(2026-12-26 teacher 13차:
 * 회의록에 없는 안건, 수행평가 계획 맨 앞의 교사용 확인 말, 정답표 없는 B형). 틀을 주고 채우게 한다.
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

export const docKindName = (kind) => KIND_NAME[kind] || "";

const SKELETONS = Object.freeze({
  minutes: `- **일시:**
- **장소:**
- **참석:**
- **불참:**

## 결정한 것
| 안건 | 논의 | 결정 |
|---|---|---|

## 정하지 못한 것
| 안건 | 나온 이야기 | 다음에 할 일 |
|---|---|---|

## 할 일
| 할 일 | 담당 | 기한 |
|---|---|---|

## 다음 회의
- **일시:**`,
  "lesson-plan": `| 과목·학년 | 단원·주제 | 시간 | 준비물 |
|---|---|---|---|

## 학습 목표

## 핵심 개념과 예시

## 수업 흐름
| 단계 | 시간 | 교사와 학생 활동 | 발문과 예상 답 |
|---|---|---|---|
| 도입 | | | |
| 전개 1 | | | |
| 전개 2 | | | |
| 정리 | | | |

## 평가 방법과 기준
| 평가 내용 | 잘함 | 보통 | 도움 필요 |
|---|---|---|---|

## 예상되는 어려움과 지원

## 안전·유의점`,
  "assessment-plan": `## 1. 평가 개요
| 과제 | 대상 | 만점 | 제출 방법과 기한 |
|---|---|---|---|

## 2. 평가 요소와 배점
| 평가 요소 | 배점 | 보는 것 |
|---|---|---|

## 3. 채점 기준표
| 평가 요소(배점) | 수준마다 점수와 눈으로 가를 수 있는 모습 |
|---|---|

## 4. 진행 순서
| 차시 | 할 일 | 모으는 것 |
|---|---|---|

## 5. 학생 안내문

## 6. 미제출과 규칙을 어긴 글의 처리`,
  exam: `이름:            점수:      /

## 문항
**1.** (배점) 물음
① ② ③ ④ ⑤

## 정답과 해설
| 번호 | 정답 | 배점 | 해설 |
|---|---|---|---|

## 서술형 채점 기준
| 번호 | 평가 내용 | 만점 답 | 부분 점수 |
|---|---|---|---|`,
  worksheet: `학년 반 번호:            이름:

## 오늘 배울 것

## 문제
### 난이도
**1.** 물음
- 식(풀이):
- 답:

## 정답과 풀이(교사용)
| 번호 | 식 | 풀이 | 답 |
|---|---|---|---|`,
});

/** 종류의 기본 틀. 없으면 "". */
export const skeletonOf = (kind) => SKELETONS[kind] || "";
