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
  // 「강의계획서」·「교육과정 운영 계획」은 하루 행사와 꼴이 다르다. 행사·대회·체험학습이라고 말한 것만.
  { kind: "event-plan", word: "행사", also: "계획" },
  { kind: "event-plan", word: "대회", also: "계획" },
  { kind: "event-plan", word: "체험학습", also: "계획" },
  // 「품의는 590,000원이었어. 결과 보고서 써 줘」는 보고서다.
  { kind: "proposal", word: "품의", also: "", not: "보고서" },
]);

const KIND_NAME = Object.freeze({
  minutes: "회의록",
  "lesson-plan": "수업 계획안",
  "assessment-plan": "평가 계획",
  exam: "시험 문항",
  worksheet: "활동지",
  "event-plan": "행사 운영 계획",
  proposal: "지출 품의서",
});

/** 이 글(요청이나 템플릿 이름)이 가리키는 문서 종류. 모르면 "". */
export const docKindOf = (text) => {
  const said = String(text || "").replace(/\s+/g, "");
  const named = NAMED.find((one) => said.includes(one.word) && said.includes(one.also) && !(one.not && said.includes(one.not)));
  return named?.kind || contractFor({ request: String(text || "") })?.id || "";
};

export const docKindName = (kind) => KIND_NAME[kind] || "";

/*
 * 평가 계획은 과제 하나의 것과 한 학기의 것이 꼴이 다르다. 과제 하나의 틀로 학기 계획을 쓰면 영역마다 요소를 글로만 늘어놓고
 * 배점이 없었다(2026-12-27 측정 tw-eval-plan). 어느 쪽인지는 부탁을 읽는 모델이 고른다.
 */
const SKELETONS = Object.freeze({
  "assessment-plan": `과제 하나를 자세히 짜는 계획이면 [가], 한 학기의 지필과 여러 수행 영역을 함께 정하는 계획이면 [나]를 씁니다. [가]·[나] 표시는 문서에 쓰지 않습니다.

[가]
## 1. 평가 개요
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

## 6. 미제출과 규칙을 어긴 글의 처리

[나]
## 1. 반영 비율
| 구분 | 영역 | 비율 | 시기 |
|---|---|---|---|

## 2. 수행평가
(영역마다 ### 제목과 표를 하나씩 둔다. 요소는 서너 개로 나누고, 배점의 합은 그 영역의 비율과 같게)
| 평가 요소 | 배점 | 보는 것 |
|---|---|---|

## 3. 지필평가
| 시험 | 비율 | 범위 | 시기 |
|---|---|---|---|

## 4. 결시와 미제출
(지필과 수행을 나눠, 언제까지 무엇으로 대신하고 점수를 어떻게 주는지 안으로 쓴다)

[나]에서 받지 못한 시기와 처리 방법은 비워 두거나 모른다고 적지 말고 「10월 셋째 주(제안)」처럼 제안하는 값을 쓴다. 제안한 곳은 답에서 한 번 밝힌다.`,
});

/** 종류의 기본 틀. 없으면 "". */
export const skeletonOf = (kind) => SKELETONS[kind] || "";

// 2026-12-27 측정 tw-attendance: 출석률이 모자란다고만 알리고 의논할 길이 없는 안내문이 다섯 번 가운데 세 번.
// 2026-12-28 field1·2 tx-parent-message: 상대가 먼저 필통을 던진 일을 빼고 「가온이 친구를 밀쳤다」만 적어 한쪽만 잘못한 글이 두 번 다.
const TO_PARENT =
  "보호자에게 학생의 걱정되는 일(출결·성적·생활·다침)을 알리는 글이면, 사실을 적은 뒤 상담하자고 권하는 문장을 한 번 넣습니다. 사용자가 직접 보내는 글이면 「저와」, 학교 이름으로 나가는 안내문이면 「담임 교사와」라고 씁니다. 상담 날짜가 정해지지 않았으면 날짜 칸을 만들지 말고, 연락 주시면 시간을 맞추겠다고 씁니다. 다툼을 알릴 때는 받은 메모대로 먼저 있었던 일부터 양쪽이 한 일을 차례로 적고, 상대는 「친구」라고만 씁니다. 메모에 없는 지도 계획이나 약속은 넣지 않습니다.";

/** 읽는 사람 때문에 글이 달라지는 부탁. 문서 종류와 따로 붙는다(쉬운 한국어 가정통신문은 가정통신문이다). */
const READERS = Object.freeze([
  {
    word: "쉬운한국어",
    // 2026-12-27 측정 tw-easy-notice: 세 번 다 문장만 짧아지고 서류·행사 이름은 풀이 없이 남았다.
    note: "읽는 사람이 한국어가 서툽니다. 문장은 짧게, 한 문장에 한 가지만 씁니다. 서류·행사·장소처럼 학교에서 쓰는 이름은 바꾸지 말고 바로 뒤 괄호에 그것이 무엇인지 쉬운 말로 풉니다. 다른 언어로도 쓰면 그 판의 문장·인사·빈칸 표시는 모두 그 언어로 쓰고, 한국어는 보호자가 서류를 찾을 때 볼 이름만 괄호에 남깁니다. 쉬운 한국어 판과 다른 언어 판은 한 문서에 차례로 담습니다. 「13일까지」는 13일도 되는 말이니 영어로는 before가 아니라 by로 씁니다.",
  },
  { word: "보호자께", sent: true, note: TO_PARENT },
  { word: "부모님께", sent: true, note: TO_PARENT },
  { word: "어머니께", sent: true, note: TO_PARENT },
  { word: "아버지께", sent: true, note: TO_PARENT },
]);
const TO_SEND = "보낼";
const SENDING = "보내는";
const TO_GIVE = "드릴";
const TO_WRITE = "쓸";
/**
 * 그 사람에게 보내는 글인가. 메모의 「14:20 어머니께 전화」에도 걸려, 부탁한 「앞으로 어떻게 할지」를 「메모에 없는 지도 계획은 넣지 않는다」며
 * 일곱 번 모두 비우거나 뺐다(#3271 뒤 teacher 23차~fix3331 tw-accident, 그전에는 아홉 번 가운데 여덟 번 채웠다).
 */
const isSentTo = (said, word) =>
  said.split(word).slice(1).some((rest) => rest.startsWith(TO_SEND) || rest.startsWith(SENDING) || rest.startsWith(TO_GIVE) || rest.startsWith(TO_WRITE));
export const readerNoteOf = (text) => {
  const said = String(text || "").replace(/\s+/g, "");
  return [...new Set(READERS.filter((one) => (one.sent ? isSentTo(said, one.word) : said.includes(one.word))).map((one) => one.note))].join("\n");
};
