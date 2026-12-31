/**
 * 업무 절차 목록. 갈래 정규식은 예전 skills/intent.js(지금 routing/rules/intent.js)에서 옮겨 왔다(같은 값). 새 업무는 여기에 하나 더한다.
 * cannot의 say는 화면에서 확인한 위치만 적는다(모르는 메뉴를 적으면 #831처럼 없는 길을 안내하게 된다).
 */

import { boardFormDeleteRow, formAdminQuiet } from "./boardFormScreen.js";
import { defineWorkSkill } from "./defineWorkSkill.js";

// 보드·활동 화면 전부(boardId·formId가 있는 화면과 이 pageType들). pages에 "board"로 적는다.
export const BOARD_PAGE_TYPES = Object.freeze(["board", "activity", "form-editor", "form-response", "sheet", "board-chat"]);

const activity = defineWorkSkill({
  id: "activity",
  name: "활동(보드 양식)",
  family: "form",
  // 「보드」만으로는 열지 않는다: 글 올리기·보드 이름·알림 턴마다 활동 도구(스키마 약 1만 자)가 실려 4 Alt였다(regress r1). 활동 일은 활동 낱말이나 open_work로 연다.
  when: /활동|퀴즈|설문|문항|신청\s*(서|폼|받)|응답|(?<!기록\s*)양식|서식|구글\s*폼|폼|과제|투표|체크리스트|루브릭|채점|배점|미제출|안\s*낸|응답\s*요청/,
  pages: ["board"],
  flow: "활동: 문항·제목·설명은 edit_activity(편집 화면이면 활동 초안)로 고칩니다. 공개·비공개(게시)·마감·시작 시각·재제출 같은 활동 설정은 change_setting(setting activity.visibility·activity.closeAt 등, target에 활동 이름이나 id, 「방금 만든·이 활동」은 비워도 됨) 확인 카드로 바꿉니다.",
  tools: ["create_activity", "edit_activity", "read_activity", "copy_activity", "set_grading", "grade_responses", "read_form_responses", "submit_form_response", "remind_responses", "change_setting"],
  cannot: [
    {
      asks: /(활동|퀴즈|설문|과제|신청서|투표)\S*\s*(을|를)?\s*(삭제|지워|지우|없애)/,
      unless: /(응답|문항|댓글|게시글|글\s)/, label: "활동 삭제",
      say: "활동 삭제는 Alter가 하지 않습니다. 보드의 활동 목록에서 그 활동 줄 메뉴의 「삭제」로 지웁니다.",
    },
    boardFormDeleteRow,
  ],
});

const boardPosts = defineWorkSkill({
  id: "board-posts",
  name: "보드 글·댓글·보드 운영",
  family: "board",
  // "내가 쓴 글 중에 안 읽은 거"가 보드 갈래에 안 들어 글 조회 도구 없이 '알 수 없다'고 답했다(2026-12-12 햇살중 측정).
  when: /보드|게시판|메시지|메세지|쪽지|답장|구성원|글쓴이|게시글|게시물|공지|안내문|댓글|글\s*(올|써|작성|읽|찾|봐|보여|지워|삭제|고정)|올라온|(올린|쓴|작성한|남긴)\s*글|조회\s*수|안\s*읽|읽(은|지\s*않은)\s*(사람|학생|거|글)|고정/,
  pages: ["board"],
  tools: ["write_post", "manage_post", "comment_post", "read_board_posts", "manage_board", "delete_board", "send_direct_message", "read_direct_messages"],
  flow: "보드 글·댓글: 요청한 대상(보드·글·댓글) 하나를 이름·글·연 화면으로 확정하고, 요청한 그 동작의 카드만 만드세요. 댓글 일을 글 삭제로, 글 일을 보드 복제로처럼 더 큰 대상으로 바꾸지 않습니다.",
  cannot: [
    {
      asks: /액세스\s*권한|(보드|게시판)\S*\s*(읽기|열람)\s*권한/, label: "보드 액세스 권한",
      say: "보드 액세스 권한(누가 이 보드를 볼 수 있는지)은 Alter가 바꾸지 않습니다. 보드 화면 위 더보기 메뉴의 「액세스 권한」에서 바꿉니다.",
    },
  ],
});

