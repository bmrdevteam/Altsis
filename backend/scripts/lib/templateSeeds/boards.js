/**
 * 기본 보드 템플릿(#2825). 보드 하나는 설정과, 담을 활동·문서의 이름뿐이다.
 *  - 활동은 `activities.js`의 낱개 기본 보드 활동을 그대로 담는다 — 같은 활동을 두 벌로 두지 않는다.
 *    낱개 활동을 고치고 스크립트를 돌리면 보드 템플릿도 따라 바뀐다(다르면 시험이 떨어진다).
 *  - 문서는 `boardDocs.js`의 틀이다(문서 템플릿과 같은 틀).
 *
 * 본문은 변환기(templateConverter/board.js)의 「템플릿」 쓰임이 내는 모양이다. 사람·학기 연결·커버 그림은 없다.
 * 멤버·작성 권한의 역할 묶음: 학급·수업 보드는 사람을 골라 넣는 보드라 모두 끈다(켜면 학교의 그 역할 전체가 멤버가 된다).
 * 교무 행정 보드만 관리자·교사를 멤버로 켠다. 받는 사람은 늘 관리자로 들어간다(만드는 쪽이 넣는다).
 */
import { boardDocPayload } from "./boardDocs.js";

const ROLE_GROUPS = ["manager", "teacher", "student", "parent"];
const groups = (...on) => ({ groups: Object.fromEntries(ROLE_GROUPS.map((role) => [role, on.includes(role)])) });

/**
 * coverColor는 보드 커버 색 목록(utils/boardCoverColor.ts)에서, chatIcon은 채팅 아이콘 목록(services/boardChatIcon.js)에서 고른다.
 * 커버 색은 같은 언어의 보드끼리 되도록 겹치지 않게 한다(목록의 색을 다 쓴 뒤에만 겹친다). docs의 첫 문서는 고정한다.
 * 한국어 활동은 모두 어느 보드엔가 있다: 보드만 골라도 필요한 활동이 함께 들어간다.
 */
