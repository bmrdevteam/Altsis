import type { Editor } from "@tiptap/react";
import { NodeSelection } from "@tiptap/pm/state";

/** 커서가 놓인 자리의 도구 탭. 표 안의 이미지를 고르면 이미지가 먼저다. */
export type EditorContext = "image" | "table" | null;

export const editorContextOf = (editor: Editor): EditorContext => {
  const { selection } = editor.state;
  if (selection instanceof NodeSelection && selection.node.type.name === "image") return "image";
  return editor.isActive("table") ? "table" : null;
};
