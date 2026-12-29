/**
 * 시험 서버가 직접 돌리는 측정(브라우저 측정 화면 대신). GitHub Actions나 관리자가 시작하고, 서버는
 * 답 원문·채점·비용을 측정 기록(store)에 남긴 뒤 작은 요약만 돌려준다. 공개 저장소의 Actions 로그에는
 * 요약(통과 수·Alt·실패 문제 id와 까닭)만 나가고, 답 원문은 로그인한 관리자만 detail로 본다.
 *
 *  - 학원마다 한 번에 하나만 돈다. 하루 회차 상한은 기본으로 없다(2026-12-26 사용자). 서버 환경값으로 dailyCap을 주면 그만큼만 시작한다(이어 돌리기는 세지 않음).
 *  - failedOnly: 같은 묶음의 마지막 끝난 회차에서 떨어진 문제만 다시 재고, 통과한 문제는 그 결과를 그대로 쓴다.
 *  - 서버가 다시 뜨면(반영) 돌던 회차는 멈춘다. 상태를 볼 때 interrupted로 보이고, resume으로 남은 문제만 이어 돈다.
 *  - 턴은 runTurn으로 부른다(서버의 Alter 턴 처리기를 저장 없이(persist: false) 그대로 부름). 카드는 누르지 않는다.
 */
import { createHash } from "crypto";
import { runEvalCase } from "./caseRun.js";
import { altOf } from "./liveEval.js";
import { summarizeQuality } from "./qualityScore.js";
import { withWorldWords, worldOf } from "./worlds/index.js";
import { probeLine } from "../../core/turnProbe.js";

export const STALE_MS = 3 * 60 * 1000;
const ID_RE = /^[a-z0-9][a-z0-9_-]{0,80}$/i;
const KST_MS = 9 * 60 * 60 * 1000;

export class LiveRunError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

/** 한국 시각 오늘 0시(UTC 시각). 하루 상한은 이때부터 센다. */
export const kstDayStart = (ms) => new Date(Math.floor((ms + KST_MS) / 86400000) * 86400000 - KST_MS);

/** 요청의 only를 id 목록으로. 모양이 이상한 id는 버린다. */
export const parseOnly = (only) =>
  (Array.isArray(only) ? only : String(only || "").split(","))
    .map((id) => String(id).trim())
    .filter((id) => ID_RE.test(id))
    .slice(0, 200);

const cut = (text, n) => {
  const s = String(text || "");
  return s.length > n ? `${s.slice(0, n)}…` : s;
};

/**
 * 단계별 비용: 모델 호출을 단계 이름(agent/turnCost.js)으로 묶어 호출 수·입력·출력·캐시 토큰을 더한다.
 * 입력이 큰 단계부터. 한 턴이 왜 비싼지(도구 정의를 실은 호출이 몇 번인지, 검토 호출이 얼마인지) 숫자로 본다.
 */
/**
 * 한 턴 안에서 같은 단계의 둘째 호출부터는 「단계·이어서」로 따로 센다. 첫 호출과 이어진 호출은 앞부분(지시·도구 정의)이
 * 같아 캐시가 붙어야 하는 쪽이 다르고, 이어진 호출 수가 턴마다 몇 번 더 부르는지 보여 준다.
 */
const laterCalls = (rows) => {
  const seen = new Set();
  return rows.map((row) => {
    if (!seen.has(row.stage)) {
      seen.add(row.stage);
      return row;
    }
    return { ...row, stage: `${row.stage}·이어서` };
  });
};

export const stageCost = (results) => {
  const by = new Map();
  for (const row of results.flatMap((r) => (r.turns || []).flatMap((t) => laterCalls(t.cost || [])))) {
    const one = by.get(row.stage) || { stage: row.stage, calls: 0, in: 0, out: 0, cached: 0, chars: { sys: 0, tools: 0, msgs: 0 }, measured: 0 };
    one.calls += 1;
    one.in += row.in || 0;
    one.out += row.out || 0;
    one.cached += row.cached || 0;
    if (row.chars) {
      one.measured += 1;
      for (const key of ["sys", "tools", "msgs"]) one.chars[key] += row.chars[key] || 0;
    }
    by.set(row.stage, one);
  }
  // 몫별 글자 수는 호출당 평균으로 낸다(지시·도구 정의·대화 중 무엇이 입력을 키우는지).
  return [...by.values()]
    .sort((a, b) => b.in - a.in)
    .slice(0, 12)
    .map(({ measured, chars, ...one }) =>
      measured ? { ...one, avgChars: Object.fromEntries(Object.entries(chars).map(([k, v]) => [k, Math.round(v / measured)])) } : one
    );
};

