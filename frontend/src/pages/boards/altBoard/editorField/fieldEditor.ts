import type { TAltFormField, TFormFileAttachment } from "types/altForm";
import type { TEditorMode } from "components/sheetBook/editorModes";
import { isXlsxName } from "components/sheetBook/bookFile";

/**
 * 활동 양식 칸의 에디터. 양식을 만드는 사람이 하나로 고정하거나 「자유」로 두어 답하는 사람이 고르게 한다.
 * 「문서」는 예전부터 있던 종류(docResponse)이고, 시트·자유 칸은 파일 칸에 validation.editor를 적은 것이다.
 * 답이 파일이라 이 값을 모르는 화면에서도 파일 칸으로 열린다. 서버 쪽 짝은 backend/src/services/fieldEditor.js.
 */
export const FIELD_EDITORS = ["document", "sheet", "free"] as const;
export type TFieldEditor = typeof FIELD_EDITORS[number];

type TField = Pick<TAltFormField, "type"> & Partial<Pick<TAltFormField, "validation" | "content" | "attachments">>;

/** 에디터로 쓰는 칸이 아니면 null */
export const editorOf = (field: TField): TFieldEditor | null => {
  if (field.type === "docResponse") return "document";
  const editor = field.type === "file" ? field.validation?.editor : null;
  return FIELD_EDITORS.includes(editor) ? editor : null;
};

/** 화면에 보일 칸 종류. 시트·자유 칸도 「응답 문서」다. */
export const shownTypeOf = (field: TField): TAltFormField["type"] => (editorOf(field) ? "docResponse" : field.type);

/** 답하는 사람이 고를 수 있는 모드 */
export const modesOf = (editor: TFieldEditor): TEditorMode[] => (editor === "free" ? ["document", "sheet"] : [editor]);

/** 시작 시트: 시트를 쓰는 칸의 첫 엑셀 파일 */
export const sheetStartOf = (field: TField): TFormFileAttachment | null => {
  const editor = editorOf(field);
  if (!editor || editor === "document") return null;
  return (field.attachments || []).find((file) => isXlsxName(file.originalName)) ?? null;
};

/** 시작 시트를 뺀 참고 자료 */
export const extraFilesOf = (field: TField): TFormFileAttachment[] => {
  const start = sheetStartOf(field);
  return (field.attachments || []).filter((file) => file !== start);
};

export const withoutEditor = (validation: TAltFormField["validation"]): TAltFormField["validation"] => {
  if (!validation?.editor) return validation;
  const { editor: _editor, ...rest } = validation;
  return rest;
};

/** 에디터를 바꾸면 쓸 곳이 없어지는 템플릿이 있는가. 있으면 그 칸은 두고 새 칸을 만든다. */
export const losesTemplate = (field: TField, next: TFieldEditor): boolean => {
  const modes = modesOf(next);
  return (!!field.content?.trim() && !modes.includes("document")) || (!!sheetStartOf(field) && !modes.includes("sheet"));
};

/** 칸을 이 에디터로 만드는 값 */
export const editorPatch = (field: TField, next: TFieldEditor): Partial<TAltFormField> => ({
  type: next === "document" ? "docResponse" : "file",
  validation: next === "document" ? withoutEditor(field.validation) : { ...field.validation, editor: next },
  content: field.content ?? "",
});
