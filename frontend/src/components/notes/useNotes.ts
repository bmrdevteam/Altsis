/** 메모지 목록을 읽고 고친다. 종 메뉴·일정 패널·전체 화면이 함께 열려 있어도 서로 맞춘다. */
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "contexts/authContext";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { NoteAPI } from "hooks/useNoteAPI";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import { TNote, TNoteInput } from "types/note";
import { emitRemindersChanged, onRemindersChanged } from "utils/notificationEvents";

/** @param source 바뀐 것을 다른 자리에 알릴 때 쓰는 이 자리의 이름 */
const useNotes = (source: string, done = false) => {
  const userId = useAuth().currentUser?._id;
  const [notes, setNotes] = useState<TNote[]>();
  const [hasFailed, setHasFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const read = await NoteAPI.RNotes(done);
      setNotes(read);
      setHasFailed(false);
    } catch (error) {
      // 여러 자리가 함께 읽으므로 창을 띄우지 않는다. 앞서 읽은 것이 있으면 그대로 보인다.
      console.warn("NOTES", error);
      setHasFailed(true);
    }
  }, [done]);

  useEffect(() => {
    if (!userId) return undefined;
    setNotes(undefined);
    load();
    const offAlter = onAlterRefresh("reminders", () => void load());
    const offOthers = onRemindersChanged(source, () => void load());
    return () => {
      offAlter();
      offOthers();
    };
  }, [userId, load, source]);

  /** 저장하고 다시 읽는다. 실패하면 던진다: 쓰던 글이 남아 있어야 하므로 쓰는 창이 받는다. */
  const save = async (note: TNote | null, input: TNoteInput) => {
    await (note ? NoteAPI.UNote(note, input) : NoteAPI.CNote(input));
    await load();
    emitRemindersChanged(source);
  };

  /** 목록에서 빠지는 일: 끝내기·되돌리기·지우기 */
  const leave = (work: (note: TNote) => Promise<object>) => async (note: TNote) => {
    try {
      await work(note);
      setNotes((now) => now?.filter(({ kind, id }) => kind !== note.kind || id !== note.id));
      emitRemindersChanged(source);
    } catch (error) {
      ALERT_ERROR(error);
    }
  };

  return { notes, hasFailed: hasFailed && !notes, save, complete: leave(NoteAPI.UCompleteNote), reopen: leave(NoteAPI.UReopenNote), remove: leave(NoteAPI.DNote) };
};

export default useNotes;
