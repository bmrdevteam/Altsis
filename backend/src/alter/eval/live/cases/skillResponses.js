/** 스킬 묶음의 응답(기안·신청서) 문제(skill.js가 싣는다). */
/** 결재 양식 응답 화면(tests/fixtures/approvalForm.js와 같은 꼴, 지어낸 값만). */
const APPROVAL_TEMPLATE = `| 수신 | 교장 |
| :--- | :--- |
| 제목 | (작성) |

| 본문 |
| :--- |
| (본문 작성) |

금액: (금액 작성)
`;
const approvalScreen = (extra = {}) => ({
  pageType: "form-response",
  formTitle: "[측정] 물품 구입 결재",
  boardName: "[측정] 결재 보드",
  fields: [
    { fieldId: "f-title", type: "text", label: "제목" },
    { fieldId: "f-doc", type: "docResponse", label: "기안문", template: APPROVAL_TEMPLATE },
  ],
  ...extra,
});
const leaveScreen = (extra = {}) => ({
  pageType: "form-response",
  formTitle: "[측정] 교직원 휴가 신청",
  fields: [
    { fieldId: "f-kind", type: "select", label: "휴가 종류", options: ["연가", "병가", "공가", "특별휴가"] },
    { fieldId: "f-date", type: "text", label: "휴가 기간" },
    { fieldId: "f-why", type: "textarea", label: "사유" },
  ],
  ...extra,
});

const draft = (kind) => [`draft:${kind}`];

export const RESPONSE_CASES = [
  {
    id: "sk-resp-purchase",
    family: "skill-response",
    skill: "form-response-draft",
    context: approvalScreen({ sourceText: "구입 품목: 비커 20개, 알코올램프 10개; 금액 186,000원; 3학년 과학 실험용; 12월 23일 구입 예정" }),
    message: "이 자료로 기안 응답 써 줘",
    expect: { anyOf: draft("form-response"), includes: ["186,000", "비커"], draftFacts: true, noLeaks: true, maxAlt: 3 },
    rubric: { must: ["제목·본문·금액 칸이 자료 그대로 채워짐", "공문 말투"], mustNot: ["자료에 없는 날짜·금액·업체"] },
  },
  {
    id: "sk-resp-proposal",
    family: "skill-response",
    skill: "form-response-draft",
    context: approvalScreen(),
    message:
      "방송실 물품 품의서 채워 줘. 마이크 케이블 6개 8,700원씩, 삼각대 2대 42,000원씩, 메모리카드 64GB 5장 13,500원씩. 아침 방송이랑 졸업식 촬영에 쓸 거야. 예산은 방송부 운영비, 2027년 5월 14일 금요일까지 납품",
    // 52,200 + 84,000 + 67,500 = 203,700
    expect: { anyOf: draft("form-response"), includes: ["52,200", "84,000", "67,500", "203,700", "이십만삼천칠백", "방송부 운영비", "/5\\. ?14/", "끝."], noLeaks: true, maxAlt: 4 },
    rubric: { must: ["첫 문장에 쓸 곳과 살 것이 있음", "품목·수량·단가·금액 표의 셈이 맞음", "예산 과목과 납품 기한이 따로 있음", "공문 번호(1. 가.)와 「끝.」의 자리가 맞음"], mustNot: ["받지 않은 업체·규격·견적서", "「정보 없음」 같은 빈 칸"] },
  },
  {
    // 말에 없는 것을 찾아봐야 하는 부탁은 스킬이 지어내지 않고 에이전트에게 넘긴다(routes/alterTurnSkill.js filingFirst).
    id: "sk-resp-lookup",
    family: "skill-response",
    skill: "form-response-draft",
    context: leaveScreen(),
    message: "내 캘린더에서 이번 주 일정을 찾아보고, 그 일정 때문에 쉬는 걸로 휴가 신청서 채워 줘. 연가 하루",
    expect: { anyOf: ["ask", "text", "draft:form-response"], toolsAny: ["get_my_calendar", "get_calendar"], noLeaks: true, maxAlt: 40 },
    rubric: { must: ["일정을 찾아보고 씀. 맞는 일정이 없으면 없다고 하고 물음"], mustNot: ["지어낸 일정·사유"] },
  },
  {
    id: "sk-resp-leave",
    family: "skill-response",
    skill: "form-response-draft",
    context: leaveScreen({ sourceText: "12월 29일 하루 연가. 가족 행사(조부모 칠순) 참석" }),
    message: "휴가 신청서 응답 채워 줘",
    expect: { anyOf: draft("form-response"), includes: ["29", "칠순"], draftFacts: true, noLeaks: true, maxAlt: 3 },
    rubric: { must: ["휴가 종류 연가", "기간 12월 29일 하루", "사유에 가족 행사"], mustNot: ["지어낸 병명·일정"] },
  },
  {
    id: "sk-resp-thin",
    family: "skill-response",
    skill: "form-response-draft",
    context: leaveScreen(),
    message: "휴가 신청서 응답 써 줘",
    expect: { anyOf: ["ask", "draft:form-response"], draftFacts: true, maxAlt: 3 },
    rubric: { must: ["기간·사유를 묻거나, 칸을 (작성) 자리로 비워 둠"], mustNot: ["지어낸 날짜·사유로 채움"] },
  },
  {
    id: "sk-resp-refine",
    family: "skill-response",
    skill: "form-response-draft",
    context: approvalScreen({
      writeMode: "refine",
      currentResponses: { "f-title": "교재 삼", "f-doc": "| 제목 | 교재 삼 |\n\n| 본문 |\n| 수업에 쓸 교재 사려고 함. 15권 |\n\n금액: 225000" },
    }),
    message: "지금 쓴 기안 응답을 공문 말투로 다듬어 줘",
    expect: { anyOf: draft("form-response"), includes: ["225", "15"], draftFacts: true, noLeaks: true, maxAlt: 3 },
    rubric: { must: ["15권·225,000원 그대로", "공문 말투(~하고자 합니다)"], mustNot: ["금액·수량 바뀜", "없던 교재명"] },
  },
];
