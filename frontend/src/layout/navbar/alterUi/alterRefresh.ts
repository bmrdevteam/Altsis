/**
 * Alter가 확인 카드로 설정을 바꾼 뒤, 열려 있는 화면이 새 값을 다시 읽게 하는 알림.
 * 범위 예: "calendarSettings"(주간 표시 요일), "calendar"(일정 추가·수정·삭제: 캘린더가 보고 있는 범위를 다시 읽는다), "boards"(보드 정보·활동 목록·글·댓글: BoardPid·AltBoardView·AltDocsView·PostPid가 듣는다), "season"(학기 권한·학기 만들기·설정: 학교 관리 화면의 학기 목록이 듣는다), "evaluations"(수업 평가 표: 멘토 수업 평가 탭이 듣는다), "archives"(학생 기록 표: 기록 화면의 한 줄·여러 줄 보기가 듣는다), "syllabus"(강의계획서: 개설·멘토 수업 보기가 듣는다), "schoolUsers"(학교 관리자 지정·해제: 학교 관리 「사용자」 탭이 듣는다), "recordForm"(학교 기록 양식 항목·칸·권한: 학교 관리 「기록」 탭이 듣는다), "forms"(관리자 양식 보관·복원·복사·고치기: 양식 목록이 듣는다), "school"(학교 기능 켜고 끄기: 학교 관리 화면이 듣는다), "reminders"(리마인더 만들기·고치기·완료·지우기: 알림 화면과 일정 패널의 리마인더 목록이 듣는다), "memory"(개인 기억·학교 맥락 저장: 설정 「Alter › 기억」의 두 목록이 듣는다).
 */
export const ALTER_REFRESH_EVENT = "altsis:alter-refresh";

export const notifyAlterRefresh = (scope: string) => {
  if (typeof window === "undefined" || !scope) return;
  // 카드 하나에 여러 변경을 담으면 서버가 범위를 쉼표로 이어 보낸다.
  for (const one of Array.from(new Set(scope.split(",").map((part) => part.trim()).filter(Boolean)))) {
    window.dispatchEvent(new CustomEvent(ALTER_REFRESH_EVENT, { detail: { scope: one } }));
  }
};

/** scope가 같을 때만 부르는 듣기. 해제 함수를 돌려준다. */
export const onAlterRefresh = (scope: string, handler: () => void) => {
  if (typeof window === "undefined") return () => {};
  const listener = (event: Event) => {
    if ((event as CustomEvent<{ scope?: string }>).detail?.scope === scope) handler();
  };
  window.addEventListener(ALTER_REFRESH_EVENT, listener);
  return () => window.removeEventListener(ALTER_REFRESH_EVENT, listener);
};
