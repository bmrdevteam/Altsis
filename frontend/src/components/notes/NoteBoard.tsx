/** 메모지 판: 머리(부른 자리가 그린다), 쓰는 칸, 메모지들. 일정 패널·종 메뉴·전체 화면이 함께 쓴다. */
import { ReactNode, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import i18n from "i18n";
import { DriveAPI } from "hooks/useDriveAPI";
import FilePreviewModal from "pages/boards/altBoard/FilePreviewModal";
import { TDriveItem } from "types/drive";
import { TNote } from "types/note";
import NoteCard from "./NoteCard";
import NoteForm from "./NoteForm";
import NoteRow from "./NoteRow";
import useNotes from "./useNotes";
import useNoteThumbs from "./useNoteThumbs";
import style from "./notes.module.scss";

type Props = {
  /** 이 자리의 이름(useNotes) */
  source: string;
  /** 끝낸 것을 본다 */
  isDone?: boolean;
  /** 앞의 몇 개만 한 줄씩 보인다(일정 패널). 없으면 메모지로 모두 */
  rows?: number;
  /** 머리 줄. write는 새 메모지를 편다 */
  head: (write: () => void) => ReactNode;
  /** 메모지를 쓰는 중인지 알린다 */
  onWriting?: (isWriting: boolean) => void;
};

const NO_NOTES: TNote[] = [];
const keyOf = ({ kind, id }: TNote) => `${kind}:${id}`;

const NoteBoard = ({ source, isDone = false, rows, head, onWriting }: Props) => {
  const { notes, hasFailed, save, complete, reopen, remove } = useNotes(source, isDone);
  /** 쓰는 칸에 편 것. null이면 닫혀 있다 */
  const [writing, setWriting] = useState<TNote | "new" | null>(null);
  const [opened, setOpened] = useState<TDriveItem | null>(null);

  const isWriting = writing !== null;
  useEffect(() => {
    onWriting?.(isWriting);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWriting]);

  const edited = writing === "new" ? null : writing;
  const pictured = useMemo(() => {
    if (rows === undefined) return notes ?? NO_NOTES;
    // 한 줄씩 볼 때는 그림이 없다. 고치는 메모지의 것만 받는다.
    return edited ? [edited] : NO_NOTES;
  }, [rows, notes, edited]);
  const pictureOf = useNoteThumbs(pictured);
  const rest = (notes ?? NO_NOTES).filter((note) => !edited || keyOf(note) !== keyOf(edited));
  const close = () => setWriting(null);

  const removeDone = (note: TNote) => {
    if (window.confirm(i18n.t(note.files.length ? "common:note.removeWithFiles" : "common:note.removeConfirm"))) void remove(note);
  };

  return (
    <>
      {head(() => setWriting((now) => now ?? "new"))}
      {isWriting && (
        <NoteForm
          key={edited ? keyOf(edited) : "new"}
          note={edited}
          pictureOf={pictureOf}
          onSave={(input) => save(edited, input)}
          onRemove={
            edited
              ? () => {
                  close();
                  void remove(edited);
                }
              : undefined
          }
          onClose={close}
        />
      )}
      {hasFailed && <p className={style.empty}>{i18n.t("common:note.failed")}</p>}
      {notes?.length === 0 && !isWriting && <p className={style.empty}>{i18n.t(isDone ? "common:note.emptyDone" : "common:note.empty")}</p>}
      {rest.length > 0 && rows !== undefined && (
        <ul className={style.rows}>
          {rest.slice(0, rows).map((note) => (
            <NoteRow key={keyOf(note)} note={note} onEdit={isWriting ? undefined : () => setWriting(note)} onComplete={() => void complete(note)} />
          ))}
        </ul>
      )}
      {rest.length > 0 && rows === undefined && (
        <ul className={style.grid}>
          {rest.map((note) => (
            <NoteCard
              key={keyOf(note)}
              note={note}
              pictureOf={pictureOf}
              onOpenFile={setOpened}
              onEdit={isWriting ? undefined : () => setWriting(note)}
              onComplete={() => void complete(note)}
              onReopen={() => void reopen(note)}
              onRemove={() => removeDone(note)}
            />
          ))}
        </ul>
      )}
      {opened &&
        createPortal(
          <FilePreviewModal
            file={{ originalName: opened.name, key: opened.id, size: opened.size }}
            signUrl={(view) => DriveAPI.RSignedUrl(opened.id, view)}
            onClose={() => setOpened(null)}
          />,
          document.body,
        )}
    </>
  );
};

export default NoteBoard;
