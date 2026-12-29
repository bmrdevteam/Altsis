/** 메모 벽(메모 화면). 위 칸에 바로 쓰고, 메모지는 글 길이대로 붙으며 누른 자리에서 고친다. */
import { useMemo, useState } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import useSize from "components/deck/useSize";
import useDriveEnabled from "components/drive/useDriveEnabled";
import { useAuth } from "contexts/authContext";
import { TDriveItem } from "types/drive";
import { TNote, TNoteInput } from "types/note";
import NoteCard from "./NoteCard";
import NoteForm, { TNoteStart } from "./NoteForm";
import NotePreview from "./NotePreview";
import { columnsIn, inColumns, WALL_NARROW } from "./noteColumns";
import { confirmRemove } from "./noteRemove";
import useNotes from "./useNotes";
import useNoteThumbs from "./useNoteThumbs";
import style from "./noteWall.module.scss";
import noteStyle from "./notes.module.scss";

type TWriting = { note: TNote } | { note: null; start: TNoteStart };

const VIEWS = [
  { view: "all", label: "common:note.all", empty: "common:note.empty" },
  { view: "memo", label: "common:note.title", empty: "common:note.empty" },
  { view: "alarm", label: "common:note.alarms", empty: "common:note.emptyAlarms" },
  { view: "done", label: "common:note.doneList", empty: "common:note.emptyDone" },
] as const;
type TView = (typeof VIEWS)[number]["view"];
const NO_NOTES: TNote[] = [];
const keyOf = ({ kind, id }: TNote) => `${kind}:${id}`;
const isIn = (view: TView, at: string | null) => (view === "memo" ? !at : view === "alarm" ? Boolean(at) : true);

const NoteWall = () => {
  const [view, setView] = useState<TView>("all");
  const { notes, hasFailed, save, complete, reopen, remove } = useNotes("notesPage", view === "done");
  const pictureOf = useNoteThumbs(notes ?? NO_NOTES);
  const [writing, setWriting] = useState<TWriting | null>(null);
  const [opened, setOpened] = useState<TDriveItem | null>(null);
  const [wallRef, { width }] = useSize<HTMLDivElement>();
  const { currentUser } = useAuth();
  const canAttach = useDriveEnabled() && !currentUser?.isParent;

  const shown = useMemo(() => notes?.filter(({ at }) => isIn(view, at)), [notes, view]);
  const columns = useMemo(() => inColumns(shown ?? NO_NOTES, columnsIn(width)), [shown, width]);
  const edited = writing?.note ?? null;
  // 휴대폰의 두 열은 쓰는 칸이 들어가기에 좁다. 위에서 고친다.
  const isTopForm = writing !== null && (!edited || width <= WALL_NARROW);

  const saveNote = async (input: TNoteInput) => {
    await save(edited, input);
    // 「메모」를 보다가 알림을 켜서 저장하면 눈앞에서 사라진다. 모두 보이게 한다.
    if (!isIn(view, input.at)) setView("all");
  };
  const form = () =>
    writing && (
      <NoteForm
        key={edited ? keyOf(edited) : "new"}
        note={edited}
        start={writing.note ? undefined : writing.start}
        pictureOf={pictureOf}
        onSave={saveNote}
        onRemove={
          edited
            ? () => {
                setWriting(null);
                void remove(edited);
              }
            : undefined
        }
        onClose={() => setWriting(null)}
      />
    );
  const write = (start: TNoteStart) => setWriting({ note: null, start });

  return (
    <div ref={wallRef} className={style.wall}>
      <div className={style.head}>
        <h3 className={style.title}>{i18n.t("common:note.title")}</h3>
        {view !== "done" && (
          <div className={style.top}>
            {isTopForm ? (
              form()
            ) : (
              <div className={style.bar}>
                <button type="button" className={style.write} onClick={() => write(view === "alarm" ? "alarm" : "text")} disabled={writing !== null}>
                  {i18n.t("common:note.writeHere")}
                </button>
                <button type="button" className={noteStyle.tool} onClick={() => write("alarm")} disabled={writing !== null}>
                  <Svg type="notification" width="16px" height="16px" />
                  {i18n.t("common:note.alarm")}
                </button>
                {canAttach && (
                  <button type="button" className={noteStyle.tool} onClick={() => write("file")} disabled={writing !== null}>
                    <Svg type="paperclip" width="16px" height="16px" />
                    {i18n.t("common:note.attach")}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        <div className={style.views} role="group" aria-label={i18n.t("common:note.title")}>
          {VIEWS.map((one) => (
            <button key={one.view} type="button" aria-pressed={one.view === view} disabled={writing !== null} onClick={() => setView(one.view)}>
              {i18n.t(one.label)}
            </button>
          ))}
        </div>
      </div>
      {hasFailed && <p className={noteStyle.empty}>{i18n.t("common:note.failed")}</p>}
      {shown?.length === 0 && <p className={noteStyle.empty}>{i18n.t(VIEWS.find((one) => one.view === view)!.empty)}</p>}
      {width > 0 && Boolean(shown?.length) && (
        <div className={style.columns}>
          {columns.map((column, i) => (
            <ul key={i}>
              {column.map((note) =>
                edited && keyOf(edited) === keyOf(note) ? (
                  !isTopForm && <li key={keyOf(note)}>{form()}</li>
                ) : (
                  <NoteCard
                    key={keyOf(note)}
                    note={note}
                    pictureOf={pictureOf}
                    onOpenFile={setOpened}
                    onEdit={writing ? undefined : () => setWriting({ note })}
                    onComplete={() => void complete(note)}
                    onReopen={() => void reopen(note)}
                    onRemove={() => confirmRemove(note.files) && void remove(note)}
                  />
                ),
              )}
            </ul>
          ))}
        </div>
      )}
      {opened && <NotePreview item={opened} onClose={() => setOpened(null)} />}
    </div>
  );
};

export default NoteWall;
