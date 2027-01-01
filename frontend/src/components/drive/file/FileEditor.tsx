/** 파일을 고치는 칸. 형식마다 다른 편집기를 한 손잡이(read)로 쓴다. */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import i18n from "i18n";
import { isSourceMode, TSourceMode } from "components/editorModes/editorModes";
import { RibbonHostProvider } from "components/editorRibbon/ribbonHost";
import SourceEditor, { TSourceHandle } from "components/editorModes/SourceEditor";
import MarkdownEditor from "components/markdown/MarkdownEditor";
import { imageData } from "components/sitePage/siteImages";
import type { TFileMode } from "../driveKinds";
import { TContent } from "./fileContent";
import style from "./driveFile.module.scss";

export type TFileHandle = {
  read: () => Promise<TContent>;
  /** 문서·글: 지금 글과, 그것을 바꾸는 일(Alter의 초안) */
  text?: () => string;
  write?: (next: string) => void;
  /** 시트·발표·홈페이지의 고치는 칸 */
  source?: () => TSourceHandle | null;
};

type Props = {
  mode: TFileMode;
  content: TContent;
  title: string;
  onEdit: () => void;
  onTakeBack?: (edits: number) => void;
  /** 고친 채로 칸이 사라질 때 마지막 내용 */
  onClose: (content: TContent) => void;
};

type TextProps = Omit<Props, "mode"> & { mode: Exclude<TFileMode, TSourceMode> };

const TextEditor = forwardRef<TFileHandle, TextProps>(({ mode, content, title, onEdit, onClose }, ref) => {
  const [text, setText] = useState(content as string);
  const latest = useRef(text);
  const edited = useRef(false);
  const closing = useRef(onClose);
  closing.current = onClose;
  useEffect(
    () => () => {
      if (edited.current) closing.current(latest.current);
    },
    [],
  );

  const change = (next: string) => {
    latest.current = next;
    setText(next);
  };
  const markEdited = () => {
    edited.current = true;
    onEdit();
  };
  useImperativeHandle(ref, () => ({
    read: async () => latest.current,
    text: () => latest.current,
    write: (next) => {
      change(next);
      markEdited();
    },
  }));

  return (
    <div className={mode === "document" ? style.documentEditor : style.textEditor}>
      {mode === "document" ? (
        <MarkdownEditor
          value={text}
          onChange={change}
          onUserEdit={markEdited}
          // 그림은 따로 올리지 않고 문서 안에 담는다. 파일 하나로 끝나야 내려받거나 복제할 때 빠지지 않는다.
          onImageUpload={(file) =>
            imageData(file).catch((error) => {
              console.error(error);
              alert(i18n.t("editor:site.imageFailed"));
              return null;
            })
          }
          title={title}
          pageViewDefault
          voice
          fill
        />
      ) : (
        <textarea
          className={style.plainInput}
          aria-label={title}
          spellCheck={false}
          value={text}
          onChange={(event) => {
            change(event.target.value);
            markEdited();
          }}
        />
      )}
    </div>
  );
});
TextEditor.displayName = "TextEditor";

const FileEditor = forwardRef<TFileHandle, Props>(({ mode, ...props }, ref) => {
  const source = useRef<TSourceHandle>(null);
  const text = useRef<TFileHandle>(null);
  useImperativeHandle(ref, () => ({
    read: async () => {
      const editor = source.current ?? text.current;
      if (!editor) throw new Error("EDITOR_NOT_READY");
      return editor.read();
    },
    text: () => text.current?.text?.() ?? "",
    write: (next) => text.current?.write?.(next),
    source: () => source.current,
  }), []);
  if (!isSourceMode(mode)) return <TextEditor ref={text} mode={mode} {...props} />;
  return (
    <RibbonHostProvider value={{ title: props.title.replace(/\.[^.]+$/, "") }}>
      <SourceEditor ref={source} mode={mode} content={props.content} className={style.sourceEditor} focusOnOpen onEdit={props.onEdit} onTakeBack={props.onTakeBack} onClose={props.onClose} />
    </RibbonHostProvider>
  );
});
FileEditor.displayName = "FileEditor";

export default FileEditor;
