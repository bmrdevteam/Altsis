import type { TAltFormField, TFormFileAttachment } from "types/altForm";
import { EDITOR_MODES, isSourceMode, TEditorMode, TSourceMode } from "components/editorModes/editorModes";
import { sourceModeOfName } from "components/editorModes/sources";

/**
 * 활동 양식 칸의 에디터. 양식을 만드는 사람이 하나로 고정하거나 「자유」로 두어 답하는 사람이 고르게 한다.
 * 「문서」는 예전부터 있던 종류(docResponse)이고, 나머지는 파일 칸에 validation.editor를 적은 것이다.
 * 답이 파일이라 이 값을 모르는 화면에서도 파일 칸으로 열린다. 서버 쪽 짝은 backend/src/services/fieldEditor.js.
 */
export const FIELD_EDITORS = ["document", "sheet", "slides", "hwp", "site", "free"] as const;
export type TFieldEditor = typeof FIELD_EDITORS[number];

type TField = Pick<TAltFormField, "type"> & Partial<Pick<TAltFormField, "validation" | "content" | "attachments">>;

/** 에디터로 쓰는 칸이 아니면 null */
export const editorOf = (field: TField): TFieldEditor | null => {
  if (field.type === "docResponse") return "document";
  const editor = field.type === "file" ? field.validation?.editor : null;
  return FIELD_EDITORS.includes(editor) ? editor : null;
};

/** 화면에 보일 칸 종류. 에디터 칸은 모두 「응답 문서」다. */
export const shownTypeOf = (field: TField): TAltFormField["type"] => (editorOf(field) ? "docResponse" : field.type);

/** 답하는 사람이 고를 수 있는 모드 */
export const modesOf = (editor: TFieldEditor): TEditorMode[] => (editor === "free" ? [...EDITOR_MODES] : [editor]);

/** 답하는 사람이 받아서 시작할 원본: 그 모드를 쓰는 칸의 첫 파일(시트면 엑셀, 발표면 파워포인트, 한글이면 한글 파일, 홈페이지면 HTML) */
export const startOf = (field: TField, mode: TSourceMode): TFormFileAttachment | null => {
  const editor = editorOf(field);
  if (!editor || !modesOf(editor).includes(mode)) return null;
  return (field.attachments || []).find((file) => sourceModeOfName(file.originalName) === mode) ?? null;
};

/** 시작 원본을 가진 모드들 */
export const startModesOf = (field: TField): TSourceMode[] => {
  const editor = editorOf(field);
  return editor ? modesOf(editor).filter(isSourceMode).filter((mode) => startOf(field, mode)) : [];
};

/** 시작 원본을 뺀 참고 자료 */
export const extraFilesOf = (field: TField): TFormFileAttachment[] => {
  const starts = startModesOf(field).map((mode) => startOf(field, mode));
  return (field.attachments || []).filter((file) => !starts.includes(file));
};

export const withoutEditor = (validation: TAltFormField["validation"]): TAltFormField["validation"] => {
  if (!validation?.editor) return validation;
  const { editor: _editor, ...rest } = validation;
  return rest;
};

/** 에디터를 바꾸면 쓸 곳이 없어지는 템플릿이 있는가. 있으면 그 칸은 두고 새 칸을 만든다. */
export const losesTemplate = (field: TField, next: TFieldEditor): boolean => {
  const modes = modesOf(next);
  return (!!field.content?.trim() && !modes.includes("document")) || startModesOf(field).some((mode) => !modes.includes(mode));
};

/** 칸을 이 에디터로 만드는 값 */
export const editorPatch = (field: TField, next: TFieldEditor): Partial<TAltFormField> => ({
  type: next === "document" ? "docResponse" : "file",
  validation: next === "document" ? withoutEditor(field.validation) : { ...field.validation, editor: next },
  content: field.content ?? "",
});
