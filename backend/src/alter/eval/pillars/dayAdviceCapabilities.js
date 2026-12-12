/**
 * 하루 정리·조언 영역에서 사용자가 Alter에게 맡기는 일과, 그 일을 끝까지 하는 길.
 *
 * 2026-12-12 사용자 기대(사용자 말): "아침에 일정·수업·업무 파악해 오늘 할 일과 조언 전달", "여러 학습·업무를 비서로서 조율".
 * 보드·양식 목록(boardFormCapabilities.js)과 같은 원칙이다. 닿지 않는 일은 모델이 아무리 잘 말해도 0점이고,
 * 답 문장을 다듬는 고침으로는 이 수가 오르지 않는다.
 *
 * via는 끝까지 하는 길이다.
 *  - { tool }: 그 도구가 일을 끝낸다(쓰기면 확인 카드 → 저장까지).
 *  - { tool: "get_my_day", section }: 하루 정리 도구가 그 부분을 코드가 계산해 돌려준다(DAY_SECTIONS에 있어야 센다).
 *  - { contract }: 답을 검사·보정하는 코드 계약(core)이 있다.
 * reach는 끝내지는 못하지만 다른 길로 일부를 해 준다는 뜻이다(끝까지로 세지 않는다).
 */

export const DAY_AREAS = {
  brief: "하루·한 주 파악",
  advise: "조언",
  follow: "조언 뒤 실행",
};

/** @type {Array<{ id: string, area: keyof DAY_AREAS, job: string, via?: { tool?: string, section?: string, contract?: string }, reach?: string }>} */
export const DAY_ADVICE_JOBS = [
  // 하루·한 주 파악
  { id: "brief.today", area: "brief", job: "오늘 수업·학교 일정·개인 일정을 시간 순서로", via: { tool: "get_my_day", section: "schedule" } },
  { id: "brief.week", area: "brief", job: "한 주를 날마다(여러 날 일정은 날마다)", via: { tool: "get_my_day", section: "schedule" } },
  { id: "brief.todos", area: "brief", job: "내가 할 일(결재·채점·제출·평가 입력) 차례", via: { tool: "get_my_day", section: "mine" } },
  { id: "brief.waiting", area: "brief", job: "남을 기다리는 것은 내 할 일과 나누기", via: { tool: "get_my_day", section: "waiting" } },
  { id: "brief.evalGaps", area: "brief", job: "평가 빈칸", via: { tool: "get_my_day", section: "evaluationGaps" } },
  { id: "brief.ahead", area: "brief", job: "이후 7일 다가오는 일", via: { tool: "get_my_day", section: "ahead" } },
  { id: "brief.reminders", area: "brief", job: "오늘 리마인더와 시각이 지났는데 안 끝낸 리마인더", via: { tool: "get_my_day", section: "reminders" } },
  { id: "brief.inbox", area: "brief", job: "안 읽은 1:1·단체 메시지, 확인 안 한 알림", via: { tool: "get_my_day", section: "inbox" } },
  { id: "brief.closing", area: "brief", job: "내가 받는 활동의 가까운 마감과 안 낸 사람 수", via: { tool: "get_my_day", section: "closing" } },
  { id: "brief.lessonPrep", area: "brief", job: "오늘 수업마다 진도·지난 시간 기록·준비할 것", reach: "수업 계획을 물을 때만 계획서를 읽음(get_my_day는 수업 이름·시각만)" },
  { id: "brief.google", area: "brief", job: "구글 캘린더 일정도 함께", reach: "get_google_calendar를 따로 불러야 함" },
  { id: "brief.student", area: "brief", job: "학생이 묻는 오늘 할 일(낼 것·수업·리마인더)", reach: "get_my_calendar로 일정만" },
  { id: "brief.scheduled", area: "brief", job: "매일 아침·매주 월요일 정리를 예약해 받기", via: { tool: "manage_schedule" } },
  // 조언
  { id: "advise.firstStep", area: "advise", job: "먼저 할 한 가지와 이유", via: { tool: "get_my_day", section: "firstStep" } },
  { id: "advise.clash", area: "advise", job: "시간이 겹친 일정 짚기", via: { tool: "get_my_day", section: "clashes" } },
  { id: "advise.freeTime", area: "advise", job: "오늘 빈 시간과 그때 할 수 있는 일", via: { tool: "get_my_day", section: "freeTime" } },
  { id: "advise.busyDay", area: "advise", job: "한 주에서 무리한 날 짚기", via: { tool: "get_my_day", section: "busiest" } },
  { id: "advise.examPrep", area: "advise", job: "시험·마감 전 남은 평가 빈칸 잇기", via: { tool: "get_my_day", section: "links" } },
  { id: "advise.meetingPrep", area: "advise", job: "상담 전 그 학생 빈칸 짚기", via: { tool: "get_my_day", section: "links" } },
  { id: "advise.lessonPrep", area: "advise", job: "수업 준비가 밀릴 때 다가오는 수업부터 차례 잡기", via: { tool: "get_my_day", section: "classPrep" } },
  { id: "advise.decision", area: "advise", job: "결정을 묻는 말에 추천 하나와 근거", via: { contract: "ensureRecommendation" } },
  { id: "advise.deepTalk", area: "advise", job: "교육 철학·수업 설계를 깊게 의논하며 생각 넓히기", reach: "학교 자료(search_school_library)로 근거를 찾을 수 있으나 의논용 절차는 없음" },
  // 조언 뒤 실행
  { id: "follow.timeBlock", area: "follow", job: "할 일을 빈 시간에 일정으로 잡기", via: { tool: "create_calendar_event", section: "freeTime" } },
  { id: "follow.reminder", area: "follow", job: "정리한 일에 리마인더 걸기", via: { tool: "create_reminder" } },
  { id: "follow.reply", area: "follow", job: "받은 1:1 메시지에 답장", via: { tool: "send_direct_message" } },
  { id: "follow.moveClash", area: "follow", job: "겹친 내 개인 일정 옮기기", via: { tool: "update_my_calendar_event", section: "clashes" } },
];

/**
 * 끝까지 하는 길이 실제로 있는지 확인하고 영역별로 센다. 없는 도구·부분·계약을 적어 두면 수가 부풀므로 error로 돌려준다.
 * @param {{ hasTool: (name: string) => boolean, sections: string[], hasContract: (name: string) => boolean }} probe
 */
export const dayAdviceCoverage = ({ hasTool, sections = [], hasContract = () => false }, jobs = DAY_ADVICE_JOBS) => {
  const errors = [];
  const known = new Set(sections);
  const rows = jobs.map((job) => {
    const via = job.via || null;
    let done = Boolean(via);
    if (via?.tool && !hasTool(via.tool)) done = (errors.push(`${job.id}: 도구 ${via.tool} 없음`), false);
    if (via?.section && !known.has(via.section)) done = (errors.push(`${job.id}: 하루 정리 부분 ${via.section} 없음`), false);
    if (via?.contract && !hasContract(via.contract)) done = (errors.push(`${job.id}: 계약 ${via.contract} 없음`), false);
    return { ...job, done, reached: done || Boolean(job.reach) };
  });
  const byArea = Object.keys(DAY_AREAS).map((area) => {
    const mine = rows.filter((r) => r.area === area);
    return { area, label: DAY_AREAS[area], total: mine.length, done: mine.filter((r) => r.done).length, missing: mine.filter((r) => !r.done).map((r) => r.id) };
  });
  const done = rows.filter((r) => r.done).length;
  return { total: rows.length, done, rate: rows.length ? done / rows.length : 0, byArea, errors };
};
