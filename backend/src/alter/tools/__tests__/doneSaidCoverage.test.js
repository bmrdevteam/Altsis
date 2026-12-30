/**
 * 저장 뒤 한 줄이 「실제로 한 일」을 말하는지 지킨다(#2750).
 *
 * 결과 글에 종류가 없으면 다른 언어 화면은 「도구 이름: 저장했습니다」로 그린다. 한 도구가 여러 일(승인·승인 취소, 넣기·빼기,
 * 만들기·지우기, 보냄)을 맡으면 그 문장이 한 일과 어긋난다(「Approve course: saved.」 — 승인을 취소했는데).
 * 쓰기 도구는 모두 아래 두 표 가운데 하나에 있어야 한다:
 * - DONE: 한 일마다 종류를 붙이는 도구와 그 열쇠(도구 파일이나 적힌 lib 파일에 그 열쇠가 있어야 한다).
 * - SAVE_ONLY: 저장(만들기·고치기) 한 가지만 하는 도구 — 일반 문장 「○○: 저장했습니다」가 맞는다. 까닭을 적는다.
 * 새 쓰기 도구를 만들면 어느 표인지 정한다. 한 도구에 반대되는 일을 더하면 DONE으로 옮기고 열쇠를 더한다.
 */
import { readFileSync, readdirSync } from "fs";
import { join } from "path";
import { DONE_SAYINGS } from "../../core/sayingDone.js";
import { saidOf, savedSay, sayDone, sayDoneFrom, sayParts } from "../../core/say.js";

const TOOLS = join(process.cwd(), "src/alter/tools");
const read = (file) => readFileSync(join(TOOLS, file), "utf8");

/** 도구 → [읽을 파일들, 열쇠(또는 `…${` 앞까지의 머리)들]. say.result.*는 앞서 붙인 종류다. */
const DONE = {
  change_setting: [["lib/settingSay.js", "defs/changeSetting.tool.js"], ["settingResultSaid"]],
  comment_post: [["defs/commentPost.tool.js"], ["say.result.commentEdited", "say.result.commentDeleted", "say.result.replied", "say.result.commented"]],
  confirm_course: [["defs/confirmCourse.tool.js"], ["say.done.courseConfirmed", "say.done.courseUnconfirmed"]],
  create_calendar_event: [["defs/createCalendarEvent.tool.js"], ["say.result.schoolEventAdded", "say.result.personalEventAdded"]],
  decide_approvals: [["defs/decideApprovals.tool.js"], ["say.done.approvalsApproved", "say.done.approvalsRejected"]],
  delete_board: [["defs/deleteBoard.tool.js"], ["say.done.boardDeleted"]],
  delete_my_calendar_event: [["defs/deleteMyCalendarEvent.tool.js"], ["say.done.eventDeleted", "say.done.eventSeriesDeleted", "say.done.eventOccurrenceDeleted"]],
  manage_ai_library: [["defs/manageAiLibrary.tool.js"], ["say.done.libraryCreated.", "say.done.libraryPromoted", "say.done.libraryDeleted", "say.done.libraryEdited"]],
  manage_board: [["defs/manageBoard.tool.js"], ["say.result.boardCreated", "say.done.boardDuplicated", "say.done.boardEdited", "say.done.boardMembersAdded", "say.done.boardMembersRemoved", "say.done.boardWritersAdded", "say.done.boardWritersRemoved"]],
  manage_course: [["defs/manageCourse.tool.js", "lib/courseDelete.js"], ["say.done.courseInvited", "say.done.courseTimeChanged", "say.done.courseDeleted", "say.done.courseField."]],
  manage_drive: [["defs/manageDrive.tool.js"], ["say.done.driveSaved", "say.done.driveFolderMade", "say.done.driveRenamed", "say.done.driveMoved", "say.done.driveTrashed"]],
  manage_form: [["defs/manageForm.tool.js"], ["say.done.formRenamed", "say.done.formCopied", "say.done.formArchived", "say.done.formRestored"]],
  manage_goal_display: [["defs/manageGoalDisplay.tool.js"], ["say.done.goalDisplayChanged"]],
  manage_permission_exceptions: [["defs/managePermissionExceptions.tool.js"], ["say.done.permException."]],
  manage_post: [["defs/managePost.tool.js"], ["say.result.postDeleted", "say.result.postPinned", "say.result.postUnpinned"]],
  manage_record_form: [["defs/manageRecordForm.tool.js"], ["say.done.recordItemPurged", "say.done.recordItemRestored", "sayDoneFrom("]],
  manage_registrations: [["defs/manageRegistrations.tool.js"], ["say.done.registrationsAssigned", "say.done.registrationsAdded", "sayDoneFrom("]],
  manage_reminder: [["defs/manageReminder.tool.js"], ["say.done.reminderUpdated", 'say.done.${rows.length === 1 ? "reminder" : "reminders"}.']],
  manage_school_ai: [["defs/manageSchoolAi.tool.js"], ["say.done.skillItemsLinked", "say.done.skillItemsUnlinked", "say.done.aiRoleDefault.", "say.done.aiExceptionRemoved", "say.done.aiException."]],
  manage_school_links: [["defs/manageSchoolLinks.tool.js"], ["say.done.linkAdded", "say.done.linkRemoved", "say.done.linkMoved", "say.done.linkEdited"]],
  manage_school_user: [["defs/manageSchoolUser.tool.js"], ["say.done.schoolLevel."]],
  manage_season: [["defs/manageSeason.tool.js", "lib/seasonLists.js"], ["sayDoneFrom(", "say.done.seasonListAdded.", "say.done.seasonListRemoved.", "say.done.seasonListRenamed."]],
  remember: [["defs/remember.tool.js", "lib/memoryEdit.js"], ["say.done.memorySavedSchool", "say.done.memorySavedPersonal", "say.done.memoryRemoved", "say.done.memoryEdited"]],
  remind_responses: [["defs/remindResponses.tool.js"], ["say.done.remindersSent", "say.done.remindNobody"]],
  remove_student_records: [["defs/removeStudentRecords.tool.js"], ["say.done.recordRowsRemoved", "say.done.recordCellsCleared"]],
  send_direct_message: [["defs/sendDirectMessage.tool.js"], ["say.done.dmSent"]],
  set_grading: [["defs/setGrading.tool.js"], ["say.done.gradingQuiz", "say.done.gradingAssessment", "say.done.gradingOff"]],
  use_template: [["defs/useTemplate.tool.js"], ["say.done.templatePost", "say.done.templateActivity"]],
  write_post: [["defs/writePost.tool.js"], ["say.result.postEdited", "say.result.postMoved", "say.done.postMadePublic", "say.done.postMadeDraft"]],
};

