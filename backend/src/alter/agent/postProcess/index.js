/**
 * 단계 실행과 기록(#875). 단계마다 이름·소요 시간·모델 호출 수·오류를 남긴다(사용자 글 없음).
 */
import { logger } from "../../../log/logger.js";

export { POST_STEPS, FINAL_TEXT_STEP } from "./steps.js";

/**
 * 이번 턴의 단계 기록. 줄마다 { name, needsModel, at(턴 시작부터 ms), ms, modelCalls, error?, skipped? }.
 * modelCalls()는 지금까지 이 턴에서 부른 모델 호출 수를 돌려준다.
 * onError(name)는 단계가 실패해 기록을 마친 뒤 부른다(턴 기록이 실패한 턴도 남기게, agent/turnTrace.js).
 * @param {() => number} modelCalls
 * @param {{ onError?: (name: string) => void }} [hooks]
 */
export const createStageTrace = (modelCalls = () => 0, { onError } = {}) => {
  const turnStarted = Date.now();
  const stages = [];
  // 지금 도는 단계 이름(안쪽 단계가 앞). 모델 호출 비용을 단계별로 적는 데 쓴다(agent/turnCost.js).
  const running = [];
  /**
   * @template T
   * @param {string} name
   * @param {() => Promise<T> | T} fn
   * @param {{ needsModel?: boolean }} [meta]
   * @returns {Promise<T>}
   */
  const run = async (name, fn, { needsModel = false } = {}) => {
    const started = Date.now();
    const callsBefore = modelCalls();
    const row = { name, needsModel, at: started - turnStarted, ms: 0, modelCalls: 0 };
    stages.push(row);
    running.push(name);
    try {
      return await fn();
    } catch (err) {
      row.error = String(err?.code || err?.name || "Error");
      logger.error(`alter agent stage ${name} failed: ${row.error}`);
      throw err;
    } finally {
      running.splice(running.lastIndexOf(name), 1);
      row.ms = Date.now() - started;
      row.modelCalls = modelCalls() - callsBefore;
      if (row.error && typeof onError === "function") onError(name);
    }
  };
  /** 붙지 않은 단계도 이름을 남겨 순서를 볼 수 있게 한다. */
  const skip = (name, { needsModel = false } = {}) => {
    stages.push({ name, needsModel, at: Date.now() - turnStarted, ms: 0, modelCalls: 0, skipped: true });
  };
  return { stages, run, skip, active: () => running[running.length - 1] || "" };
};

/** 사용자에게 가는 글: 마지막 글이 정해졌으면 그것, 아니면 답과 초안. */
const writtenOf = ({ text, result }) => ({ answer: String(text || result?.text || ""), draft: String(result?.draft?.content || "") });

/**
 * 단계 목록을 차례로 돌린다. 각 단계는 (state, env) => state.
 * 측정에서는 단계가 답과 초안을 어떻게 바꿨는지 알린다(ctx.deps.onStepChange, eval/live/stepChanges.js). 실제 턴에는 그 칸이 없다.
 * @param {{ name: string, needsModel: boolean, applies?: Function, run: Function }[]} steps
 */
export const runSteps = async (steps, state, env, trace) => {
  let current = state;
  const watch = env.ctx?.deps?.onStepChange;
  for (const step of steps) {
    if (step.applies && !step.applies(current, env)) {
      trace.skip(step.name, { needsModel: step.needsModel });
      continue;
    }
    const before = watch && writtenOf(current);
    current = await trace.run(step.name, () => step.run(current, env), { needsModel: step.needsModel });
    if (watch) watch({ step: step.name, needsModel: Boolean(step.needsModel), before, after: writtenOf(current) });
  }
  return current;
};