export const BOARD_TEMPLATES = Object.freeze({
  "boards-staff.json": {
    name: "교무 행정 보드",
    description: "결재, 회의, 근무와 출장, 예약과 수리, 행사, 상장을 모은 교직원 보드",
    boardType: "official",
    coverColor: "#3b82f6",
    chatIcon: "editNote",
    members: ["manager", "teacher"],
    writers: ["manager"],
    activities: ["기안", "회의록", "근무 신청", "출장·연수 보고", "시설·기자재 예약", "고장 수리 요청", "안전사고 보고", "체험학습 사전답사 보고", "행사 결과 보고", "수업 나눔 기록", "상장 추천", "상장", "학교운영위원회 심의 결과"],
    docs: ["staffGuide"],
  },
  "boards-class.json": {
    name: "학급 운영 보드",
    description: "출결 신고, 체험학습, 상담, 진로와 수강 조사, 학급 안내를 모은 담임 보드",
    boardType: "user",
    coverColor: "#f59e0b",
    chatIcon: "school",
    members: [],
    writers: [],
    activities: ["학생 기초 조사", "결석 신고서", "조퇴·외출 신청", "교외체험학습 신청서", "교외체험학습 보고서", "상담 신청", "상담 기록", "수강 희망 조사", "진로·진학 희망 조사", "외박·귀가 신청", "학적 변동 신청"],
    docs: ["classRules", "parentLetter"],
  },
  "boards-lesson.json": {
    name: "교과 수업 보드",
    description: "수업 안내, 과제 제출과 채점, 자기평가, 설문으로 한 학기를 운영하는 보드",
    boardType: "user",
    coverColor: "#14b8a6",
    chatIcon: "menuBook",
    members: [],
    writers: [],
    activities: ["수업 마무리 쪽지", "수행평가 제출", "동료 평가", "AI와 배우기", "교과 활동 자기평가서", "수업 설문"],
    docs: ["lessonGuide"],
  },
  "boards-project.json": {
    name: "프로젝트 수업 보드",
    description: "계획서, 활동 일지, 결과물 평가, 자기평가로 이어지는 프로젝트 보드",
    boardType: "user",
    coverColor: "#6366f1",
    chatIcon: "dashboard",
    members: [],
    writers: [],
    activities: ["개인 프로젝트 계획서", "프로젝트 활동 일지", "수행평가 제출", "교과 활동 자기평가서"],
    docs: ["projectGuide"],
  },
  "boards-en-family.json": {
    locale: "en",
    name: "Family Board",
    description: "Absence notes, permission slips, health forms and conferences in one place for families",
    boardType: "user",
    coverColor: "#8b5cf6",
    chatIcon: "forum",
    members: [],
    writers: [],
    activities: ["Absence Note", "Field Trip Permission", "Health and Emergency Information", "Media and Technology Agreement", "AI Tools Permission", "Medication Authorization", "Conference Sign-Up", "Family Volunteer Sign-Up"],
    docs: ["familyNewsletter"],
  },
  "boards-en-staff.json": {
    locale: "en",
    name: "Staff Board",
    description: "Leave, reimbursement, work orders, incidents and student support for staff",
    boardType: "user",
    coverColor: "#10b981",
    chatIcon: "article",
    members: [],
    writers: [],
    activities: ["Staff Leave Request", "Expense Reimbursement", "Work Order Request", "Incident Report", "Student Support Referral"],
    docs: ["staffMeeting"],
  },
  "boards-family.json": {
    name: "학부모 소통 보드",
    description: "동의서, 상담 예약, 투약, 통학, 방과후, 증명서, 건의를 보호자가 한곳에서 내는 보드",
    boardType: "user",
    coverColor: "#ec4899",
    chatIcon: "forum",
    members: [],
    writers: [],
    activities: ["개인정보 수집·이용 동의서", "학부모 상담 예약", "행사·체험학습 참가 동의서", "투약 의뢰서", "통학 차량 신청", "방과후 강좌 신청", "교육비 지원 신청", "증명서 발급 신청", "민원·건의", "학교 교육 만족도 조사"],
    docs: ["parentLetter"],
  },
  "boards-consent.json": {
    name: "동의서 보드",
    description: "개인정보, AI 활용, 사진, 온라인 서비스, 작품, 건강, 기기, 상담, 연구 동의를 학기 초에 한곳에서 받는 보드",
    boardType: "user",
    coverColor: "#8b5cf6",
    chatIcon: "article",
    members: [],
    writers: [],
    activities: ["개인정보 수집·이용 동의서", "생성형 AI 활용 동의서", "사진·영상 촬영과 사용 동의서", "온라인 학습 서비스 이용 동의서", "학생 작품 활용 동의서", "건강 정보와 응급 처치 동의서", "스마트기기 대여 동의서", "상담·심리검사 동의서", "연구 참여 동의서"],
    docs: ["consentGuide"],
  },
  "boards-budget.json": {
    name: "예산·구매 보드",
    description: "예산 요구, 견적 비교, 지출 품의, 정산이 차례로 이어지는 보드",
    boardType: "user",
    coverColor: "#78716c",
    chatIcon: "article",
    members: [],
    writers: [],
    activities: ["예산 요구서", "견적 비교", "지출 품의", "지출 정산"],
    docs: ["budgetGuide"],
  },
  "boards-club.json": {
    name: "동아리 보드",
    description: "활동 일지, 대회 참가 신청, 봉사활동 확인을 모은 동아리 보드",
    boardType: "user",
    coverColor: "#8b5cf6",
    chatIcon: "dashboard",
    members: [],
    writers: [],
    activities: ["동아리 활동 일지", "대회·활동 참가 신청", "봉사활동 확인"],
    docs: ["clubGuide"],
  },
  "boards-instructor.json": {
    name: "강사 보드",
    description: "강사 지원서, 면접 심사, 수당 청구를 모은 담당자 보드",
    boardType: "user",
    coverColor: "#10b981",
    chatIcon: "editNote",
    members: [],
    writers: [],
    activities: ["강사 지원서", "채용 면접 심사표", "강사 수당 청구"],
    docs: ["instructorGuide"],
  },
  "boards-admission.json": {
    name: "입학 보드",
    description: "설명회 신청, 학교 방문, 입학 원서, 등록 확인을 한곳에서 받는 입학 담당 보드",
    boardType: "user",
    coverColor: "#0ea5e9",
    chatIcon: "school",
    members: [],
    writers: [],
    activities: ["입학 설명회 신청", "학교 방문 신청", "입학 원서", "입학 등록 확인서"],
    docs: ["admissionGuide"],
  },
  "boards-safety.json": {
    name: "보건·안전 보드",
    description: "시설 점검, 고장 수리, 안전교육, 사고 보고, 보건실 기록을 잇는 담당자 보드",
    boardType: "user",
    coverColor: "#ef4444",
    chatIcon: "pin",
    members: [],
    writers: [],
    activities: ["시설 안전 점검", "고장 수리 요청", "안전교육 실시 기록", "안전사고 보고", "보건실 방문 기록"],
    docs: ["safetyGuide"],
  },
});

/**
 * 보드 템플릿의 본문.
 * @param {(typeof BOARD_TEMPLATES)[string]} board
 * @param {Map<string, object>} activityByTitle 낱개 기본 보드 활동의 이름 → 본문
 * @returns {object} 보드의 옮길 모양
 */
export const buildBoardPayload = (board, activityByTitle) => ({
  name: board.name,
  description: board.description,
  boardType: board.boardType,
  boardMode: "alt",
  contentViewMode: "table",
  chatEnabled: true,
  members: groups(...board.members),
  writers: groups(...board.writers),
  coverColor: board.coverColor,
  chatIcon: board.chatIcon,
  activities: board.activities.map((title) => {
    const activity = activityByTitle.get(title);
    if (!activity) throw new Error(`「${board.name}」: 기본 보드 활동에 없는 이름 「${title}」`);
    return activity;
  }),
  posts: board.docs.map((key, index) => boardDocPayload(key, { pinned: index === 0 })),
});
