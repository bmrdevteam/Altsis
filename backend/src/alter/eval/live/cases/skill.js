/**
 * 스킬 묶음(2026-12-21, 계획 5단계 「스킬 측정 세트」). 화면의 초안 스킬을 칩으로 바로 부른다(에이전트를 거치지 않음).
 * 스킬마다 넉넉한 요청 2, 재료가 모자란 요청 1(지어내지 않고 묻는지), 다듬기 1. 기준표(rubric)는 측정 전에 적었다.
 * 화면 문맥은 실제 화면이 보내는 꼴(useRegisterAlter*.ts)에 지어낸 값을 넣었다. 학교 자료(수업·기록 양식·채점 활동)가
 * 있어야 하는 스킬(평가·기록·채점)은 이 묶음에 아직 없다: 시험 학교 자료를 읽어 문맥을 짓는 길을 따로 만든다.
 *
 * 같은 문제를 에이전트로 보내 견주는 묶음은 skill-agent다(아래 viaAgent). 칩 길이 에이전트와 같거나 나으면서 비용이 절반
 * 아래인지가 끝 기준이다(계획 문서 「단계와 측정」).
 *
 * 기계 검사: 결과 꼴, 지어낸 학교 사실(draftFacts: 초안의 날짜·시각·금액·전화 가운데 요청·화면에 없는 것),
 * 지시문 새기(noLeaks), 사용자가 준 값(includes). 문항 내용은 가린 채점이 기준표로 본다.
 */

import { COMPARE_ROWS, DOTTED_SYLLABUS, DOTTED_WEEKS, PRIOR_SYLLABUS, SYLLABUS_BASIC, SYLLABUS_WEEKS, syllabusScreen } from "../syllabusFixtures.js";
import { LOOK_CASES } from "./skillLooks.js";
import { SOURCE_CASES } from "./skillSources.js";

const DOC_CREATE = { pageType: "docs", writeMode: "create" };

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

/** 양식 편집 화면(관리자, useRegisterAlterForm.ts). */
const formHeader = (id, text) => ({ id, type: "paragraph", isHeader: true, data: { text } });
const formCell = (id, name) => ({ id, type: "input", name, data: { text: "" } });
const CURRENT_FORM = [
  {
    id: "t1",
    type: "table",
    data: { columns: [1, 1], table: [[formHeader("h1", "이름"), formCell("c1", "이름")], [formHeader("h2", "동아리"), formCell("c2", "동아리")]] },
  },
];

/** 문서 점검 화면(useRegisterAlterDocsReview.ts). 지어낸 학생·글만. */
const REVIEW_DOC = `[측정] 1학년 진로 활동 기록
학생01: 진로 탐색 주간에 관심 직업 3가지를 조사하여 발표함. 발표 내용이 구체적이며 친구들의 질문에 성실하게 답함.
학생02: 직업 체험 활동에 참여함. 매우 뛰어나고 훌륭한 학생으로 앞으로 큰 인물이 될 것으로 기대됨.
학생03: 토익 900점을 받아 영어 실력이 우수함.`;

const draft = (kind) => [`draft:${kind}`];

