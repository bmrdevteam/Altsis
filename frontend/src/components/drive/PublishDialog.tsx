/** 글로 공개: 보드를 골라, 이 파일의 내용이 담긴 글쓰기 화면을 연다. 저장하거나 공개하는 것은 그 화면에서 한다. */
import { useState } from "react";
import i18n from "i18n";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { useAppNavigate } from "hooks/useAppNavigate";
import { TDriveItem, TDriveSpace } from "types/drive";
import Choice from "./Choice";
import DriveDialog, { DialogButtons } from "./DriveDialog";
import style from "./drive.module.scss";

type Props = { item: TDriveItem; /** 글을 쓸 수 있는 보드 */ boards: TDriveSpace[]; onClose: () => void };

const PublishDialog = ({ item, boards, onClose }: Props) => {
  const navigate = useAppNavigate();
  const [board, setBoard] = useState(boards.find(({ id }) => id === item.space)?.id ?? (boards.length === 1 ? boards[0].id : ""));
  const [busy, setBusy] = useState(false);

  const go = async () => {
    setBusy(true);
    try {
      // 편집기를 함께 불러오므로 누른 뒤에 받는다.
      const { publishStart } = await import("./file/asDocument");
      navigate(`/boards/${board}/create`, { state: await publishStart(item) });
    } catch (err) {
      ALERT_ERROR(err);
      setBusy(false);
    }
  };

  const title = i18n.t("boards:drive.publish.title", { name: item.name });
  return (
    <DriveDialog
      title={title}
      onClose={onClose}
      footer={
        <DialogButtons
          go={i18n.t(busy ? "boards:drive.publish.opening" : "boards:drive.publish.go")}
          onGo={go}
          onCancel={onClose}
          disabled={!board || busy}
        />
      }
    >
      <p className={style.dialogSubject}>{i18n.t("boards:drive.publish.note")}</p>
      <div className={`${style.choices} ${style.choicesLong}`} role="radiogroup" aria-label={i18n.t("boards:drive.publish.boards")}>
        {boards.map(({ id, name }) => (
          <Choice key={id} name="drive-publish" label={name} checked={board === id} onPick={() => setBoard(id)} />
        ))}
      </div>
    </DriveDialog>
  );
};

export default PublishDialog;
