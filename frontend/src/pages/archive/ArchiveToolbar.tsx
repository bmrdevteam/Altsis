import i18n from "i18n";
import { createPortal } from "react-dom";
import Svg from "assets/svg/Svg";
import { ArchiveRecords } from "./useArchiveRecords";
import { ArchivePerson } from "./useArchivePresence";
import { toneClass } from "./table/EditorTag";
import style from "./archiveToolbar.module.scss";

type Props = {
  /** 화면 제목 줄의 자리. 아직 그려지지 않았으면 null, 자리가 없는 화면이면 넘기지 않는다 */
  slot?: HTMLElement | null;
  records: ArchiveRecords;
  people?: ArchivePerson[];
  history?: { open: boolean; onToggle: () => void };
  excel?: { busy: boolean; onOpen: () => void };
};

/** 동그라미에 적는 두 글자. 한글 이름은 성을 빼고, 그 밖의 이름은 앞에서 */
const initials = (name: string) => (name.length > 2 && name.charCodeAt(0) >= 0xac00 ? name.slice(1, 3) : name.slice(0, 2));
const MAX_FACES = 4;

/** 기록 화면의 단추 줄: 함께 보는 사람, 이력, 엑셀, 저장. 제목과 같은 줄 오른쪽에 둔다. */
const ArchiveToolbar = ({ slot, records, people = [], history, excel }: Props) => {
  const { pending, saving } = records;
  const over = pending.over[0];
  const bar = (
    <div className={style.bar}>
      {people.length > 0 && (
        <div className={style.people} title={people.map((one) => one.userName).join(", ")}>
          {people.slice(0, MAX_FACES).map((one) => (
            <span key={one.userId} className={`${style.face} ${toneClass(one.tone)}`} role="img" aria-label={one.userName}>
              {initials(one.userName)}
            </span>
          ))}
          {people.length > MAX_FACES && <span className={style.face}>{`+${people.length - MAX_FACES}`}</span>}
        </div>
      )}
      {history && (
        <button type="button" className={style.button} aria-pressed={history.open} aria-label={i18n.t("pages:archive.history.title")} onClick={history.onToggle}>
          <Svg type="time" width="18px" height="18px" />
          <span>{i18n.t("pages:archive.history.title")}</span>
        </button>
      )}
      {excel && (
        <button type="button" className={style.button} disabled={excel.busy || pending.count > 0} aria-label={i18n.t("pages:archive.excelShort")} onClick={excel.onOpen}>
          <Svg type="grid" width="18px" height="18px" />
          <span>{i18n.t("pages:archive.excelShort")}</span>
        </button>
      )}
      <button
        type="button"
        className={`${style.button} ${style.save}`}
        disabled={saving || !pending.count || !!over}
        title={over && i18n.t("pages:archive.tooLong", over)}
        onClick={() => void records.save()}
      >
        {pending.count ? i18n.t("pages:archive.saveN", { n: pending.count }) : i18n.t("pages:archive.save")}
      </button>
    </div>
  );
  if (slot === undefined) return bar;
  return slot && createPortal(bar, slot);
};

export default ArchiveToolbar;