/**
 * 도구 정의가 헛실린 정도: 모델 호출마다 실린 도구(turnCost names) 중 그 턴에 부르지 않은 것을 센다.
 * 도구 정의가 호출 입력의 약 2/3이라(2026-12-18 측정), 어느 도구를 늘 싣고도 안 부르는지가 줄일 곳이다.
 * 이름과 횟수만 낸다.
 */
export const toolLoad = (results, limit = 15) => {
  const by = new Map();
  for (const t of results.flatMap((r) => r.turns || [])) {
    const called = new Set([...(t.tools || []).map((x) => x?.name), ...(t.toolErrors || [])]);
    for (const name of called) if (name) (by.get(name) || by.set(name, { name, loaded: 0, idle: 0, called: 0 }).get(name)).called += 1;
    for (const row of t.cost || []) {
      for (const name of row.names || []) {
        const one = by.get(name) || by.set(name, { name, loaded: 0, idle: 0, called: 0 }).get(name);
        one.loaded += 1;
        if (!called.has(name)) one.idle += 1;
      }
    }
  }
  return [...by.values()].filter((one) => one.loaded).sort((a, b) => b.idle - a.idle || a.name.localeCompare(b.name)).slice(0, limit);
};

/** 턴 응답 시간(ms) 평균·가운데·90번째. 추론 강도를 견줄 때 비용과 같이 본다. */
export const turnTimes = (results) => {
  const ms = results.flatMap((r) => (r.turns || []).map((t) => Number(t.ms) || 0)).filter((x) => x > 0).sort((a, b) => a - b);
  if (!ms.length) return null;
  const at = (q) => ms[Math.min(ms.length - 1, Math.floor(q * ms.length))];
  return { turns: ms.length, avgMs: Math.round(ms.reduce((a, b) => a + b, 0) / ms.length), p50Ms: at(0.5), p90Ms: at(0.9) };
};

/** 문제 하나의 턴 시간 합(있을 때만). */
const msOf = (r) => {
  const ms = (r.turns || []).reduce((n, t) => n + (Number(t.ms) || 0), 0);
  return ms ? { ms } : {};
};

/** 갈래·업무별 통과(숫자만): 강도가 어느 일에서 나아지는지 본다. */
const groupPass = (results, key) => {
  const by = {};
  for (const r of results) {
    const name = r[key];
    if (!name) continue;
    by[name] ||= { cases: 0, passed: 0 };
    by[name].cases += 1;
    if (r.pass) by[name].passed += 1;
  }
  return by;
};

/**
 * 오류 도구의 까닭 표: 글은 싣지 않고, 까닭에 든 영문 인자 이름(스키마 칸·선택 값)과 까닭 글의 짧은 지문만 싣는다(#1927 12-19:
 * 같은 INVALID_INPUT이 어느 칸 때문인지 공개 로그로 가리려고). 지문은 후보 문구를 같은 방법으로 견주어 맞히는 데 쓴다.
 */
export const whyTag = (why) => {
  const text = String(why || "");
  if (!text) return "";
  const names = [...new Set(text.match(/\b[a-z][A-Za-z0-9_]{1,29}\b/g) || [])].slice(0, 4);
  return `(${[...names, `#${createHash("sha1").update(text).digest("hex").slice(0, 6)}`].join(",")})`;
};

/** 떨어진 문제가 부른 도구 차례: 이름과 오류 코드, 오류면 까닭 표만(답·도구 결과 글은 넣지 않는다). */
const toolTrail = (r) =>
  (r.turns || [])
    .flatMap((t) => [...(t.plan ? [`계획(${t.plan.join("→")})`] : t.planMiss ? [`계획없음(${t.planMiss})`] : []), ...(t.tools || []).map((x) => (x.code ? `${x.name}:${/^[A-Z_]{2,40}$/.test(x.code) ? x.code : "오류"}${whyTag(x.why)}` : x.name)), ...(t.toolErrors || []).map((name) => `${name}:막힘`)])
    .map((x) => cut(String(x), 90))
    .slice(0, 20);

