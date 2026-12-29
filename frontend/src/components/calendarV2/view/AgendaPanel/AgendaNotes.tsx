/** 일정 패널의 「메모」 카드. 몇 줄만 보이고 나머지는 메모 화면에서 본다. */
import i18n from "i18n";
import NoteBoard from "components/notes/NoteBoard";
import NoteWriteButton from "components/notes/NoteWriteButton";
import { useAppNavigate } from "hooks/useAppNavigate";
import style from "./style.module.scss";

const ROWS = 3;

const AgendaNotes = () => {
  const navigate = useAppNavigate();
  return (
    <section className={style.card} aria-label={i18n.t("common:note.title")}>
      <NoteBoard
        source="agendaPanel"
        rows={ROWS}
        head={(write) => (
          <div className={style.cardHead}>
            <h2 className={style.cardTitle}>{i18n.t("common:note.title")}</h2>
            <span className={style.cardHeadEnd}>
              <NoteWriteButton onClick={write} isIcon />
            </span>
          </div>
        )}
      />
      <button type="button" className={style.toNotes} onClick={() => navigate("/notifications")}>
        {i18n.t("common:note.more")}
      </button>
    </section>
  );
};

export default AgendaNotes;
