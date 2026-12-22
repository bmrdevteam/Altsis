/**
 * 편집기 문서를 저장 문자열(마크다운)로 만드는 단 하나의 길.
 *
 * 저장·비교·시험이 모두 이 함수를 쓴다. 직렬화 앞뒤 단계를 한곳에 두어야
 * 「편집기가 만든 문서는 저장했다 다시 열어도 같다」는 왕복 계약을 지킬 수 있다.
 */
import type { Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { postprocessMarkdown } from "./extensions/youtube";
import { protectSpaces } from "./protectSpaces";

type MarkdownStorage = {
  serializer?: { serialize: (doc: PMNode) => string };
};

export const serializeEditorMarkdown = (editor: Editor | null): string => {
  if (!editor || editor.isDestroyed) return "";
  const storage = (editor.storage as { markdown?: MarkdownStorage }).markdown;
  if (!storage?.serializer) return "";
  const markdown = storage.serializer.serialize(protectSpaces(editor.state.doc));
  return postprocessMarkdown(markdown);
};
