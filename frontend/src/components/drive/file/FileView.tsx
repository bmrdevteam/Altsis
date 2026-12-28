/** 파일을 읽는 칸 */
import { isSourceMode } from "components/editorModes/editorModes";
import type { THwpFile } from "components/hwp/hwpFile";
import { TSourceContent } from "components/editorModes/sources";
import SourceView from "components/editorModes/SourceView";
import DocumentView from "components/markdown/DocumentView";
import type { TFileMode } from "../driveKinds";
import HwpView from "./HwpView";
import style from "./driveFile.module.scss";

const FileView = ({ mode, content, asText }: { mode: TFileMode; content: TSourceContent; asText?: boolean }) => {
  if (mode === "hwp") return <HwpView file={content as THwpFile} asText={asText} />;
  if (isSourceMode(mode)) {
    return (
      <div className={mode === "site" ? style.siteView : style.sourceView}>
        <SourceView mode={mode} content={content} fill />
      </div>
    );
  }
  return (
    <article className={style.paper}>
      {mode === "document" ? <DocumentView content={content as string} /> : <pre className={style.plain}>{content as string}</pre>}
    </article>
  );
};

export default FileView;