/** 공개해도 되는 작은 요약: 숫자와 실패 문제 id·까닭만. 답 원문은 넣지 않는다. */
export const summaryView = (doc, { stale = false } = {}) => {
  const results = doc.results || [];
  const fresh = results.filter((r) => !r.reused);
  const tokens = fresh.reduce((s, r) => s + (r.tokens || 0), 0);
  const cached = fresh.reduce((s, r) => s + (r.cached || 0), 0);
  const status = doc.status === "running" && stale ? "interrupted" : doc.status;
  return {
    id: String(doc._id),
    set: doc.set,
    status,
    total: (doc.caseIds || []).length,
    done: results.length,
    reused: results.length - fresh.length,
    passed: results.filter((r) => r.pass).length,
    alt: altOf(results.reduce((s, r) => s + (r.tokens || 0), 0)),
    runAlt: altOf(tokens),
    cachedShare: tokens ? Math.round((cached / tokens) * 100) : 0,
    stages: stageCost(fresh),
    toolLoad: toolLoad(fresh),
    ...(doc.ai ? { ai: doc.ai } : {}),
    time: turnTimes(fresh),
    byDomain: groupPass(results, "domain"),
    byFamily: groupPass(results, "family"),
    models: [...new Set(fresh.flatMap((r) => (r.turns || []).map((t) => t.model)).filter(Boolean))],
    startedAt: doc.startedAt || null,
    finishedAt: doc.finishedAt || null,
    ...(doc.reusedFrom ? { reusedFrom: String(doc.reusedFrom) } : {}),
    ...(doc.error ? { error: doc.error } : {}),
    // 문제별 비용(숫자만, 공개 로그에 찍어도 됨): 고친 뒤 같은 문제끼리 견주려고(2026-12-18 비용 줄이기).
    // 모델 호출 수와 부른 도구 이름(답 원문 없음)도 싣는다: 통과한 문제가 왜 비싼지(한 단계 더 돌았는지) 보려고.
    costs: fresh.map((r) => ({ id: r.id, alt: r.alt, pass: Boolean(r.pass), ...msOf(r), calls: (r.turns || []).reduce((n, t) => n + (t.cost || []).length, 0), tools: toolTrail(r) })),
    failures: results.filter((r) => !r.pass).map((r) => ({ id: r.id, alt: r.alt, reasons: (r.reasons || []).map((x) => cut(x, 160)), calls: toolTrail(r) })),
    // 턴 살핌을 찍기로 한 문제(probe: true)의 턴마다 한 줄. 숫자·도구 이름·꼬리표만이라 공개 로그에 찍어도 된다(core/turnProbe.js).
    probes: fresh.filter((r) => r.probe).map((r) => ({ id: r.id, pass: Boolean(r.pass), turns: (r.turns || []).map((t) => cut(t.plan ? `계획 ${t.plan.join("→")}` : `${t.planMiss ? `계획 없음(${t.planMiss}) · ` : ""}${probeLine(t.probe)}`, 400)) })),
  };
};

/** 로그인한 관리자용: 떨어진 문제의 답·도구·카드까지. */
export const failureDetail = (doc) =>
  (doc.results || [])
    .filter((r) => !r.pass)
    .map((r) => ({
      id: r.id,
      reasons: r.reasons,
      turns: (r.turns || []).map((t) => ({
        message: t.message,
        answer: cut(t.answer, 1500),
        tools: (t.tools || []).map((x) => x.name),
        ...(t.ask ? { ask: t.ask } : {}),
        ...(t.confirmation?.summary ? { card: cut(t.confirmation.summary, 400) } : {}),
        ...(t.draft ? { draft: { kind: t.draft.kind, title: t.draft.title, content: cut(t.draft.content, 1500) } } : {}),
        ...(t.error ? { error: t.error } : {}),
        alt: altOf(t.tokens),
      })),
    }));

/**
 * 모든 문제의 답(로그인한 관리자가 detail=all로만): 따로 채점하는 세션이 기준표(cases)와 함께 내용 통과를 매긴다.
 * 측정 화면이 답 원문을 남기지 않아 회차 끝나고 바로 옮겨야 했던 일을 서버 기록에서 꺼내 쓴다.
 */
