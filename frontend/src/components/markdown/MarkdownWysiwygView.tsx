import { useEffect, useRef } from "react";
import type { AnyExtension } from "@tiptap/core";
import { useEditor, EditorContent } from "@tiptap/react";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import { transformSpecialNodes } from "./extensions/youtube";
import { prepareReadonlyMarkdown } from "./prepareReadonlyMarkdown";
import style from "./markdown.module.scss";
import "katex/dist/katex.min.css";

type Props = {
  content: string;
  className?: string;
  /** 거짓이면 HTML 앱 블록을 실행하지 않고 코드로 보인다 */
  runApps?: boolean;
  /** 그 화면에서만 쓰는 노드. 처음 준 것을 끝까지 쓴다 */
  extraExtensions?: AnyExtension[];
};

/**
 * MarkdownEditor와 같은 TipTap 스키마·표 NodeView로 문서를 읽기 전용 렌더한다.
 * 기안문처럼 표 너비가 편집 화면과 같아야 하는 결과 화면에 쓴다.
 */
const MarkdownWysiwygView = ({ content, className, runApps = true, extraExtensions }: Props) => {
  const repaired = prepareReadonlyMarkdown(content || "");
  const lastContentRef = useRef(repaired);

  const editor = useEditor({
    editable: false,
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    extensions: createMarkdownExtensions({ editable: false, runApps, extraExtensions }),
    content: repaired,
    editorProps: {
      attributes: {
        tabindex: "-1",
        "aria-readonly": "true",
      },
    },
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    transformSpecialNodes(editor);
  }, [editor]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const next = prepareReadonlyMarkdown(content || "");
    if (next === lastContentRef.current) return;
    lastContentRef.current = next;
    editor.commands.setContent(next);
    transformSpecialNodes(editor);
  }, [content, editor]);

  return (
    <div
      className={`${style.tiptapContent} ${style.tiptapReadonly}${
        className ? ` ${className}` : ""
      }`}
    >
      <EditorContent editor={editor} />
    </div>
  );
};

export default MarkdownWysiwygView;
