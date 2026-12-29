import type { Ref } from "react";
import type { TSourceMode } from "components/editorModes/editorModes";
import SourceEditor, { TSourceHandle } from "components/editorModes/SourceEditor";
import SourceFile from "components/editorModes/SourceFile";
import type { TSourceContent } from "components/editorModes/sources";
import type { TOpenedSource } from "./usePostMode";
import style from "./postMode.module.scss";

type Props = {
  mode: TSourceMode;
  opened: TOpenedSource;
  editorRef: Ref<TSourceHandle>;
  onEdit: () => void;
  /** 파일을 받는 길에 고치면 사라지는 것을 살핀다 */
  openFile: (mode: TSourceMode, file: { key: string; load: () => Promise<ArrayBuffer> }) => Promise<ArrayBuffer>;
  /** 고친 뒤 칸이 사라질 때의 마지막 내용 */
  onClose: (content: TSourceContent) => void;
};

/** 문서 쓰기 화면에서 원본 파일을 고치는 칸 */
const PostSourcePane = ({ mode, opened, editorRef, onEdit, openFile, onClose }: Props) => {
  const show = (content: TSourceContent) => (
    <SourceEditor ref={editorRef} mode={mode} content={content} className={style.pane} onEdit={onEdit} onClose={onClose} />
  );
  if ("content" in opened) return show(opened.content);
  return (
    <SourceFile mode={mode} source={opened.key} load={() => openFile(mode, opened)}>
      {show}
    </SourceFile>
  );
};

export default PostSourcePane;
