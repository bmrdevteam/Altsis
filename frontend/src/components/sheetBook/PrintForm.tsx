import { useTranslation } from "react-i18next";
import dialog from "components/editorRibbon/dialog.module.scss";
import type { TBookPrint } from "./book";
import style from "./sheetBook.module.scss";

const HEADS = [1, 2, 3, 4, 5];
type Props = {
  print: TBookPrint;
  /** 칸 선을 정하지 않았을 때의 모양(화면의 눈금선) */
  gridlines: boolean;
  /** 바꾼 것만 준다 */
  onChange: (print: TBookPrint) => void;
};

/** 이 시트를 인쇄할 때의 모양. 고르는 대로 바뀐다 */
const PrintForm = ({ print, gridlines, onChange }: Props) => {
  const { t } = useTranslation("editor");
  const { landscape = false, fit = false, lines = gridlines, head = 0 } = print;
  const check = (label: string, on: boolean, write: (on: boolean) => void) => (
    <label className={style.check}>
      <input type="checkbox" checked={on} onChange={(event) => write(event.target.checked)} />
      {label}
    </label>
  );
  return (
    <div className={dialog.form}>
      <label className={dialog.row}>
        {t("sheet.printPaper")}
        <select value={landscape ? "landscape" : "portrait"} onChange={(event) => onChange({ landscape: event.target.value === "landscape" })}>
          <option value="portrait">{t("sheet.printPapers.portrait")}</option>
          <option value="landscape">{t("sheet.printPapers.landscape")}</option>
        </select>
      </label>
      <label className={dialog.row}>
        {t("sheet.printHead")}
        <select value={head} onChange={(event) => onChange({ head: Number(event.target.value) })}>
          <option value={0}>{t("sheet.printHeads.none")}</option>
          {(HEADS.includes(head) || !head ? HEADS : [...HEADS, head]).map((n) => (
            <option key={n} value={n}>
              {t("sheet.printHeads.rows", { n })}
            </option>
          ))}
        </select>
      </label>
      {check(t("sheet.printFit"), fit, (on) => onChange({ fit: on }))}
      {check(t("sheet.printLines"), lines, (on) => onChange({ lines: on }))}
    </div>
  );
};

export default PrintForm;
