/** 파일을 고치는 화면. 저장은 단추나 Ctrl+S로 하고, 저장하지 않은 채 나가려 하면 묻는다. */
import { useRef, useState } from "react";
import i18n from "i18n";
import { formatTimeWith } from "i18n/format";
import { useAuth } from "contexts/authContext";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { DriveAPI } from "hooks/useDriveAPI";
import useFocusAfterLock from "hooks/useFocusAfterLock";
import useLeaveGuard, { leavesPage } from "hooks/useLeaveGuard";
import useSaveKey from "hooks/useSaveKey";
import { TDriveItem } from "types/drive";
import type { TFileMode } from "../driveKinds";
import { readPlace, TOpenAs } from "../driveView";
import AlterButton from "./AlterButton";
import FileEditor, { TFileHandle } from "./FileEditor";
import { ConflictDialog, FailedDialog, LeaveDialog, TConflictAnswer } from "./fileDialogs";
import FileFrame, { HeadButton } from "./FileFrame";
import FileTitle, { TTitleHandle } from "./FileTitle";
import { acceptLoss, TEditStart } from "./useEditStart";
import { isUntouched } from "./untouched";
import useAutoName, { TRename } from "./useAutoName";
import { useEditAlter } from "./useFileAlter";
import useFileSave from "./useFileSave";
import style from "./driveFile.module.scss";

type Props = {
  item: TDriveItem;
  mode: TFileMode;
  start: TEditStart;
  onSaved: (item: TDriveItem) => void;
  /** 이름을 바꿀 수 있는 사람에게만 준다 */
  onRename?: TRename;
  onChanged: () => void;
  /** 고치기를 마친 뒤 갈 곳. id가 없으면 닫는다 */
  onGo: (id: string, as?: TOpenAs) => void;
};

const saveToDisk = (file: File) => {
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(file);
  anchor.download = file.name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(anchor.href), 10000);
};

/** 「보고서.md」 → 「보고서 (이서연).md」 */
const copyName = (name: string, person: string) => name.replace(/(\.[^.]+)?$/, (ext) => ` (${person})${ext}`);

const EditScreen = ({ item, mode, start, onSaved, onRename, onChanged, onGo }: Props) => {
  const { currentUser } = useAuth();
  const editor = useRef<TFileHandle>(null);
  const title = useRef<TTitleHandle>(null);
  const { rename, nameBy } = useAutoName(item, mode, onRename);
  const file = useFileSave({
    item,
    mode,
    userId: currentUser._id,
    start,
    editor,
    onSaved: (next, content) => {
      onSaved(next);
      nameBy(content);
    },
    onThumb: onChanged,
  });
  useEditAlter({ name: item.name, mode, editor, edits: file.edits });
  /** 저장할지 묻는 동안, 답한 다음에 갈 곳 */
  const [leaving, setLeaving] = useState<(() => void) | null>(null);

  const leave = (go: () => void) => (file.isDirty() ? setLeaving(() => go) : go());
  useLeaveGuard(file.isDirty, true, undefined, (to, from) => {
    const search = typeof to === "string" ? to.replace(/^[^?]*/, "").split("#")[0] : (to?.search ?? "");
    return leavesPage(to, from) || readPlace(search).open !== item.id;
  });

  const save = () => {
    title.current?.commit();
    file.save();
  };
  useSaveKey(save);
  // 저장하고도 치던 자리에서 이어 쓴다
  useFocusAfterLock(file.state === "saving");

  const download = async () => {
    try {
      saveToDisk((await file.currentFile()).file);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const saveCopy = async () => {
    try {
      const { file: mine } = await file.currentFile();
      const named = new File([mine], copyName(item.name, currentUser.userName), { type: mine.type });
      const { item: made } = await DriveAPI.CFile({ space: item.space, parent: item.parent }, named, { keepBoth: true });
      await file.forget();
      if (made.version) acceptLoss(made.version);
      onChanged();
      onGo(made.id, "edit");
    } catch (err) {
      file.closeConflict();
      file.fail(err);
    }
  };

  const answerConflict = async (answer: TConflictAnswer) => {
    if (answer === "copy") return saveCopy();
    if (answer === "version") return file.saveOver();
    await file.forget();
    return onGo(item.id, "");
  };

  const status = {
    saving: () => i18n.t("boards:drive.file.saving"),
    dirty: () => i18n.t("boards:drive.file.dirty"),
    clean: () =>
      file.savedAt ? i18n.t("boards:drive.file.savedAt", { time: formatTimeWith(file.savedAt, { hour: "2-digit", minute: "2-digit", hour12: false }) }) : "",
  }[file.state]();

  return (
    <FileFrame
      item={item}
      title={<FileTitle ref={title} item={item} unnamed={isUntouched(item.id)} onRename={rename} />}
      badge={item.coEdit && <span className={style.badge}>{i18n.t("boards:drive.coEdit.name")}</span>}
      status={status}
      onBack={() => leave(() => onGo(""))}
      actions={
        <>
          <AlterButton />
          <HeadButton icon="history" label={i18n.t("boards:drive.file.versions")} onClick={() => leave(() => onGo(item.id, "versions"))} />
          <HeadButton icon="download" label={i18n.t("boards:drive.menu.download")} onClick={download} />
          <HeadButton main icon="save" label={i18n.t("boards:drive.name.save")} disabled={file.state !== "dirty"} keepsFocus onClick={save} />
        </>
      }
    >
      <FileEditor ref={editor} mode={mode} content={start.content} title={item.name} onEdit={file.markEdited} onTakeBack={file.takeBack} onClose={file.onClose} />
      {leaving && (
        <LeaveDialog
          onClose={() => setLeaving(null)}
          onDiscard={async () => {
            await file.forget();
            leaving();
          }}
          onSave={async () => {
            const saved = await file.save();
            setLeaving(null);
            if (saved) leaving();
          }}
        />
      )}
      {file.conflict && <ConflictDialog conflict={file.conflict} onClose={file.closeConflict} onAnswer={answerConflict} />}
      {file.failed && (
        <FailedDialog
          reason={file.failed}
          onClose={file.closeFailed}
          onDownload={() => {
            file.closeFailed();
            download();
          }}
        />
      )}
    </FileFrame>
  );
};

export default EditScreen;
