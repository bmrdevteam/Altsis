/**
 * 활동 양식 칸의 에디터. 「문서」 칸은 예전부터 있던 종류(docResponse)이고, 나머지는 파일 칸(file)에
 * `validation.editor`를 적은 것이다 — 답이 파일이라 이 값을 모르는 서버·화면에서도 파일 칸으로 열린다.
 */
import { sentenceError } from "../messages/sentences.js";

/** @returns {"document"|"sheet"|"slides"|"hwp"|"site"|"free"|string|null} 에디터로 쓰는 칸이 아니면 null */
export const editorOf = (field) => {
  if (field?.type === "docResponse") return "document";
  return (field?.type === "file" && field.validation?.editor) || null;
};

/**
 * 답이 있는 칸의 에디터를 바꾸면 이미 낸 답을 열 수 없게 되므로 막는다.
 * @param {object} rows AltSheetRow 모델
 * @param {object} form 저장돼 있던 양식
 * @param {object[]} nextFields
 */
export const assertEditorsKept = async (rows, form, nextFields) => {
  const before = new Map((form.fields || []).map((field) => [String(field._id), field]));
  const changed = nextFields.filter((field) => {
    const old = before.get(String(field._id));
    return old && editorOf(old) !== editorOf(field);
  });
  for (const field of changed) {
    const answered = await rows.exists({ form: form._id, isActive: { $ne: false }, [`data.${field._id}`]: { $nin: [null, "", []] } });
    if (answered) throw sentenceError("fieldEditorLocked", { label: field.label || "" }, { status: 409 });
  }
};
