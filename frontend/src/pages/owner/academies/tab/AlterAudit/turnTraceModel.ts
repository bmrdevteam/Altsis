/**
 * 턴 기록(#875) 요약. 에이전트 한 턴마다 남은 단계 요약과 적용된 턴 노트 id를 모아
 * 어느 단계가 오래 걸리거나 실패하는지, 어떤 노트가 자주 붙는지 보인다. 소유자 화면에서만 쓴다.
 */
import i18n from "i18n";
import { TAlterAuditRecord, TAlterAuditStage } from "types/alterAudits";

/** 턴 결과 코드(백엔드 turnOutcomeCode). 화면 말은 사전 owner:trace.outcome.*에서 찾고, 모르는 코드는 그대로 보인다. */
export const OUTCOMES = ["TURN_OK", "STAGE_FAILED", "STOP_SAME_CALL", "STOP_ALL_FAILED", "STOP_STEP_LIMIT"] as const;
type TOutcome = (typeof OUTCOMES)[number];

export const outcomeLabel = (code?: string) =>
  code && (OUTCOMES as readonly string[]).includes(code)
    ? i18n.t(`owner:trace.outcome.${code as TOutcome}` as const)
    : code || "-";

export type TStageSummary = {
  name: string;
  /** 이 단계가 실제로 돈 턴 수(건너뛴 턴은 skipped에만 센다). */
  turns: number;
  avgMs: number;
  maxMs: number;
  modelCalls: number;
  errors: number;
  skipped: number;
};

const stagesOf = (row: TAlterAuditRecord): TAlterAuditStage[] =>
  Array.isArray(row.stages) ? row.stages.filter((stage) => stage && stage.name) : [];

/** 단계별 합계. 턴 안의 평균 시작 위치 순으로 늘어놓아 흐름 순서대로 읽힌다. */
export const summarizeStages = (records: TAlterAuditRecord[]): TStageSummary[] => {
  const byName = new Map<string, TStageSummary & { totalMs: number; totalAt: number; seen: number }>();
  for (const row of records) {
    for (const stage of stagesOf(row)) {
      const acc =
        byName.get(stage.name) ||
        { name: stage.name, turns: 0, avgMs: 0, maxMs: 0, modelCalls: 0, errors: 0, skipped: 0, totalMs: 0, totalAt: 0, seen: 0 };
      acc.seen += 1;
      acc.totalAt += Number(stage.at) || 0;
      if (stage.skipped) acc.skipped += 1;
      else {
        const ms = Number(stage.ms) || 0;
        acc.turns += 1;
        acc.totalMs += ms;
        acc.maxMs = Math.max(acc.maxMs, ms);
        acc.modelCalls += Number(stage.modelCalls) || 0;
        if (stage.error) acc.errors += 1;
      }
      byName.set(stage.name, acc);
    }
  }
  return Array.from(byName.values())
    .map((acc) => ({
      order: acc.totalAt / acc.seen,
      summary: {
        name: acc.name,
        turns: acc.turns,
        avgMs: acc.turns ? Math.round(acc.totalMs / acc.turns) : 0,
        maxMs: acc.maxMs,
        modelCalls: acc.modelCalls,
        errors: acc.errors,
        skipped: acc.skipped,
      },
    }))
    .sort((a, b) => a.order - b.order || a.summary.name.localeCompare(b.summary.name))
    .map((one) => one.summary);
};

export type TNoteSummary = { id: string; turns: number; when: string };

/** 노트별로 붙은 턴 수. 많이 붙은 노트가 먼저 온다. when은 노트가 붙는 조건(서버 noteWhen). */
export const summarizeNotes = (
  records: TAlterAuditRecord[],
  noteWhen: Record<string, string> = {},
): TNoteSummary[] => {
  const counts = new Map<string, number>();
  for (const row of records) {
    const ids = Array.isArray(row.noteIds) ? row.noteIds : [];
    for (const id of ids.filter((one, index) => ids.indexOf(one) === index)) {
      if (id) counts.set(id, (counts.get(id) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([id, turns]) => ({ id, turns, when: noteWhen[id] || "" }))
    .sort((a, b) => b.turns - a.turns || a.id.localeCompare(b.id));
};

/** 턴 결과별 턴 수. 많은 결과가 먼저 온다. */
export const summarizeOutcomes = (records: TAlterAuditRecord[]) => {
  const counts = new Map<string, number>();
  for (const row of records) {
    const code = row.reasonCode || "";
    counts.set(code, (counts.get(code) || 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([code, turns]) => ({ code, label: outcomeLabel(code), turns }))
    .sort((a, b) => b.turns - a.turns || a.code.localeCompare(b.code));
};

/** 한 턴의 단계 흐름을 한 줄로: 「preload 12ms · loop 840ms(모델 1) · final-text 실패」. 건너뛴 단계는 뺀다. */
export const stageLine = (stages: TAlterAuditStage[] = []) =>
  stages
    .filter((stage) => stage && stage.name && !stage.skipped)
    .map((stage) => {
      if (stage.error) return i18n.t("owner:trace.stageFailed", { name: stage.name, error: stage.error });
      const calls = Number(stage.modelCalls) || 0;
      return `${stage.name} ${Number(stage.ms) || 0}ms${calls ? i18n.t("owner:trace.modelN", { n: calls }) : ""}`;
    })
    .join(" · ");

/** 밀리초를 읽기 쉬운 말로: 950 → 「950ms」, 1830 → 「1.8초」. */
export const formatMs = (ms: number) => (ms >= 1000 ? i18n.t("owner:trace.seconds", { n: (ms / 1000).toFixed(1) }) : `${Math.round(ms)}ms`);
