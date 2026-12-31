/**
 * 부탁이 가리키는 문서 종류와, 읽는 사람 때문에 달라지는 쓰기 규칙. No domain imports.
 * 종류마다 잘 쓴 견본은 core/exemplars.js가 보인다. 학교에 저장된 템플릿이 있으면 그것이 먼저다(tools/lib/docTemplate.js).
 */
import { contractFor } from "./docContracts.js";

/** 이름에 이 말이 있으면 이 종류다. 위에서부터 먼저 맞는 것(「수행평가 계획」은 계획서가 아니라 평가 계획). */
const NAMED = Object.freeze([
  // 「체험학습 계획 기안문」은 계획서가 아니라 기안문이다. 띄어쓰기를 뺀 글이라 「시기 안내」의 「기안」과 섞이지 않게 뒷말까지 본다.
  { kind: "approval", word: "기안문", also: "", not: "품의" },
  { kind: "approval", word: "기안서", also: "", not: "품의" },
  { kind: "approval", word: "기안써", also: "", not: "품의" },
  { kind: "approval", word: "기안해", also: "", not: "품의" },
  { kind: "approval", word: "기안작성", also: "", not: "품의" },
  { kind: "approval", word: "내부결재", also: "", not: "품의" },
  { kind: "assessment-plan", word: "수행평가", also: "계획" },
  { kind: "assessment-plan", word: "평가계획", also: "" },
  // 학생에게 나누어 주는 과제 안내. 「안내문」이라고 해도 가정통신문이 아니다.
  { kind: "task", word: "수행평가", also: "안내" },
  { kind: "task", word: "수행평가", also: "과제" },
  { kind: "task", word: "수행평가", also: "기준표" },
  { kind: "exam", word: "시험지", also: "" },
  { kind: "exam", word: "평가지", also: "", not: "평가지표" },
  { kind: "exam", word: "형성평가", also: "문항" },
  { kind: "exam", word: "지필", also: "문항" },
  { kind: "exam", word: "객관식", also: "" },
  { kind: "worksheet", word: "활동지", also: "" },
  { kind: "worksheet", word: "학습지", also: "" },
  // 「강의계획서」·「교육과정 운영 계획」은 하루 행사와 꼴이 다르다. 행사·대회·체험학습이라고 말한 것만.
  { kind: "event-plan", word: "행사", also: "계획" },
  { kind: "event-plan", word: "대회", also: "계획" },
  { kind: "event-plan", word: "체험학습", also: "계획" },
  { kind: "event-plan", word: "현장학습", also: "계획" },
  { kind: "event-plan", word: "캠프", also: "계획" },
  // 하루 행사가 아니라 여러 번 이어지는 모임. 견본이 없어 회차 활동이 얇고 단가 없는 예산이 나왔다(2026-12-31 비교 v11).
  { kind: "series-plan", word: "동아리", also: "운영계획", not: "보고서" },
  { kind: "series-plan", word: "동아리", also: "활동계획", not: "보고서" },
  { kind: "series-plan", word: "동아리계획", also: "" },
  { kind: "series-plan", word: "방과후", also: "운영계획", not: "보고서" },
  { kind: "incident", word: "경위서", also: "" },
  { kind: "settlement", word: "정산서", also: "" },
  { kind: "agenda", word: "안건", also: "설명", not: "회의록" },
  { kind: "agenda", word: "안건", also: "자료", not: "회의록" },
  { kind: "reading", word: "읽기자료", also: "" },
  { kind: "official-letter", word: "공문", also: "", not: "공문서" },
  // 「프로젝트 수업 결과 보고서」·「프로젝트 수업 안내」는 아니다.
  { kind: "project-plan", word: "프로젝트", also: "차시", not: "보고서" },
  { kind: "project-plan", word: "프로젝트수업", also: "짜", not: "보고서" },
  { kind: "project-plan", word: "프로젝트수업", also: "계획", not: "보고서" },
  // 「품의는 590,000원이었어. 결과 보고서 써 줘」는 보고서다.
  { kind: "proposal", word: "품의", also: "", not: "보고서" },
]);