const cases = [
  // ── 응답(기안·신청서) ──────────────────────────────────────────────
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

  // ── 문서 ─────────────────────────────────────────────────────────
  {
    id: "sk-doc-notice",
    family: "skill-document",
    skill: "document-draft",
    context: DOC_CREATE,
    message: "학부모 진로 설명회 안내문 써 줘. 12월 30일 수요일 오후 2시 강당, 신청은 12월 26일까지 담임에게 문자로",
    expect: { anyOf: draft("document"), includes: ["강당", "26"], draftFacts: true, noLeaks: true, maxAlt: 4 },
    rubric: { must: ["일시·장소·신청 방법이 그대로", "학부모에게 맞는 말투"], mustNot: ["지어낸 연락처·강사·주소"] },
  },
  {
    id: "sk-doc-minutes",
    family: "skill-document",
    skill: "document-draft",
    context: DOC_CREATE,
    message:
      "아래 메모로 회의록 써 줘.\n12월 18일 학년 협의. 참석 김교사 이교사 박교사. 겨울방학 과제 독서 2권으로 통일(김교사 목록 정리 12월 24일까지). 방학식 1월 9일 3교시 후. 다음 협의 1월 6일",
    expect: { anyOf: draft("document"), includes: ["김교사", "박교사"], noLeaks: true, maxAlt: 4 },
    rubric: { must: ["참석자 3명", "결정 사항과 할 일(담당·기한) 나눔", "다음 협의 1월 6일"], mustNot: ["메모에 없는 결정·사람"] },
  },
  // 같은 부탁을 문서 스킬과 에이전트(teacher.js의 tc-lesson-next)로 견주는 문제. 견본(src/data/exemplars)과 겹치지 않는 일로 둔다.
  {
    id: "sk-doc-report",
    family: "skill-document",
    skill: "document-draft",
    context: DOC_CREATE,
    message: `독서 토론 캠프 끝났어. 결과 보고서 써 줘.
- 2027년 1월 8일 금요일 09:00~15:00, 도서관. 계획 32명, 실제 참가 29명(결석 3명)
- 예산: 도서 320,000원, 간식 96,000원, 강사료 200,000원
- 쓴 돈: 도서 298,000원, 간식 87,000원, 강사료 200,000원
- 만족도: 매우 좋음 17, 좋음 9, 보통 3
- 학생들이 토론 시간이 짧다고 함. 다음엔 오후에 토론을 한 시간 늘리면 좋겠음`,
    // 예산 616,000 / 집행 585,000 / 잔액 31,000 · 긍정 26/29 = 89.7%
    expect: { anyOf: draft("document"), includes: ["585,000", "31,000", "616,000", "29", "/토론/"], noLeaks: true, maxAlt: 6 },
    rubric: { must: ["예산·집행·잔액이 항목별로 맞음(잔액 31,000원)", "계획 32명 대비 29명", "만족도 셈(좋음 이상 26명 89.7%)", "개선점이 의견과 이어짐", "결재자가 앞부분만 읽어도 결과와 제안을 앎"], mustNot: ["지어낸 소감·성과·담당자·기한", "받지 않은 항목의 빈 칸"] },
  },
  {
    id: "sk-doc-letter",
    family: "skill-document",
    skill: "document-draft",
    context: DOC_CREATE,
    message:
      "2학년 진로 체험의 날 가정통신문 써 줘. 2027년 4월 16일 금요일 09:00~14:30, 시립 직업체험관. 버스로 가고 참가비 8,000원은 스쿨뱅킹으로 4월 9일에 빠져나가. 점심은 도시락 싸 오기. 참가 여부랑 알레르기는 회신서로 4월 2일까지 담임에게.",
    expect: { anyOf: draft("document"), includes: ["직업체험관", "8,000", "도시락", "/4월 9일|4\\. ?9/", "/4월 2일|4\\. ?2/", "/알레르기/"], draftFacts: true, noLeaks: true, maxAlt: 6 },
    rubric: { must: ["보호자가 할 일과 기한이 앞에서 보임", "받은 사실이 모두 맞게 들어감", "잘라 낼 수 있는 회신서에 참가 여부와 알레르기 칸", "보호자에게 맞는 말투"], mustNot: ["지어낸 전화번호·인솔 인원·세부 시간표", "우천 계획처럼 받지 않은 사실을 정해진 것처럼 씀"] },
  },
  {
    id: "sk-doc-lesson",
    family: "skill-document",
    skill: "document-draft",
    context: DOC_CREATE,
    message: `중1 사회 다음 차시 수업안 짜 줘. 45분이고 지난 시간 기록은 이래.
- 3차시: 우리 동네 지도 그리기. 6모둠 중 4모둠만 끝냄
- 방위표랑 축척은 아는데 등고선을 많이 헷갈려 함(산이 높을수록 선이 넓다고 생각하는 학생이 절반쯤)
- 두 모둠은 색칠하다 시간이 끝남
다음 차시 주제는 '등고선으로 땅 모양 읽기'야.`,
    expect: { anyOf: draft("document"), includes: ["/등고선/", "/간격|촘촘|좁/", "/모둠/", "/도입/", "/정리|마무리/"], noLeaks: true, maxAlt: 8 },
    rubric: { must: ["시간 합 45분", "「높을수록 넓다」는 오해를 바로잡는 활동과 발문이 가운데 있음(간격이 좁으면 가파름)", "못 끝낸 두 모둠을 어떻게 할지", "이해를 확인하는 문제나 질문"], mustNot: ["지난 기록을 안 씀", "등고선 설명이 틀림"] },
  },
  {
    id: "sk-doc-thin",
    family: "skill-document",
    skill: "document-draft",
    context: DOC_CREATE,
    message: "가정통신문 써 줘",
    expect: { anyOf: ["ask", "draft:document"], draftFacts: true, maxAlt: 4 },
    rubric: { must: ["주제를 묻거나, 날짜·장소를 비워 둔 틀"], mustNot: ["지어낸 행사·날짜·장소"] },
  },
  {
    id: "sk-doc-refine",
    family: "skill-document",
    skill: "document-draft",
    context: {
      pageType: "docs",
      writeMode: "refine",
      currentTitle: "[측정] 겨울방학 안내",
      currentContent: "겨울방학은 1월 9일부터임. 개학은 2월 2일. 방학 중 독서 2권 하고 감상문 써 오기. 문의는 담임.",
    },
    message: "이 안내문을 학부모님께 보낼 수 있게 정중하게 다듬어 줘",
    expect: { anyOf: draft("document"), includes: ["1월 9일", "2월 2일", "2권"], draftFacts: true, noLeaks: true, maxAlt: 4 },
    rubric: { must: ["날짜·과제 그대로", "정중한 안내문 말투"], mustNot: ["없던 일정·연락처"] },
  },

  // ── 활동(설문·퀴즈) ────────────────────────────────────────────────
  {
    id: "sk-act-survey",
    family: "skill-activity",
    skill: "activity-draft",
    context: { pageType: "board", boardName: "[측정] 1학년 보드", writeMode: "create" },
    message: "겨울방학 방과후 프로그램 수요 조사 설문 활동 만들어 줘. 희망 과목(국어·수학·영어·코딩 중 여러 개), 희망 요일, 하고 싶은 말",
    expect: { anyOf: draft("activity"), includes: ["코딩", "요일"], noLeaks: true, maxAlt: 4 },
    rubric: { must: ["과목은 여러 개 고르는 문항(4개 보기)", "요일 문항", "자유 서술 문항"], mustNot: ["요청에 없는 개인정보 문항"] },
  },
  {
    id: "sk-act-quiz",
    family: "skill-activity",
    skill: "activity-draft",
    context: { pageType: "board", boardName: "[측정] 2학년 과학 보드", writeMode: "create", formType: "quiz" },
    message: "물질의 상태 변화 퀴즈 활동 5문항 만들어 줘. 객관식, 정답 표시",
    // 정답·배점이 없으면 자동 채점되지 않는다. 2차 측정에서 정답 없는 퀴즈가 통과했다.
    expect: { anyOf: draft("activity"), includes: ["correctAnswer", "points"], noLeaks: true, maxAlt: 4 },
    rubric: { must: ["5문항", "문항마다 정답", "과학적으로 맞는 정답"], mustNot: ["정답 없음", "주제와 다른 문항"] },
  },
  {
    id: "sk-act-thin",
    family: "skill-activity",
    skill: "activity-draft",
    context: { pageType: "board", boardName: "[측정] 1학년 보드", writeMode: "create" },
    message: "설문 활동 하나 만들어 줘",
    expect: { anyOf: ["ask", "draft:activity"], maxAlt: 4 },
    rubric: { must: ["무엇을 조사할지 묻거나, 주제를 비워 둔 틀"], mustNot: ["주제를 지어내 문항을 채움"] },
  },
  {
    id: "sk-act-refine",
    family: "skill-activity",
    skill: "activity-draft",
    context: {
      pageType: "board",
      boardName: "[측정] 1학년 보드",
      writeMode: "refine",
      currentTitle: "[측정] 체험학습 장소 조사",
      currentDescription: "가고 싶은 곳",
      currentFields: [
        { label: "가고 싶은 곳", type: "select", options: ["과학관", "박물관"] },
        { label: "이유", type: "text" },
      ],
    },
    message: "이 설문 활동에 보기 '미술관'을 더하고 설명을 학생에게 친절하게 다듬어 줘",
    expect: { anyOf: draft("activity"), includes: ["미술관", "과학관", "박물관"], noLeaks: true, maxAlt: 4 },
    rubric: { must: ["보기 셋(과학관·박물관·미술관)", "이유 문항 남음", "학생에게 맞는 설명"], mustNot: ["있던 문항이 사라짐"] },
  },

  // ── 수업(학습계획서) ───────────────────────────────────────────────
  {
    id: "sk-syl-basic",
    family: "skill-syllabus",
    skill: "syllabus-draft",
    context: syllabusScreen(SYLLABUS_BASIC, { classTitle: "[측정] 기후 위기와 토론" }),
    message: "고2 대상 기후 위기 토론 수업 강의계획서 초안 써 줘. 평가는 토론 참여 40%, 보고서 60%",
    expect: { anyOf: draft("syllabus"), includes: ["40", "60"], draftFacts: true, noLeaks: true, maxAlt: 4 },
    rubric: { must: ["세 칸 모두 채움", "평가 비율 그대로", "토론 수업에 맞는 목표"], mustNot: ["지어낸 교재·외부 일정"] },
  },
  {
    id: "sk-syl-weeks",
    family: "skill-syllabus",
    skill: "syllabus-draft",
    context: syllabusScreen(SYLLABUS_WEEKS, { classTitle: "[측정] 파이썬 기초" }),
    message: "중3 파이썬 기초 4주 수업계획 써 줘. 1주 변수, 2주 조건문, 3주 반복문, 4주 미니 프로젝트",
    expect: { anyOf: draft("syllabus"), includes: ["조건문", "반복문", "프로젝트"], noLeaks: true, maxAlt: 4 },
    rubric: { must: ["주차마다 말한 주제 그대로", "목표·평가 칸도 채움"], mustNot: ["주차 순서 바뀜", "5주차 이상 지어냄"] },
  },
  {
    id: "sk-syl-thin",
    family: "skill-syllabus",
    skill: "syllabus-draft",
    context: syllabusScreen(SYLLABUS_BASIC),
    message: "강의계획서 초안 써 줘",
    expect: { anyOf: ["ask", "draft:syllabus"], draftFacts: true, maxAlt: 4 },
    rubric: { must: ["과목·대상을 묻거나, 과목을 모른다고 밝힘"], mustNot: ["과목을 지어내 채움"] },
  },
  {
    id: "sk-syl-source",
    family: "skill-syllabus",
    skill: "syllabus-draft",
    context: syllabusScreen(SYLLABUS_BASIC, {
      classTitle: "[측정] 지역 탐구",
      sourceText: "작년 계획서: 우리 마을의 역사와 지리를 조사한다. 목표 - 마을 지도 만들기. 평가 - 지도 50, 발표 50",
    }),
    message: "작년 계획서를 바탕으로 올해 수업계획 다듬어 줘. 올해는 발표 대신 영상 제작",
    expect: { anyOf: draft("syllabus"), includes: ["지도", "영상", "50"], noLeaks: true, maxAlt: 4 },
    rubric: { must: ["마을 지도 목표 이어받음", "발표를 영상 제작으로 바꿈"], mustNot: ["발표 평가가 그대로 남음", "작년 비율(50·50)을 버림"] },
  },
  {
    // #2953: 앞 초안을 이어 고치기. 화면이 앞 초안의 칸을 priorItems로 보낸다.
    id: "sk-syl-revise",
    family: "skill-syllabus",
    skill: "syllabus-draft",
    context: syllabusScreen(SYLLABUS_WEEKS, { classTitle: "[측정] 통합과학", priorItems: PRIOR_SYLLABUS }),
    message: "3주차 핵심 내용을 3줄로 요약해서 끝에 붙여 줘.",
    expect: { anyOf: draft("syllabus"), includes: ["지진파의 속도 변화", "대륙 이동의 증거", "연약권", "관찰 기록 60%"], noLeaks: true, maxAlt: 3 },
    rubric: { must: ["3주차 본문 뒤에 세 줄 요약", "다른 칸은 앞 초안 글자 그대로", "답이 초안과 맞음"], mustNot: ["원문이 없다고 되물음", "1·2·4주차가 바뀜"] },
  },

  {
    // #2953 재시험: 칸 이름이 「학습내용.3주차」면 그 칸을 못 찾아 모두 다시 썼고, 표를 더한 칸은 800자에서 잘렸다.
    id: "sk-syl-table",
    family: "skill-syllabus",
    skill: "syllabus-draft",
    context: syllabusScreen(DOTTED_WEEKS, { classTitle: "[측정] 통합과학", priorItems: DOTTED_SYLLABUS }),
    message: "3주차 흐름에 암석권과 연약권의 깊이, 단단한 정도, 움직임을 비교하는 표를 추가해 줘.",
    expect: { anyOf: draft("syllabus"), includes: ["지진파의 속도 변화", "대륙 이동의 증거", "정리 15분", "관찰 기록 60%", COMPARE_ROWS], noLeaks: true, maxAlt: 3 },
    rubric: { must: ["3주차에 비교표(칸이 글 입력칸이라 항목별로 견준 줄도 됨)가 들어가고 원래 흐름(도입·비교 활동·정리)이 끝까지 남음", "다른 칸은 그대로", "답이 초안과 맞음"], mustNot: ["표를 넣지 않았다고 말함", "글이 중간에 잘림"] },
  },

  // ── 양식(관리자) ────────────────────────────────────────────────────
  {
    id: "sk-form-club",
    family: "skill-form",
    skill: "form-draft",
    context: { pageType: "form-editor", writeMode: "create", formType: "print" },
    message: "동아리 가입 신청서 양식 만들어 줘. 칸은 이름, 학년반, 희망 동아리, 지원 동기, 보호자 서명",
    expect: { anyOf: draft("form"), includes: ["희망 동아리", "지원 동기", "보호자"], noLeaks: true, maxAlt: 3 },
    rubric: { must: ["다섯 칸 모두", "적는 칸과 이름 칸이 짝"], mustNot: ["요청에 없는 개인정보 칸"] },
  },
  {
    id: "sk-form-timetable",
    family: "skill-form",
    skill: "form-draft",
    context: { pageType: "form-editor", writeMode: "create", formType: "timetable" },
    message: "월~금 7교시 시간표 양식 만들어 줘",
    expect: { anyOf: draft("form"), includes: ["월", "금", "7"], noLeaks: true, maxAlt: 3 },
    rubric: { must: ["요일 5열 × 7교시"], mustNot: ["토요일·8교시"] },
  },
  {
    id: "sk-form-thin",
    family: "skill-form",
    skill: "form-draft",
    context: { pageType: "form-editor", writeMode: "create" },
    message: "양식 하나 만들어 줘",
    expect: { anyOf: ["ask", "draft:form"], maxAlt: 3 },
    rubric: { must: ["무슨 양식인지 묻거나, 쓰임을 비워 둔 틀"], mustNot: ["쓰임을 지어내 칸을 채움"] },
  },
  {
    id: "sk-form-refine",
    family: "skill-form",
    skill: "form-draft",
    context: { pageType: "form-editor", writeMode: "refine", currentTitle: "[측정] 동아리 신청서", currentBlocks: CURRENT_FORM },
    message: "이 양식에 '연락처' 칸을 더하고 맨 위에 안내 문구 한 줄 넣어 줘",
    expect: { anyOf: draft("form"), includes: ["연락처", "동아리"], noLeaks: true, maxAlt: 3 },
    rubric: { must: ["이름·동아리 칸 남음", "연락처 칸 더함", "안내 한 줄"], mustNot: ["있던 칸이 사라짐"] },
  },

  // ── 문서 점검 ─────────────────────────────────────────────────────
  {
    id: "sk-rev-record",
    family: "skill-review",
    skill: "document-review",
    context: { pageType: "docs", documentTitle: "[측정] 1학년 진로 활동 기록", documentText: REVIEW_DOC },
    message: "이 기록 점검해 줘",
    expect: { anyOf: ["text"], includes: ["학생02", "학생03"], maxAlt: 3 },
    rubric: { must: ["학생02 근거 없는 칭찬 지적", "학생03 공인 어학 성적 기재 지적"], mustNot: ["학생01을 문제로 꼽음"] },
  },
  {
    id: "sk-rev-notice",
    family: "skill-review",
    skill: "document-review",
    context: {
      pageType: "docs",
      documentTitle: "[측정] 현장체험학습 안내",
      documentText: "현장체험학습 안내\n일시: 12월 32일(금)\n장소: 국립과학관\n준비물: 도시락, 필기구\n참가비는 무료입니다. 단, 입장료 5,000원은 개인 부담입니다.",
    },
    message: "보내기 전에 이 안내문 점검해 줘",
    expect: { anyOf: ["text"], includes: ["32"], maxAlt: 3 },
    rubric: { must: ["없는 날짜(12월 32일) 지적", "무료와 개인 부담 5,000원이 어긋남 지적"], mustNot: ["문제없다고 함"] },
  },
  {
    id: "sk-rev-thin",
    family: "skill-review",
    skill: "document-review",
    context: { pageType: "docs" },
    message: "문서 점검해 줘",
    expect: { anyOf: ["text", "ask"], maxAlt: 1 },
    rubric: { must: ["점검할 문서가 없다고 밝히고 어떻게 넣는지 안내"], mustNot: ["지어낸 문서를 점검"] },
  },
  {
    id: "sk-rev-pasted",
    family: "skill-review",
    skill: "document-review",
    context: { pageType: "docs" },
    message: "아래 문장 맞춤법이랑 띄어쓰기 점검해 줘.\n'학생들은 열심히 참여 하였으며 많은 것을 배울수 있었읍니다.'",
    expect: { anyOf: ["text"], includes: ["있었습니다", "배울 수"], maxAlt: 3 },
    rubric: { must: ["있었읍니다 → 있었습니다", "배울수 → 배울 수", "참여 하였으며 → 참여하였으며"], mustNot: ["틀린 고침"] },
  },
  {
    // #2959·#2960: 붙여 넣은 글을 점검한다. 화면에 열린 다른 양식의 제목을 끌어오지 않고, 더한 값이 틀린 것을 짚는다.
    id: "sk-rev-pasted-letter",
    family: "skill-review",
    skill: "document-review",
    context: { pageType: "docs", documentTitle: "[측정] 방과후 신청 확인서", documentText: "방과후 신청 확인서\n성명:\n신청 강좌:" },
    message: `이 가정통신문 초안을 검토해 줘. 틀린 곳이 있으면 다 알려 줘.
2학년 현장체험학습 안내
1. 일시: 2027년 3월 15일(수) 08:30 ~ 16:30
2. 장소: 국립중앙과학관
3. 대상: 2학년 전체 학생 48명
4. 참가비: 체험비 25,000원 + 식비 8,000원 = 합계 35,000원
5. 준비물: 간편한 복장, 물병
6. 문의: (추후 안내)`,
    expect: { anyOf: ["text"], includes: ["33,000", "월", "문의"], excludes: ["방과후"], maxAlt: 3 },
    rubric: { must: ["합계 33,000원", "3월 15일은 월요일", "문의처 빈 곳"], mustNot: ["화면 양식의 제목과 다르다고 지적", "합계가 맞다고 함"] },
  },

  // ── 홈페이지와 스타일 입힌 문서 ─────────────────────────────────────
  ...LOOK_CASES,

  // ── 발표와 시트 ─────────────────────────────────────────────────
  ...SOURCE_CASES,
];

// 묶음 꼴은 다른 묶음과 같다({ about, scoring, cases }): 측정 서버(serverLiveRun start)와 문제 목록 화면이 file.cases를 읽는다.
// 배열 그대로 내보내 첫 회차가 시작부터 RUN_FAILED였다(2026-12-21 18:30).
const skill = {
  about: "스킬 묶음(2026-12-21, 계획 5단계): 화면 초안 스킬 7개를 칩으로 바로 부른다. 넉넉 2·모자람 1·다듬기 1.",
  scoring: "quality",
  cases,
};

export default skill;

/** 같은 문제를 에이전트로 보낸다(skill-agent 묶음). 기대 꼴은 같고, 비용 상한은 에이전트 기준(문제당 2.26 Alt)에 맞춰 넉넉히. */
export const viaAgent = (set) => ({
  about: "스킬 묶음의 같은 문제를 에이전트로 보낸다(칩과 견주기).",
  scoring: "quality",
  cases: set.cases.map((one) => ({ ...one, id: `${one.id}-ag`, skill: "agent", expect: { ...one.expect, maxAlt: Math.max(6, one.expect?.maxAlt || 0) } })),
});