const approval = defineWorkSkill({
  id: "approval",
  name: "결재",
  family: "approval",
  when: /결재|승인|반려/,
  pages: ["board"],
  tools: ["get_pending_approvals", "decide_approvals", "read_form_responses", "find_my_form"],
  // 결재 낱말이 든 말에는 「기안을 써 달라」(낼 글)와 「결재해 달라」(승인·반려)가 섞인다. 둘을 가른다(#829 #830).
  flow: "결재: 받은 결재는 get_pending_approvals로 보고 decide_approvals 카드로 승인·반려합니다. 내가 담당 교사인 수업의 승인(수업 확인)은 confirm_course 카드입니다. 기안·신청서처럼 낼 글을 쓰는 요청은 학교에 있는 양식에 냅니다(submit_form_response 카드, 양식을 모르면 find_my_form). 새 활동·양식 초안을 만들지 않습니다.",
});

const formAdmin = defineWorkSkill({
  id: "form-admin",
  name: "관리자 양식",
  family: "formAdmin",
  scope: "시간표·강의계획서·출력·문서 양식 자체. 학교 기록 양식(학생 기록 항목)은 manage_record_form",
  when: /(양식|서식)[^.\n?]{0,40}(이름|제목|복사|사본|복제|보관|복원|되살|숨겨)|(이름|제목)[^.\n?]{0,30}(양식|서식)|(시간표|강의\s*계획서|출력|문서)\s*양식/,
  pages: ["form-editor"],
  quietWhen: formAdminQuiet, // 보드·활동 화면의 「양식」은 활동(#1353 #1412)
  tools: ["manage_form", "find_my_form"],
  flow: "관리자 양식: manage_form으로 대상 양식 하나를 이름으로 확정해 이름 바꾸기·하나 복사·보관·복원 카드를 만드세요. 이름 바꾸기를 본문 고치기 초안으로, 양식 복사를 보드 복제로 바꾸지 않습니다.",
  cannot: [
    {
      asks: /(양식|서식)\s*(을|를|자체)?\s*(삭제|지워|지우|없애)/,
      unless: /(활동|응답|문항|칸|항목|블록)/, label: "양식 삭제",
      say: "관리자 양식 삭제는 Alter가 하지 않습니다(되돌릴 수 없음). 목록에서 숨기려면 보관할 수 있고(manage_form archive), 지우기는 관리자 양식 목록에서 그 양식의 「삭제」로 합니다.",
    },
    {
      asks: /(양식|서식)\S*\s*(사용|작성|열람)?\s*권한/, label: "양식 권한",
      say: "관리자 양식 권한(누가 이 양식을 쓰는지)은 Alter가 바꾸지 않습니다. 관리자 양식 목록에서 그 양식의 「권한」으로 바꿉니다.",
    },
  ],
});

