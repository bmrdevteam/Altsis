/** 서버 문장 종류 — course. 쓰는 법과 규칙은 ../sentences.js. 종류를 더하면 프런트 사전 common:srv와 tests/messages/sentences.fixed.js에도 더한다. */
export default {
  boardCourseSchoolMismatch: { code: "BOARD_COURSE_SCHOOL_MISMATCH", ko: () => "보드와 수업의 학교가 일치하지 않습니다." },
  courseBoardMissing: { code: "COURSE_BOARD_MISSING", ko: () => "수업에 연결된 보드가 없습니다." },
  formNotInCourseBoard: { code: "FORM_NOT_IN_COURSE_BOARD", ko: () => "선택한 양식이 이 수업 보드에 속하지 않습니다." },
  periodBackwards: { code: "PERIOD_BACKWARDS", ko: () => "끝 날짜가 시작 날짜보다 앞섭니다." },
  visibleDaysMustBeArray: { code: "VISIBLE_DAYS_MUST_BE_ARRAY", ko: () => "visibleDays는 배열이어야 합니다." },
  weekdayRequired: { code: "WEEKDAY_REQUIRED", ko: () => "최소 1개의 요일을 선택해야 합니다." },
  invalidWeekday: { code: "INVALID_WEEKDAY", ko: () => "유효하지 않은 요일 값입니다. (0-6)" },
  invalidTimeFormat: { code: "INVALID_TIME_FORMAT", ko: () => "유효하지 않은 시간 형식입니다. (HH:MM)" },
  invalidColorValue: { code: "INVALID_COLOR_VALUE", ko: ({ key }) => `유효하지 않은 색상 값입니다: ${key}` },
  invalidHiddenCalendars: { code: "INVALID_HIDDEN_CALENDARS", ko: () => "유효하지 않은 캘린더 숨김 값입니다." },
  defaultCalendarNoDelete: { code: "DEFAULT_CALENDAR_NO_DELETE", ko: () => "기본 캘린더는 삭제할 수 없습니다." },
};
