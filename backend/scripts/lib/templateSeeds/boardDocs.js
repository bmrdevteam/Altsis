/**
 * 기본 보드 문서 틀(#2825). 문서 템플릿과, 보드 템플릿이 담는 문서가 같은 틀을 쓴다(두 벌로 두지 않는다).
 *
 * 본문은 보드 문서가 저장하는 마크다운 그대로다(글 에디터의 `serializeEditorMarkdown`이 내는 모양):
 * 블록 사이는 빈 줄 하나, 꾸밈 없는 표는 파이프 표(빈 칸은 공백 둘), 이름과 값의 표는 활동의 출력 문서와 같은 HTML 표, 끝에 줄 바꿈이 없다.
 * 편집기에서 열어 저장해도 글자가 달라지지 않는 모양만 쓴다 — 그래서 빈 목록 줄(`- <p></p>`로 저장된다)은 쓰지 않고,
 * 채울 자리는 머리말(제목만 있는 구역), 이름 옆의 빈 칸, 빈 줄이 있는 표로 둔다. 문서는 표로 끝내지 않는다
 * (편집기가 표 뒤에 빈 문단을 붙여 저장한다).
 * 실제 학교·사람 이름, 날짜, 연락처는 넣지 않는다.
 */

import { say, sign, titled, to } from "./outputParts.js";

const plain = { idOf: () => "", locale: "ko" };
/** 출력 문서의 부품을 글 그대로 */
const part = (build) => build(plain);
const section = (title) => `## ${title}`;
const WIDTHS = [100, 228, 100, 228];
const COLUMNS = `<table style="width: 656px;"><colgroup>${WIDTHS.map((width) => `<col style="width: ${width}px;">`).join("")}</colgroup><tbody>`;
/**
 * 이름과 값의 표. 한 줄은 `[이름, 값]`(한 줄을 다 쓴다) 또는 `[이름, 값, 이름, 값]`.
 * 모양은 출력 문서의 rows()와 같고, 글자는 편집기가 저장하는 그대로다(열어 보기만 해도 「고침」이 되지 않게).
 */
const pairs = (...lines) => {
  const name = (text) => `<th colspan="1" rowspan="1" colwidth="100" style="background-color: rgb(241, 242, 244);"><p>${text}</p></th>`;
  const value = (text, wide) => `<td colspan="${wide ? 3 : 1}" rowspan="1" colwidth="${wide ? WIDTHS.slice(1).join(",") : WIDTHS[1]}"><p>${text}</p></td>`;
  return `${COLUMNS}${lines.map(([a, first, b, second]) => `<tr>${name(a)}${value(first, !b)}${b ? name(b) + value(second) : ""}</tr>`).join("")}</tbody></table>`;
};
/** 이름과 빈 칸의 표. 줄마다 이름 하나 또는 둘 */
const facts = (...lines) => pairs(...lines.map((line) => [line].flat().flatMap((name) => [name, ""])));
const row = (cells) => `| ${cells.join(" | ")} |`;
/**
 * 파이프 표. rows가 수면 그만큼의 빈 줄, 배열이면 줄마다 앞 칸부터 채우고 나머지는 비운다.
 * @param {string[]} heads
 * @param {number|string[][]} rows
 */
const table = (heads, rows) => {
  const lines = typeof rows === "number" ? Array.from({ length: rows }, () => []) : rows;
  return [row(heads), row(heads.map(() => "---")), ...lines.map((cells) => row(heads.map((_, index) => cells[index] || "")))].join("\n");
};
/** 잘라서 내는 아래쪽의 제목 */
const titledSmall = (text) => () => `<h3 style="text-align: center">${text}</h3>`;
const body = (...blocks) => blocks.join("\n\n");


/**
 * 문서 틀. key는 이 폴더 안에서만 쓰는 이름이다.
 * category: 문서의 분류(Post.category), description: 문서 템플릿의 설명.
 * @type {Readonly<Record<string, { title: string, category: string, description: string, content: string }>>}
 */