const adminSetup = defineWorkSkill({
  id: "admin-setup",
  name: "학기 준비(관리자 설정)",
  family: "adminSetup",
  when: /학교\s*관리자|관리자\S*\s*(로|으로)?\s*(지정|해제|임명|빼|넣|추가|바꿔)|학기\s*(을|를)?\s*(만들|추가|복사|준비|새로|생성|점검|상태)|(만든|추가한|복사한)\s*학기|학기\S*\s*(목록\S*\s*)?(잘\s*|실제로\s*|제대로\s*)*(있어|있는지|있나|만들어졌|생겼|들어갔|반영)|학기\s*(기간|시작|종료|끝|날짜)|새\s*학기|(교과목|강의실)\S*\s*[^.?!\n]{0,25}?(추가|더해|더하|넣|지워|빼|삭제|없애|이름|목록|몇\s*개|정리)|과목\S*\s*(을|를)?\s*(등록|추가|일괄|넣|더)|(학생|교사|선생님|사용자)\S*\s*(을|를)?\s*(학기|학년|반)?\S*\s*(등록|배정|일괄)|학년\s*반\s*(배정|편성|바꿔|옮)|학기[^.?!\n]{0,20}?(등록|배정)|\d\s*학년\s*\d+\s*반\S*\s*(으로|로)?\s*(등록|배정|옮|바꿔)|반\s*(편성|배정)|학기\S*\s*(시간표|강의\s*계획서|평가)?\s*양식|학기\S*\s*평가\s*항목|평가\s*(양식|항목)\S*\s*(을|를|에)?\s*[^.?!\n]{0,15}?(더해|추가|지정|바꿔|정해|만들|빼|지워|고쳐)|권한\S*\s*예외|예외\S*\s*(로|으로)?\s*(지정|허용|추가|열|막|지워|빼)|\S+\s*만\s*[^.?!\n]{0,12}?(수강\s*신청|수업\s*개설|평가)\s*(권한)?\S*\s*(을|를)?\s*(열|허용|막|닫|가능)|대시보드|(AI|Alt|알트)\s*(사용량|사용\s*현황|얼마나|많이\s*쓴)|저장\s*공간|접속(자|량|\s*현황)|학교\s*링크|사이드바\S*\s*(링크|목표)|링크\s*탭|목표\s*(표시|탭|위젯|섹션|숫자)/i, // 「목표 숫자를 5로」(#2655)
  pages: [],
  tools: ["get_season_setup", "manage_season", "manage_registrations", "manage_permission_exceptions", "get_school_dashboard", "manage_school_links", "get_my_goals", "manage_goal_display", "find_settings", "change_setting", "manage_school_user"],
  flow: "학기 준비 상태·빠진 것은 get_season_setup으로 읽고(gaps만 빠졌다고 말함), 새 학기·강의실·교과목(더하기·지우기·이름 바꾸기, 쓰는 수업 수는 카드에 나옴)·기간·학기 시간표/강의계획서 양식·학기 평가 항목은 manage_season, 학기 등록·학년반 배정·등록 복사는 manage_registrations, 사람·학년별 학기 권한 예외(「3학년만 수강신청」)는 manage_permission_exceptions 확인 카드로 저장합니다. 학생·교사·수업 수, 접속, AI(Alt) 사용량, 저장 공간은 get_school_dashboard로 읽습니다. 사이드바 학교 링크는 manage_school_links, 사이드바 「목표」에 보일 섹션·항목·목표 숫자는 manage_goal_display입니다.",
  cannot: [
    {
      asks: /학기\s*(을|를)?\s*(지우|지워|삭제|없애)|(등록|학생|교사|선생님|사용자)\S*\s*[^.?!\n]{0,15}?학기\S*\s*에서\s*(빼|지우|지워|삭제)/,
      label: "학기 지우기·등록 빼기",
      say: "학기 지우기와 학기 등록 빼기는 Alter가 하지 않습니다(그 학기 수업·평가 기록이 함께 걸려 있어서). 학교 관리 화면 「학기」 탭에서 합니다.",
    },
    {
      // #913: 없는 「기본 정보」 탭을 안내했다. 학교 이름·ID를 바꾸는 화면과 API가 없다(routes/schools.js).
      asks: /학교\s*(?:의\s*)?(?:이름|명|ID|아이디|코드|기본\s*정보|정보)[^.?!\n]{0,25}?(?:바꾸|바꿔|변경|수정|고치|고쳐)/i,
      label: "학교 이름·ID 바꾸기",
      say: "학교 이름과 학교 ID는 Alter가 바꾸지 않고, Altsis 화면에도 바꾸는 곳이 없습니다(「설정 > 사용자 정보」의 등록된 학교와 학교 목록은 읽기만 합니다). 바꿔야 하면 Altsis 운영 담당자에게 요청하세요. 「기본 정보」 탭처럼 화면에 없는 메뉴를 안내하지 마세요.",
    },
    {
      asks: /(계정|아이디)\S*\s*(을|를)?\s*(만들|생성|새로)|새\s*(계정|사용자)|초대\s*메일/,
      label: "계정 만들기·초대 메일",
      say: "새 계정 만들기와 초대 메일은 Alter가 하지 않습니다. 학교 관리 화면 「사용자」에서 만들고, 만든 뒤에는 Alter가 학기에 등록할 수 있습니다.",
    },
  ],
});

// 학교 AI 탭·Alter 라이브러리(#1159 P1-5·P1-6). 학기 도구 스키마가 같이 실리지 않게 학기 준비에서 떼어 냄(newtools r9).
const schoolAi = defineWorkSkill({
  id: "school-ai",
  name: "학교 AI 설정·라이브러리", family: "schoolAi",
  when: /(AI|Alter|알터)\S*\s*(사용\s*)?(권한|예외)|(AI|Alter|알터)\S*\s*(못\s*)?(쓰게|쓸\s*수)|(스킬|라이브러리)[^.?!\n]{0,25}?(연결|빼)|라이브러리[^.?!\n]{0,25}?(추가|올려|만들|등록|고쳐|바꿔|수정|지워|삭제|빼|목록)|학교\s*공식\s*(AI\s*)?(지침|학습\s*정보|항목|자료)|(AI|Alter|알터)\s*라이브러리/i,
  pages: [], tools: ["manage_school_ai", "manage_ai_library", "remember"],
  flow: "학교 AI 탭의 교사·학생 Alter 허용·사람별 AI 예외·스킬별 라이브러리 항목 연결은 manage_school_ai, Alter 라이브러리의 학교 공식 지침·학습정보 목록 보기·만들기·고치기·지우기·공유 항목 올리기는 manage_ai_library(내용 속 답 찾기만 search_school_library)입니다.",
});

