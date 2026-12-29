import type {
  TAlterAssessmentGradeContext,
  TAlterAssessmentGradeRow,
} from "contexts/alterContext";

/** 에이전트에 보낼 채점 시트 행 수 상한(채점 스킬 한 번의 상한과 맞춘다). */
export const AGENT_GRADING_MAX_ROWS = 60;

export type TAgentGradingContext = {
  formId: string;
  formTitle: string;
  rows: {
    rowId: string;
    name: string;
    finalized: boolean;
    empty: boolean;
  }[];
  currentDrafts: Record<string, TAlterAssessmentGradeRow["currentDraft"]>;
};

/**
 * 평가 채점 화면에서 에이전트가 "엄다은 학생 채점"을 할 수 있게, 시트의 응답 id·학생 이름을 함께 보낸다.
 * (예전 채점 모드는 패널에서 학생을 골라 id를 보냈는데, 에이전트로 합친 뒤에는 보내는 곳이 없었다.)
 */
export const gradingContextForAgent = (
  gradeCtx: TAlterAssessmentGradeContext | undefined,
  rows: TAlterAssessmentGradeRow[] | undefined
): TAgentGradingContext | null => {
  if (!gradeCtx?.formId) return null;
  const list = (rows || []).filter((r) => r.rowId).slice(0, AGENT_GRADING_MAX_ROWS);
  const currentDrafts: TAgentGradingContext["currentDrafts"] = {};
  for (const r of list) {
    if (!r.finalized && r.currentDraft) currentDrafts[r.rowId] = r.currentDraft;
  }
  return {
    formId: gradeCtx.formId,
    formTitle: gradeCtx.formTitle || "",
    rows: list.map((r) => ({
      rowId: r.rowId,
      name: r.respondentName || "",
      finalized: !!r.finalized,
      empty: !!r.empty,
    })),
    currentDrafts,
  };
};
