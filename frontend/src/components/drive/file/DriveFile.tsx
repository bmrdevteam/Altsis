/**
 * 화면 가득 연 파일 하나. 무엇을 어떻게 열었는지는 주소(open·as)에 있어, 새로 고침과 뒤로 가기가 같은 곳을 연다.
 * 여기서 파일을 읽고, 보는 화면(ReadScreen)과 고치는 화면(EditScreen)을 가른다.
 */
import { useCallback, useEffect, useState } from "react";
import i18n from "i18n";
import { useAuth } from "contexts/authContext";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveItem } from "types/drive";
import DriveEmpty from "../DriveEmpty";
import { canEditHere, modeOf } from "../driveKinds";
import { TOpenAs } from "../driveView";
import EditScreen from "./EditScreen";
import { DraftDialog, LossDialog } from "./fileDialogs";
import FileFrame, { LoadingFrame } from "./FileFrame";
import ReadScreen from "./ReadScreen";
import { touch } from "./untouched";
import type { TRename } from "./useAutoName";
import useEditStart, { acceptLoss } from "./useEditStart";
import useFileContent from "./useFileContent";
import style from "./driveFile.module.scss";

type Props = {
  id: string;
  as: TOpenAs;
  /** id가 빈 글이면 닫는다 */
  onGo: (id: string, as?: TOpenAs) => void;
  onChanged: () => void;
  hasMine: boolean;
};

const Opened = ({ first, as, onGo, onChanged, hasMine }: Omit<Props, "id"> & { first: TDriveItem }) => {
  const { currentUser } = useAuth();
  const [item, setItem] = useState(first);
  const mode = modeOf(item);
  // 저장할 때마다 바뀌는 item.version과 따로 둔다. 고치는 동안 연 내용이 다시 열리지 않는다.
  const [shown, setShown] = useState(first.version ?? "");
  const file = useFileContent(item.id, mode, shown);
  const active = as === "edit" && canEditHere(item) && shown !== "";
  const { start, ask, accept, resume, discard } = useEditStart({ active, userId: currentUser._id, itemId: item.id, mode, file });

  const change = (next: TDriveItem) => {
    setItem(next);
    onChanged();
  };
  // 이름만 옮긴다. 그사이 다른 사람이 저장했어도 보고 있는 내용과 버전은 그대로다.
  const rename: TRename = async (name, ...options) => {
    touch(item.id);
    const { item: next } = await DriveAPI.UName(item.id, name, ...options);
    setItem((now) => ({ ...now, name: next.name, ext: next.ext, fileType: next.fileType }));
    onChanged();
  };
  // 제목을 고치고 바로 저장하면 두 답이 엇갈려 온다. 저장의 답에 든 옛 이름으로 되돌리지 않는다.
  const saved = (next: TDriveItem) => {
    setItem((now) => ({ ...next, name: now.name, ext: now.ext, fileType: now.fileType }));
    onChanged();
  };
  /** 보는 화면으로 돌아가거나 고치기 시작할 때는 지금 버전을 새로 읽는다. */
  const refresh = async () => {
    const { item: next } = await DriveAPI.RItem(item.id);
    setItem(next);
    setShown(next.version ?? "");
  };
  const go = (id: string, next: TOpenAs = "") => {
    if (id === item.id && as === "edit") refresh().catch(ALERT_ERROR);
    onGo(id, next);
  };
  const makeCopy = async () => {
    try {
      const [{ ok, item: made, message }] = await DriveAPI.CCopy([item.id], { space: item.space, parent: item.parent });
      if (!ok || !made) throw Object.assign(new Error(message), { response: { data: { message } } });
      if (made.version) acceptLoss(made.version);
      onChanged();
      onGo(made.id, "edit");
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  if (active && start && mode) {
    return <EditScreen item={item} mode={mode} start={start} onSaved={saved} onRename={item.can.change ? rename : undefined} onChanged={onChanged} onGo={go} />;
  }
  const stay = () => onGo(item.id, "");
  return (
    <>
      <ReadScreen
        item={item}
        mode={mode}
        file={file}
        shown={shown}
        onShow={setShown}
        as={as}
        onEdit={() =>
          refresh()
            .then(() => onGo(item.id, "edit"))
            .catch(ALERT_ERROR)
        }
        onRestored={(next) => {
          change(next);
          setShown(next.version ?? "");
        }}
        onChanged={onChanged}
        onGo={go}
        hasMine={hasMine}
      />
      {ask?.kind === "loss" && <LossDialog parts={ask.parts} onCopy={makeCopy} onEdit={accept} onClose={stay} />}
      {ask?.kind === "draft" && <DraftDialog savedAt={ask.draft.savedAt} onResume={resume} onDiscard={discard} onClose={stay} />}
    </>
  );
};

const DriveFile = ({ id, onGo, ...props }: Props) => {
  const [first, setFirst] = useState<TDriveItem | "gone" | null>(null);
  const load = useCallback(() => DriveAPI.RItem(id), [id]);
  useEffect(() => {
    let live = true;
    load()
      .then(({ item }) => live && setFirst(item.kind === "file" ? item : "gone"))
      .catch(() => live && setFirst("gone"));
    return () => {
      live = false;
    };
  }, [load]);

  const close = () => onGo("");
  if (!first) return <LoadingFrame onBack={close} />;
  if (first !== "gone") return <Opened first={first} onGo={onGo} {...props} />;
  const title = i18n.t("boards:drive.noAccess");
  return (
    <FileFrame item={null} label={title} onBack={close}>
      <div className={style.view}>
        <DriveEmpty icon="file" title={title} desc={i18n.t("boards:drive.noAccessDesc")}>
          <button type="button" className={style.button} onClick={close}>
            {i18n.t("boards:drive.goMine")}
          </button>
        </DriveEmpty>
      </div>
    </FileFrame>
  );
};

export default DriveFile;