export const BOARD_DOCS = Object.freeze({
  familyNewsletter: {
    locale: "en",
    title: "Family Newsletter",
    category: "News",
    description: "Dates, class news and what families need to send back, on one page",
    content: body(
      part(titled("Family Newsletter")),
      part(say("Class and date")),
      section("Hello families"),
      section("Dates to remember"),
      table(["Date", "Event", "What to bring"], 4),
      section("What we are learning"),
      section("How to help at home"),
      "---",
      part(titledSmall("Please return this part")),
      pairs(["Student", ""], ["Reply", "☐ Yes / ☐ No"], ["Questions", ""], ["Signature", ""]),
      part(say("Return this part to the homeroom teacher."))
    ),
  },
  staffMeeting: {
    locale: "en",
    title: "Meeting Notes",
    category: "Meetings",
    description: "Topics, decisions and who does what by when",
    content: body(
      section("Meeting details"),
      facts(["Date and time", "Place"], "Attendees"),
      section("Topics and decisions"),
      table(["Topic", "Discussion", "Decision"], 3),
      section("Next steps"),
      table(["Task", "Owner", "Due"], 3),
      section("Next meeting"),
      facts("Date and time", "Topics"),
      part(sign("Notes by ______"))
    ),
  },
  parentLetter: {
    title: "가정통신문",
    category: "안내",
    description: "일정과 준비물을 알리고, 아래를 잘라 회신받는 한 장짜리 가정통신문",
    content: body(
      part(sign("가정통신문 제 ○○호")),
      part(titled("○○○ 안내")),
      "학부모님, 안녕하십니까?",
      facts("언제", "어디서", "누가", "비용", "준비물"),
      section("일정"),
      table(["시각", "내용", "알아 둘 것"], 4),
      "궁금한 점은 담임에게 물어 주세요.",
      part(say("○○○○년 ○월 ○일")),
      part(to("○○학교장")),
      "---",
      part(titledSmall("회신서")),
      pairs(["학생", "○학년 ○반 이름:"], ["참가", "☐ 합니다 / ☐ 하지 않습니다"], ["알릴 것", ""], ["보호자", "(서명)"]),
      part(say("○월 ○일까지 담임에게 내 주세요."))
    ),
  },
  admissionGuide: {
    title: "신입생 모집 안내",
    category: "안내",
    description: "모집 인원, 전형 일정, 낼 서류와 학비를 한 장에 담은 모집 안내",
    content: body(
      part(titled("○○○○학년도 신입생 모집 안내")),
      section("우리 학교는"),
      section("모집 인원"),
      table(["학년", "모집 인원", "지원할 수 있는 사람"], 3),
      section("전형 일정"),
      table(["단계", "날짜", "할 일"], [["설명회"], ["원서 접수"], ["면담"], ["합격 알림"], ["등록"]]),
      section("낼 서류"),
      table(["서류", "부수", "알아 둘 것"], 3),
      section("학비와 지원"),
      facts(["입학금", "한 학기 학비"], ["식비와 기숙사비", "지원 제도"]),
      section("자주 묻는 것"),
      table(["물음", "답"], 3),
      section("문의"),
      facts(["전화", "이메일"], "찾아오는 길"),
      part(say("설명회와 학교 방문은 이 보드의 활동에서 신청합니다.")),
      part(to("○○학교장"))
    ),
  },
  eventPlan: {
    title: "행사·체험학습 운영 계획",
    category: "계획",
    description: "일정, 역할, 예산에 안전 계획과 비상 연락까지 담은 운영 계획",
    content: body(
      section("개요"),
      facts("행사 이름", ["일시", "장소"], "대상과 인원", "담당"),
      section("목적"),
      section("일정"),
      table(["시간", "활동", "장소", "담당"], 4),
      section("역할"),
      table(["맡은 일", "담당", "기한"], 3),
      section("예산"),
      table(["항목", "산출 근거", "금액"], 3),
      section("안전 계획"),
      table(["확인할 것", "담당", "확인"], [["장소 미리 살펴보기"], ["이동 차량과 보험"], ["건강 확인과 구급약"], ["모일 곳과 대피 길"], ["비상 연락망"]]),
      section("비가 오거나 사고가 났을 때"),
      section("마친 뒤 돌아보기")
    ),
  },
  handover: {
    title: "업무 인수인계서",
    category: "기록",
    description: "맡은 업무, 달마다 할 일, 남은 일, 자료 위치를 넘겨주는 문서",
    content: body(
      section("인계 정보"),
      facts("업무", ["넘기는 사람", "받는 사람"], "인계한 날"),
      section("업무 개요"),
      table(["업무", "하는 일", "함께하는 곳"], 4),
      section("달마다 할 일"),
      table(["시기", "할 일", "참고할 문서"], [["학년 초"], ["1학기"], ["여름 방학"], ["2학기"], ["학년 말"]]),
      section("남은 일"),
      table(["할 일", "지금 상태", "기한"], 3),
      section("자료와 계정"),
      table(["자료", "있는 곳", "관리하는 사람"], 3),
      section("꼭 알아 둘 것")
    ),
  },
  assessmentPlan: {
    title: "교과 평가 계획",
    category: "계획",
    description: "반영 비율, 수행평가 과제와 채점 기준, 미응시 처리를 정한 학기 평가 계획",
    content: body(
      section("과목 정보"),
      facts(["과목", "학년과 학기"]),
      section("평가 방향"),
      section("평가 방법과 반영 비율"),
      table(["구분", "평가 내용", "반영 비율", "시기"], [["지필평가"], ["수행평가"], ["수행평가"]]),
      section("수행평가 채점 기준"),
      table(["과제", "평가 요소", "상", "중", "하"], 3),
      section("성취 수준"),
      table(["수준", "할 수 있는 것"], [["A"], ["B"], ["C"], ["D"], ["E"]]),
      section("시험을 보지 못했을 때"),
      section("결과 확인과 이의 신청"),
      facts(["확인하는 때", "기한"], "신청 방법"),
      part(sign("담당 교사 ○○○ (서명)"))
    ),
  },
  lessonPlan: {
    title: "수업 지도안",
    category: "계획",
    description: "학습 목표, 흐름, 평가를 한눈에 보는 수업안",
    content: body(
      section("수업 정보"),
      facts(["과목과 단원", "일시와 교시"], ["대상", "수업자"]),
      section("학습 목표"),
      section("수업 흐름"),
      table(["단계", "학생이 하는 일", "교사가 하는 일", "자료"], [["여는 활동"], ["펼치는 활동"], ["정리"]]),
      section("평가"),
      table(["평가 요소", "방법", "도움이 필요한 학생에게"], 2),
      section("준비물과 참고 자료"),
      section("수업을 마치고")
    ),
  },
  classRules: {
    title: "학급 규칙",
    category: "규칙",
    description: "학급이 함께 정한 약속과 지키는 방법을 적는 틀",
    content: body(
      section("우리가 바라는 학급"),
      section("약속"),
      table(["약속", "지키는 방법"], 5),
      section("지키지 못했을 때"),
      section("규칙을 고칠 때"),
      facts("제안하는 방법", "정하는 때"),
      part(say("우리가 함께 정했습니다. ○○○○년 ○월 ○일"))
    ),
  },
  lessonGuide: {
    title: "수업 안내",
    category: "안내",
    description: "수업 목표, 주차별 계획, 평가 방법을 알리는 안내문 틀",
    content: body(
      section("수업 개요"),
      facts(["과목", "대상"], ["시간", "장소"]),
      section("수업 목표"),
      section("주차별 계획"),
      table(["주차", "주제", "활동", "과제"], 4),
      section("평가"),
      table(["평가 항목", "비율", "방법"], 3),
      section("준비물과 약속")
    ),
  },
  budgetGuide: {
    title: "예산·구매 안내",
    category: "안내",
    description: "무엇을 사기 전부터 정산까지 차례와 기한을 알리는 틀",
    content: body(
      section("차례"),
      table(["언제", "올리는 곳", "알아 둘 것"], [
        ["다음 해 예산을 짤 때", "예산 요구서"],
        ["업체를 견줄 때", "견적 비교"],
        ["사기 전", "지출 품의"],
        ["사고 난 뒤", "지출 정산"],
      ]),
      "앞 서류의 결재가 끝나면 다음 서류로 답이 이어집니다.",
      section("견적을 받아야 하는 금액"),
      section("정산 기한")
    ),
  },
  clubGuide: {
    title: "동아리 안내",
    category: "안내",
    description: "모이는 때와 일지, 대회와 봉사 기록을 알리는 틀",
    content: body(
      section("우리 동아리"),
      facts(["동아리 이름", "지도교사"], ["모이는 때", "모이는 곳"]),
      section("남길 것"),
      table(["언제", "올리는 곳", "기한"], [
        ["모일 때마다", "동아리 활동 일지"],
        ["대회에 나갈 때", "대회·활동 참가 신청"],
        ["봉사를 다녀온 뒤", "봉사활동 확인"],
      ]),
      section("약속")
    ),
  },
  instructorGuide: {
    title: "강사 업무 안내",
    category: "안내",
    description: "모집에서 수당 지급까지 차례와 담당을 알리는 틀",
    content: body(
      section("차례"),
      table(["언제", "올리는 곳", "담당"], [
        ["모집할 때", "강사 지원서"],
        ["면접할 때", "채용 면접 심사표"],
        ["수업한 달의 끝", "강사 수당 청구"],
      ]),
      "강사 지원서는 계정 없이 낼 수 있게 열어 줍니다.",
      section("모집하는 수업"),
      section("수당 기준")
    ),
  },
  safetyGuide: {
    title: "보건·안전 업무 안내",
    category: "안내",
    description: "점검, 안전교육, 사고가 났을 때의 차례와 담당을 알리는 틀",
    content: body(
      section("남길 것"),
      table(["언제", "올리는 곳", "담당"], [
        ["정기 점검", "시설 안전 점검"],
        ["고칠 곳이 있을 때", "고장 수리 요청"],
        ["안전교육을 마친 뒤", "안전교육 실시 기록"],
        ["사고가 났을 때", "안전사고 보고"],
        ["학생이 보건실에 왔을 때", "보건실 방문 기록"],
      ]),
      section("사고가 났을 때의 차례"),
      section("비상 연락처")
    ),
  },
  consentGuide: {
    title: "동의서 안내",
    category: "안내",
    description: "동의서마다 쓰이는 때와 동의하지 않을 때를 한눈에 보이는 안내",
    content: body(
      section("이렇게 냅니다"),
      "학생과 보호자가 함께 읽고, 항목마다 동의하는지 따로 고릅니다.",
      "서명하고 냅니다. 마음이 바뀌면 학교에 알립니다.",
      section("동의서"),
      table(["동의서", "쓰이는 때", "동의하지 않으면"], [
        ["개인정보 수집·이용 동의서", "학기 초", "필수 항목은 학적 관리와 비상 연락이 어렵습니다"],
        ["생성형 AI 활용 동의서", "AI를 쓰는 수업", "AI 없이 같은 목표를 배웁니다"],
        ["사진·영상 촬영과 사용 동의서", "행사와 학교 소식", "그곳에는 쓰지 않습니다"],
        ["온라인 학습 서비스 이용 동의서", "과제와 퀴즈", "종이 자료나 다른 방법을 씁니다"],
        ["학생 작품 활용 동의서", "전시와 작품집", "작품을 싣지 않습니다"],
        ["건강 정보와 응급 처치 동의서", "급식, 체험학습, 응급 상황", "급할 때 알맞게 돕기 어렵습니다"],
        ["스마트기기 대여 동의서", "기기를 빌릴 때", "집으로 빌려 갈 수 없습니다"],
        ["상담·심리검사 동의서", "상담과 검사 전", "상담과 검사를 하지 않습니다"],
        ["연구 참여 동의서", "연구와 설문 전", "성적과 학교생활에 영향이 없습니다"],
      ]),
      "어린 학생의 개인정보는 보호자가 동의해야 쓸 수 있습니다.",
      section("묻는 곳"),
      facts(["담당", "연락처"]),
      "궁금한 것은 내기 전에 물어봐 주세요."
    ),
  },
  projectGuide: {
    title: "프로젝트 안내",
    category: "안내",
    description: "프로젝트의 탐구 질문, 일정, 제출 방법을 알리는 안내 틀",
    content: body(
      section("프로젝트 소개"),
      section("탐구 질문"),
      section("일정"),
      table(["주차", "활동", "제출할 것"], 4),
      section("제출하는 곳"),
      table(["활동", "언제"], [["개인 프로젝트 계획서"], ["프로젝트 활동 일지"], ["수행평가 제출"], ["교과 활동 자기평가서"]]),
      section("알아 둘 것")
    ),
  },
  staffGuide: {
    title: "업무 안내",
    category: "안내",
    description: "보드에서 올리는 업무와 결재선, 담당을 알리는 틀",
    content: body(
      section("이 보드에서 하는 일"),
      table(["업무", "올리는 곳", "결재선", "담당"], [
        ["문서 결재", "기안"],
        ["회의", "회의록"],
        ["휴가·출장", "근무 신청"],
        ["출장 다녀온 뒤", "출장·연수 보고"],
        ["장소·기자재", "시설·기자재 예약"],
        ["고장", "고장 수리 요청"],
        ["사고", "안전사고 보고"],
        ["체험학습 답사", "체험학습 사전답사 보고"],
        ["행사 마친 뒤", "행사 결과 보고"],
        ["수업 나눔", "수업 나눔 기록"],
        ["상 추천", "상장 추천"],
        ["상장 쓰기", "상장"],
        ["운영위원회", "학교운영위원회 심의 결과"],
      ]),
      section("처리 기한"),
      section("알아 둘 것")
    ),
  },
});

