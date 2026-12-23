/**
 * "진행 중 작업" 칩(#877 Q3 B). 여러 단계로 나눈 요청 가운데 아직 남은 단계가 있는 것을 보인다.
 * 다른 일을 하거나 대화를 바꿔도 여기서 이어 하거나 그만둘 수 있다. 그만둬도 이미 저장한 것은 그대로다.
 */
import i18n from "i18n";
import { useEffect, useState } from "react";
import style from "../Alter.module.scss";
import { cancelTask, listOpenTasks, taskProgress, type TAlterTask } from "./taskApi";

type Props = {
  seasonId?: string;
  /** 바뀌면 목록을 다시 읽는다(턴이 끝날 때마다). */
  refreshKey: unknown;
  disabled?: boolean;
  onResume: (task: TAlterTask) => void;
};

/**
 * 목록을 다시 읽을 때: 메시지가 늘거나, 확인 카드가 눌리거나 취소됐을 때(#877 9라운드: 카드를 취소해도 새 메시지가 없어
 * 칩이 「승인 필요」로 남았다). 카드 상태가 바뀌면 키가 바뀐다.
 */
export const tasksRefreshKey = (messages: { confirmation?: { id?: string; status?: string } | null }[]) =>
  `${messages.length}:${messages
    .map((m) => (m.confirmation ? `${m.confirmation.id || ""}=${m.confirmation.status || ""}` : ""))
    .filter(Boolean)
    .join(",")}`;

const OpenTasksChip = ({ seasonId, refreshKey, disabled, onResume }: Props) => {
  const [tasks, setTasks] = useState<TAlterTask[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (disabled) return;
    let alive = true;
    listOpenTasks(seasonId)
      .then((rows) => alive && setTasks(rows))
      .catch(() => alive && setTasks([]));
    return () => {
      alive = false;
    };
  }, [seasonId, refreshKey, disabled]);

  if (!tasks.length) return null;

  const stop = async (task: TAlterTask) => {
    setError("");
    try {
      await cancelTask(task.id);
      setTasks((rows) => rows.filter((row) => row.id !== task.id));
      // 서버가 정리한 다른 줄(같은 요청의 옛 사본 등)도 반영한다(#1306).
      listOpenTasks(seasonId)
        .then((rows) => setTasks(rows))
        .catch(() => undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : i18n.t("alter:tasks.stopFailed"));
    }
  };

  return (
    <div className={style.taskChipWrap}>
      <button type="button" className={style.skillChip} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {i18n.t("alter:tasks.open", { n: tasks.length })}
      </button>
      {open ? (
        <ul className={style.taskList}>
          {tasks.map((task) => {
            const { done, total, next, awaiting } = taskProgress(task);
            return (
              <li key={task.id} className={style.taskItem}>
                <div className={style.taskTitle}>{task.title || i18n.t("alter:tasks.multiStep")}</div>
                <div className={style.taskMeta}>
                  {i18n.t("alter:tasks.progress", { done, total })}
                  {next ? i18n.t("alter:tasks.next", { purpose: next.purpose }) : ""}
                  {awaiting ? i18n.t("alter:tasks.awaiting", { purpose: awaiting.purpose }) : ""}
                </div>
                <div className={style.inlineButtons}>
                  <button
                    type="button"
                    className={style.inlinePrimary}
                    disabled={disabled || (!next && !awaiting)}
                    onClick={() => {
                      setOpen(false);
                      onResume(task);
                    }}
                  >
                    {awaiting ? i18n.t("alter:tasks.viewCard") : i18n.t("alter:tasks.resume")}
                  </button>
                  <button type="button" className={style.inlineSecondary} disabled={disabled} onClick={() => void stop(task)}>
                    {i18n.t("alter:tasks.stop")}
                  </button>
                </div>
              </li>
            );
          })}
          {error ? (
            <li className={style.taskMeta} role="alert">
              {error}
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
};

export default OpenTasksChip;
