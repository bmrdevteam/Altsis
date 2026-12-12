/**
 * 일정·시간표에서 사람이 하는 일 목록과, 그 일을 Alter가 화면 없이 끝낼 수 있는 길(2026-12-12).
 * 보드·양식 목록(boardFormCapabilities.js)과 같은 생각이다: 닿지 않는 일은 모델이 아무리 잘해도 0점이다.
 *
 * 일정 일은 도구 하나가 여러 일을 맡는다(개인 일정 추가 도구가 하루·여러 날·반복·알림을 다 맡는다).
 * 그래서 도구가 있는지만 보면 수가 부푼다. 끝까지 가는 길은 이렇게 적고, 모두 실제 코드로 확인한다.
 *  - { tool }: 그 도구가 일을 끝낸다.
 *  - { tool, field }: 그 도구 입력에 그 칸이 있어야 끝낸다(여러 날 endDate, 반복 repeat 등).
 *  - { tool, reach: 능력 }: 그 도구의 저장 길이 그 범위(학교 일정, 반복 일정)를 실제로 다룬다(tools/lib/eventAccess.js EVENT_WRITE_REACH).
 *  - { setting }: change_setting의 설정 id로 끝낸다.
 *  - reach(문장): 끝내지는 못하지만 찾거나 읽거나 길을 알려 준다.
 * route는 같은 일을 하는 화면의 서버 경로다. 도구를 만들 때 이 경로의 컨트롤러를 그대로 부른다(tools/lib/controllerCall.js).
 */

export const SCHEDULE_AREAS = {
  read: "일정 보기",
  write: "일정 만들기·고치기·지우기",
  timetable: "시간표·교시",
  calendar: "캘린더·보기 설정",
  reminder: "리마인더",
  google: "구글 캘린더",
};

