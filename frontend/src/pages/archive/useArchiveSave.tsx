import { useCallback, useRef, useState } from "react";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import {
  applyChoices,
  ArchiveChanges,
  ArchiveConflict,
  ConflictChoice,
} from "./archiveChanges";
import ArchiveConflictPopup from "./ArchiveConflictPopup";

export type ArchiveSaveTarget = {
  archiveId: string;
  registration: string;
  /** 여러 학생을 함께 저장할 때 누구의 기록인지 */
  name?: string;
  changes: ArchiveChanges;
  /** 이력에 함께 남는 저장한 길. 화면에서 바로 고친 것이면 없다 */
  via?: "excel" | "undo";
};

type Question = {
  target: ArchiveSaveTarget;
  conflicts: ArchiveConflict[];
  answer: (choices: ConflictChoice[] | null) => void;
};

const responseOf = (err: unknown) =>
  (err as { response?: { data?: { message?: string; conflicts?: ArchiveConflict[] } } })?.response?.data;

const conflictsOf = (err: unknown) => {
  const data = responseOf(err);
  return data?.message === "ARCHIVE_CONFLICT" && data.conflicts?.length ? data.conflicts : null;
};

/** 두 글 중 고르지 않고 닫았다. 저장하지 않은 채로 둔다. */
class ArchiveSaveCancelled extends Error {}

/**
 * 기록 화면 네 곳이 함께 쓰는 저장. 바뀐 것만 보내고, 같은 칸을 다른 사람이 다르게 썼을 때만 두 글을 보여 주고 고르게 한다.
 * popup을 화면에 함께 그려야 한다.
 */
export default function useArchiveSave(label: string) {
  const { ArchiveAPI } = useAPIv2();
  const apiRef = useRef(ArchiveAPI);
  apiRef.current = ArchiveAPI;
  const [question, setQuestion] = useState<Question | null>(null);
  const lastRef = useRef<Promise<unknown>>(Promise.resolve());

  /**
   * 앞선 저장이 화면에 반영된 뒤에 다음 저장을 시작한다. 바뀐 것을 견주는 일까지 task 안에서 해야
   * 방금 저장한 내 글을 남의 글로 잘못 알고 묻지 않는다.
   */
  const inOrder = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    const run = lastRef.current.then(task);
    lastRef.current = run.catch(() => undefined);
    return run;
  }, []);

  /** 한 학생 저장. 다른 사람의 글까지 합쳐진 항목 값을 돌려준다. */
  const save = useCallback(
    async (target: ArchiveSaveTarget): Promise<any> => {
      let changes = target.changes;
      for (;;) {
        try {
          const { archive } = await apiRef.current.UArchiveByRegistration({
            params: { _id: target.archiveId },
            data: { label, changes, registration: target.registration, ...(target.via ? { via: target.via } : {}) },
          });
          return archive.data[label];
        } catch (err) {
          const conflicts = conflictsOf(err);
          if (!conflicts) throw err;
          const choices = await new Promise<ConflictChoice[] | null>((answer) =>
            setQuestion({ target: { ...target, changes }, conflicts, answer })
          );
          setQuestion(null);
          if (!choices) throw new ArchiveSaveCancelled();
          changes = applyChoices(changes, conflicts, choices);
        }
      }
    },
    [label]
  );

  /** 학생마다 차례로 저장한다. 실패한 학생은 failed에 남고, 일괄 등록으로 잠겼으면 나머지도 멈춘다. */
  const saveAll = useCallback(
    async (targets: ArchiveSaveTarget[], onProgress: (ratio: number) => void) => {
      const saved = new Map<string, any>();
      const failed: string[] = [];
      onProgress(targets.length ? 0 : 1);
      for (let i = 0; i < targets.length; i++) {
        try {
          saved.set(targets[i].archiveId, await save(targets[i]));
        } catch (err) {
          failed.push(targets[i].name ?? "");
          if (responseOf(err)?.message === "ARCHIVE_BULK_LOCK_HELD") {
            ALERT_ERROR(err);
            failed.push(...targets.slice(i + 1).map((one) => one.name ?? ""));
            break;
          }
          // 여럿을 저장하면 저장하지 못한 학생 이름만 모아 보인다. 하나면 까닭을 바로 알린다.
          if (targets.length === 1 && !(err instanceof ArchiveSaveCancelled)) ALERT_ERROR(err);
        } finally {
          onProgress((i + 1) / targets.length);
        }
      }
      return { saved, failed };
    },
    [save]
  );

  /** 한 학생 화면(본인 기록)의 저장. 저장하지 못했으면 까닭을 알리고 undefined */
  const saveOne = useCallback(
    async (target: ArchiveSaveTarget): Promise<{ data: any } | undefined> => {
      try {
        return { data: await save(target) };
      } catch (err) {
        if (!(err instanceof ArchiveSaveCancelled)) ALERT_ERROR(err);
        return undefined;
      }
    },
    [save]
  );

  const popup = question ? (
    <ArchiveConflictPopup
      name={question.target.name}
      changes={question.target.changes}
      conflicts={question.conflicts}
      onDone={question.answer}
    />
  ) : null;

  return { saveAll, saveOne, inOrder, popup };
}
