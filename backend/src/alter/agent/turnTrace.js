/**
 * 턴 기록(#875). 이번 턴의 단계 기록(이름·시작·소요·모델 호출 수·오류)과 붙은 턴 노트 id를
 * 감사 로그에 한 줄(decision "trace")로 남긴다. 사용자 글·모델 글·학생 정보는 싣지 않는다.
 * 감사 화면은 소유자가 「턴 기록」을 고를 때만 이 줄을 읽고, 호출·거절 통계에는 넣지 않는다.
 * 단계가 실패해 턴이 끝나도 그 단계까지의 기록을 남긴다(한 턴에 한 줄).
 */
import { recordSkillAudit } from "../skills/auditPort.js";
import { createStageTrace } from "./postProcess/index.js";
import { cleanProbe } from "../core/turnProbe.js";

export { createTurnProbe } from "../core/turnProbe.js";

/** 턴이 어떻게 끝났는가. 실패한 단계 > 고리 멈춤 규칙(core/loopStop.js) > 정상. */
export const turnOutcomeCode = ({ failed, stop } = {}) => {
  if (failed) return "STAGE_FAILED";
  if (stop?.rule) return `STOP_${String(stop.rule).toUpperCase()}`;
  return "TURN_OK";
};

/** 감사 기록 한 줄. 쓰는 쪽(services/alterAudit.js toAuditRecord)이 길이와 모양을 다시 줄인다. */
export const turnTraceEntry = ({ ctx, skillGate, mode, stages, noteIds, stop, failed, tokens, probe }) => ({
  academyId: ctx?.academyId,
  userId: String(ctx?.user?._id || ""),
  role: skillGate?.actor?.role || "",
  skillId: "agent",
  // 어느 러너의 턴인가(chat, schedule, event, skill).
  kind: String(mode || ""),
  decision: "trace",
  reasonCode: turnOutcomeCode({ failed, stop }),
  conversationId: ctx?.conversationId || "",
  ...(Number.isFinite(Number(tokens?.totalTokens)) ? { costEstimate: Number(tokens.totalTokens) } : {}),
  stages,
  noteIds,
  // 턴 살핌(core/turnProbe.js): 앞 문서·도구·끊김·초안 출처. 구조만 있고 글은 없다.
  ...(cleanProbe(probe) ? { probe: cleanProbe(probe) } : {}),
});

/**
 * 턴마다 하나. stages는 createStageTrace 그대로이고, notes()로 붙은 노트를, record()로 끝을 알린다.
 * 실패한 단계가 있으면 그때 바로 남기고, 뒤의 record()는 다시 쓰지 않는다.
 */
export const createTurnTracer = ({ ctx, skillGate, mode, modelCalls, tokens, record = recordSkillAudit }) => {
  let noteIds = [];
  let written = false;
  let stages = null;
  const write = (extra = {}) => {
    if (written) return;
    written = true;
    record(turnTraceEntry({ ctx, skillGate, mode, stages: stages.stages, noteIds, tokens: tokens?.(), ...extra }));
  };
  stages = createStageTrace(modelCalls, { onError: (name) => write({ failed: name }) });
  return {
    stages,
    notes: (applied) => {
      noteIds = (applied || []).map((note) => note.id);
    },
    record: (extra) => write(extra),
  };
};
