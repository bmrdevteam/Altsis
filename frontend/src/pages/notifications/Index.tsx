/** @file 메모 화면(/notifications). 일정 패널의 「더 보기」와 종의 「전체」가 여기로 온다. */
import NoteWall from "components/notes/NoteWall";
import style from "./notesPage.module.scss";

const NotesPage = () => (
  <div className={style.page}>
    <NoteWall />
  </div>
);

export default NotesPage;