export const allDetail = (doc) =>
  (doc.results || []).map((r) => ({
    id: r.id,
    pass: Boolean(r.pass),
    reasons: r.reasons || [],
    alt: r.alt,
    turns: (r.turns || []).map((t) => ({
      message: t.message,
      answer: cut(t.answer, 6000),
      // 도구가 오류로 돌아오면 그 까닭 글까지(code·summary, summary는 까닭 why가 있으면 그것): 고치는 세션이 「INVALID_INPUT」만 보고는 원인을 모른다.
      tools: (t.tools || []).map((x) => (x.code ? { name: x.name, code: x.code, summary: cut(x.why || x.summary, 400) } : x.name)),
      ...(t.ask ? { ask: t.ask } : {}),
      ...(t.confirmation ? { card: { skill: t.confirmation.skill, summary: cut(t.confirmation.summary, 1500), details: t.confirmation.details, steps: t.confirmation.steps } } : {}),
      ...(t.draft ? { draft: { kind: t.draft.kind, title: t.draft.title, content: cut(t.draft.content, 12000), ...(t.draft.look ? { look: t.draft.look, doc: t.draft.doc } : {}) } } : {}),
      ...(t.error ? { error: t.error } : {}),
      ...(t.probe?.checks?.length ? { checks: t.probe.checks } : {}),
      ...(t.changed?.length ? { changed: t.changed } : {}),
      ms: t.ms,
      alt: altOf(t.tokens),
    })),
  }));

/**
 * @param {{
 *   loadSet: (name: string) => { cases: object[] }|null,
 *   families?: object,
 *   store: {
 *     create: (academyId: string, doc: object) => Promise<object>,
 *     update: (academyId: string, id: string, patch: { set?: object, push?: object }) => Promise<void>,
 *     get: (academyId: string, id: string) => Promise<object|null>,
 *     lastFinished: (academyId: string, set: string) => Promise<object|null>,
 *     countSince: (academyId: string, since: Date) => Promise<number>,
 *   },
 *   runTurn: (args: { user: object, seasonId: string, message: string, history: object[], context: object, ai?: object|null }) =>
 *     Promise<{ done: object|null, error: string, steps?: string[], tools?: object[], ms?: number }>,
 *   dailyCap?: number,
 *   now?: () => number,
 * }} deps
 */
