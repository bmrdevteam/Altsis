/** 파일을 보는 화면과 버전 기록. 옛 버전을 보는 동안에는 단추가 그 버전의 것이 된다. */
import { useCallback, useState } from "react";
import i18n from "i18n";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveItem, TDriveVersion } from "types/drive";
import { canEditHere, isTextOnly, isVideo, TFileMode } from "../driveKinds";
import { MY_SPACE, TOpenAs, momentText } from "../driveView";
import useFileShare from "../useFileShare";
import driveStyle from "../drive.module.scss";
import AlterButton from "./AlterButton";
import { documentOfItem, keepsLook } from "./asDocument";
import FileFrame, { HeadButton } from "./FileFrame";
import FileView from "./FileView";
import TextOnlyView from "./TextOnlyView";
import VideoView from "./VideoView";
import type { TFileContent } from "./useFileContent";
import { textOfContent, useViewAlter } from "./useFileAlter";
import VersionsPanel from "./VersionsPanel";
import style from "./driveFile.module.scss";

type Props = {
  item: TDriveItem;
  mode: TFileMode | null;
  file: TFileContent & { retry: () => void };
  /** 보고 있는 버전의 id */
  shown: string;
  onShow: (version: string) => void;
  as: TOpenAs;
  onEdit: () => void;
  onRestored: (item: TDriveItem) => void;
  onChanged: () => void;
  onGo: (id: string, as?: TOpenAs) => void;
  /** 내 자료가 있는 사람인가 */
  hasMine: boolean;
};

const ReadScreen = ({ item, mode, file, shown, onShow, as, onEdit, onRestored, onChanged, onGo, hasMine }: Props) => {
  const [old, setOld] = useState<TDriveVersion | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [asText, setAsText] = useState(false);
  const { canShare, share, shareLayer } = useFileShare();
  const panel = as === "versions" && item.can.edit;
  const isOld = Boolean(old) && shown !== item.version;

  const viewText = () => (mode && file.status === "ready" ? textOfContent(mode, file.content) : text);
  useViewAlter(item.name, viewText);

  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };
  const download = () =>
    run(async () => {
      const anchor = document.createElement("a");
      anchor.href = await DriveAPI.RSignedUrl(item.id, false, isOld ? shown : undefined);
      anchor.rel = "noopener noreferrer";
      anchor.click();
    });
  const backToNow = () => {
    setOld(null);
    if (item.version) onShow(item.version);
  };
  const restore = () =>
    run(async () => {
      onRestored(await DriveAPI.CRestore(item.id, shown));
      setOld(null);
    });
  /** 고칠 수 있는 파일이면 그 옆에, 아니면 내 자료에 만든다. */
  const makeDocument = () =>
    run(async () => {
      const made = new File([await documentOfItem(item)], item.name.replace(/(\.[^.]+)?$/, ".md"), { type: "text/plain" });
      const to = item.can.edit ? { space: item.space, parent: item.parent } : { space: MY_SPACE, parent: null };
      const { item: next } = await DriveAPI.CFile(to, made, { keepBoth: true });
      onChanged();
      onGo(next.id, "edit");
    });
  const keepText = useCallback((next: string) => setText(next.trim() ? next : ""), []);

  const textToggle = mode === "hwp" && file.status === "ready" && (
    <HeadButton icon="article" label={i18n.t("boards:drive.hwp.asText")} pressed={asText} onClick={() => setAsText(!asText)} />
  );
  const actions = isOld ? (
    <>
      {textToggle}
      <HeadButton icon="download" label={i18n.t("boards:drive.versions.download")} onClick={download} disabled={busy} />
      <HeadButton main icon="history" label={i18n.t("boards:drive.versions.restoreThis")} onClick={restore} disabled={busy} />
    </>
  ) : (
    <>
      <AlterButton />
      {textToggle}
      {item.can.edit && (
        <HeadButton icon="history" label={i18n.t("boards:drive.file.versions")} pressed={panel} onClick={() => onGo(item.id, panel ? "" : "versions")} />
      )}
      <HeadButton icon="download" label={i18n.t("boards:drive.menu.download")} onClick={download} disabled={busy} />
      {canShare(item) && <HeadButton icon="globe" label={i18n.t("boards:drive.menu.share")} onClick={() => share(item)} />}
      {canEditHere(item) && <HeadButton main icon="edit" label={i18n.t("boards:drive.menu.edit")} onClick={onEdit} />}
      {(isTextOnly(item) || mode === "hwp") && viewText().trim() && (item.can.edit || hasMine) && (
        <HeadButton main={!canEditHere(item)} icon="menuBook" label={i18n.t(keepsLook(item) ? "boards:drive.textOnly.makeWord" : "boards:drive.textOnly.make")} onClick={makeDocument} disabled={busy} />
      )}
    </>
  );

  const body = () => {
    if (!mode) {
      if (isVideo(item)) return <VideoView key={shown} id={item.id} version={isOld ? shown : undefined} />;
      if (isTextOnly(item) && !isOld) return <TextOnlyView key={item.version} id={item.id} onText={keepText} />;
      return <p className={style.center}>{i18n.t("boards:drive.file.noView")}</p>;
    }
    if (file.status === "ready") return <FileView mode={mode} content={file.content} asText={asText} />;
    if (file.status === "loading") {
      return (
        <p className={style.center} role="status">
          {i18n.t("editor:mode.opening")}
        </p>
      );
    }
    // 그리지 못하는 한글 파일도 글자는 보인다
    if (mode === "hwp" && file.reason === "format" && !isOld) return <TextOnlyView key={item.version} id={item.id} onText={keepText} />;
    return (
      <div className={style.center} role="alert">
        {i18n.t(file.reason === "format" ? "boards:drive.file.unreadable" : "boards:drive.loadFailed")}
        {file.reason === "download" && (
          <button type="button" className={driveStyle.button} onClick={file.retry}>
            {i18n.t("boards:drive.retryLoad")}
          </button>
        )}
      </div>
    );
  };

  return (
    <FileFrame
      item={item}
      badge={
        isOld && old ? (
          <span className={`${style.badge} ${style.badgeOld}`}>{i18n.t("boards:drive.versions.viewing", { when: momentText(old.savedAt) })}</span>
        ) : (
          item.coEdit && <span className={style.badge}>{i18n.t("boards:drive.coEdit.name")}</span>
        )
      }
      actions={actions}
      onBack={() => (isOld ? backToNow() : onGo(""))}
    >
      <div className={style.view}>{body()}</div>
      {shareLayer}
      {panel && (
        <VersionsPanel
          id={item.id}
          current={item.version ?? ""}
          shown={shown}
          onPick={(version) => {
            setOld(version.current ? null : version);
            onShow(version.id);
          }}
          onClose={() => {
            backToNow();
            onGo(item.id, "");
          }}
        />
      )}
    </FileFrame>
  );
};

export default ReadScreen;
