/**
 * 생각 과정 줄(작업 중 단계 줄)을 화면 언어로 그린다.
 *
 * 줄 글은 서버가 한국어로 만들어 보내고 같은 글을 답과 함께 저장한다(backend/src/alter/core/thinkingSteps.js).
 * 줄을 묶고 접는 판별(thinkingSteps.ts)과 저장·복원은 그 한국어 글 그대로 한다. 여기서는 **그리는 자리에서만** 바꾼다.
 * - 한국어 화면: 받은 글 그대로(사전을 거치지 않는다).
 * - 다른 언어 화면, 도구 줄: 스트림 이벤트가 준 도구 id·상태(`view`)로 문장을 만든다(`alter:stepLine.*`).
 *   서버가 같은 정보를 줄 옆에 저장하므로(`thinkingViews`) 다시 연 대화도 같은 문장으로 보인다.
 *   결과 한 줄은 서버가 덧붙인 종류(`summaryI18n`)나 대응표로 옮기고, 옮길 글이 없으면 「완료」·「실패」 줄로 보인다.
 * - 다른 언어 화면, 단계 줄: 서버가 덧붙인 종류(`i18n`) → 대응표(serverWords.json의 stepMessage) 순서로.
 * - 옮길 글이 없는 한국어 줄: 작업 중 한 줄(stepLineText)은 그 언어의 일반 문구로 보인다(단순한 진행 표시).
 *   끝난 답의 목록(stepLineParts)은 줄을 **감추지 않는다** — 그 언어의 글 옆에 원문을 펼쳐 볼 수 있게 둔다
 *   (결과 한 줄·실패 까닭은 사용자가 판단에 쓰는 정보다).
 * 서버의 고정 단계 글이 대응표에 다 있는지는 backend/src/alter/tools/__tests__/panelWords.test.js가 지킨다.
 */
import i18n from "i18n";
import { DEFAULT_LOCALE } from "i18n/locale";
import { alterToolLabel } from "utils/alterToolLabel";
import { hasHangul, sayPartial, sayText, type TSay, type TSystemParts } from "./say";
import words from "./serverWords.json";

export type TStepView = {
  /** 단계 글의 종류와 값(서버 `i18n`). 도구 줄이 아니면 이것만 있다. */
  i18n?: TSay;
  /** 결과 한 줄의 종류와 값(서버 `summaryI18n`) */
  summaryI18n?: TSay;
  /** 도구 id(서버 이벤트의 name). 단계 글이면 빈 글자 */
  tool: string;
  /** 서버가 준 한국어 도구 이름표 */
  label?: string;
  status: "running" | "done" | "error";
  /** 서버가 준 결과 한 줄(한국어). 없으면 「완료」·「실패」 줄이다. */
  summary?: string;
};

const has = (table: Record<string, string>, text: string) => Object.prototype.hasOwnProperty.call(table, text);
const STATUSES = ["running", "done", "error"] as const;
/** 모델의 도구 형식이 어긋났을 때 서버가 쓰는 가짜 도구 이름 */
const PARSE_TOOL = "_parse";

/** 도구 이벤트에서 화면용 정보를 뽑는다. 상태를 모르면 없다(한국어 줄 그대로 보인다). */
export const toolStepView = (data: { name?: string; label?: string; status?: string; summary?: string; summaryI18n?: TSay }): TStepView | undefined => {
  const status = STATUSES.find((s) => s === data?.status);
  const tool = String(data?.name || "").trim();
  const label = String(data?.label || "").trim();
  if (!status || (!tool && !label)) return undefined;
  const summary = String(data?.summary || "").trim();
  const done = summary && status !== "running";
  return { tool, status, ...(label ? { label } : {}), ...(done ? { summary } : {}), ...(done && data.summaryI18n ? { summaryI18n: data.summaryI18n } : {}) };
};

/** 단계 글 이벤트의 화면용 정보(서버가 종류를 덧붙였을 때만). */
export const messageStepView = (data: { i18n?: TSay }): TStepView | undefined =>
  data?.i18n && typeof data.i18n === "object" ? { tool: "", status: "done", i18n: data.i18n } : undefined;

