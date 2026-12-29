/** 백업하기: 담을 데이터를 고른다. 담지 못한 종류가 있으면 이름을 알린다. */
import { useRef, useState } from "react";
import i18n from "i18n";
import Button from "components/button/Button";
import { reasonText } from "components/drive/driveView";
import Popup from "components/popup/Popup";
import Table from "components/tableV2/Table";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { BACKUP_MODELS } from "utils/backupModels";
import { backupKindName } from "./backupKind";
import Working from "./Working";

type Props = { academyId: string; onClose: () => void; onDone: () => void };

const BackupPopup = ({ academyId, onClose, onDone }: Props) => {
  const { AcademyAPI } = useAPIv2();
  const [working, setWorking] = useState(false);
  const picked = useRef<{ title: string }[]>([]);

  const start = async () => {
    setWorking(true);
    try {
      const { drive, failed } = await AcademyAPI.CAcademyBackup({ params: { academyId }, data: { models: picked.current } });
      const problems = [
        ...(failed.length ? [i18n.t("admin:backup.someFailed", { names: failed.map(backupKindName).join(", ") })] : []),
        ...(drive && drive !== "started" ? [reasonText(drive)] : []),
      ];
      alert(problems.length ? problems.join("\n") : SUCCESS_MESSAGE);
    } catch (err) {
      ALERT_ERROR(err);
    }
    onDone();
  };

  return (
    <Popup
      setState={onClose}
      style={{ maxWidth: "480px", maxHeight: "600px", width: "100%" }}
      closeBtn
      title={i18n.t("admin:backup.backupTitle")}
      contentScroll
      footer={
        <Button disabled={working} type="ghost" onClick={start}>
          {i18n.t("admin:backup.backup")}
        </Button>
      }
    >
      <div style={{ marginTop: "24px" }}>
        {working ? (
          <Working text={i18n.t("admin:backup.creating")} />
        ) : (
          <Table
            type="object-array"
            data={[
              ...BACKUP_MODELS.map((title) => ({ title, description: backupKindName(title) })),
              { title: "drive", description: i18n.t("common:driveBackup.title") },
            ]}
            control
            defaultPageBy={10}
            onChange={(rows: { title: string; tableRowChecked?: boolean }[]) => {
              picked.current = rows.filter((row) => row.tableRowChecked);
            }}
            header={[
              { text: i18n.t("admin:c.select"), key: "", type: "checkbox" },
              { text: i18n.t("admin:backup.model"), key: "title", type: "text", textAlign: "center" },
              { text: i18n.t("admin:backup.note"), key: "description", type: "text", textAlign: "center" },
            ]}
          />
        )}
      </div>
    </Popup>
  );
};

export default BackupPopup;
