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

/**
 * 편집기가 스스로 붙인 끝 빈 문단을 뗀다.
 *
 * 목록·표·코드 블록으로 끝나는 문서는 그 아래에 글을 이어 쓸 수 있게 편집기가 빈 문단을 붙인다.
 * 이것이 저장되면 아무 데나 한 글자만 고쳐도 문서 끝에 빈 문단이 생긴다. 사용자가 문단 뒤에
 * 일부러 넣은 빈 줄(앞 블록이 문단)은 그대로 둔다.
 */
export const dropEditorTrailingParagraph = (doc: PMNode): PMNode => {
  const last = doc.lastChild;
  if (!last || doc.childCount < 2) return doc;
  if (last.type.name !== "paragraph" || last.content.size > 0) return doc;
  if (!last.sameMarkup(last.type.create())) return doc;
  if (doc.child(doc.childCount - 2).type.name === "paragraph") return doc;
  return doc.cut(0, doc.content.size - last.nodeSize);
};

export const serializeEditorMarkdown = (editor: Editor | null): string => {
  if (!editor || editor.isDestroyed) return "";
  const storage = (editor.storage as { markdown?: MarkdownStorage }).markdown;
  if (!storage?.serializer) return "";
  const markdown = storage.serializer.serialize(
    protectSpaces(dropEditorTrailingParagraph(editor.state.doc))
  );
  return postprocessMarkdown(markdown);
};
