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
/** 절차 스킬만 올릴 수 있는 도구 단계 상한(설계 D11). */
export const MAX_SKILL_TOOL_STEPS = 12;
export const MAX_TOOL_RESULT_CHARS = 20000;
/** 에이전트에 넘기는 이전 대화 수와 한 줄 길이 */
export const AGENT_HISTORY_MESSAGES = 20;
export const AGENT_HISTORY_CHARS = 4000;
/**
 * 가장 최근에 만든 문서 초안이 든 줄은 더 길게 넘긴다. 고치기 요청은 앞 문서 전체를 바탕으로 해야 하는데
 * 4,000자에서 잘리면 뒷부분(평가·예시)을 모른 채 새로 써서 빠뜨렸다(2026-12-12 9번 고치기 요청).
 */
export const AGENT_HISTORY_DRAFT_CHARS = 12000;
/**
 * 가장 최근 초안이 웹 문서(앱·게임)이면 HTML 전체를 넘긴다. write_document 본문 한도(20,000자)와 머리 줄까지.
 * 12,000자에서 잘린 코드로는 고칠 수 없어, 모델이 웹 문서를 두고 일반 문서를 새로 썼다(2026-12-18 성경 읽기 앱).
 */
export const AGENT_HISTORY_WEB_DRAFT_CHARS = 20500;
export const MAX_WEB_RESULTS = 8;
export const WEB_QUERY_MAX = 200;
export const WEB_SNIPPET_MAX = 500;
export const WEB_TITLE_MAX = 120;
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
