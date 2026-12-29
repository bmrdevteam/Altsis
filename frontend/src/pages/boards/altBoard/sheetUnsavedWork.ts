import type { TGradeDraft } from "./FieldAssessmentInline";

/**
 * 기록(시트) 문서 보기의 저장하지 않은 채점·편집(#2612).
 * 응답을 넘기면 채점 초안을 새 응답 값으로 다시 채워, 쓰던 점수와 코멘트가 묻지 않고 사라졌다.
 */
type TAssessment = { byField?: Record<string, any>; final?: { comment?: string } } | undefined;

/** 저장된 채점에서 화면의 채점 초안을 만든다. */
export const gradeDraftFromAssessment = (a: TAssessment): TGradeDraft => {
  const byField: TGradeDraft["byField"] = {};
  for (const [fid, g] of Object.entries(a?.byField || {})) {
    const byRubric: Record<string, { levelId?: string; comment?: string }> = {};
    for (const [rid, rg] of Object.entries((g as any).byRubric || {})) byRubric[rid] = { levelId: (rg as any).levelId, comment: (rg as any).comment };
    byField[fid] = { score: g.score, levelId: g.levelId, comment: g.comment, byRubric: Object.keys(byRubric).length ? byRubric : undefined };
  }
  return { byField, final: { comment: a?.final?.comment } };
};

const norm = (d: TGradeDraft) => JSON.stringify(d, (_k, v) => (v === "" ? undefined : v));

/** 저장된 채점과 다른가. */
export const gradeDraftDirty = (draft: TGradeDraft, saved: TAssessment) => norm(draft) !== norm(gradeDraftFromAssessment(saved));

/** 저장할 채점 패치. 칸을 지운 점수는 null로 보내 서버가 비운다(빈 값은 요청에서 빠져 앞 점수가 되살아났다). */
export const gradePatchFromDraft = (draft: TGradeDraft, saved: TAssessment) => {
  const byField: Record<string, any> = { ...draft.byField };
  for (const [fid, g] of Object.entries(saved?.byField || {})) {
    if (g?.score != null && byField[fid] && byField[fid].score === undefined) byField[fid] = { ...byField[fid], score: null };
  }
  return { byField, final: draft.final };
};

/** 문서 편집 칸이 연 값과 다른가. */
export const docEditDirty = (editingRowId: string | null, editData: Record<string, any>, row?: { _id: string; data?: Record<string, any> } | null) =>
  !!editingRowId && !!row && row._id === editingRowId && JSON.stringify(editData) !== JSON.stringify(row.data || {});
