import type { Ref } from "react";
import type { TSourceMode } from "components/editorModes/editorModes";
import SourceEditor, { TSourceHandle } from "components/editorModes/SourceEditor";
import SourceFile from "components/editorModes/SourceFile";
import type { TSourceContent } from "components/editorModes/sources";
import { useWideScreen } from "../altBoard/recordSheet/useWideScreen";
import type { TOpenedSource } from "./usePostMode";
import style from "./postMode.module.scss";

type Props = {
  mode: TSourceMode;
  opened: TOpenedSource;
  editorRef: Ref<TSourceHandle>;
  onEdit: () => void;
};

/** 문서 쓰기 화면에서 원본 파일을 고치는 칸 */
const PostSourcePane = ({ mode, opened, editorRef, onEdit }: Props) => {
  const wide = useWideScreen();
  const show = (content: TSourceContent) => (
    <SourceEditor ref={editorRef} mode={mode} content={content} className={style.pane} wide={wide} onEdit={onEdit} />
  );
  if ("content" in opened) return show(opened.content);
  return (
    <SourceFile mode={mode} source={opened.key} load={opened.load}>
      {show}
    </SourceFile>
  );
};

export default PostSourcePane;
