/** 백업 하나를 연 창: 든 파일을 내려받거나, 서버에 있는 그 파일로 바로 복구한다(큰 파일도 된다). */
import i18n from "i18n";
import { DriveBackupDetail } from "components/driveBackup/DriveBackup";
import { sizeText } from "components/drive/driveView";
import Popup from "components/popup/Popup";
import Table from "components/tableV2/Table";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { kindOfFileName } from "./backupKind";
import useRestore from "./useRestore";
import Working from "./Working";

export type TBackupFile = { title: string; key: string; size: number };
type Props = { academyId: string; title: string; files: TBackupFile[]; onClose: () => void; onDriveStarted: () => void };

const button = { border: true, color: "var(--accent-1)", padding: "4px", round: true };

const BackupFilesPopup = ({ academyId, title, files, onClose, onDriveStarted }: Props) => {
  const { FileAPI } = useAPIv2();
  const { restoring, restore } = useRestore(academyId);

  const download = async (file: TBackupFile) => {
    try {
      const { preSignedUrl } = await FileAPI.RSignedUrlBackup({ query: { key: file.key, fileName: file.title } });
      Object.assign(document.createElement("a"), { href: preSignedUrl, download: file.title }).click();
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const restoreFile = async (file: TBackupFile) => {
    const kind = kindOfFileName(file.title);
    if (kind && (await restore(kind, { title }))) onClose();
  };

  // 복구할 수 있는 데이터 파일을 위에, 기록(log.txt)처럼 읽기만 하는 파일을 아래에 둔다.
  const rows = files.map((file) => ({ ...file, sizeLabel: sizeText(file.size) }));
  const dataFiles = rows.filter((file) => kindOfFileName(file.title));
  const others = rows.filter((file) => !kindOfFileName(file.title));
  const columns = [
    { text: i18n.t("admin:c.title"), key: "title", type: "text" as const, textAlign: "center" as const },
    { text: i18n.t("admin:backup.size"), key: "sizeLabel", type: "text" as const, textAlign: "center" as const },
    { text: i18n.t("admin:backup.download"), key: "download", type: "button" as const, onClick: download, width: "100px", textAlign: "center" as const, btnStyle: button },
  ];

  return (
    <Popup closeBtn title={title} setState={onClose} style={{ maxWidth: "800px", width: "100%" }} contentScroll>
      {restoring ? (
        <Working text={i18n.t("admin:backup.restoring")} />
      ) : (
        <>
          {dataFiles.length > 0 && (
            <Table
              type="object-array"
              data={dataFiles}
              header={[
                ...columns,
                { text: i18n.t("admin:backup.restoreBtn"), key: "restore", type: "button", onClick: restoreFile, width: "100px", textAlign: "center", btnStyle: button },
              ]}
            />
          )}
          {others.length > 0 && <Table type="object-array" data={others} header={columns} />}
          <DriveBackupDetail academyId={academyId} title={title} onStarted={onDriveStarted} />
        </>
      )}
    </Popup>
  );
};

export default BackupFilesPopup;
