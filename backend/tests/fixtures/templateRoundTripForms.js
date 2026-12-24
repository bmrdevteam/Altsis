/**
 * 보드 활동 내려받기 → 올리기 왕복 시험 자료(#2777). 실제 학교·사람 자료가 아닌 지어낸 값만 쓴다.
 * 내려받은 파일(`formData`)과 같은 모양으로 손으로 쓴 것이라, 서버가 기본값으로 채우는 설정은 일부러 적지 않았다.
 *
 * 세 활동에 #2775 템플릿 20종의 항목 종류가 모두 들어 있다:
 * text, textarea, number, date, multiDate, time, file, select, multiSelect, radio, link, content, docResponse,
 * aiChat, signature, approval, circulation, 채점 기준표(rubrics·gradingMethod), 겹침 방지(duplicateCheck),
 * 허용 요일(validation.allowedDays), 관리자 입력 칸(permission: "owner").
 */

/** 시험이 「자료에 빠진 종류가 없다」를 볼 때 쓰는 목록. */
export const REQUIRED_FIELD_TYPES = [
  "text",
  "textarea",
  "number",
  "date",
  "multiDate",
  "time",
  "file",
  "select",
  "multiSelect",
  "radio",
  "link",
  "content",
  "docResponse",
  "aiChat",
  "signature",
  "approval",
  "circulation",
];

/** 지어낸 사람. `user`는 결재선이 글자로 저장하는 계정 번호 자리다. */
const person = (n) => ({ user: `00000000000000000000000${n}`, userId: `sample-teacher-0${n}`, userName: `시험교사0${n}` });

/** 첨부 파일 키는 「학원 아이디/forms/…」여야 올리기가 받는다. 그래서 학원 아이디를 받아 만든다. */
export const reservationForm = (academyId) => ({
  title: "[시험] 강의실 신청",
  description: "같은 날짜·교시·강의실은 한 번만 신청할 수 있습니다.",
  fields: [
    {
      label: "신청 안내",
      type: "content",
      content: "## 신청 전에\n\n- 사용 뒤 정리합니다.\n- 변경은 하루 전까지 알립니다.",
      attachments: [{ originalName: "sample-room-rules.pdf", key: `${academyId}/forms/sample-room-rules.pdf`, mimeType: "application/pdf", size: 2048 }],
      links: [{ title: "이용 규칙", url: "https://example.com/rooms/rules", ogTitle: "강의실 이용 규칙", ogDescription: "지어낸 안내 글", ogImage: "https://example.com/rooms/og.png" }],
      order: 0,
    },
    { label: "모임 이름", type: "text", required: true, validation: { maxLength: 40 }, order: 1 },
    { label: "사용 목적", type: "textarea", required: true, order: 2 },
    { label: "인원", type: "number", required: true, validation: { min: 1, max: 30 }, order: 3 },
    {
      label: "사용 날짜",
      type: "date",
      required: true,
      // 허용 요일(월~금) + 날짜 범위 + 고를 수 있는 시간
      validation: { minDate: "2031-03-02", maxDate: "2031-07-18", allowedDays: [1, 2, 3, 4, 5], availableFrom: "09:00", availableFromDays: 7, availableUntil: "16:00", availableUntilDays: 1 },
      duplicateCheck: { enabled: true, mode: "free", allowedCount: 1 },
      order: 4,
    },
    { label: "교시", type: "select", required: true, options: ["1교시", "2교시", "3교시", "4교시"], duplicateCheck: { enabled: true, mode: "free", allowedCount: 1 }, order: 5 },
    { label: "강의실", type: "radio", required: true, options: ["가온실", "나래실", "다솜실"], duplicateCheck: { enabled: true, mode: "free", allowedCount: 1 }, order: 6 },
    { label: "추가 사용 날짜", type: "multiDate", validation: { maxCount: 3, allowedDays: [1, 3, 5] }, order: 7 },
    { label: "시작 시각", type: "time", order: 8 },
    { label: "필요한 기자재", type: "multiSelect", options: ["빔 프로젝터", "마이크", "화이트보드"], order: 9 },
    { label: "활동 계획서", type: "file", validation: { maxCount: 2 }, order: 10 },
    { label: "참고 주소", type: "link", order: 11 },
    { label: "신청자 서명", type: "signature", required: true, order: 12 },
    {
      label: "결재",
      type: "approval",
      required: true,
      approvalLine: {
        steps: [
          { order: 0, label: "담당", mode: "pick" },
          { order: 1, label: "부장", mode: "fixed", approver: person(1) },
        ],
      },
      order: 13,
    },
    { label: "회람", type: "circulation", circulation: { mode: "fixed", users: [person(2), person(3)] }, order: 14 },
    // 관리자 입력 칸: 하나는 응답자에게 보이고, 하나는 숨는다
    { label: "배정 결과", type: "select", permission: "owner", visibleToRespondent: true, options: ["배정", "대기", "반려"], order: 15 },
    { label: "담당자 메모", type: "textarea", permission: "owner", visibleToRespondent: false, order: 16 },
  ],
  approvalGroups: [
    { id: "group-facility", title: "시설 담당", kind: "approver", members: [{ label: "주 담당", user: person(1) }, { label: "부 담당", user: person(2) }] },
    { id: "group-notice", title: "알림 받는 사람", kind: "circulation", members: [{ label: "", user: person(3) }] },
  ],
  settings: {
    allowResubmit: true,
    allowMultipleResponses: true,
    openAt: "2031-03-02T00:00:00.000Z",
    closeAt: "2031-07-18T08:00:00.000Z",
    showOwnerFields: true,
  },
});

