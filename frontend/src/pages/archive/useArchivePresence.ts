import { useEffect, useMemo, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { useAuth } from "contexts/authContext";
import { CellEditor } from "./table/EditorTag";

/** 고치는 칸의 자리. 단일 기록이면 rowId가 비어 있다 */
export type CellPlace = { archive: string; rowId: string; field: string };
type Seen = { userId: string; userName: string; cell: CellPlace | null };
export type ArchivePerson = Seen & { tone: number };

/** 칸을 옮겨 다닐 때마다 이름표가 사라졌다 나타나지 않게 잠깐 기다린다. */
const LEAVE_MS = 300;

/** 나를 뺀 사람들. 한 사람이 창을 여럿 열었으면 고치는 칸이 있는 쪽 하나만 */
export const othersOf = (seen: Seen[], me: string): ArchivePerson[] => {
  const byUser = new Map<string, Seen>();
  for (const one of seen) if (one.userId !== me && !byUser.get(one.userId)?.cell) byUser.set(one.userId, one);
  return Array.from(byUser.values())
    .sort((a, b) => (a.userId < b.userId ? -1 : 1))
    .map((one, tone) => ({ ...one, tone }));
};

/** 줄 열쇠(useArchiveRecords의 ROW_KEY)마다, 칸마다 지금 고치는 사람 */
export const editorsOf = (people: ArchivePerson[]) => {
  const editors = new Map<string, Record<string, CellEditor>>();
  for (const { cell, userName, tone } of people) {
    if (!cell) continue;
    const key = cell.rowId ? `${cell.archive}:${cell.rowId}` : cell.archive;
    editors.set(key, { ...editors.get(key), [cell.field]: { name: userName, tone } });
  }
  return editors;
};

type Options = {
  school?: string;
  label: string;
  /** 고칠 수 있는 교사·관리자 화면에서만 잇는다 */
  enabled: boolean;
  /** 다른 사람이 이 학생의 기록을 저장했다 */
  onSaved: (archiveId: string) => void;
};

/** 같은 기록 항목을 함께 연 사람과 고치는 칸을 주고받는다. 글은 보내지 않고 칸의 자리만 보낸다. */
export default function useArchivePresence({ school, label, enabled, onSaved }: Options) {
  const { currentUser } = useAuth();
  const me = String(currentUser?._id ?? "");
  const [people, setPeople] = useState<ArchivePerson[]>([]);
  const socketRef = useRef<Socket | null>(null);
  const cellRef = useRef<CellPlace | null>(null);
  const timer = useRef<number>();
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;

  useEffect(() => {
    if (!enabled || !school || !label || !me) return;
    const socket = io(`${process.env.REACT_APP_SERVER_URL}`, { path: "/io/chat", withCredentials: true });
    socketRef.current = socket;
    // 끊겼다 다시 이어져도 connect가 온다.
    socket.on("connect", () => {
      socket.emit("archive_join", { school, label }, () => {
        if (cellRef.current) socket.emit("archive_cell", cellRef.current);
      });
    });
    socket.on("disconnect", () => setPeople([]));
    socket.on("archive_people", (data: { people: Seen[] }) => setPeople(othersOf(data.people, me)));
    socket.on("archive_saved", (data: { archive: string; userId: string }) => {
      if (data.userId !== me) onSavedRef.current(data.archive);
    });
    return () => {
      window.clearTimeout(timer.current);
      cellRef.current = null;
      socketRef.current = null;
      socket.disconnect();
      setPeople([]);
    };
  }, [enabled, school, label, me]);

  /** 지금 고치는 칸을 알린다. null이면 칸에서 나왔다 */
  const focusCell = (cell: CellPlace | null) => {
    window.clearTimeout(timer.current);
    const send = () => {
      cellRef.current = cell;
      socketRef.current?.emit("archive_cell", cell);
    };
    if (cell) send();
    else timer.current = window.setTimeout(send, LEAVE_MS);
  };

  const editors = useMemo(() => editorsOf(people), [people]);
  return { people, editors, focusCell };
}
