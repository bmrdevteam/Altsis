/**
 * 지금 도구와 화면이 다르게 보는 곳(계획 1단계에서 있는 그대로 적어 둔 목록).
 * 계약 시험은 여기 적힌 차이만 허용한다. 새 차이가 생기거나 적힌 차이가 사라지면 시험이 깨지므로,
 * 고친 PR은 이 줄을 지우고, 의도한 차이면 까닭을 적어 더한다. 목표는 이 목록을 비우는 것.
 * - persona: 그 차이가 보이는 사람(fixtureSchool.js PEOPLE의 키). "*"이면 그 도구를 부르는 모든 사람
 * - side: "tool"이면 도구에만 있고, "screen"이면 화면에만 있다
 * - item: 그 시험이 비교하는 키(수업 이름, 「일정 제목|서울 시각」 등)
 * - part(선택): 한 도구 결과를 여러 목록으로 나눠 비교할 때 그 차이가 속한 목록(예: get_my_calendar의 school·personal).
 *   없으면 그 도구의 모든 비교에 적용한다. 다른 목록의 차이가 섞이면 엉뚱한 목록에서 「있어야 할 것이 없다」로 깨진다.
 */
const TEACHERS = ["teacher", "otherTeacher", "academyAdmin", "schoolManager"];

export const KNOWN_GAPS = [
  {
    tool: "get_my_courses",
    persona: "teacher",
    side: "tool",
    item: "옛수업",
    why: "teachers가 빈 옛 수업을 도구(tools/lib/courseRole.js teachesCourse)는 개설자가 가르친다고 보지만, 수업 화면의 담당 탭(GET /syllabuses?teacher=)에는 나오지 않는다. 개설 탭에는 나온다.",
  },
  ...TEACHERS.flatMap((persona) =>
    ["get_calendar", "get_my_calendar"].map((tool) => ({
      tool,
      persona,
      side: "screen",
      part: "school",
      item: "옛행사|2026-11-02 10:00",
      why: "recurrence 칸이 없는 옛 일정을 캘린더 화면(GET /calendar-events, controllers/calendarEvents.js find)은 「반복인데 끝나는 날 없음」 조건에 걸려 기간과 상관없이 보여 준다. 도구(tools/lib/schoolCalendar.js)는 칸이 없으면 반복 아님으로 보고 기간으로 거른다.",
    }))
  ),
  {
    tool: "get_my_calendar",
    persona: "teacher",
    side: "tool",
    part: "personal",
    item: "김교사옆학교메모|2026-12-17 15:00",
    why: "도구(tools/lib/personalCalendar.js)는 개인 일정을 학교와 상관없이 읽는다. 캘린더 화면은 지금 학교(school=)로 걸러 다른 학교에서 만든 개인 일정은 보이지 않는다.",
  },
  {
    tool: "get_my_students",
    persona: "teacher",
    side: "tool",
    item: "한학생|옛수업",
    why: "get_my_courses의 옛수업과 같은 까닭. teachers가 빈 옛 수업을 도구(tools/lib/myStudents.js, courseRole.js teachesCourse)는 개설자의 수업으로 보아 그 수강생을 내 학생에 넣지만, 화면의 담당 탭에는 그 수업이 없어 수강생도 보이지 않는다.",
  },
  {
    tool: "get_course_evaluations",
    persona: "*",
    side: "screen",
    item: "관리자메모",
    why: "교사에게 보이지 않는 항목(auth.view.teacher false)을 담당 수업 요약(frontend utils/computeCourseSummaries.ts aggregateMentoringEvaluationCounts)은 학기 양식 그대로 세지만, 한 수업 평가 표의 열(frontend utils/evaluationForm.ts)과 도구(tools/lib/courseEvaluations.js teacherEvalLabels)는 뺀다. 화면 안에서도 요약과 표가 다르다.",
  },
  ...["get_form_submission_status", "read_form_responses"].map((tool) => ({
    tool,
    persona: "otherTeacher",
    side: "screen",
    item: "독서 감상 설문",
    why: "이교사는 김교사의 문학탐구 보드에서 작성자(writer)라 화면(services/altForms.js canViewAllRows)은 기록 전체와 제출 현황을 연다. 도구(tools/lib/submissionStatus.js boardAccess·ownsOrManagesClass)는 수업 보드를 그 수업의 개설자·교사·학교 관리자에게만 열어 「담당 수업이 아닙니다」라고 한다.",
  })),
  {
    tool: "read_form_responses",
    persona: "otherTeacher",
    side: "screen",
    item: "연수 신청",
    why: "이교사는 교사팀 보드의 응답자(respondent)라 응답 시트 화면(GET /alt-sheet-rows?form=)은 제 응답만 보여 준다. 도구는 기록 전체를 보는 활동(readableFormPairs, canViewAllRows)만 골라 이 활동을 찾지 못한다.",
  },
  {
    tool: "read_activity",
    persona: "*",
    side: "screen",
    part: "lit",
    item: "독서 감상 설문|공개|2",
    why: "활동 탭 카드(frontend pages/boards/altBoard/AltSheetView.tsx 「N개 항목」)와 Alter 검색의 alt_forms 표(services/alterSearchCatalog.js question_count, #1242)는 안내 글(content)을 항목에서 뺀다. read_activity(tools/lib/activityEdit.js questionLines)는 안내 글도 문항으로 세어 3개라고 한다.",
  },
  {
    tool: "read_activity",
    persona: "*",
    side: "tool",
    part: "lit",
    item: "독서 감상 설문|공개|3",
    why: "바로 위 항목과 같은 차이의 도구 쪽.",
  },
  ...["teacher", "otherTeacher"].map((persona) => ({
    tool: "read_activity",
    persona,
    side: "tool",
    part: "past",
    item: "1학기 회고|공개|1",
    why: "지난 학기 보드(scope season)의 역할을 화면(controllers/altForms.js find, getUserRoleInSeason)은 그 학기 등록으로 정해, 그 학기에 등록이 없는 교사에게는 교사 그룹 보드라도 활동이 없다. 도구(tools/lib/activityPairs.js)는 지금 학기의 역할(ctx.registration.role)로 보아 교사 그룹 멤버로 활동을 보여 준다.",
  })),
  {
    tool: "read_board_posts",
    persona: "student",
    side: "tool",
    part: "lit",
    item: "교사용 채점 기준",
    why: "옛 대상 지정(targetAudience 「교사」)만 있고 읽을 사람 지정(permissionRead)이 없는 글. 화면(controllers/posts.js find → services/boards.js canUserSeePost)은 targetAudience로 걸러 학생에게 보이지 않는다. 도구(tools/lib/boardPosts.js findPosts)는 select에 targetAudience를 넣지 않아 canUserSeePost가 「대상 없음 = 전체 공개」로 보고 학생에게도 보여 준다. 버그 후보.",
  },
  ...["teacher", "otherTeacher"].map((persona) => ({
    tool: "read_board_posts",
    persona,
    side: "tool",
    part: "team",
    item: "관리자만 공지",
    why: "옛 대상 지정(targetAudience 「관리자」) 글. 바로 위 항목과 같은 원인으로 도구는 학교 관리자가 아닌 보드 구성원에게도 보여 준다. 버그 후보.",
  })),
  {
    tool: "get_student_records",
    persona: "*",
    side: "screen",
    item: "보호자 연락처",
    why: "일부러 둔 차이. 학생 기록 화면은 볼 권한이 있는 교사에게 이 항목을 연다. 도구(tools/lib/studentRecords.js)는 주소·연락처 같은 개인정보 이름의 항목과 칸을 Alter 대화로 내보내지 않으려고 isPiiArchiveLabel로 항목째 뺀다.",
  },
  {
    tool: "search_school_users",
    persona: "*",
    side: "tool",
    item: "ctmanager|학교 관리자|교사||||",
    why: "계정 등급은 구성원(auth member)이고 이 학교 소속 줄에서 학교 관리자(schoolAuth manager)인 사람. 도구(policy/schoolUserAccess.js schoolLevelOf)는 권한 판정(utils/schoolManager.js isSchoolManager)과 같게 학교 관리자로 적는다. 사용자 탭의 「등급」 열(frontend pages/admin/schools/tab/users/User.tsx key auth)은 계정 등급을 그대로 보여 「멤버」로 나온다. 화면 쪽 표시 버그 후보.",
  },
  {
    tool: "search_school_users",
    persona: "*",
    side: "screen",
    item: "ctmanager|구성원|교사||||",
    why: "바로 위 항목과 같은 차이의 화면 쪽.",
  },
  // find_my_form: item은 「양식 이름|화면 상태→도구 상태」(filing.contract.test.js). 상태는 open, closed:까닭, none.
  ...[
    ["teacher", "otherTeacher"].map((persona) => ({
      tool: "find_my_form",
      persona,
      side: "pair",
      item: "독서 퀴즈 초안|closed:비공개 양식입니다.→none",
      why: "일부러 둔 차이. 응답 저장 판정은 비공개 초안 양식을 까닭과 함께 막는다. 도구는 보드 할 일과 같은 로더(services/schoolTodos.js loadAccessibleAltBoardFormsContext, isDraft 제외)를 써서 아무도 낼 수 없는 초안을 아예 찾지 않는다.",
    })),
    ["teacher", "otherTeacher"].map((persona) => ({
      tool: "find_my_form",
      persona,
      side: "pair",
      item: "독서 웹앱|open→none",
      why: "일부러 둔 차이. 내 양식 찾기는 신청서·기안처럼 내는 양식만 찾으므로 웹앱 활동(kind app)을 뺀다(tools/lib/filingForms.js loadFilingPairs). 응답 저장 API는 웹앱 활동에도 초안 저장을 받는다.",
    })),
    {
      tool: "find_my_form",
      persona: "teacher",
      side: "pair",
      item: "옆학교 설문|open→none",
      why: "일부러 둔 범위. 도구는 지금 연 학교의 보드만 본다. 응답 저장 API는 양식 id로 받고 학교를 따지지 않아, 다른 학교 보드를 만든 김교사도 낼 수 있다.",
    },
    {
      tool: "find_my_form",
      persona: "teacher",
      side: "pair",
      item: "지운 보드 설문|open→none",
      why: "버그 후보(화면 API 쪽). 응답 저장(controllers/altSheetRows.js saveDraft·create)은 양식의 isActive만 보고 보드의 isActive를 보지 않아, 지운 보드에 남은 양식에도 응답을 받는다. 도구와 보드 할 일은 지운 보드를 빼므로 화면 목록에는 나오지 않는다.",
    },
    {
      tool: "find_my_form",
      persona: "schoolManager",
      side: "pair",
      item: "1학기 회고|open→none",
      why: "일부러 둔 범위. 도구와 보드 할 일은 학교 보드와 지금 학기 보드만 불러온다. 응답 저장 API는 지난 학기 보드를 만든 사람(학교 관리자)에게 그 보드 양식 응답을 받는다.",
    },
    [
      "1학기 회고|open→none",
      "독서 감상 설문|open→none",
      "독서 웹앱|open→none",
      "독서 퀴즈 초안|closed:비공개 양식입니다.→none",
      "실험 보고서|open→none",
      "연수 신청|open→none",
      "옆학교 설문|open→none",
      "조퇴 신청|closed:양식이 마감되었습니다.→none",
      "지운 보드 설문|open→none",
      "체험학습 신청|closed:양식이 아직 공개되지 않았습니다.→none",
    ].map((item) => ({
      tool: "find_my_form",
      persona: "academyAdmin",
      side: "pair",
      item,
      why: "일부러 둔 차이. 아카데미 관리자(auth admin)는 보드 역할 판정(services/boards.js resolveAltBoardRole)에서 어느 보드든 admin이라 응답 저장 API가 모든 양식을 받는다. 도구는 보드 할 일과 같게 실제 보드 멤버만 센다(isBoardMemberAsUser, 관리자 우회 없음). 멤버가 아닌 보드의 양식을 「내가 낼 양식」으로 내놓지 않는다.",
    })),
  ].flat(),
];

/**
 * 그 도구·사람에서 허용하는 차이의 item 목록. side를 주지 않으면 도구에만 있는 것.
 * part를 주면 그 목록의 차이와 목록을 정하지 않은 차이만 돌려준다.
 */
export const gapsFor = (tool, persona, side = "tool", part = undefined) =>
  KNOWN_GAPS.filter(
    (gap) =>
      gap.tool === tool &&
      (gap.persona === persona || gap.persona === "*") &&
      gap.side === side &&
      (part === undefined || gap.part === undefined || gap.part === part)
  ).map((gap) => gap.item);