export const createLiveRuns = (deps) => {
  const now = deps.now || Date.now;
  const dailyCap = Number.isFinite(deps.dailyCap) ? deps.dailyCap : Infinity;
  /** 이 서버 프로세스에서 지금 도는 회차(학원 → 회차 id). */
  const active = new Map();

  const isStale = (doc) =>
    doc.status === "running" &&
    active.get(doc.academyId) !== String(doc._id) &&
    now() - new Date(doc.heartbeatAt || doc.startedAt || 0).getTime() > STALE_MS;

  const execute = async (academyId, user, doc, cases) => {
    const id = String(doc._id);
    try {
      for (const testCase of cases) {
        const result = await runEvalCase(withWorldWords(testCase), async (message, history, tc, state) => {
          const started = now();
          const world = tc.world ? worldOf(tc.world) : null;
          const out = await deps.runTurn({
            user,
            seasonId: String(doc.season),
            message,
            history,
            context: { pageType: tc.pageType || "calendar", ...world?.context, ...(tc.context || {}) },
            ...(world ? { deps: world.deps } : {}), // 가상 활동(worlds/index.js)
            ...(tc.skill ? { skill: tc.skill } : {}),
            // 앞 턴에 만든 웹 앱(저장하지 않는 측정이라 대화 대신 서버 안에서 넘긴다, caseRun.js).
            ...(state?.priorWebApp ? { priorWebApp: state.priorWebApp } : {}),
            ...(Object.keys(state?.priorSources || {}).length ? { priorSources: state.priorSources } : {}),
            ...(state?.openCardId ? { openCardId: state.openCardId, cancelCard: Boolean(tc.cancels) } : {}),
            // 이 회차에만 쓰는 모델·추론 강도(services/aiRunOverride.js). 이어 돌리기도 같은 값을 쓴다.
            ai: doc.ai || null,
          });
          return { ...out, ms: out.ms ?? now() - started };
        });
        const { packet: _packet, ...stored } = result;
        await deps.store.update(academyId, id, { push: { results: stored }, set: { heartbeatAt: new Date(now()) } });
      }
      const finished = await deps.store.get(academyId, id);
      await deps.store.update(academyId, id, {
        set: { status: "done", finishedAt: new Date(now()), summary: summarizeQuality(finished?.results || [], deps.families) },
      });
    } catch (err) {
      await deps.store
        .update(academyId, id, { set: { status: "failed", finishedAt: new Date(now()), error: String(err?.code || err?.message || "RUN_FAILED").slice(0, 120) } })
        .catch(() => {});
    } finally {
      if (active.get(academyId) === id) active.delete(academyId);
    }
  };

  const claim = (academyId, id) => {
    if (active.has(academyId)) throw new LiveRunError("RUN_IN_PROGRESS", 409);
    active.set(academyId, id);
  };

  /**
   * 새 회차를 시작하거나(set) 멈춘 회차를 잇는다(resume). 돌아가는 동안 기다리지 않고 바로 돌려준다.
   * @returns {Promise<{ view: object, finished: Promise<void> }>}
   */
  const start = async ({ academyId, user, seasonId, set: setName, only, failedOnly = false, resume = "", ai = null }) => {
    if (active.has(academyId)) throw new LiveRunError("RUN_IN_PROGRESS", 409);
    if (resume) {
      const doc = await deps.store.get(academyId, String(resume));
      if (!doc) throw new LiveRunError("RUN_NOT_FOUND", 404);
      if (!isStale(doc) && doc.status !== "interrupted") throw new LiveRunError("RUN_NOT_INTERRUPTED", 409);
      const file = deps.loadSet(doc.set);
      if (!file) throw new LiveRunError("CASES_NOT_FOUND", 404);
      const doneIds = new Set((doc.results || []).map((r) => r.id));
      const cases = file.cases.filter((c) => doc.caseIds.includes(c.id) && !doneIds.has(c.id));
      claim(academyId, String(doc._id));
      await deps.store.update(academyId, String(doc._id), { set: { status: "running", heartbeatAt: new Date(now()) } });
      const finished = execute(academyId, user, doc, cases);
      return { view: summaryView({ ...doc, status: "running" }), finished };
    }

    const file = deps.loadSet(setName);
    if (!file) throw new LiveRunError("CASES_NOT_FOUND", 404);
    if (!seasonId) throw new LiveRunError("SEASON_REQUIRED", 400);
    if (dailyCap !== Infinity && (await deps.store.countSince(academyId, kstDayStart(now()))) >= dailyCap) throw new LiveRunError("DAILY_CAP_REACHED", 429);

    const onlyIds = parseOnly(only);
    let cases = onlyIds.length ? file.cases.filter((c) => onlyIds.includes(c.id)) : file.cases;
    let reused = [];
    let reusedFrom = null;
    if (failedOnly && ai) throw new LiveRunError("FAILED_ONLY_WITH_AI", 400); // 다른 모델·강도의 통과 결과를 섞지 않는다.
    if (failedOnly) {
      const last = await deps.store.lastFinished(academyId, setName);
      if (!last) throw new LiveRunError("NO_PREVIOUS_RUN", 404);
      const byId = new Map((last.results || []).map((r) => [r.id, r]));
      reused = cases.filter((c) => byId.get(c.id)?.pass).map((c) => ({ ...byId.get(c.id), reused: true }));
      const reusedIds = new Set(reused.map((r) => r.id));
      cases = cases.filter((c) => !reusedIds.has(c.id));
      reusedFrom = last._id;
    }
    if (!cases.length && !reused.length) throw new LiveRunError("NO_CASES", 400);

    const doc = await deps.store.create(academyId, {
      academyId,
      set: setName,
      season: seasonId,
      user: user?._id,
      status: "running",
      caseIds: [...reused.map((r) => r.id), ...cases.map((c) => c.id)],
      results: reused,
      reusedFrom,
      ...(ai ? { ai } : {}),
      startedAt: new Date(now()),
      heartbeatAt: new Date(now()),
    });
    claim(academyId, String(doc._id));
    const finished = execute(academyId, user, doc, cases);
    return { view: summaryView(doc), finished };
  };

  /** 회차 요약(공개용). detail이면 떨어진 문제의 답까지(관리자 화면·로그인한 요청에서만). */
  const status = async ({ academyId, id, detail = false }) => {
    const doc = await deps.store.get(academyId, String(id));
    if (!doc) throw new LiveRunError("RUN_NOT_FOUND", 404);
    const view = summaryView(doc, { stale: isStale(doc) });
    if (detail === "all") return { ...view, detail: allDetail(doc) };
    return detail ? { ...view, detail: failureDetail(doc) } : view;
  };

  return { start, status, isRunning: (academyId) => active.has(academyId) };
};