/** @type {Array<{ id: string, area: keyof SCHEDULE_AREAS, job: string, route: string, via?: object, reach?: string }>} */
export const SCHEDULE_JOBS = [
  // 일정 보기
  { id: "read.mine", area: "read", job: "내 일정 기간으로 보기(개인·수업·학교)", route: "GET /calendar-events", via: { tool: "get_my_calendar" } },
  { id: "read.day", area: "read", job: "오늘·이번 주 하루 정리", route: "GET /calendar-events + todos", via: { tool: "get_my_day" } },
  { id: "read.school", area: "read", job: "학교 일정 보기", route: "GET /calendar-events?scope=school", via: { tool: "get_calendar" } },
  { id: "read.free", area: "read", job: "내 빈 시간 찾기", route: "GET /calendar-events", reach: "get_my_day·겹침 확인이 날마다 일정을 보여 줌(빈 칸 계산 도구는 없음)" },
  { id: "read.others", area: "read", job: "다른 선생님 일정(공개 범위) 보기", route: "GET /calendar-events?user=" },
  // 일정 만들기·고치기·지우기
  { id: "write.personal", area: "write", job: "개인 일정 하나 만들기(하루, 시각·종일)", route: "POST /calendar-events", via: { tool: "create_calendar_event" } },
  { id: "write.multiDay", area: "write", job: "여러 날 일정(수련회 12/16~18)", route: "POST /calendar-events", via: { tool: "create_calendar_event", field: "endDate" } },
  { id: "write.repeat", area: "write", job: "반복 일정(매일·매주 요일·매달, 끝 날짜)", route: "POST /calendar-events (recurrence)", via: { tool: "create_calendar_event", field: "repeat" } },
  { id: "write.remind", area: "write", job: "일정 미리 알림(N분 전)", route: "POST /calendar-events (reminder)", via: { tool: "create_calendar_event", field: "remindBefore" } },
  { id: "write.calendar", area: "write", job: "내 캘린더(분류)를 골라 넣기", route: "POST /calendar-events (calendarId)", via: { tool: "create_calendar_event", field: "calendar" } },
  { id: "write.school", area: "write", job: "학교 일정 등록(학교 관리자)", route: "POST /calendar-events (scope school)", via: { tool: "create_calendar_event", field: "schoolEvent" } },
  { id: "write.schoolNotify", area: "write", job: "학교 일정 알림을 학교 전체에 보내기", route: "POST /calendar-events (notifySchool)" },
  { id: "write.edit", area: "write", job: "내 일정 고치기(제목·날짜·시각·메모)", route: "PUT /calendar-events/:id", via: { tool: "update_my_calendar_event" } },
  { id: "write.editRepeat", area: "write", job: "반복 일정 고치기(시각·요일·끝 날짜)", route: "PUT /calendar-events/:id (recurrence)", via: { tool: "update_my_calendar_event", reach: "repeat" } },
  { id: "write.editOccurrence", area: "write", job: "반복 일정의 한 회차만 옮기기(이번 주만 보강·시간 변경)", route: "PUT /calendar-events/:id (applyTo this)", via: { tool: "update_my_calendar_event", reach: "occurrence" } },
  { id: "write.editSchool", area: "write", job: "학교 일정 고치기(학교 관리자)", route: "PUT /calendar-events/:id", via: { tool: "update_my_calendar_event", reach: "school" } },
  { id: "write.delete", area: "write", job: "내 일정 지우기", route: "DELETE /calendar-events/:id", via: { tool: "delete_my_calendar_event" } },
  { id: "write.deleteRepeat", area: "write", job: "반복 일정 지우기", route: "DELETE /calendar-events/:id", via: { tool: "delete_my_calendar_event", reach: "repeat" } },
  { id: "write.deleteOccurrence", area: "write", job: "반복 일정의 한 회차만 지우기(이번 주만 휴강)", route: "DELETE /calendar-events/:id?occurrence=", via: { tool: "delete_my_calendar_event", reach: "occurrence" } },
  { id: "write.deleteSchool", area: "write", job: "학교 일정 지우기(학교 관리자)", route: "DELETE /calendar-events/:id", via: { tool: "delete_my_calendar_event", reach: "school" } },
  { id: "write.clash", area: "write", job: "넣거나 옮길 때 겹치는 일정 확인", route: "GET /calendar-events", via: { tool: "create_calendar_event" } },
  // 시간표·교시
  { id: "tt.mine", area: "timetable", job: "내 시간표(요일·교시·강의실) 보기", route: "GET /syllabuses", via: { tool: "get_my_courses" } },
  { id: "tt.timeWord", area: "timetable", job: "교시·점심·방과 후 말로 일정 잡기", route: "season formTimetable", via: { tool: "create_calendar_event", field: "timeWord" } },
  { id: "tt.periods", area: "timetable", job: "교시별 시각 알기(5교시 몇 시)", route: "season formTimetable", reach: "일정 추가 때 코드가 시간표 양식에서 읽음(묻는 답 도구는 없음)" },
  { id: "tt.swap", area: "timetable", job: "다른 선생님과 교시 맞바꾸기 상의", route: "(화면 없음)", reach: "빈 칸 계산과 부탁 메시지 초안까지" },
  { id: "tt.memo", area: "timetable", job: "시간표 메모 넣기·고치기·지우기(매주 같은 칸)", route: "POST|PUT|DELETE /memos" },
  { id: "tt.hideCourse", area: "timetable", job: "수업을 내 캘린더에서 숨기기·보이기", route: "PUT /syllabuses/:id/hide|show" },
  { id: "tt.sync", area: "timetable", job: "수업 일정을 캘린더에 다시 맞추기", route: "POST /calendar-events/sync" },
  // 캘린더·보기 설정
  { id: "cal.visibleDays", area: "calendar", job: "주간 보기 요일(주말 숨기기)", route: "PUT /calendars/settings", via: { setting: "calendar.visibleDays" } },
  { id: "cal.referenceTime", area: "calendar", job: "주간 보기 처음 보이는 시각", route: "PUT /calendars/settings", via: { setting: "calendar.referenceTime" } },
  { id: "cal.colors", area: "calendar", job: "일정 종류별 색", route: "PUT /calendars/settings (categoryColors)" },
  { id: "cal.categories", area: "calendar", job: "내 캘린더(분류) 만들기·이름·색·비공개", route: "POST|PUT|DELETE /user-calendars" },
  // 리마인더
  { id: "rem.create", area: "reminder", job: "리마인더 만들기", route: "POST /reminders", via: { tool: "create_reminder" } },
  { id: "rem.list", area: "reminder", job: "다가오는 리마인더 보기", route: "GET /reminders/upcoming" },
  { id: "rem.edit", area: "reminder", job: "리마인더 고치기·끝내기·지우기", route: "PUT|DELETE /reminders/:id" },
  // 구글 캘린더(학원 스위치)
  { id: "google.read", area: "google", job: "구글 캘린더 일정 보기", route: "Google API", via: { tool: "get_google_calendar" } },
  { id: "google.create", area: "google", job: "구글 캘린더에 일정 넣기", route: "Google API", via: { tool: "create_google_calendar_event" } },
];

/**
 * 끝까지 하는 길이 실제 코드에 있는지 확인하고 영역별로 센다.
 * 없는 도구·설정을 적으면 error로 돌려준다(수가 부풀지 않게). 칸·범위가 아직 없으면 error가 아니라 "아직 못 함"이다.
 * @param {{ hasTool: (name: string) => boolean, hasField: (tool: string, field: string) => boolean, hasReach: (tool: string, reach: string) => boolean, hasSetting: (id: string) => boolean }} probe
 */
export const scheduleCoverage = (probe, jobs = SCHEDULE_JOBS) => {
  const errors = [];
  const rows = jobs.map((job) => {
    const via = job.via || null;
    let done = false;
    if (via?.tool) {
      if (!probe.hasTool(via.tool)) errors.push(`${job.id}: 도구 ${via.tool} 없음`);
      else if (via.field) done = probe.hasField(via.tool, via.field);
      else if (via.reach) done = probe.hasReach(via.tool, via.reach);
      else done = true;
    }
    if (via?.setting) done = probe.hasSetting(via.setting) || (errors.push(`${job.id}: 설정 ${via.setting} 없음`), false);
    return { ...job, done, reached: done || Boolean(job.reach) };
  });
  const byArea = Object.keys(SCHEDULE_AREAS).map((area) => {
    const mine = rows.filter((r) => r.area === area);
    return { area, label: SCHEDULE_AREAS[area], total: mine.length, done: mine.filter((r) => r.done).length, missing: mine.filter((r) => !r.done).map((r) => r.id) };
  });
  const done = rows.filter((r) => r.done).length;
  return { total: rows.length, done, rate: rows.length ? done / rows.length : 0, byArea, errors };
};
