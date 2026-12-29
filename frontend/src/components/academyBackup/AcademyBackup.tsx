/** 학원 백업 화면의 본문: 백업 목록, 백업하기, 복구하기. 관리자 화면과 소유자 화면이 함께 쓴다. */
import { useCallback, useEffect, useState } from "react";
import i18n from "i18n";
import { DriveBackupStatus } from "components/driveBackup/DriveBackup";
import { useDriveBackupJob } from "components/driveBackup/useDriveBackup";
import { PanelButton } from "components/panel/Panel";
import { PageActions } from "components/sideMenu/PageHead";
import Table from "components/tableV2/Table";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import BackupFilesPopup, { TBackupFile } from "./BackupFilesPopup";
import BackupPopup from "./BackupPopup";
import RestorePopup from "./RestorePopup";

type TBackup = { title: string; key: string };
type TOpened = { kind: "backup" | "restore" } | { kind: "files"; title: string; files: TBackupFile[] };

const buttonColumn = (color: string) => ({
  type: "button" as const,
  width: "80px",
  textAlign: "center" as const,
  btnStyle: { border: true, color, padding: "4px", round: true },
});

const AcademyBackup = ({ academyId }: { academyId: string }) => {
  const { AcademyAPI } = useAPIv2();
  const { job, refresh: refreshJob } = useDriveBackupJob(academyId);
  const [backups, setBackups] = useState<TBackup[]>([]);
  const [opened, setOpened] = useState<TOpened | null>(null);
  const close = () => setOpened(null);

  const load = useCallback(() => {
    AcademyAPI.RAcademyBackupList({ params: { academyId } })
      .then(({ backupList }) => setBackups(backupList))
      .catch(ALERT_ERROR);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- API 훅은 렌더마다 새로 만들어진다
  }, [academyId]);
  useEffect(load, [load]);

  const openFiles = ({ title }: TBackup) =>
    AcademyAPI.RAcademyBackup({ params: { academyId }, query: { title } })
      .then(({ backup }) => setOpened({ kind: "files", title, files: backup }))
      .catch(ALERT_ERROR);

  const remove = ({ title }: TBackup) => {
    if (!window.confirm(i18n.t("admin:backup.confirmDelete"))) return;
    AcademyAPI.DAcademyBackup({ params: { academyId }, query: { title } })
      .then(() => {
        alert(SUCCESS_MESSAGE);
        load();
      })
      .catch(ALERT_ERROR);
  };

  return (
    <>
      <PageActions>
        <PanelButton kind="primary" onClick={() => setOpened({ kind: "backup" })}>
          {i18n.t("admin:backup.backupBtn")}
        </PanelButton>
        <PanelButton onClick={() => setOpened({ kind: "restore" })}>{i18n.t("admin:backup.restoreBtn")}</PanelButton>
      </PageActions>
      <DriveBackupStatus job={job} />
      <Table
        type="object-array"
        control
        defaultPageBy={10}
        data={backups}
        header={[
          { text: "No", type: "text", key: "tableRowIndex", width: "48px", textAlign: "center" },
          { text: i18n.t("admin:c.title"), key: "title", card: "title", type: "text", textAlign: "center", whiteSpace: "pre" },
          { ...buttonColumn("var(--accent-1)"), text: i18n.t("admin:c.detail"), key: "detail", card: "open", onClick: openFiles },
          { ...buttonColumn("red"), text: i18n.t("admin:c.delete"), key: "remove", card: "action", onClick: remove },
        ]}
      />
      {opened?.kind === "backup" && (
        <BackupPopup
          academyId={academyId}
          onClose={close}
          onDone={() => {
            close();
            refreshJob();
            load();
          }}
        />
      )}
      {opened?.kind === "restore" && <RestorePopup academyId={academyId} onClose={close} />}
      {opened?.kind === "files" && (
        <BackupFilesPopup
          academyId={academyId}
          title={opened.title}
          files={opened.files}
          onClose={close}
          onDriveStarted={() => {
            close();
            refreshJob();
          }}
        />
      )}
    </>
  );
};

export default AcademyBackup;