/**
 * 문서 틀을 보드 문서의 옮길 모양으로(templateConverter/boardPost.js의 「템플릿」 쓰임이 내는 모양과 같다).
 * @param {string} key BOARD_DOCS의 열쇠
 * @param {{ pinned?: boolean }} [options]
 * @returns {{ title: string, content: string, isPinned: boolean, category: string }}
 */
export const boardDocPayload = (key, { pinned = false } = {}) => {
  const doc = BOARD_DOCS[key];
  if (!doc) throw new Error(`모르는 문서 틀: ${key}`);
  return { title: doc.title, content: doc.content, isPinned: pinned, category: doc.category };
};

/** 문서 템플릿. 파일 이름 → 문서 틀. 나머지 틀은 보드 템플릿에만 담긴다. */
export const DOC_TEMPLATES = Object.freeze({
  "doc-parent-letter.json": { doc: "parentLetter" },
  "doc-event-plan.json": { doc: "eventPlan" },
  "doc-handover.json": { doc: "handover" },
  "doc-assessment-plan.json": { doc: "assessmentPlan" },
  "doc-lesson-plan.json": { doc: "lessonPlan" },
  "doc-en-newsletter.json": { doc: "familyNewsletter" },
  "doc-en-meeting-notes.json": { doc: "staffMeeting" },
});