const SAVE_ONLY = {
  copy_activity: "활동 사본을 만든다 — 만들기 한 가지",
  create_activity: "활동을 만든다(공개 여부는 같은 만들기의 값이다)",
  create_course: "수업을 개설한다 — 만들기 한 가지",
  create_google_calendar_event: "구글 캘린더에 일정을 더한다 — 더하기 한 가지",
  create_reminder: "리마인더를 더한다 — 더하기 한 가지",
  edit_activity: "활동의 문항·설정을 고쳐 저장한다 — 고치기 한 가지",
  grade_responses: "채점 초안을 저장한다 — 저장 한 가지",
  save_course_evaluations: "평가 칸을 저장한다 — 저장 한 가지",
  save_student_records: "학생 기록 칸을 저장한다(지우기는 remove_student_records가 맡는다)",
  save_syllabus_info: "강의계획서 칸을 저장한다 — 저장 한 가지",
  submit_form_response: "내 응답을 낸다 — 내기 한 가지",
  update_my_calendar_event: "내 일정을 고쳐 저장한다(지우기는 delete_my_calendar_event가 맡는다)",
};

const writeTools = () =>
  readdirSync(join(TOOLS, "defs"))
    .filter((file) => file.endsWith(".tool.js"))
    .map((file) => read(`defs/${file}`))
    .filter((text) => text.includes("needsConfirm: true"))
    .map((text) => text.match(/name: "([a-z_]+)"/)[1])
    .sort();