const evaluation = defineWorkSkill({
  id: "evaluation",
  name: "수업 평가",
  family: "evaluation",
  when: /평가|세특|세부\s*능력|특기\s*사항|성취\s*(도|수준)|행특|멘토\s*의견/,
  pages: ["evaluation"],
  tools: ["save_course_evaluations", "get_course_evaluations"],
});

const record = defineWorkSkill({
  id: "record",
  name: "학생 기록",
  family: "record",
  // 학교 기록 양식 항목 이름은 학교마다 달라 흔한 말만 본다. 「기록 양식」은 활동 갈래(양식)가 아니라 이 갈래다(admin-tools r7:
  // 활동 도구 스키마가 실려 rf-list가 두 단계 3.73 Alt).
  when: /학생\s*기록|생활\s*기록|생기부|행동\s*특성|행특|종합\s*의견|진로\s*(희망|기록)|상담\s*기록|봉사\s*(활동|기록)|기록\s*(양식|에|칸|항목|초안|저장|넣)/,
  pages: ["archive"],
  tools: ["save_student_records", "remove_student_records", "get_student_records", "manage_record_form"],
});

const schedule = defineWorkSkill({
  id: "schedule",
  name: "일정",
  family: "schedule",
  // 놓치면 일정을 못 넣으므로 넓게 잡는다(더 실리는 값은 무게뿐이다).
  when: /일정|캘린더|달력|스케줄|약속|회의|미팅|상담|면담|모임|행사|수련회|여행|휴가|출장|연수|방학|예약|생일|생신|기념일|결혼식|병원|치과|진료|반복|매주|매일|매달|격주|리마인더|미리\s*알림|교시|점심|방과\s*후|시간표|오늘|내일|모레|글피|다음\s*(주|달)|이번\s*(주|달)|요일|\d+\s*시|\d+\s*월\s*\d+\s*일|\d+\s*일\s*(에|부터|까지)|오전|오후|저녁|아침|잡아|옮겨|미뤄|당겨/,
  pages: ["calendar"],
  tools: ["create_calendar_event", "update_my_calendar_event", "delete_my_calendar_event", "manage_reminder", "get_google_calendar", "create_google_calendar_event"],
});

const syllabus = defineWorkSkill({
  id: "syllabus",
  name: "강의계획서",
  family: "syllabus",
  when: /강의\s*계획서|수업\s*계획서|학습\s*계획서|계획서\s*(에|칸|항목|초안|저장|넣|채)/,
  // 수업 개설·수정 화면(syllabus-edit)은 싣지 않는다: 그 화면은 고친 내용을 들고 있다가 저장 버튼으로 통째로 저장해 화면 밖 저장을 덮는다.
  pages: ["syllabus"],
  tools: ["save_syllabus_info"],
});

const course = defineWorkSkill({
  id: "course",
  name: "수업 운영",
  family: "course",
  // 수강생 없는 수업 지우기는 manage_course delete(#1159 42R). 폐강은 manage_course가 하지 않지만, 실어야 그 까닭과 갈 곳(notFor)이 턴 앞 사실로 붙는다(#797). 새 수업 개설은 create_course(#1159 P1-11).
  when: /수강생|수강\s*(정원|인원|신청|등록)|정원|초대|강의실|수업\S*\s*(에|으로|로)\s*\S*\s*(넣|추가|등록)|폐강|새\s*(수업|강좌)|(수업|강좌)\S*\s*(\S+\s+)?(삭제|지우|지워|개설|승인)|(수업|강좌)\S*\s*(이름|제목)|담당\s*(교사|선생님)|교사\s*(배정|지정|변경)/,
  pages: ["syllabus"],
  tools: ["manage_course", "confirm_course", "create_course"],
});

// #905: 빈 강의실·강의실별 시간. 강의실 현황 화면은 고른 강의실 하나만 보여 주므로 학기 전체를 읽는 도구를 싣는다.
const classroom = defineWorkSkill({
  id: "classroom",
  name: "강의실 사용",
  family: "classroom",
  when: /강의실|교실|과학실|실험실|음악실|미술실|체육관|빈\s*(방|실)/,
  pages: [],
  tools: ["get_classroom_usage"],
});

export const WORK_SKILLS = Object.freeze([activity, boardPosts, approval, formAdmin, adminSetup, schoolAi, evaluation, record, schedule, syllabus, course, classroom]);
