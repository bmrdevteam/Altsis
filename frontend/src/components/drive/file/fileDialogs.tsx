/** 파일을 고칠 때 묻는 창들. 어느 답도 고친 내용을 말없이 버리지 않는다. */
import { ReactNode, useState } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import Choice from "../Choice";
import DriveDialog, { DialogButtons } from "../DriveDialog";
import { momentText } from "../driveView";
import driveStyle from "../drive.module.scss";
import { lostAmount, lostName, TLostPart } from "./lostParts";
import style from "./driveFile.module.scss";

/** 편집하면 사라지는 것들 */
export const LossList = ({ parts }: { parts: TLostPart[] }) => (
  <ul className={style.lossList}>
    {parts.map((part) => (
      <li key={part.kind}>
        <Svg type="warning" width="16px" height="16px" />
        <span>{lostName(part)}</span>
        <span>{lostAmount(part)}</span>
      </li>
    ))}
  </ul>
);

/** 편집하면 사라지는 것이 있을 때. 사본에서 고치는 것이 처음 답이다. */
export const LossDialog = ({ parts, onCopy, onEdit, onClose }: { parts: TLostPart[]; onCopy: () => void; onEdit: () => void; onClose: () => void }) => {
  const [isCopy, setIsCopy] = useState(true);
  return (
    <DriveDialog
      title={i18n.t("boards:drive.loss.title")}
      onClose={onClose}
      footer={<DialogButtons go={i18n.t("boards:drive.menu.edit")} onGo={isCopy ? onCopy : onEdit} cancel={i18n.t("boards:drive.loss.viewOnly")} onCancel={onClose} />}
    >
      <p>{i18n.t("boards:drive.loss.desc")}</p>
      <LossList parts={parts} />
      <div className={driveStyle.choices} role="radiogroup" aria-label={i18n.t("boards:drive.loss.title")}>
        <Choice name="drive-loss" label={i18n.t("boards:drive.loss.copy")} desc={i18n.t("boards:drive.loss.copyDesc")} checked={isCopy} onPick={() => setIsCopy(true)} />
        <Choice name="drive-loss" label={i18n.t("boards:drive.loss.here")} desc={i18n.t("boards:drive.loss.hereDesc")} checked={!isCopy} onPick={() => setIsCopy(false)} />
      </div>
    </DriveDialog>
  );
};

export type TConflict = { version: string; byName: string; at: string };
export type TConflictAnswer = "copy" | "version" | "discard";
const CONFLICT_ANSWERS: TConflictAnswer[] = ["copy", "version", "discard"];

/** 고치는 사이 다른 사람이 먼저 저장했을 때 */
export const ConflictDialog = ({ conflict, onAnswer, onClose }: { conflict: TConflict; onAnswer: (answer: TConflictAnswer) => void; onClose: () => void }) => {
  const [picked, setPicked] = useState<TConflictAnswer>("copy");
  return (
    <DriveDialog
      title={i18n.t("boards:drive.conflict.title", { name: conflict.byName })}
      onClose={onClose}
      footer={<DialogButtons go={i18n.t(`boards:drive.conflict.${picked}Go`)} onGo={() => onAnswer(picked)} cancel={i18n.t("boards:drive.leave.stay")} onCancel={onClose} />}
    >
      <p className={style.ask}>{i18n.t("boards:drive.conflict.desc", { when: momentText(conflict.at) })}</p>
      <div className={driveStyle.choices} role="radiogroup" aria-label={i18n.t("boards:drive.conflict.choose")}>
        {CONFLICT_ANSWERS.map((answer) => (
          <Choice
            key={answer}
            name="drive-conflict"
            label={i18n.t(`boards:drive.conflict.${answer}`)}
            desc={i18n.t(`boards:drive.conflict.${answer}Desc`)}
            checked={picked === answer}
            onPick={() => setPicked(answer)}
          />
        ))}
      </div>
    </DriveDialog>
  );
};

const Buttons = ({ children }: { children: ReactNode }) => <div className={style.leaveButtons}>{children}</div>;

/** 저장하지 않고 닫으려 할 때 */
export const LeaveDialog = ({ onSave, onDiscard, onClose }: { onSave: () => void; onDiscard: () => void; onClose: () => void }) => (
  <DriveDialog
    title={i18n.t("boards:drive.leave.title")}
    onClose={onClose}
    footer={
      <Buttons>
        <button type="button" className={`${driveStyle.button} ${driveStyle.danger}`} onClick={onDiscard}>
          {i18n.t("boards:drive.leave.discard")}
        </button>
        <DialogButtons go={i18n.t("boards:drive.name.save")} onGo={onSave} cancel={i18n.t("boards:drive.leave.stay")} onCancel={onClose} />
      </Buttons>
    }
  >
    <p>{i18n.t("boards:drive.leave.desc")}</p>
  </DriveDialog>
);

/** 지난번에 저장하지 못하고 닫은 내용이 이 기기에 있을 때 */
export const DraftDialog = ({ savedAt, onResume, onDiscard, onClose }: { savedAt: number; onResume: () => void; onDiscard: () => void; onClose: () => void }) => (
  <DriveDialog
    title={i18n.t("boards:drive.draft.title")}
    onClose={onClose}
    footer={<DialogButtons go={i18n.t("boards:drive.draft.resume")} onGo={onResume} cancel={i18n.t("boards:drive.draft.discard")} onCancel={onDiscard} />}
  >
    <p>{i18n.t("boards:drive.draft.desc", { when: momentText(new Date(savedAt).toISOString()) })}</p>
  </DriveDialog>
);

/** 저장하지 못했을 때. 고친 내용은 화면에 그대로 있고, 파일로도 받을 수 있다. */
export const FailedDialog = ({ reason, onDownload, onClose }: { reason: string; onDownload: () => void; onClose: () => void }) => (
  <DriveDialog
    title={i18n.t("boards:drive.failed.title")}
    onClose={onClose}
    footer={<DialogButtons go={i18n.t("boards:drive.menu.download")} onGo={onDownload} cancel={i18n.t("boards:drive.leave.stay")} onCancel={onClose} />}
  >
    <p>{reason}</p>
    <p className={driveStyle.note}>{i18n.t("boards:drive.failed.desc")}</p>
  </DriveDialog>
);