/** 평가 모드 활동: 채점 기준표, 문서 작성 칸, AI 대화 칸, 요일마다 내는 필수 응답. */
export const discussionForm = () => ({
  title: "[시험] 토론 활동지",
  description: "주마다 토론을 준비하고 돌아봅니다.",
  fields: [
    { label: "토론 주제", type: "text", required: true, gradingMethod: "none", order: 0 },
    {
      label: "입론",
      type: "docResponse",
      required: true,
      content: "| 주장 | (주장 작성) |\n| :--- | :--- |\n| 근거 | (근거 작성) |\n",
      links: [{ title: "토론 방법", url: "https://example.com/debate/guide" }],
      gradingMethod: "rubric",
      rubricIds: ["rubric-logic", "rubric-attitude"],
      order: 1,
    },
    { label: "AI와 반론 연습", type: "aiChat", content: "학생의 주장에 반론을 하나씩 내고, 답을 대신 써 주지 않는다.", gradingMethod: "completion", order: 2 },
    { label: "스스로 매긴 점수", type: "number", validation: { min: 0, max: 10 }, gradingMethod: "manual_score", points: 10, order: 3 },
    { label: "교사 의견", type: "textarea", permission: "owner", visibleToRespondent: true, order: 4 },
  ],
  rubrics: [
    {
      id: "rubric-logic",
      title: "논리",
      levels: [
        { id: "logic-3", label: "잘함", description: "주장과 근거가 이어진다.", points: 3 },
        { id: "logic-2", label: "보통", description: "근거가 일부 빠졌다.", points: 2 },
        { id: "logic-1", label: "노력 요함", description: "", points: 1 },
      ],
    },
    {
      id: "rubric-attitude",
      title: "태도",
      levels: [
        { id: "attitude-2", label: "경청함", description: "상대의 말을 끝까지 듣는다.", points: 2 },
        { id: "attitude-1", label: "노력 요함", description: "", points: 1 },
      ],
    },
  ],
  settings: {
    allowResubmit: true,
    allowMultipleResponses: true,
    requiredMode: true,
    // 요일마다 내는 활동은 서버가 기간 안의 회차 수로 다시 센다: 2031-03-03(월)~03-28(금)의 월·목 = 8회
    requiredResponseCount: 8,
    assessmentMode: true,
    assessmentSettings: { revealOn: "finalized", finalEvaluation: { mode: "rubric_only" } },
    openAt: "2031-03-03T00:00:00.000Z",
    closeAt: "2031-03-28T09:00:00.000Z",
    weekdaySchedule: { enabled: true, daysOfWeek: [1, 4], startTime: "09:00", endTime: "17:00", endDayOffset: 1 },
    shareResponses: true,
    showOwnResponse: true,
  },
});

/** 퀴즈 모드 활동: 정답과 배점. 템플릿 20종에는 없지만 파일에 담기는 값이라 함께 본다. */
export const quizForm = () => ({
  title: "[시험] 안전 교육 확인",
  description: "",
  fields: [
    { label: "실험실에서 먼저 할 일", type: "radio", required: true, options: ["보안경 쓰기", "창문 닫기", "불 켜기"], correctAnswer: "보안경 쓰기", points: 5, order: 0 },
    { label: "해당하는 것을 모두 고르기", type: "multiSelect", options: ["장갑", "슬리퍼", "실험복"], correctAnswer: ["장갑", "실험복"], points: 5, order: 1 },
  ],
  settings: {
    quizMode: true,
    quizSettings: { scoreReveal: "afterDeadline", answerReveal: "never", showWrongMarks: false },
  },
});

/** 조건부 표시가 든 활동. 조건은 다른 칸을 칸 id로 가리키는데, 파일에는 칸 id가 실리지 않는다. */
export const conditionalFields = () => [
  { _id: "field-kind", label: "신청 종류", type: "radio", options: ["조퇴", "외출"], order: 0 },
  {
    _id: "field-return",
    label: "돌아오는 시각",
    type: "time",
    displayCondition: { enabled: true, logic: "and", conditions: [{ fieldId: "field-kind", operator: "equals", value: "외출" }] },
    order: 1,
  },
];
