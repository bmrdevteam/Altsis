/**
 * Alter 쓰기 도구의 권한 판정 위치 표(#865).
 *
 * 쓰기 도구는 세 겹으로 막힌다.
 *  1. 확인 카드: 카드를 만든 계정만 누를 수 있다(core/confirmation.js redeemConfirmation). 카드는 학원 안에서만 찾는다.
 *  2. 실행 직전 공통 게이트(tools/writeConfirm.js commitOne): 학기·학교 접근을 다시 판정하고,
 *     역할·학생 허용(meta.studentAllowed)·학원 스위치(meta.requiredFlags)·학기 활성을 다시 본다.
 *  3. 도구마다의 대상 판정: 아래 표.
 *
 * 대부분의 도구는 화면과 같은 컨트롤러를 같은 사용자로 부른다(lib/controllerCall.js). 그래서 컨트롤러 안의 판정은
 * 화면과 같다. 다만 라우트 미들웨어(isAdManager, requireFormSchoolManager 같은 것)는 거치지 않는다.
 * 라우트에 isLoggedIn 말고 다른 미들웨어가 붙은 컨트롤러를 부르는 도구는, 그 미들웨어와 같은 판정을
 * 도구 안에서 다시 해야 한다. mirrors가 그 짝이다(미들웨어 이름 → 도구 파일에 있어야 하는 판정 함수 이름).
 *
 * 시험(policy/__tests__/writeToolAccess.test.js)이 이 표를 세 가지로 맞춘다.
 *  - 레지스트리의 쓰기 도구 목록과 이 표의 도구 목록이 같다(새 쓰기 도구는 여기 적어야 한다).
 *  - saves에 적은 컨트롤러가 도구 파일에 실제로 쓰이고, 그 라우트의 미들웨어마다 mirrors 짝이 있다.
 *    라우트에 미들웨어가 새로 붙으면 이 시험이 깨진다. 짝을 만들거나 gaps에 이슈 번호와 함께 적는다.
 *  - mirrors의 판정 함수 이름이 도구 파일에 있다.
 *
 * saves: "컨트롤러모듈.함수" (routes/<모듈>.js에서 찾는다). 컨트롤러를 부르지 않고 서비스로 저장하면 direct에 적는다.
 */

