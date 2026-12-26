/** Shared limits. Schedule policy still interprets them. */
export const DEFAULT_TIMEZONE = "Asia/Seoul";
export const MIN_INTERVAL_MS = 60 * 60 * 1000;
export const MAX_SCHEDULES_PER_USER = 10;
export const MAX_RUN_HISTORY = 10;
export const TITLE_MAX = 80;
export const PROMPT_MAX = 2000;
export const SUMMARY_MAX = 280;
export const NOTIFY_MAX = 180;
export const CLAIM_LEASE_MS = 10 * 60 * 1000;
export const EVENT_TYPES = [
  "approval_requested",
  "form_submitted",
  "form_posted",
  "calendar_created",
  "dm_received",
];
export const DEBOUNCE_CHOICES_MS = [5 * 60 * 1000, 15 * 60 * 1000, 60 * 60 * 1000];
export const DEFAULT_DEBOUNCE_MS = 15 * 60 * 1000;
export const MAX_EVENT_ROUTINES = 5;
export const MAX_PENDING_EVENTS = 20;
export const MAX_ROUTINE_RUNS_PER_DAY = 12;
export const MAX_USER_EVENT_RUNS_PER_DAY = 24;
export const MAX_CONSECUTIVE_ERRORS = 3;
// 한도는 답의 깊이를 정한다. 조회 → 비교 → 다시 조회를 한 턴에 끝낼 수 있게 둔다(비용은 학원 CTRL 한도가 막는다).
export const MAX_AGENT_TOOL_STEPS = 10;
/**
 * 채팅 턴의 도구 단계. 결과물이 여럿인 업무(자료 찾기 → 셈 → 카드)는 10번을 쉽게 넘겨 「답을 마무리하지 못했습니다」로 끝났다(#2753 재시험, #2830).
 * 되풀이와 이어진 실패는 core/loopStop.js가 일찍 끊으므로 넉넉히 둔다. 사람이 보지 않는 예약·이벤트 실행은 위 값 그대로다.
 */
export const MAX_CHAT_TOOL_STEPS = 24;
/** 절차 스킬만 올릴 수 있는 도구 단계 상한(설계 D11). */
export const MAX_SKILL_TOOL_STEPS = MAX_CHAT_TOOL_STEPS;
export const MAX_TOOL_RESULT_CHARS = 20000;
/** 에이전트에 넘기는 이전 대화 수와 한 줄 길이 */
export const AGENT_HISTORY_MESSAGES = 20;
export const AGENT_HISTORY_CHARS = 4000;
/**
 * 가장 최근에 만든 문서 초안이 든 줄은 더 길게 넘긴다. 고치기 요청은 앞 문서 전체를 바탕으로 해야 하는데
 * 4,000자에서 잘리면 뒷부분(평가·예시)을 모른 채 새로 써서 빠뜨렸다(2026-12-12 9번 고치기 요청).
 */
export const AGENT_HISTORY_DRAFT_CHARS = 12000;
/** 앞에서 만든 문서 여럿을 합쳐 넘기는 길이(최근 것부터). 화면(historyForSkill.ts DRAFTS_TOTAL_CHARS)과 같게 둔다. */
export const AGENT_HISTORY_DRAFTS_TOTAL = 24000;
/** 표나 글을 길게 붙여 넣은 가장 최근 사용자 말. 이어지는 「두 명만 고쳐 다시」가 뒤쪽 줄을 잃지 않게 보낼 수 있는 길이 그대로 넘긴다. */
export const AGENT_HISTORY_PASTE_CHARS = 20000;
export const MAX_WEB_RESULTS = 8;
export const WEB_QUERY_MAX = 200;
export const WEB_SNIPPET_MAX = 500;
export const WEB_TITLE_MAX = 120;
/** 검색 결과를 읽고 요약한 글. 240자로 잘려 자료 조사가 얕았다(2026-12-26 web 측정). */
export const WEB_ANSWER_MAX = 2400;
/**
 * 한 번 부를 때 검색 제공자가 검색어를 바꿔 찾을 수 있는 횟수. 찾을 때마다 앞 결과를 다시 읽어 토큰이 1+2+3배로 분다.
 * 2로 줄여 보니(2026-12-26 web 5차) 비용은 17% 줄었지만 학교 조사에서 기숙사·수준별 수업·학교 공지가 빠져 3으로 둔다.
 */
export const WEB_SEARCHES_PER_CALL = 3;
export const WEB_SEARCH_DAILY_LIMIT = 50;
/** One search should finish well under this. Empty incomplete calls must not pass. */
export const WEB_SEARCH_TOKEN_BUDGET = 15000;
export const WEB_SEARCH_MAX_OUTPUT = 8192;
// 바깥 호출에는 끝을 둔다. 정해 두지 않으면 응답이 멎을 때 실행이 몇 분씩 붙잡히고,
// 예약 실행은 그사이 점유 기한을 넘길 수 있다.
export const WEB_SEARCH_TIMEOUT_MS = 60_000;
export const IMAGE_TIMEOUT_MS = 120_000;
export const IMAGE_DAILY_LIMIT = 10;
export const IMAGE_PROMPT_MAX = 500;
export const IMAGE_BYTES_MAX = 4 * 1024 * 1024;
export const IMAGE_SIZE = "1024x1024";
