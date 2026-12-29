import i18n from "i18n";
import DriveDialog, { DialogButtons } from "components/drive/DriveDialog";
import { LossList } from "components/drive/file/fileDialogs";
import type { TLostPart } from "components/drive/file/lostParts";

type Props = { parts: TLostPart[]; onEdit: () => void; onClose: () => void };

/** 파일에 편집기가 저장하지 못하는 것(차트 등)이 있을 때, 고치기 전에 알린다 */
const SourceLossDialog = ({ parts, onEdit, onClose }: Props) => (
  <DriveDialog
    title={i18n.t("boards:drive.loss.title")}
    onClose={onClose}
    footer={<DialogButtons go={i18n.t("boards:drive.menu.edit")} onGo={onEdit} cancel={i18n.t("boards:compose.cancel")} onCancel={onClose} />}
  >
    <p>{i18n.t("boards:drive.loss.desc")}</p>
    <LossList parts={parts} />
  </DriveDialog>
);

export default SourceLossDialog;