export const WRITE_TOOL_ACCESS = {
  change_setting: {
    who: "본인 설정은 본인, 학기·학교 설정은 그 학교 관리자, 사용자 일일 Alt 한도는 아카데미 소유자·관리자·학교 관리자",
    direct: "lib/settingsCatalog.js resolveTarget·setting.apply (학교 설정은 isSchoolManager, Alt 한도는 화면과 같은 canManageAiUsageLimits)",
    checks: { "lib/settingsCatalog.js": ["isSchoolManager", "canManageAiUsageLimits"] },
  },
  comment_post: {
    who: "글을 읽을 수 있는 사람이 댓글 쓰기, 고치기·지우기는 댓글 작성자나 그 보드 학교 관리자",
    saves: ["comments.create", "comments.update", "comments.remove"],
    checks: { "defs/commentPost.tool.js": ["canChangeComment"] },
  },
  confirm_course: {
    who: "그 수업의 담당 교사 본인(수업 화면 「승인」과 같음, 컨트롤러가 본인 칸만 바꿈)",
    saves: ["syllabuses.confirm", "syllabuses.cancelConfirm"],
  },
  copy_activity: {
    who: "활동을 고칠 수 있는 교사(컨트롤러 판정)",
    saves: ["altForms.duplicate"],
  },
  create_activity: {
    who: "그 보드에 활동을 만들 수 있는 교사(컨트롤러 판정)",
    saves: ["altForms.create", "syllabuses.createAltBoard"],
  },
  create_calendar_event: {
    who: "본인 일정은 본인, 학교 일정은 그 학교 관리자(컨트롤러 판정)",
    saves: ["calendarEvents.create"],
  },
  create_course: {
    who: "그 학기 강의계획서 권한이 있는 사람(수업 개설 화면과 같음, 컨트롤러 판정)",
    saves: ["syllabuses.create"],
  },
  create_google_calendar_event: {
    who: "본인(연결한 본인 구글 계정에만 저장)",
    direct: "services/alterGoogleCalendar.js activeGoogleAccount·insertGoogleCalendarEvent",
  },
  create_reminder: {
    who: "본인",
    direct: "services/personalPlannerWrites.js createPersonalReminder (user = 카드를 누른 본인)",
  },
  manage_reminder: {
    who: "본인",
    direct: "services/personalReminders.js update·complete·deletePersonalReminder (user = 카드를 누른 본인, 남의 리마인더는 찾지 못함)",
  },
  decide_approvals: {
    who: "그 결재 차례인 결재자(컨트롤러 판정)",
    saves: ["altSheetRows.bulkApprove"],
  },
  delete_board: {
    who: "보드를 만든 사람·보드 관리자·학교 관리자(기본 보드는 지우지 않음)",
    saves: ["boards.remove"],
    checks: { "defs/deleteBoard.tool.js": ["canManageBoard"] },
    mirrors: { isBoardEnabled: "boardUsable" },
  },
  delete_my_calendar_event: {
    who: "본인 일정의 주인, 학교 일정은 그 학교 관리자",
    saves: ["calendarEvents.remove"],
    checks: { "defs/deleteMyCalendarEvent.tool.js": ["findWritableEvent"] },
  },
  edit_activity: {
    who: "활동을 고칠 수 있는 교사(컨트롤러 판정)",
    saves: ["altForms.update"],
  },
  grade_responses: {
    who: "응답을 채점할 수 있는 교사(컨트롤러 판정)",
    saves: ["altSheetRows.find", "altSheetRows.updateAssessment"],
  },
  manage_board: {
    who: "보드를 만든 사람·보드 관리자·학교 관리자",
    saves: [
      "boards.create",
      "boards.duplicate",
      "boards.update",
      "boards.addMemberUser",
      "boards.removeMemberUser",
      "boards.addWriterUser",
      "boards.removeWriterUser",
    ],
    checks: { "defs/manageBoard.tool.js": ["canManageBoard"] },
    // isBoardEnabled는 공통 게이트의 학원 스위치(meta.requiredFlags boardUsable)가 맡는다(#865에서 찾아 고침).
    mirrors: { isBoardEnabled: "boardUsable" },
  },
  manage_course: {
    who: "수업 개설자·멘토, 학교 관리자(컨트롤러 판정)",
    saves: ["enrollments.enroll", "syllabuses.updateV2"],
  },
  manage_form: {
    who: "그 양식 학교의 관리자(학교가 없는 양식은 학교 관리자 누구나)",
    saves: ["forms.update", "forms.copy", "forms.archive", "forms.restore"],
    mirrors: { isAdManager: "canManageAdminForms", requireFormSchoolManager: "canManageAdminForm" },
  },
  manage_permission_exceptions: {
    who: "그 학기 학교의 관리자(학교 관리 「학기」 > 「권한」 탭과 같음)",
    saves: ["seasons.addPermissionException", "seasons.removePermissionException", "seasons.updatePermission"],
    mirrors: {
      isAdManager: "canManageSeasons",
      requireSeasonSchoolManager: "canManageSeason",
    },
  },
  manage_school_ai: {
    who: "그 학교의 관리자(학교 관리 「AI」 탭과 같음), 학원 Alter가 켜져 있을 때",
    saves: ["schools.updateAiConfig"],
    mirrors: {
      isAdManager: "hasAnySchoolManagerRole",
      requireSchoolManagerParam: "isSchoolManager",
      requireAcademyAlter: "academyAlterOn",
    },
  },
  manage_ai_library: {
    who: "그 학교의 관리자(Alter 라이브러리의 학교 공식 항목, 학교 관리 「AI」 탭과 같은 권한), 학원 Alter가 켜져 있을 때",
    saves: ["schools.createAiLibraryItem", "schools.updateAiLibraryItem", "schools.deleteAiLibraryItem"],
    mirrors: {
      isAdManager: "hasAnySchoolManagerRole",
      requireSchoolManagerParam: "isSchoolManager",
      requireAcademyAlter: "academyAlterOn",
    },
  },
  manage_drive: {
    who: "내 드라이브는 본인, 보드 드라이브는 그 보드에 쓸 수 있는 사람(바꾸기·버리기는 만든 사람과 보드 관리자)",
    direct: "services/drive/write.js·transfer.js·trash.js (드라이브 화면과 같은 함수, 권한은 services/drive/access.js)",
  },
  manage_school_links: {
    who: "그 학교의 관리자(학교 관리 「링크」 탭과 같음)",
    saves: ["schools.updateLinks"],
    mirrors: {
      isAdManager: "hasAnySchoolManagerRole",
      requireSchoolManagerParam: "isSchoolManager",
    },
  },
  manage_goal_display: {
    who: "그 학교의 관리자(학교 관리 「목표」 탭과 같음)",
    saves: ["schools.updateGoalDisplay"],
    mirrors: {
      isAdManager: "hasAnySchoolManagerRole",
      requireSchoolManagerParam: "isSchoolManager",
    },
  },
  manage_post: {
    who: "글 비공개·지우기는 작성자나 그 보드 학교 관리자, 고정은 그 보드 학교 관리자",
    saves: ["posts.update", "posts.remove", "posts.pin"],
    checks: { "defs/managePost.tool.js": ["canDeletePost"] },
    mirrors: { isAdManager: "canPinPost", requirePostBoardSchoolManager: "canPinPost" },
  },
  manage_record_form: {
    who: "그 학교의 학교 관리자(학교 상세 「기록」 탭과 같은 기준)",
    saves: ["schools.updateFormArchive", "schools.restoreFormArchive", "schools.removeFormArchive"],
    mirrors: { isAdManager: "canManageRecordForms", requireSchoolManagerParam: "canManageRecordForm" },
  },
  manage_registrations: {
    who: "그 학기 학교의 관리자",
    saves: ["registrations.create", "registrations.update", "registrations.copyFromSeason"],
    mirrors: {
      isAdManager: "canManageSeasons",
      requireRegistrationCreateSchoolManager: "canManageSeason",
      requireRegistrationSchoolManager: "canManageSeason",
      requireRegistrationCopySchoolManager: "canManageSeason",
    },
  },
  manage_school_user: {
    who: "아카데미 관리자(관리자 메뉴 「사용자」 학교 탭과 같은 기준), 대상은 이 학교 소속 사용자",
    saves: ["users.updateSchool"],
    mirrors: { isAdmin: "canChangeSchoolLevel" },
  },
  manage_season: {
    who: "그 학기 학교의 관리자(새 학기는 그 학교 관리자)",
    saves: [
      "seasons.create",
      "seasons.updateClassrooms",
      "seasons.updateSubjects",
      "seasons.updatePeriod",
      "seasons.updateFormTimetable",
      "seasons.updateFormSyllabus",
      "seasons.updateFormEvaluation",
    ],
    mirrors: {
      isAdManager: "canManageSeasons",
      requireSeasonSchoolManager: "canManageSeason",
      requireSchoolManagerBodySchool: "isSchoolManager",
    },
  },
  remember: {
    who: "본인(기억은 본인 계정·이 학교에만)",
    direct: "services/alterMemories.js createMemory (user·schoolId = 카드를 누른 본인과 그 학교)",
  },
  remind_responses: {
    who: "그 활동을 볼 수 있는 교사(컨트롤러 판정)",
    saves: ["altSheetRows.sendReminder"],
  },
  submit_form_response: {
    who: "그 활동에 응답하는 사람 본인(컨트롤러가 canRespondForm으로 공개·기간·구성원을 판정, 화면 「제출」과 같음, #1362). 임시 저장도 같은 판정",
    saves: ["altSheetRows.create", "altSheetRows.saveDraft"],
  },
  remove_student_records: {
    who: "기록을 쓸 수 있는 교사(컨트롤러 판정)",
    saves: ["archives.findByRegistration", "archives.updateByRegistration"],
  },
  save_course_evaluations: {
    who: "수업 담당 교사, 학교 관리자(컨트롤러 판정)",
    saves: ["enrollments.updateEvaluation"],
  },
  save_student_records: {
    who: "기록을 쓸 수 있는 교사(컨트롤러 판정)",
    saves: ["archives.findByRegistration", "archives.updateByRegistration"],
  },
  save_syllabus_info: {
    who: "수업 개설자·멘토, 학교 관리자(컨트롤러 판정)",
    saves: ["syllabuses.updateV2"],
  },
  send_direct_message: {
    who: "이 학기 등록이 있는 교사(받는 사람도 이 학기 사람만)",
    direct: "services/directMessages.js sendDirectText (받는 사람은 lib/directRecipients.js reloadRecipient로 이 학기에서 다시 찾음)",
    checks: { "defs/sendDirectMessage.tool.js": ["reloadRecipient"] },
  },
  set_grading: {
    who: "활동을 고칠 수 있는 교사(컨트롤러 판정)",
    saves: ["altForms.update"],
  },
  update_my_calendar_event: {
    who: "본인 일정의 주인, 학교 일정은 그 학교 관리자",
    saves: ["calendarEvents.update"],
    checks: { "defs/updateMyCalendarEvent.tool.js": ["findWritableEvent"] },
  },
  use_template: {
    who: "템플릿이 보이고, 문서는 그 보드에 글을 쓸 수 있는 교사·활동은 그 보드에 활동을 만들 수 있는 교사(컨트롤러 판정)",
    saves: ["posts.create", "templates.apply"],
    checks: { "defs/useTemplate.tool.js": ["isBoardWriter", "canManageForm"], "lib/templateFind.js": ["findVisibleTemplate", "canUseTemplateKind"] },
  },
  write_post: {
    who: "그 보드에 글을 쓸 수 있는 사람(isBoardWriter, 컨트롤러 판정)",
    saves: ["posts.create", "posts.update"],
    checks: { "defs/writePost.tool.js": ["isBoardWriter"] },
  },
};

/** 라우트에 붙어 있어도 도구가 다시 볼 필요가 없는 미들웨어. 로그인은 Alter 턴 자체가 로그인 사용자다. */
export const ROUTE_GUARDS_COVERED = new Set(["isLoggedIn"]);
