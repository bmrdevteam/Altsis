/**
 * 측정용 캘린더 화면: 화면에 이번 주 일정 셋이 실린 채 챗봇에 묻는다(frontend utils/alterCalendarSnapshot.ts와 같은 꼴).
 * 챗봇 묶음은 화면 자료 없이만 재서, 오늘을 몰라 답하지 못하거나 할 일을 일정으로 바꿔 답하는 것을 놓쳤다(2026-12-31 피클 133묶음).
 */
import { DEFAULT_TIME_ZONE, addDays, dayKey, weekdayOf } from "../../../core/time.js";

export const calendarPage = () => {
  const today = dayKey(new Date(), DEFAULT_TIME_ZONE);
  const sunday = addDays(today, -weekdayOf(today));
  const saturday = addDays(sunday, 6);
  const other = today === saturday ? addDays(today, -1) : addDays(today, 1);
  const items = [
    { title: "겨울철 안전 점검", fields: { 시작: `${today} 종일`, 종료: `${today} 종일`, 범위: "school" } },
    { title: "교과 협의회", fields: { 시작: `${today} 15:30`, 종료: `${today} 16:20`, 범위: "personal" } },
    { title: "시험 감독 배정", fields: { 시작: `${other} 종일`, 종료: `${other} 종일`, 범위: "school" } },
  ];
  const summary = `캘린더 · ${sunday} ~ ${saturday} — 가시 일정 3건. 달력의 일정만 있고 할 일·결재·과제는 들어 있지 않음`;
  return { context: { pageType: "calendar", label: "캘린더", chatSnapshot: { summary, items, totalCount: 3 } }, deps: {} };
};
