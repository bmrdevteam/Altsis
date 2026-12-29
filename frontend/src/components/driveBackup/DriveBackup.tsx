/**
 * 학원 백업 화면의 자료 파일 부분. 소유자 화면과 관리자 화면이 함께 쓴다.
 * 파일 이름은 보이지 않는다. 관리자도 다른 사람의 자료 안은 볼 수 없다.
 */
import { useState } from "react";
import i18n from "i18n";
import Button from "components/button/Button";
import { reasonText, sizeText } from "components/drive/driveView";
import Progress from "components/progress/Progress";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useDatabase from "hooks/useDatabase";
import style from "./driveBackup.module.scss";
import { TDriveBackupJob, useDriveBackupSummary } from "./useDriveBackup";

const NOTES = ["repaired", "trashed", "homeless", "missing"] as const;

const noteText = (kind: TDriveBackupJob["kind"], name: (typeof NOTES)[number], n: number) =>
  kind === "backup" ? i18n.t("common:driveBackup.backupNote.missing", { n }) : i18n.t(`common:driveBackup.restoreNote.${name}`, { n });

const headline = ({ kind, state, title, code, result }: TDriveBackupJob) => {
  if (state === "done") {
    return kind === "backup"
      ? i18n.t("common:driveBackup.backupDone", { title, n: result?.files ?? 0, size: sizeText(result?.bytes ?? 0) })
      : i18n.t("common:driveBackup.restoreDone", { title, n: result?.restored ?? 0 });
  }
  if (state === "running") return i18n.t(`common:driveBackup.${kind}Running`);
  const reason = state === "failed" && code ? ` ${reasonText(code)}` : "";
  return `${i18n.t(`common:driveBackup.${kind}Failed`)}${reason}`;
};

/** 마지막 자료 백업·복구가 어디까지 되었는지. 한 적이 없으면 그리지 않는다. */
export const DriveBackupStatus = ({ job }: { job: TDriveBackupJob | null }) => {
  if (!job) return null;
  const running = job.state === "running";
  const notes = job.state === "done" ? NOTES.filter((name) => job.result?.[name]) : [];
  return (
    <section className={style.box} aria-label={i18n.t("common:driveBackup.title")}>
      <p role={running ? undefined : "status"}>{headline(job)}</p>
      {running && (
        <>
          <Progress value={job.total ? job.done / job.total : 0} />
          <p className={style.note}>
            {job.total ? `${job.done.toLocaleString()} / ${job.total.toLocaleString()}` : i18n.t("common:driveBackup.preparing")}
          </p>
          <p className={style.note}>{i18n.t("common:driveBackup.mayLeave")}</p>
        </>
      )}
      {notes.length > 0 && (
        <ul className={style.note}>
          {notes.map((name) => (
            <li key={name}>{noteText(job.kind, name, job.result?.[name] ?? 0)}</li>
          ))}
        </ul>
      )}
    </section>
  );
};

type TDetail = { academyId: string; title: string; onStarted: () => void };

/** 백업 하나를 열었을 때: 든 자료의 크기와, 사라진 자료를 복구하는 버튼. 자료를 담지 않은 백업이면 그리지 않는다. */
export const DriveBackupDetail = ({ academyId, title, onStarted }: TDetail) => {
  const { C } = useDatabase();
  const backup = useDriveBackupSummary(academyId, title);
  const [starting, setStarting] = useState(false);
  if (!backup) return null;

  const restore = async () => {
    if (!window.confirm(i18n.t("common:driveBackup.confirmRestore"))) return;
    setStarting(true);
    try {
      await C({ location: `academies/${academyId}/backup/files/restore`, data: { title } });
      onStarted();
    } catch (err) {
      ALERT_ERROR(err);
      setStarting(false);
    }
  };

  return (
    <section className={style.box} aria-label={i18n.t("common:driveBackup.title")}>
      <p>{i18n.t("common:driveBackup.inside", { n: backup.files, size: sizeText(backup.bytes) })}</p>
      <p className={style.note}>{i18n.t("common:driveBackup.restoreDesc")}</p>
      <Button type="ghost" disabled={starting || !backup.files} onClick={restore}>
        {i18n.t("common:driveBackup.restore")}
      </Button>
    </section>
  );
};
