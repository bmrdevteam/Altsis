/**
 * 생각 과정(작업 중 단계 줄)을 한곳에서 만든다.
 *
 * 화면은 도는 동안 받은 단계 줄을 "생각 과정 n단계"로 접어 보인다. 예전에는 그 줄이
 * 브라우저 메모리에만 있어서, 대화를 다시 열거나 새로고침하면 사라졌다(2026-12-18 보고).
 * 서버가 같은 문구를 만들어 화면에 보내고, 같은 목록을 답과 함께 저장한다.
 */

import { cleanSay, saidOf } from "./say.js";

export const THINKING_MAX_STEPS = 40;
export const THINKING_MAX_CHARS = 200;

/** 도구 이벤트 한 건을 단계 문구로. 화면 sse.ts의 toolStep과 같은 규칙이다. */
export const toolStepText = (data = {}) => {
  const label = String(data?.label || data?.name || "도구").trim() || "도구";
  const summary = String(data?.summary || "").trim();
  if (data?.status === "running") {
    const activity = String(data?.activity || "").trim();
    return activity ? `${activity}…` : `${label} 조회 중…`;
  }
  if (data?.status === "done") return summary ? `${label}: ${summary}` : `${label} 완료`;
  if (data?.status === "error") return summary ? `${label}: ${summary}` : `${label} 실패`;
  return "";
};

/** 스트림 이벤트가 생각 과정 한 줄이면 그 문구, 아니면 빈 문자열. */
export const stepText = (event, data) => {
  if (event === "step") return String(data?.message || "").trim();
  if (event === "tool") return toolStepText(data);
  return "";
};

/**
 * 저장할 생각 과정 목록. 빈 줄과 연달아 같은 줄을 빼고, 한 줄 길이와 줄 수를 묶는다.
 * 줄이 많으면 앞을 버리고 끝쪽을 남긴다(답에 가까운 단계가 더 쓸모 있다).
 */
export const normalizeThinking = (steps) => {
  if (!Array.isArray(steps)) return [];
  const out = [];
  for (const raw of steps) {
    const step = String(raw ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, THINKING_MAX_CHARS);
    if (!step || out[out.length - 1] === step) continue;
    out.push(step);
  }
  return out.slice(-THINKING_MAX_STEPS);
};

/** 생각 과정 줄이 있으면 저장할 필드로, 없으면 아무 필드도 만들지 않는다(예전 메시지와 같은 모양). */
export const thinkingField = (thinking, items) => {
  const steps = normalizeThinking(thinking);
  return steps.length ? { thinking: steps, ...thinkingViewsField(items, steps) } : {};
};

/**
 * 이벤트 한 건을 생각 과정 줄 하나로. 도구 줄은 같은 도구끼리 열쇠(key)를 나눠, 진행 중 줄(open)을 결과 줄이 바꾼다.
 * 단계 메시지에 transient가 있으면 다음 줄이 올 때 빠지는 잠깐 줄이다("설정 확인 중" 같은 줄).
 */
export const stepItem = (event, data) => {
  const text = stepText(event, data);
  if (!text) return null;
  if (event === "tool") {
    const name = String(data?.name || data?.label || "").trim();
    const view = toolView(data);
    return { text, ...(name ? { key: `tool:${name}` } : {}), ...(data?.status === "running" ? { open: true } : {}), ...(view ? { view } : {}) };
  }
  const i18n = cleanSay(data?.i18n);
  return { text, ...(data?.transient === true ? { transient: true } : {}), ...(i18n ? { view: { i18n } } : {}) };
};

/**
 * 이벤트에 다른 언어 화면이 그릴 종류와 값을 붙인다(글은 그대로). core/say.js의 say로 만든 글만 알아본다:
 * 단계 글은 `i18n`, 도구 결과 한 줄은 `summaryI18n`.
 */
export const withSaid = (event, data) => {
  if (!data || typeof data !== "object") return data;
  if (event === "step" && !data.i18n && saidOf(data.message)) return { ...data, i18n: saidOf(data.message) };
  if (event === "tool" && !data.summaryI18n && saidOf(data.summary)) return { ...data, summaryI18n: saidOf(data.summary) };
  return data;
};

const TOOL_STATUSES = { running: true, done: true, error: true };
/** 도구 줄의 화면용 정보(도구 id·상태·결과 한 줄). 저장해 두면 다시 연 대화도 화면 언어로 그린다. */
const toolView = (data) => {
  const tool = String(data?.name || "").trim().slice(0, 64);
  const status = String(data?.status || "");
  if (!tool || !TOOL_STATUSES[status]) return null;
  const summary = status === "running" ? "" : String(data?.summary || "").trim().slice(0, THINKING_MAX_CHARS);
  const summaryI18n = summary ? cleanSay(data?.summaryI18n) : undefined;
  return { tool, status, ...(summary ? { summary } : {}), ...(summaryI18n ? { summaryI18n } : {}) };
};

/** 저장할 줄 글(normalizeThinking과 같은 다듬기). */
const storedLine = (text) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, THINKING_MAX_CHARS);

/**
 * 저장할 줄 옆에 둘 화면용 정보: [{ text, tool?, status?, summary?, summaryI18n?, i18n? }].
 * 줄 글(text)로 짝을 찾는다(화면 ThinkingLine과 같은 규칙). 정보가 없는 줄은 싣지 않는다.
 */
export function thinkingViewsField(items, thinking) {
  const kept = new Set(normalizeThinking(thinking));
  const views = [];
  for (const item of Array.isArray(items) ? items : []) {
    const text = storedLine(item?.text);
    if (!item?.view || !kept.has(text) || views.some((one) => one.text === text)) continue;
    views.push({ text, ...item.view });
  }
  return views.length ? { thinkingViews: views } : {};
}

/**
 * 줄 하나를 더한다. 잠깐 줄은 빼고, 결과 줄은 같은 도구의 진행 중 줄 자리에 놓는다.
 * 예전에는 "업무 도구 여는 중…"과 "업무 도구 열기: …"가 둘 다 남아 15단계 중 6줄이 겹쳤다(2026-12-19 보고).
 * 화면 frontend/.../alterUi/thinkingSteps.ts의 foldStep과 같은 규칙이다.
 */
export const foldStep = (list, item) => {
  if (!item?.text) return list;
  const next = list.filter((prev) => !prev.transient);
  if (!item.open && item.key) {
    const at = next.findIndex((prev) => prev.open && prev.key === item.key);
    if (at >= 0) {
      next[at] = item;
      return next;
    }
  }
  next.push(item);
  return next;
};

/** 턴 하나의 단계 줄을 모은다. record는 이벤트를 받아 그 줄 문구를 돌려준다(화면에 같은 문구를 보낸다). */
export const createThinkingLog = () => {
  let items = [];
  return {
    record(event, data) {
      const item = stepItem(event, data);
      if (item) items = foldStep(items, item);
      return item?.text || "";
    },
    /** 저장할 줄. 잠깐 줄은 남기지 않는다. */
    list: () => normalizeThinking(items.filter((item) => !item.transient).map((item) => item.text)),
    /** 저장할 줄의 화면용 정보(thinkingViewsField에 넘긴다). */
    items: () => items.filter((item) => !item.transient),
  };
};
