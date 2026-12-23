import i18n from "i18n";
import { useState } from "react";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import { ArchiveChanges, ArchiveConflict, ConflictChoice } from "./archiveChanges";
import style from "./archiveConflict.module.scss";

type Props = {
  name?: string;
  changes: ArchiveChanges;
  conflicts: ArchiveConflict[];
  /** 고른 값(conflicts와 같은 차례). 고르지 않고 닫으면 null */
  onDone: (choices: ConflictChoice[] | null) => void;
};

const cellText = (value: any): string => {
  if (value === undefined || value === null || value === "") return i18n.t("pages:archive.conflict.blank");
  if (typeof value === "object") return value.originalName || i18n.t("pages:archive.conflict.file");
  return String(value);
};

const rowText = (row: Record<string, any> | null | undefined) =>
  Object.values(row ?? {})
    .filter((value) => value !== undefined && value !== null && value !== "")
    .map(cellText)
    .join(" · ") || i18n.t("pages:archive.conflict.blankRow");

/** 두 값을 사람이 읽는 글로. 줄을 지운 쪽은 「줄 지움」이다. */
const sidesOf = (conflict: ArchiveConflict, changes: ArchiveChanges) => {
  if (conflict.kind === "cell") return { mine: cellText(conflict.mine), theirs: cellText(conflict.theirs) };
  if (conflict.kind === "rowChanged") return { mine: i18n.t("pages:archive.conflict.rowRemoved"), theirs: rowText(conflict.theirs) };
  const edit = changes.edited.find((one) => one.rowId === conflict.rowId);
  return { mine: rowText({ ...edit?.base, ...edit?.values }), theirs: i18n.t("pages:archive.conflict.rowRemoved") };
};

/** 여러 줄 기록이면 어느 줄인지 고치기 전 글로 알려 준다. */
const whereOf = (conflict: ArchiveConflict, changes: ArchiveChanges) => {
  const edit = conflict.rowId ? changes.edited.find((one) => one.rowId === conflict.rowId) : undefined;
  return edit && conflict.kind === "cell" ? rowText(edit.base) : "";
};

const SIDES = [
  { key: "mine", titleKey: "pages:archive.conflict.mine" },
  { key: "theirs", titleKey: "pages:archive.conflict.theirs" },
] as const;

/** 같은 칸을 두 사람이 다르게 썼을 때만 뜬다. 두 글을 나란히 보이고 남길 글을 고르게 한다. */
const ArchiveConflictPopup = ({ name, changes, conflicts, onDone }: Props) => {
  const [choices, setChoices] = useState<(ConflictChoice | undefined)[]>(() => conflicts.map(() => undefined));
  const ready = choices.every(Boolean);

  return (
    <Popup
      title={name ? i18n.t("pages:archive.conflict.titleOf", { name }) : i18n.t("pages:archive.conflict.title")}
      setState={() => onDone(null)}
      style={{ maxWidth: "720px", width: "100%" }}
      contentScroll
    >
      <div>
        <div className={style.actions}>
          <Button type="ghost" onClick={() => onDone(null)}>
            {i18n.t("pages:archive.cancel")}
          </Button>
          <Button type="solid" disabled={!ready} onClick={() => ready && onDone(choices as ConflictChoice[])}>
            {i18n.t("pages:archive.save")}
          </Button>
        </div>
        {conflicts.map((conflict, index) => {
          const sides = sidesOf(conflict, changes);
          const where = whereOf(conflict, changes);
          const title = conflict.field ?? i18n.t("pages:archive.conflict.row");
          return (
            <div key={`${conflict.rowId ?? ""}:${title}:${index}`} className={style.conflict}>
              <div className={style.field}>{title}</div>
              {where && <div className={style.where}>{where}</div>}
              <div className={style.sides} role="radiogroup" aria-label={title}>
                {SIDES.map(({ key, titleKey: side }) => (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={choices[index] === key}
                    className={`${style.side} ${choices[index] === key ? style.picked : ""}`}
                    onClick={() => setChoices((prev) => prev.map((one, at) => (at === index ? key : one)))}
                  >
                    <span className={style.sideTitle}>{i18n.t(side)}</span>
                    <span className={style.text}>{sides[key]}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </Popup>
  );
};

export default ArchiveConflictPopup;
