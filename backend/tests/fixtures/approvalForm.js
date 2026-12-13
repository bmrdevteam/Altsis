/**
 * 시험용 결재 양식(#867·#868). 실제 학교·사람 자료가 아닌 지어낸 값만 쓴다.
 * 칸: 제목(text) · 기안문(docResponse, 표 안에 작성 칸) · 첨부(file) · 결재자(approval) · 회람(circulation)
 */

export const DOC_TEMPLATE = `![logo](https://example.com/logo.png)

| 수신 | 교장 |
| :--- | :--- |
| 경유 | 교감 |
| 제목 | (작성) |

| 본문 |
| :--- |
| (본문 작성) |

금액: (금액 작성)
`;

export const approvalFields = () => [
  { fieldId: "f-guide", type: "content", label: "작성 안내", template: "영수증을 첨부하세요." },
  { fieldId: "f-title", type: "text", label: "제목" },
  { fieldId: "f-doc", type: "docResponse", label: "기안문", template: DOC_TEMPLATE },
  { fieldId: "f-file", type: "file", label: "첨부" },
  { fieldId: "f-appr", type: "approval", label: "결재자" },
  { fieldId: "f-circ", type: "circulation", label: "회람" },
];

export const userCandidates = () => [
  { user: "oid-1", userId: "teacher01", userName: "시험교사01" },
  { user: "oid-2", userId: "teacher02", userName: "시험교사02" },
];

export const academy = () => ({ academyId: "test", aiProvider: "openai", aiModel: "gpt-4o-mini", aiApiKey: "sk-test" });

export const approvalContext = (overrides = {}) => ({
  formTitle: "[시험] 지출 결재",
  boardName: "[시험] 결재 보드",
  fields: approvalFields(),
  userCandidates: userCandidates(),
  ...overrides,
});

/** 모델이 칸을 모두 올바르게 채운 응답. */
export const goodReply = () => `<<<FIELD f-title type=text>>>
교재 구입 결재
<<<END_FIELD>>>
<<<FIELD f-doc type=docResponse>>>
<<<SLOT (작성)>>>
교재 구입 결재
<<<END_SLOT>>>
<<<SLOT (본문 작성)>>>
수업용 교재를 다음과 같이 구입하고자 합니다.
<<<END_SLOT>>>
<<<SLOT (금액 작성)>>>
24,300원
<<<END_SLOT>>>
<<<END_FIELD>>>
<<<FIELD f-appr type=approval>>>
{"steps":[{"order":0,"label":"교감","approver":{"user":"oid-1","userId":"teacher01","userName":"시험교사01"}}]}
<<<END_FIELD>>>
<<<FIELD f-circ type=circulation>>>
[{"user":"oid-2","userId":"teacher02","userName":"시험교사02"}]
<<<END_FIELD>>>`;
