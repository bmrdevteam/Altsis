/** 업로드 상황 창(오른쪽 아래). 끝나지 않았는데 창을 닫으려 하면 브라우저가 묻는다. */
import { useEffect, useState } from "react";
import i18n from "i18n";
import { countKey } from "i18n/countKey";
import Svg from "assets/svg/Svg";
import { reasonText, sizeText } from "./driveView";
import { isBusy, TUpload, uploadQueue } from "./uploadQueue";
import useUploads from "./useUploads";
import style from "./drive.module.scss";

const stateText = ({ state, sent, file, error }: TUpload): string => {
  if (state === "waiting") return i18n.t("boards:drive.tray.waiting");
  if (state === "done") return i18n.t("boards:drive.tray.done");
  if (state === "failed") return reasonText(error);
  return i18n.t("boards:drive.tray.sending", { total: sizeText(file.size), sent: sizeText(Math.min(sent, file.size)) });
};

/** 다시 보내도 결과가 같은 까닭에는 「다시」를 두지 않는다. */
const NO_RETRY = ["DRIVE_FILE_TOO_BIG", "LIMIT_FILE_SIZE", "DRIVE_FILE_BLOCKED", "DRIVE_NAME_INVALID", "DRIVE_NOT_FOUND", "PERMISSION_DENIED"];

const UploadLine = ({ upload }: { upload: TUpload }) => {
  const { id, file, state, sent, error } = upload;
  const percent = file.size ? Math.min(100, Math.round((sent / file.size) * 100)) : 100;
  return (
    <li className={style.trayLine}>
      <span className={style.trayText}>
        <strong title={file.name}>{file.name}</strong>
        <small className={state === "failed" ? style.error : undefined}>{stateText(upload)}</small>
        {state === "sending" && (
          <span className={style.bar} role="progressbar" aria-label={file.name} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${percent}%` }} />
          </span>
        )}
      </span>
      {state === "failed" && !NO_RETRY.includes(error ?? "") && (
        <button type="button" className={style.linkButton} onClick={() => uploadQueue.retry(id)}>
          {i18n.t("boards:drive.tray.retry")}
        </button>
      )}
      {state === "done" ? (
        <span className={style.trayDone}>
          <Svg type="checkCircle" width="20px" height="20px" />
        </span>
      ) : (
        <button
          type="button"
          className={style.iconButton}
          aria-label={i18n.t(state === "failed" ? "boards:drive.tray.remove" : "boards:drive.tray.cancel", { name: file.name })}
          onClick={() => uploadQueue.cancel(id)}
        >
          <Svg type="x" width="20px" height="20px" />
        </button>
      )}
    </li>
  );
};

const headText = (uploads: TUpload[]): string => {
  const failed = uploads.filter(({ state }) => state === "failed").length;
  const done = uploads.filter(({ state }) => state === "done").length;
  if (isBusy(uploads)) return i18n.t("boards:drive.tray.progress", { total: uploads.length, done });
  return failed
    ? i18n.t(`boards:${countKey("drive.tray.failed", failed)}`, { n: failed })
    : i18n.t(`boards:${countKey("drive.tray.finished", done)}`, { n: done });
};

/** hidden: 파일을 화면 가득 연 동안에는 그 위를 가리지 않는다. 떠날 때 묻는 것은 그대로다. */
const UploadTray = ({ hidden }: { hidden: boolean }) => {
  const uploads = useUploads();
  const [folded, setFolded] = useState(false);
  const busy = isBusy(uploads);

  useEffect(() => {
    if (!busy) return undefined;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = i18n.t("boards:drive.tray.leave");
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  if (!uploads.length || hidden) return null;
  return (
    <section className={style.tray} aria-label={i18n.t("boards:drive.tray.aria")}>
      <header className={style.trayHead}>
        <strong role="status">{headText(uploads)}</strong>
        <button
          type="button"
          className={style.iconButton}
          aria-expanded={!folded}
          aria-label={i18n.t(folded ? "boards:drive.tray.unfold" : "boards:drive.tray.fold")}
          onClick={() => setFolded(!folded)}
        >
          <Svg type={folded ? "chevronUp" : "chevronDown"} width="20px" height="20px" />
        </button>
        {!busy && (
          <button type="button" className={style.iconButton} aria-label={i18n.t("boards:drive.tray.close")} onClick={uploadQueue.clear}>
            <Svg type="x" width="20px" height="20px" />
          </button>
        )}
      </header>
      {!folded && (
        <ul className={style.trayList}>
          {uploads.map((upload) => (
            <UploadLine key={upload.id} upload={upload} />
          ))}
        </ul>
      )}
    </section>
  );
};

export default UploadTray;