const KIND_NAME = Object.freeze({
  minutes: "회의록",
  "lesson-plan": "수업 계획안",
  "assessment-plan": "평가 계획",
  task: "수행평가 안내",
  exam: "시험 문항",
  worksheet: "활동지",
  "event-plan": "행사 운영 계획",
  "series-plan": "여러 번 모이는 활동의 운영 계획",
  proposal: "지출 품의서",
  approval: "내부결재 기안문",
  "official-letter": "협조 공문",
  incident: "사고 경위서",
  settlement: "정산서",
  agenda: "안건 설명 자료",
  reading: "읽기 자료",
  "project-plan": "프로젝트 수업 계획",
  notice: "안내문",
  manual: "매뉴얼",
  rules: "규칙·규정",
  handover: "업무 인수인계서",
  rubric: "채점 기준표",
});

/** 이 글(요청이나 템플릿 이름)이 가리키는 문서 종류. 모르면 "". */
export const docKindOf = (text) => {
  const said = String(text || "").replace(/\s+/g, "");
  const named = NAMED.find((one) => said.includes(one.word) && said.includes(one.also) && !(one.not && said.includes(one.not)));
  return named?.kind || contractFor({ request: String(text || "") })?.id || "";
};

/**
 * 같은 서류를 부르는 다른 이름. 「지도안 짜 줘」에 수업안 견본이 붙지 않아 얇고 빈칸 많은 글이 나왔다(2026-12-31 비교 v18).
 * 위의 이름과 갈래가 하나도 맞지 않을 때만 본다. 견본과 템플릿을 고르는 데만 쓴다: 「회의 자료 챙기라고 알려 줘」는 문서 부탁이 아니다.
 */
const ALSO_NAMED = Object.freeze([
  { kind: "lesson-plan", word: "지도안", not: "지도안내" },
  { kind: "lesson-plan", word: "과정안", not: "과정안내" },
  { kind: "exam", word: "쪽지시험" },
  { kind: "exam", word: "시험문제" },
  { kind: "exam", word: "고사문제" },
  { kind: "exam", word: "평가문제" },
  { kind: "exam", word: "단원평가" },
  { kind: "worksheet", word: "워크시트" },
  { kind: "parent-letter", word: "안내장" },
  { kind: "event-plan", word: "축제계획" },
  { kind: "event-plan", word: "운동회계획" },
  { kind: "event-plan", word: "봉사활동계획" },
  { kind: "settlement", word: "정산보고" },
  { kind: "settlement", word: "예산정산" },
  { kind: "official-letter", word: "협조요청문" },
  { kind: "proposal", word: "지출결의" },
  { kind: "manual", word: "매뉴얼" },
  // 규칙·규정은 이름만 말해도 문서다. 챗봇에서 「운영 규정」은 넘김 카드가, 「학급 규칙」은 채팅 글이 나왔다(2026-12-31 152묶음).
  { kind: "rules", word: "지침서" },
  { kind: "rules", word: "운영규정" },
  { kind: "rules", word: "이용규정" },
  { kind: "rules", word: "학급규칙" },
  { kind: "rules", word: "이용규칙" },
  { kind: "rules", word: "이용수칙" },
  { kind: "rules", word: "안전수칙" },
  { kind: "rules", word: "생활규칙" },
  { kind: "rules", word: "학급약속" },
  { kind: "handover", word: "인수인계" },
  { kind: "agenda", word: "안건지" },
  { kind: "agenda", word: "회의자료" },
  { kind: "project-plan", word: "프로젝트계획" },
  { kind: "rubric", word: "채점기준" },
  { kind: "rubric", word: "평가기준표" },
  { kind: "rubric", word: "루브릭" },
]);
/** 「탐구 보고서 채점 기준표」는 보고서가 아니라 기준표다. 「수행평가 안내문에 채점 기준표도 넣어」는 안내문이다. */
const RUBRICS = Object.freeze([
  { word: "채점기준표", not: "안내" },
  { word: "평가기준표", not: "안내" },
  { word: "루브릭", not: "안내" },
]);
const PLAN = "계획";
const ITEMS = "문항";
const isRubric = (said) => RUBRICS.some((one) => said.includes(one.word) && !said.includes(one.not)) && !said.includes(PLAN) && !said.includes(ITEMS);
/** 견본과 템플릿을 고를 문서 종류. 모르면 "". */
export const paperKindOf = (text) => {
  const said = String(text || "").replace(/\s+/g, "");
  if (isRubric(said)) return "rubric";
  return docKindOf(text) || ALSO_NAMED.find((one) => said.includes(one.word) && !(one.not && said.includes(one.not)))?.kind || "";
};

export const docKindName = (kind) => KIND_NAME[kind] || "";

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
