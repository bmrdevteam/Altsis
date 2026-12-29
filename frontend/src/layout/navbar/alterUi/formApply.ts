import { notice, noticeHistory } from "./localNotice";

export type FormApplyDraft = {
  confirmationId?: string;
  writeMode?: string;
  formType?: string;
  title?: string;
  blocks?: object[];
};

export type FormCreateBody = {
  type: "syllabus" | "timetable" | "print";
  title: string;
  data: object[];
};

const FORM_TYPES = new Set(["syllabus", "timetable", "print"]);

/** Body for POST /api/forms. Nothing here is saved until a confirmation succeeds. */
export const formCreateBody = (draft: FormApplyDraft): FormCreateBody => {
  const raw = String(draft?.formType || "");
  const type = FORM_TYPES.has(raw) ? (raw as FormCreateBody["type"]) : "timetable";
  const title = String(draft?.title || "").trim().slice(0, 80) || "양식 초안";
  return {
    type,
    title,
    data: Array.isArray(draft?.blocks) ? draft.blocks : [],
  };
};

/** 열린 양식 편집기. formId가 있고 블록이 있으면 이미 저장된 양식이 열려 있다. */
export type OpenFormEditor = { formId?: string; blockCount?: number };

/** 반영하지 않는 까닭. 글(message)은 대화 기록용 한국어, 화면은 notice로 그린다(localNotice). */
const refused = (kind: "needConfirm" | "openFormFirst") => {
  const why = notice(kind);
  return { ok: false as const, message: noticeHistory([why]), notice: why };
};

/**
 * Apply is refused until a confirmation id exists.
 * An open editor receives the draft. Otherwise a new form is created from blocks.
 * 새로 쓴 초안(create)은 이미 저장된 양식이 열린 편집기에 넣지 않고 새 양식으로 만든다.
 * 넣으면 저장할 때 원래 양식이 초안으로 덮어써져 사라졌다(#726: 「생활기록부」 출력 양식 소실).
 */
export const formApplyPlan = (draft: FormApplyDraft, editor: boolean | OpenFormEditor) => {
  if (!draft?.confirmationId) {
    return refused("needConfirm");
  }
  const open = typeof editor === "object" && editor !== null;
  const savedFormOpen = open && !!editor.formId && Number(editor.blockCount || 0) > 0;
  const blocksReady = Array.isArray(draft.blocks) && draft.blocks.length > 0;
  if (savedFormOpen && draft.writeMode !== "refine" && blocksReady) {
    return { ok: true as const, target: "create" as const, body: formCreateBody(draft), keptOpen: true as const };
  }
  if (editor) return { ok: true as const, target: "editor" as const };
  const blocks = Array.isArray(draft.blocks) ? draft.blocks : [];
  if (draft.writeMode === "refine" || blocks.length === 0) {
    return refused("openFormFirst");
  }
  return { ok: true as const, target: "create" as const, body: formCreateBody(draft), keptOpen: false as const };
};
