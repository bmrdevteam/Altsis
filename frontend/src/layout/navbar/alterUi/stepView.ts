/**
 * 생각 과정 줄(작업 중 단계 줄)을 화면 언어로 그린다.
 *
 * 줄 글은 서버가 한국어로 만들어 보내고 같은 글을 답과 함께 저장한다(backend/src/alter/core/thinkingSteps.js).
 * 줄을 묶고 접는 판별(thinkingSteps.ts)과 저장·복원은 그 한국어 글 그대로 한다. 여기서는 **그리는 자리에서만** 바꾼다.
 * - 한국어 화면: 받은 글 그대로(사전을 거치지 않는다).
 * - 다른 언어 화면, 도구 줄: 스트림 이벤트가 준 도구 id·상태(`view`)로 문장을 만든다(`alter:stepLine.*`).
 *   `view`는 화면에만 있고 저장하지 않는다. 대화를 다시 열어 `view`가 없으면 저장된 한국어 줄이 그대로 보인다.
 * - 다른 언어 화면, 단계 줄: 글 전체가 대응표(serverWords.json의 stepMessage)와 같을 때만 사전으로. 값이 낀 줄은 그대로.
 * 서버의 고정 단계 글이 대응표에 다 있는지는 backend/src/alter/tools/__tests__/panelWords.test.js가 지킨다.
 */
import i18n from "i18n";
import { DEFAULT_LOCALE } from "i18n/locale";
import { alterToolLabel } from "utils/alterToolLabel";
import words from "./serverWords.json";

export type TStepView = {
  /** 도구 id(서버 이벤트의 name) */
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
export const toolStepView = (data: { name?: string; label?: string; status?: string; summary?: string }): TStepView | undefined => {
  const status = STATUSES.find((s) => s === data?.status);
  const tool = String(data?.name || "").trim();
  const label = String(data?.label || "").trim();
  if (!status || (!tool && !label)) return undefined;
  const summary = String(data?.summary || "").trim();
  return { tool, status, ...(label ? { label } : {}), ...(summary && status !== "running" ? { summary } : {}) };
};

const toolName = (view: TStepView) =>
  view.tool === PARSE_TOOL ? i18n.t("alter:stepLine.parseTool") : view.tool ? alterToolLabel(view.tool, view.label) : view.label || i18n.t("alter:stepLine.tool");

const summaryText = (summary: string) =>
  has(words.stepSummary, summary)
    ? i18n.t(`alter:stepLine.summary.${words.stepSummary[summary as keyof typeof words.stepSummary]}` as "alter:stepLine.summary.checked")
    : summary;

/** 화면에 보일 줄. text는 서버가 준(또는 저장된) 한국어 줄, view는 스트림에서 받은 화면용 정보. */
export const stepLineText = (text: string, view?: TStepView | null): string => {
  if (i18n.language === DEFAULT_LOCALE) return text;
  if (view) {
    const tool = toolName(view);
    if (view.summary) return i18n.t("alter:stepLine.result", { tool, summary: summaryText(view.summary) });
    return i18n.t(view.status === "running" ? "alter:stepLine.running" : view.status === "done" ? "alter:stepLine.done" : "alter:stepLine.failed", { tool });
  }
  if (!has(words.stepMessage, text)) return text;
  return i18n.t(`alter:stepLine.message.${words.stepMessage[text as keyof typeof words.stepMessage]}` as "alter:stepLine.message.reviewing");
};