/** 서버가 줄 옆에 저장한 화면용 정보(`thinkingViews`)를 되살린다: 줄 글 → 정보. 모양이 어긋난 것은 버린다. */
export const storedStepViews = (value: unknown): { text: string; view: TStepView }[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const out: { text: string; view: TStepView }[] = [];
  for (const row of value) {
    const text = typeof row?.text === "string" ? row.text.trim() : "";
    const view = row?.tool ? toolStepView({ name: row.tool, status: row.status, summary: row.summary, summaryI18n: row.summaryI18n }) : messageStepView(row || {});
    if (text && view) out.push({ text, view });
  }
  return out.length ? out : undefined;
};

/**
 * 다른 언어 화면의 도구 이름. 사전(`owner:audit.tool`)에 없는 도구는 속 이름(id — 다시 연 대화의 「open_work: done」, #2728)이나
 * 한국어 이름표 대신 일반 이름으로 그린다.
 */
const toolName = (view: TStepView) => {
  if (view.tool === PARSE_TOOL) return i18n.t("alter:stepLine.parseTool");
  const name = view.tool ? alterToolLabel(view.tool, view.label) : view.label || "";
  return !name || name === view.tool || hasHangul(name) ? i18n.t("alter:stepLine.tool") : name;
};

/** 결과 한 줄: 덧붙인 종류 → 대응표. 옮길 글이 없는 한국어 줄은 빈 글자(「완료」·「실패」 줄로 보인다). */
const summaryText = (summary: string, say?: TSay) =>
  sayText(say) ||
  (has(words.stepSummary, summary)
    ? i18n.t(`alter:stepLine.summary.${words.stepSummary[summary as keyof typeof words.stepSummary]}` as "alter:stepLine.summary.checked")
    : hasHangul(summary) ? "" : summary);

/**
 * 목록에 보일 줄과, 그 줄이 서버 글을 다 옮기지 못했을 때 펼쳐 볼 원문.
 * 도구 줄의 결과 한 줄을 옮기지 못하면 「완료」·「실패」 줄에 결과 글을, 종류를 모르는 한국어 줄은 안내 글에 줄 전체를 붙인다.
 */
export const stepLineParts = (text: string, view?: TStepView | null): TSystemParts => {
  const shown = stepLineText(text, view);
  if (i18n.language === DEFAULT_LOCALE) return { text: shown };
  if (!shown) return { text: i18n.t("alter:stepLine.koreanOnly"), original: text };
  if (view?.i18n && sayText(view.i18n)) return sayPartial(view.i18n) ? { text: shown, original: text } : { text: shown };
  // 결과 한 줄을 옮기지 못했거나 조각 가운데 일부만 옮겼으면(sayPartial) 결과 글을 펼쳐 볼 수 있게 둔다.
  const summary = view && (view.tool || view.label) && view.summary ? view.summary : "";
  const dropped = summary && (!summaryText(summary, view?.summaryI18n) || (sayText(view?.summaryI18n) && sayPartial(view?.summaryI18n)));
  return dropped ? { text: shown, original: summary } : { text: shown };
};

/** 화면에 보일 줄(글만). text는 서버가 준(또는 저장된) 한국어 줄, view는 스트림에서 받은 화면용 정보. */
export const stepLineText = (text: string, view?: TStepView | null): string => {
  if (i18n.language === DEFAULT_LOCALE) return text;
  if (view?.i18n && sayText(view.i18n)) return sayText(view.i18n);
  if (view && (view.tool || view.label)) {
    const tool = toolName(view);
    const summary = view.summary ? summaryText(view.summary, view.summaryI18n) : "";
    if (summary) return i18n.t("alter:stepLine.result", { tool, summary });
    return i18n.t(view.status === "running" ? "alter:stepLine.running" : view.status === "done" ? "alter:stepLine.done" : "alter:stepLine.failed", { tool });
  }
  if (!has(words.stepMessage, text)) return hasHangul(text) ? "" : text;
  return i18n.t(`alter:stepLine.message.${words.stepMessage[text as keyof typeof words.stepMessage]}` as "alter:stepLine.message.reviewing");
};
