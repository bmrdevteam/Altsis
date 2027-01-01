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
 * docs의 첫 문서는 고정한다.
 */
export const BOARD_TEMPLATES = Object.freeze({
  "boards-staff.json": {
    name: "교무 행정 보드",
    description: "결재, 근무 신청, 예약, 수리, 사고 보고, 상장을 모은 교직원 보드",
    boardType: "official",
    coverColor: "#3b82f6",
    chatIcon: "editNote",
    members: ["manager", "teacher"],
    writers: ["manager"],
    activities: ["기안", "지출 품의", "지출 정산", "근무 신청", "시설·기자재 예약", "고장 수리 요청", "안전사고 보고", "상장 추천", "상장"],
    docs: ["staffGuide", "meetingNotes"],
  },
  "boards-class.json": {
    name: "학급 운영 보드",
    description: "출결 신고, 체험학습, 상담, 기초 조사와 학급 안내를 모은 담임 보드",
    boardType: "user",
    coverColor: "#f59e0b",
    chatIcon: "school",
    members: [],
    writers: [],
    activities: ["학생 기초 조사", "결석 신고서", "조퇴·외출 신청", "교외체험학습 신청서", "교외체험학습 보고서", "상담 신청"],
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
    activities: ["수행평가 제출", "AI와 배우기", "교과 활동 자기평가서", "수업 설문"],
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
    activities: ["프로젝트 활동 일지", "수행평가 제출", "교과 활동 자기평가서"],
    docs: ["projectGuide", "projectPlan"],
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
    activities: ["Absence Note", "Field Trip Permission", "Health and Emergency Information", "Medication Authorization", "Conference Sign-Up", "Family Volunteer Sign-Up"],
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
    description: "상담 예약, 민원·건의, 동의서, 투약 의뢰, 증명서를 보호자가 한곳에서 내는 보드",
    boardType: "user",
    coverColor: "#ec4899",
    chatIcon: "forum",
    members: [],
    writers: [],
    activities: ["학부모 상담 예약", "민원·건의", "행사·체험학습 참가 동의서", "투약 의뢰서", "증명서 발급 신청"],
    docs: ["parentLetter"],
  },
  "boards-admission.json": {
    name: "입학 보드",
    description: "설명회 신청, 학교 방문, 입학 원서를 한곳에서 받는 입학 담당 보드",
    boardType: "user",
    coverColor: "#0ea5e9",
    chatIcon: "school",
    members: [],
    writers: [],
    activities: ["입학 설명회 신청", "학교 방문 신청", "입학 원서"],
    docs: ["admissionGuide"],
  },
  "boards-safety.json": {
    name: "보건·안전 보드",
    description: "시설 점검, 고장 수리, 사고 보고, 보건실 기록을 잇는 담당자 보드",
    boardType: "user",
    coverColor: "#ef4444",
    chatIcon: "pin",
    members: [],
    writers: [],
    activities: ["시설 안전 점검", "고장 수리 요청", "안전사고 보고", "보건실 방문 기록"],
    docs: ["meetingNotes"],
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