describe("저장 뒤 한 줄의 종류(영어 화면에서 한 일과 어긋난 「○○: saved.」가 되지 않게)", () => {
  test("쓰기 도구는 모두 두 표 가운데 하나에만 있다", () => {
    const tools = writeTools();
    expect(tools.length).toBeGreaterThan(35);
    expect(tools.filter((name) => Boolean(DONE[name]) === Boolean(SAVE_ONLY[name]))).toEqual([]);
    expect([...Object.keys(DONE), ...Object.keys(SAVE_ONLY)].filter((name) => !tools.includes(name))).toEqual([]);
    for (const reason of Object.values(SAVE_ONLY)) expect(reason.length).toBeGreaterThan(8);
  });

  test("DONE의 도구는 적힌 열쇠를 그 파일에서 붙인다", () => {
    const missing = [];
    for (const [name, [files, keys]] of Object.entries(DONE)) {
      const text = files.map(read).join("\n");
      for (const key of keys) if (!text.includes(key)) missing.push(`${name}: ${key}`);
    }
    expect(missing).toEqual([]);
  });

  test("한 일의 열쇠(say.done.*)는 모두 어느 도구가 쓴다 — 쓰지 않는 틀이 남지 않는다", () => {
    const text = readdirSync(join(TOOLS, "defs")).map((file) => read(`defs/${file}`)).concat(readdirSync(join(TOOLS, "lib")).filter((file) => file.endsWith(".js")).map((file) => read(`lib/${file}`))).join("\n");
    // 계획 요약의 짝(sayDoneFrom)은 열쇠를 글자로 쓰지 않는다 — 요약 열쇠(say.summary.X)가 쓰이는지 본다.
    const unused = Object.keys(DONE_SAYINGS).filter((key) => {
      const base = /(One|Many)$/.test(key) && DONE_SAYINGS[key.replace(/(One|Many)$/, "")] ? key.replace(/(One|Many)$/, "") : key; // 단수·복수 짝은 화면이 고른다
      const head = base.split(".").slice(0, 3).join(".");
      return !text.includes(head) && !text.includes(head.replace("say.done.", "say.summary."));
    });
    expect(unused).toEqual([]);
  });

  test("sayDone: 글은 그대로이고 종류가 붙는다. 종류가 붙은 글은 일반 문장으로 떨어지지 않는다", () => {
    const text = sayDone("「수학」 수업을 승인을 취소했습니다.", "say.done.courseUnconfirmed", { n: 1, names: "수학" });
    expect(text).toBe("「수학」 수업을 승인을 취소했습니다.");
    expect(savedSay(text, "confirm_course")).toEqual({ parts: [{ key: "say.done.courseUnconfirmed", params: { n: 1, names: "수학" } }] });
    // 하지 못한 것이 글에 더 있으면 more — 화면이 원문을 펼쳐 볼 수 있다
    expect(savedSay(sayDone("결재 2건을 반려했습니다. 처리하지 못한 건: 가.", "say.done.approvalsRejected", { n: 2 }, true), "decide_approvals").more).toBe(true);
    // 종류가 없는 글은 지금처럼 일반 문장
    expect(savedSay("도구가 지은 다른 문장입니다.", "create_course")).toEqual({ key: "say.result.saved", params: { tool: "create_course" } });
    expect(() => sayDone("가", "say.done.none")).toThrow();
  });

  test("sayDoneFrom: 계획 요약의 조각을 한 일의 짝으로 바꾼다(덧붙은 사실 조각은 그대로, 짝이 없으면 more)", () => {
    const planned = sayParts("2026 1학기 평가 항목을 바꿉니다. 덧말.", [["say.summary.seasonEvalItems", { season: "2026 1학기" }], null]);
    const done = sayDoneFrom("2026 1학기 평가 항목을 바꿨습니다. 덧말.", planned);
    expect(done).toBe("2026 1학기 평가 항목을 바꿨습니다. 덧말.");
    expect(saidOf(done)).toEqual({ parts: [{ key: "say.done.seasonEvalItems", params: { season: "2026 1학기" } }], more: true });
    const noTwin = sayParts("가 수업을 지웁니다.", [["say.summary.courseDelete", { course: "가" }]]);
    expect(saidOf(sayDoneFrom("가 수업을 지웠습니다(짝 없음).", noTwin))).toBeUndefined(); // 옮긴 조각이 없으면 종류가 없다
  });
});
