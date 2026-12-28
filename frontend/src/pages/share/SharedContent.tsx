/** 외부 공유로 연 문서·파일의 내용. 그리는 법은 드라이브에서 파일을 볼 때와 같다. */
import { useEffect, useState } from "react";
import i18n from "i18n";
import type { TFileMode } from "components/drive/driveKinds";
import { readContent, TContent } from "components/drive/file/fileContent";
import FileView from "components/drive/file/FileView";
import { TShared } from "hooks/useShareAPI";
import { stripLeadingTitleHeading } from "pages/boards/altBoard/docsFormat";
import { lastingFileUrls } from "utils/postFileUrl";
import style from "./sharedDocument.module.scss";

type Props = { shared: TShared; /** 원본 파일의 내용을 받는다 */ load: () => Promise<ArrayBuffer> };

const SharedFileView = ({ mode, load }: { mode: TFileMode; load: Props["load"] }) => {
  const [content, setContent] = useState<TContent>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    load()
      .then((bytes) => readContent(mode, bytes))
      .then((next) => live && setContent(next))
      .catch((error) => {
        console.error(error);
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [mode, load]);

  if (failed) {
    return (
      <p className={style.notice} role="alert">
        {i18n.t("boards:drive.file.unreadable")}
      </p>
    );
  }
  if (content === undefined) {
    return (
      <p className={style.notice} role="status">
        {i18n.t("editor:mode.opening")}
      </p>
    );
  }
  return <FileView mode={mode} content={content} />;
};

const SharedContent = ({ shared, load }: Props) => {
  const { mode, title, content, viewUrl } = shared;
  if (content !== undefined) return <FileView mode="document" content={lastingFileUrls(stripLeadingTitleHeading(content, title))} />;
  if (mode === "image") return <img className={style.picture} src={viewUrl} alt={title} />;
  if (mode === "pdf") {
    return (
      // 휴대폰 브라우저는 화면 안에 PDF를 그리지 못하는 것이 있어, 그때는 여는 단추가 보인다
      <object className={style.pdf} data={viewUrl} type="application/pdf" aria-label={title}>
        <p className={style.notice}>
          <a href={viewUrl} target="_blank" rel="noopener noreferrer">
            {i18n.t("boards:shareOut.openPdf")}
          </a>
        </p>
      </object>
    );
  }
  if (!mode) return <p className={style.notice}>{i18n.t("boards:drive.file.noView")}</p>;
  return <SharedFileView mode={mode} load={load} />;
};

export default SharedContent;
