/** 외부 공유 링크로 여는 보드 문서·드라이브 파일. 로그인 없이 보며, 위에 학교 로고와 이름이 보인다. */
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { sizeText } from "components/drive/driveView";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { ShareAPI, TShared, TSharedFile } from "hooks/useShareAPI";
import { printArea } from "utils/printArea";
import SharedContent from "./SharedContent";
import { useHidden } from "./useHeadTag";
import style from "./sharedDocument.module.scss";

const usePageTitle = (title: string) =>
  useEffect(() => {
    if (!title) return undefined;
    const before = document.title;
    document.title = title;
    return () => {
      document.title = before;
    };
  }, [title]);

const Attachment = ({ file, onDownload }: { file: TSharedFile; onDownload: (index: number) => void }) => {
  const inside = (
    <>
      <Svg type={file.url ? "linkExternal" : "paperclip"} width="20px" height="20px" />
      <strong>{file.name}</strong>
      {file.size !== undefined && <small>{sizeText(file.size)}</small>}
      {!file.url && <Svg type="download" width="20px" height="20px" />}
    </>
  );
  return file.url ? (
    <a className={style.file} href={file.url} target="_blank" rel="noopener noreferrer">
      {inside}
    </a>
  ) : (
    <button type="button" className={style.file} onClick={() => onDownload(file.index)}>
      {inside}
    </button>
  );
};

const SharedDocument = () => {
  const { academyId = "", secret = "" } = useParams<{ academyId: string; secret: string }>();
  const [shared, setShared] = useState<TShared>();
  const [failed, setFailed] = useState(false);
  const paper = useRef<HTMLDivElement>(null);
  useHidden(true);
  usePageTitle(shared?.title ?? "");

  useEffect(() => {
    let live = true;
    ShareAPI.RShared(academyId, secret)
      .then((next) => live && setShared(next))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [academyId, secret]);

  const load = useCallback(() => ShareAPI.RSharedBody(academyId, secret), [academyId, secret]);

  if (failed) {
    return (
      <p className={style.notice} role="alert">
        {i18n.t("editor:share.closed")}
      </p>
    );
  }
  if (!shared) return null;

  const download = async (index?: number) => {
    try {
      const anchor = document.createElement("a");
      anchor.href = await ShareAPI.RSharedFile(academyId, secret, index);
      anchor.rel = "noopener noreferrer";
      anchor.click();
    } catch (error) {
      ALERT_ERROR(error);
    }
  };
  // 글로 쓴 문서는 파일이 없어 인쇄 창에서 PDF로 저장한다
  const isWritten = shared.content !== undefined;
  const action = isWritten
    ? { icon: "print", label: i18n.t("boards:shareOut.print"), run: () => printArea(paper.current, { title: shared.title }) }
    : { icon: "download", label: i18n.t("boards:shareOut.download"), run: () => download() };

  return (
    <div className={style.page}>
      <header className={style.head}>
        {shared.school.logo && <img src={shared.school.logo} alt="" />}
        <div className={style.name}>
          <small>{shared.school.name}</small>
          <h1>{shared.title}</h1>
        </div>
        {shared.download && (
          <button type="button" className={style.action} aria-label={action.label} onClick={action.run}>
            <Svg type={action.icon} width="18px" height="18px" />
            <span>{action.label}</span>
          </button>
        )}
      </header>
      <main className={style.body}>
        <div ref={paper} className={isWritten ? undefined : style.fill}>
          <SharedContent shared={shared} load={load} />
        </div>
        {shared.attachments.length > 0 && (
          <div className={style.files}>
            {shared.attachments.map((file) => (
              <Attachment key={file.index} file={file} onDownload={download} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default SharedDocument;
