/**
 * 모델 라우터 그림자 호출의 비용 통제(#871).
 *  ① 샘플링: 켜진 학원의 턴 중 sampleRate만큼만 부른다.
 *  ② 학교별 하루 호출 수 상한.
 *  ③ 학원별 하루 토큰 상한(Alt 비용). 넘으면 그날은 더 부르지 않는다.
 *  ④ 쓴 토큰을 기록한다.
 * 슬래시 명령·화면 칩·사용자 정의 스킬을 고른 턴은 규칙 경로 그대로라 부르지 않는다.
 * 날짜는 한국 시간 기준 하루다. 저장소는 { incr(key, by), get(key) } 꼴을 주입받는다(테스트는 메모리).
 */

export const SHADOW_DEFAULTS = Object.freeze({
  sampleRate: 0.1,
  perSchoolDaily: 200,
  academyDailyTokens: 300_000,
});

const clampRate = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : SHADOW_DEFAULTS.sampleRate;
};
const positive = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
};

/** 학원 설정에서 그림자 설정을 읽는다. 기본은 꺼짐. */
export const shadowSettings = (academy = {}) => {
  const raw = academy?.alterRouterShadow && typeof academy.alterRouterShadow === "object" ? academy.alterRouterShadow : {};
  return {
    enabled: raw.enabled === true,
    sampleRate: clampRate(raw.sampleRate ?? SHADOW_DEFAULTS.sampleRate),
    perSchoolDaily: positive(raw.perSchoolDaily, SHADOW_DEFAULTS.perSchoolDaily),
    academyDailyTokens: positive(raw.academyDailyTokens, SHADOW_DEFAULTS.academyDailyTokens),
    // 그림자에 쓸 작은 모델. 비면 학원 모델을 쓴다.
    model: typeof raw.model === "string" ? raw.model.trim().slice(0, 80) : "",
  };
};

export const seoulDay = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    now instanceof Date ? now : new Date(now)
  );

const keys = ({ academyId, schoolId, day }) => ({
  calls: `alterRouterShadow:${day}:school:${academyId}:${schoolId || "-"}:calls`,
  tokens: `alterRouterShadow:${day}:academy:${academyId}:tokens`,
});

export const createMemoryCounter = () => {
  const values = new Map();
  return {
    async get(key) {
      return values.get(key) || 0;
    },
    async incr(key, by = 1) {
      const next = (values.get(key) || 0) + by;
      values.set(key, next);
      return next;
    },
  };
};

/**
 * 이번 턴에 그림자 호출을 할지 정하고, 하면 학교 호출 수 한 칸을 잡는다.
 * @returns {Promise<{ run: boolean, reason: string, keys?: object }>}
 */
export const reserveShadow = async ({ settings, turn = {}, counter, now = new Date(), random = Math.random }) => {
  if (!settings?.enabled) return { run: false, reason: "OFF" };
  if (turn.mode && turn.mode !== "chat") return { run: false, reason: "NOT_CHAT" };
  if (turn.slash || turn.chip || turn.customSkill) return { run: false, reason: "FIXED_ROUTE" };
  if (!turn.academyId) return { run: false, reason: "NO_ACADEMY" };
  if (random() >= settings.sampleRate) return { run: false, reason: "SAMPLED_OUT" };
  const at = keys({ academyId: turn.academyId, schoolId: turn.schoolId, day: seoulDay(now) });
  if ((await counter.get(at.tokens)) >= settings.academyDailyTokens) return { run: false, reason: "TOKEN_CAP" };
  const calls = await counter.incr(at.calls, 1);
  if (calls > settings.perSchoolDaily) return { run: false, reason: "SCHOOL_CAP" };
  return { run: true, reason: "RUN", keys: at };
};

/** 그림자 호출이 쓴 토큰을 더한다. */
export const recordShadowTokens = async ({ counter, keys: at, usage }) => {
  const tokens = Number(usage?.totalTokens) || 0;
  if (!at?.tokens || tokens <= 0) return 0;
  return counter.incr(at.tokens, tokens);
};
