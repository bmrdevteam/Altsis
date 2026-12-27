import { useCallback, useEffect, useState } from "react";
import useDatabase from "hooks/useDatabase";

/** 서버 services/drive/backupJob.js의 상태. 파일이 많으면 몇 분이 걸려 뒤에서 돈다. */
export type TDriveBackupJob = {
  kind: "backup" | "restore";
  title: string;
  state: "running" | "done" | "failed" | "stopped";
  done: number;
  total: number;
  code?: string;
  result?: Partial<Record<"files" | "bytes" | "missing" | "restored" | "repaired" | "trashed" | "homeless", number>>;
};
export type TDriveBackupSummary = { files: number; bytes: number };

const POLL_MS = 3000;

const useStatusOf = (academyId: string) => {
  const { R } = useDatabase();
  return (title = "") =>
    R({ location: `academies/${academyId}/backup/files?title=${encodeURIComponent(title)}` }) as Promise<{
      job: TDriveBackupJob | null;
      backup: TDriveBackupSummary | null;
    }>;
};

/** 마지막 자료 백업·복구의 상태. 도는 동안만 다시 묻는다. */
export const useDriveBackupJob = (academyId: string) => {
  const statusOf = useStatusOf(academyId);
  const [job, setJob] = useState<TDriveBackupJob | null>(null);
  const [turn, setTurn] = useState(0);
  const refresh = useCallback(() => setTurn((now) => now + 1), []);

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    statusOf()
      .then((answer) => {
        if (!live) return;
        setJob(answer.job);
        if (answer.job?.state === "running") timer = setTimeout(refresh, POLL_MS);
      })
      .catch(() => {
        // 잠깐 끊긴 것이면 다음에 다시 묻는다. 도는 것은 서버라 화면이 멈추어도 일은 이어진다.
        if (live && job?.state === "running") timer = setTimeout(refresh, POLL_MS);
      });
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // statusOf는 그릴 때마다 새로 생기지만 하는 일은 academyId로만 정해진다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [academyId, turn]);

  return { job, refresh };
};

/** 그 백업에 든 자료 파일의 수와 크기. 없으면 null. */
export const useDriveBackupSummary = (academyId: string, title: string) => {
  const statusOf = useStatusOf(academyId);
  const [backup, setBackup] = useState<TDriveBackupSummary | null>(null);

  useEffect(() => {
    let live = true;
    setBackup(null);
    statusOf(title)
      .then((answer) => live && setBackup(answer.backup))
      .catch(() => {
        // 읽지 못하면 자료 칸을 보이지 않는다. 다른 데이터는 그대로 내려받을 수 있다.
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [academyId, title]);

  return backup;
};
