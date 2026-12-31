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

/** 할 일이 비어 있는 보드 › 할 일 화면. 할 일만 물었는데 일정은 볼 수 없다고 덧붙였다(2026-12-31 피클 134묶음). */
export const todosPage = () => {
  const summary = "이 화면은 따로 정리한 데이터가 없어 지금 보이는 글자를 그대로 읽었습니다. 여기 있는 값으로 답하세요.";
  const items = [{ title: "할 일", fields: { "선택 상태": "할 일", "화면 글자": "보드\n\n전체 보드 | 드라이브 | 할 일\n\n할 일이 없습니다.\n\n보드로 가기" } }];
  return { context: { pageType: "todos", label: "할 일", chatSnapshot: { summary, items, totalCount: 1 } }, deps: {} };
};
