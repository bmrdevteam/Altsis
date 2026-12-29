/**
 * 생각 과정 줄을 모으는 규칙(서버 alter/core/thinkingSteps.js의 foldStep과 같다).
 *
 * 도구는 "…여는 중…" 줄을 먼저 보내고, 끝나면 같은 도구의 결과 줄을 보낸다. 예전에는 두 줄을
 * 모두 쌓아서 "업무 도구 여는 중…" 다음에 "업무 도구 열기: …"가 또 남았다(2026-12-19 보고, 15단계 중 6줄이 겹침).
 * 이제 결과 줄이 같은 도구의 진행 중 줄 자리를 바꾸고, "설정 확인 중" 같은 잠깐 줄(transient)은
 * 다음 줄이 오면 빠진다.
 */

import type { TStepView } from "./stepView";

export type TThinkingStep = {
  text: string;
  /** 도구 줄의 화면용 정보(도구 id·상태). 화면에만 있고 저장하지 않는다. 판별·접기는 text로만 한다. */
  view?: TStepView;
  /** 같은 단계를 묶는 열쇠. 도구 줄은 "tool:도구이름" */
  key?: string;
  /** 진행 중 줄. 같은 열쇠의 결과 줄이 오면 그 자리를 바꾼다. */
  open?: boolean;
  /** 다음 줄이 오면 빠지는 잠깐 줄 */
  transient?: boolean;
};

/** 줄 하나를 더한다. 잠깐 줄은 빼고, 결과 줄은 같은 도구의 진행 중 줄 자리에 놓는다. */
export const foldStep = (list: TThinkingStep[], step: TThinkingStep): TThinkingStep[] => {
  const text = String(step?.text || "").trim();
  if (!text) return list;
  const next = list.filter((item) => !item.transient);
  const item: TThinkingStep = { ...step, text };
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

/** 화면에 보일 줄(작업 중에는 마지막 잠깐 줄도 보인다). */
export const shownSteps = (list: TThinkingStep[]) => list.map((item) => item.text);

/** 답과 함께 남길 줄. 잠깐 줄은 남기지 않는다. */
export const keptSteps = (list: TThinkingStep[]) =>
  list.filter((item) => !item.transient).map((item) => item.text);

/** 예전 서버가 잠깐 줄 표시 없이 보내던 문구 */
const LEGACY_TRANSIENT = new Set(["설정 확인 중...", "설정 확인 중…", "요청을 확인하는 중...", "요청을 확인하는 중…"]);

/** 도구 진행 중 줄은 활동 문구 뒤에 "…" 한 글자를 붙인다(서버 toolStepText). 단계 메시지는 대개 "..."다. */
const isToolRunningLine = (line: string) => line.endsWith("…") && !line.endsWith("...");

/** 결과 없이 실패로 끝난 도구 줄 */
export const isFailedLine = (line: string) => line.endsWith(" 실패");

/** 도구 결과 줄: "이름: 요약" 또는 "이름 완료/실패" */
const isToolResultLine = (line: string) =>
  /^[^:]{1,40}: /.test(line) || line.endsWith(" 완료") || isFailedLine(line);

/**
 * 이 고침 전에 저장된 생각 과정을 화면에서 합친다. 진행 중 줄 바로 뒤에 결과 줄이 오면 진행 중 줄을 빼고,
 * 예전 잠깐 줄도 다른 줄이 있으면 뺀다. 새로 저장한 기록에는 그런 짝이 없어 그대로 남는다.
 */
export const foldLegacyThinking = (lines: string[]) => {
  const out = lines.filter((line, index) => {
    const next = lines[index + 1];
    return !(next !== undefined && isToolRunningLine(line) && isToolResultLine(next));
  });
  const withoutTransient = out.filter((line) => !LEGACY_TRANSIENT.has(line));
  return withoutTransient.length ? withoutTransient : out;
};
