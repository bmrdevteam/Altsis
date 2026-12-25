/**
 * 기본 보드 템플릿 5종(#2825). 보드 하나는 설정과, 담을 활동·문서의 이름뿐이다.
 *  - 활동은 낱개 기본 보드 활동 파일(`backend/seed/templates/board-*.json`)의 본문을 그대로 담는다 — 같은 활동을 두 벌로 두지 않는다.
 *    낱개 활동을 고치고 스크립트를 돌리면 보드 템플릿도 따라 바뀐다(다르면 시험이 떨어진다).
 *  - 문서는 `boardDocs.js`의 틀이다(문서 템플릿과 같은 틀).
 *
 * 본문은 변환기(templateConverter/board.js)의 「템플릿」 쓰임이 내는 모양이다. 사람·학기 연결·커버 그림은 없다.
 * 멤버·작성 권한의 역할 묶음: 학급·수업·동아리 보드는 사람을 골라 넣는 보드라 모두 끈다(켜면 학교의 그 역할 전체가 멤버가 된다).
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
  "boards-class.json": {
    name: "학급 보드",
    description: "성찰 일지, 상담 예약, 조퇴·외출 신청과 학급 안내를 한곳에 모은 보드",
    boardType: "user",
    coverColor: "#f59e0b",
    chatIcon: "school",
    members: [],
    writers: [],
    activities: ["주간 성찰 일지", "상담 예약", "조퇴 신청", "외출 신청"],
    docs: ["classRules", "weeklyNotice"],
  },
  "boards-project.json": {
    name: "프로젝트 수업 보드",
    description: "활동 일지, 주차별 보고와 자기평가, 토론으로 프로젝트 수업을 운영하는 보드",
    boardType: "user",
    coverColor: "#6366f1",
    chatIcon: "dashboard",
    members: [],
    writers: [],
    activities: ["프로젝트 활동 일지", "주차별 자기평가", "주차별 활동 보고", "토론 활동지"],
    docs: ["projectGuide", "assessmentCriteria"],
  },
  "boards-staff.json": {
    name: "교무 행정 보드",
    description: "기안, 휴가·출장 신청, 강의실·기자재 신청을 받는 교직원 보드",
    boardType: "official",
    coverColor: "#3b82f6",
    chatIcon: "editNote",
    members: ["manager", "teacher"],
    writers: ["manager"],
    activities: ["기안", "휴가 신청", "출장 신청", "강의실 신청", "기자재 신청"],
    docs: ["staffGuide"],
  },
  "boards-club.json": {
    name: "동아리 보드",
    description: "활동 신청과 활동 일지, 동아리 소개와 규칙을 담은 보드",
    boardType: "user",
    coverColor: "#14b8a6",
    chatIcon: "users",
    members: [],
    writers: [],
    activities: ["방과후 활동 신청", "프로젝트 활동 일지"],
    docs: ["clubIntro", "clubRules"],
  },
  "boards-reading.json": {
    name: "독서·글쓰기 보드",
    description: "읽기 점검표, 정리 노트, 자기 이해 보고서로 읽고 쓰는 수업을 운영하는 보드",
    boardType: "user",
    coverColor: "#ec4899",
    chatIcon: "menuBook",
    members: [],
    writers: [],
    activities: ["읽기 점검표", "필기·정리 노트", "자기 이해 보고서"],
    docs: ["readingList"],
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
