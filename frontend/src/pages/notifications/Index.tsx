/** @file 메모 전체 화면(/notifications). 일정 패널과 종의 「전체」가 여기로 온다. */
import { useState } from "react";
import i18n from "i18n";
import NoteBoard from "components/notes/NoteBoard";
import NoteWriteButton from "components/notes/NoteWriteButton";
import style from "./notesPage.module.scss";

const NotesPage = () => {
  const [isDone, setIsDone] = useState(false);
  const [isWriting, setIsWriting] = useState(false);

  return (
    <div className={style.page}>
      <NoteBoard
        key={String(isDone)}
        source="notesPage"
        isDone={isDone}
        onWriting={setIsWriting}
        head={(write) => (
          <div className={style.head}>
            <h3 className={style.title}>{i18n.t("common:note.title")}</h3>
            <button type="button" className={style.done} aria-pressed={isDone} disabled={isWriting} onClick={() => setIsDone((now) => !now)}>
              {i18n.t("common:note.doneList")}
            </button>
            {!isDone && <NoteWriteButton onClick={write} />}
          </div>
        )}
      />
    </div>
  );
};

export default NotesPage;
