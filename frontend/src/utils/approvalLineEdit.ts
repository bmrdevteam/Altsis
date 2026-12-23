import i18n from "i18n";
import type { TApprovalApprover, TApprovalValueV2 } from "./approvalLine";

/** 결재선 수정 기록 한 건 (서버 approvalLineEdit.js와 같은 모양) */
export type TLineEditPerson = { userId: string; userName: string };

export type TLineEditEntry = TLineEditPerson & {
  stepIndex: number;
  added: TLineEditPerson[];
  removed: TLineEditPerson[];
  editedAt?: string;
};

/** 수정 중인 다음 단계 한 칸. fromIndex가 있으면 원래 있던 단계다. */
export type TLineEditDraftStep = {
  key: string;
  fromIndex?: number;
  approver?: TApprovalApprover;
  label: string;
  fixed: boolean;
};

export type TLineEditRequestStep =
  | { fromIndex: number }
  | { approver: TApprovalApprover };

/** 지금 단계 다음에 오는 단계들을 수정용 목록으로 만든다. */
export function laterStepsDraft(value: TApprovalValueV2): TLineEditDraftStep[] {
  const idx = value.currentStep;
  return value.steps.slice(idx + 1).map((step, i) => ({
    key: `step-${idx + 1 + i}`,
    fromIndex: idx + 1 + i,
    approver: step.approver,
    label: step.label,
    fixed: step.mode === "fixed",
  }));
}

/** 새 승인자는 맨 뒤의 고정 단계(예: 교장 결재) 바로 앞에 넣는다. */
export function addDraftStep(
  draft: TLineEditDraftStep[],
  approver: TApprovalApprover,
  key: string
): TLineEditDraftStep[] {
  let at = draft.length;
  while (at > 0 && draft[at - 1].fixed) at -= 1;
  const added: TLineEditDraftStep = { key, approver, label: "", fixed: false };
  return [...draft.slice(0, at), added, ...draft.slice(at)];
}

/** 고정 단계는 뺄 수 없다. */
export function removeDraftStep(
  draft: TLineEditDraftStep[],
  index: number
): TLineEditDraftStep[] {
  if (!draft[index] || draft[index].fixed) return draft;
  return draft.filter((_, i) => i !== index);
}

/** 한 칸 위·아래로 옮긴다. 고정 단계끼리는 순서를 바꾸지 않는다. */
export function canMoveDraftStep(
  draft: TLineEditDraftStep[],
  index: number,
  delta: -1 | 1
): boolean {
  const other = index + delta;
  if (!draft[index] || !draft[other]) return false;
  return !(draft[index].fixed && draft[other].fixed);
}

export function moveDraftStep(
  draft: TLineEditDraftStep[],
  index: number,
  delta: -1 | 1
): TLineEditDraftStep[] {
  if (!canMoveDraftStep(draft, index, delta)) return draft;
  const next = [...draft];
  [next[index], next[index + delta]] = [next[index + delta], next[index]];
  return next;
}

export function lineEditPayload(
  draft: TLineEditDraftStep[]
): TLineEditRequestStep[] {
  return draft.flatMap((step): TLineEditRequestStep[] => {
    if (typeof step.fromIndex === "number") return [{ fromIndex: step.fromIndex }];
    return step.approver ? [{ approver: step.approver }] : [];
  });
}

export function isDraftChanged(
  value: TApprovalValueV2,
  draft: TLineEditDraftStep[]
): boolean {
  const later = value.steps.length - value.currentStep - 1;
  if (draft.length !== later) return true;
  return draft.some((step, i) => step.fromIndex !== value.currentStep + 1 + i);
}

/** 저장된 수정 기록. 모양이 어긋난 항목은 뺀다. */
export function readLineEdits(value: unknown): TLineEditEntry[] {
  const raw = (value as { lineEdits?: unknown } | null)?.lineEdits;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (e): e is TLineEditEntry =>
      !!e && typeof e === "object" && Array.isArray(e.added) && Array.isArray(e.removed)
  );
}

const names = (people: TLineEditPerson[]) =>
  people.map((p) => p.userName || p.userId).join(", ");

/** "김선생님이 결재라인을 바꿨습니다. 추가: 박선생 · 제외: 이선생" */
export function lineEditSummary(entry: TLineEditEntry): string {
  const who = entry.userName || entry.userId;
  const added = names(entry.added);
  const removed = names(entry.removed);
  if (entry.added.length && entry.removed.length) return i18n.t("common:lineEdit.both", { who, added, removed });
  if (entry.added.length) return i18n.t("common:lineEdit.added", { who, added });
  if (entry.removed.length) return i18n.t("common:lineEdit.removed", { who, removed });
  return i18n.t("common:lineEdit.order", { who });
}
