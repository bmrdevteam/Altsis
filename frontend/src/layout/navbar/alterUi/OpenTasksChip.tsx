/**
 * "진행 중 작업" 칩(#877 Q3 B). 여러 단계로 나눈 요청 가운데 아직 남은 단계가 있는 것을 보인다.
 * 다른 일을 하거나 대화를 바꿔도 여기서 이어 하거나 그만둘 수 있다. 그만둬도 이미 저장한 것은 그대로다.
 */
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "작업을 그만두지 못했어요.");
    }
  };

  return (
    <div className={style.taskChipWrap}>
      <button type="button" className={style.skillChip} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        진행 중 작업 {tasks.length}
      </button>
      {open ? (
        <ul className={style.taskList}>
          {tasks.map((task) => {
            const { done, total, next, awaiting } = taskProgress(task);
            return (
              <li key={task.id} className={style.taskItem}>
                <div className={style.taskTitle}>{task.title || "여러 단계 작업"}</div>
                <div className={style.taskMeta}>
                  {done}/{total} 완료
                  {next ? ` · 다음: ${next.purpose}` : ""}
                  {awaiting ? ` · 승인 필요: ${awaiting.purpose}(확인 카드를 누르면 이어져요)` : ""}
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
                    {awaiting ? "카드 보기" : "이어 하기"}
                  </button>
                  <button type="button" className={style.inlineSecondary} disabled={disabled} onClick={() => void stop(task)}>
                    그만두기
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
