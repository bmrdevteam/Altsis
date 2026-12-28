/** 교과목을 엑셀로 내려받고 올린다. 교과목 칸이 아닌 열은 항목이 된다. */
import { ChangeEvent, useRef, useState } from "react";
import i18n from "i18n";
import * as xlsx from "xlsx";
import { PanelButton } from "components/panel/Panel";
import Popup from "components/popup/Popup";
import type { TSubjectItems, TSubjects } from "types/subjectItems";
import { subjectsFromRows } from "utils/seasonListFile";
import { guessItemColumns, importSheet, sheetOf, TSheetImport } from "utils/subjectItems";
import { SUBJECT_SHEET_EXAMPLE } from "./UpdateBulkPopup/subjectSheetFormat";
import style from "./subjects.module.scss";

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

type Props = {
  subjects: TSubjects;
  items: TSubjectItems;
  busy: boolean;
  onSave: (next: TSheetImport) => void;
  onClose: () => void;
};

const readFile = async (file: File): Promise<TSubjects> => {
  const book = xlsx.read(await file.arrayBuffer(), { type: "array" });
  // defval: 첫 줄이 빈 열도 차례를 지킨다
  return subjectsFromRows(book.SheetNames.flatMap((name) => xlsx.utils.sheet_to_json<Record<string, unknown>>(book.Sheets[name], { defval: "" })));
};

const SubjectSheet = ({ subjects, items, busy, onSave, onClose }: Props) => {
  const fileInput = useRef<HTMLInputElement>(null);
  const [sheet, setSheet] = useState<TSubjects | null>(null);
  const [isItem, setIsItem] = useState<boolean[]>([]);

  const download = () => {
    const now = subjects.data.length > 0 ? sheetOf(subjects, items) : null;
    const page = now ? xlsx.utils.aoa_to_sheet([now.label, ...now.data]) : xlsx.utils.json_to_sheet(SUBJECT_SHEET_EXAMPLE);
    const book = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(book, page, "Sheet1");
    xlsx.writeFile(book, `${i18n.t("admin:seasons.tab.subjects")}.xlsx`);
  };

  const onPick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // 같은 파일을 고쳐 다시 골라도 알 수 있게
    if (!file) return;
    if (file.type !== XLSX_TYPE) {
      alert(i18n.t("admin:users.bulk.badFile"));
      return;
    }
    try {
      const read = await readFile(file);
      setSheet(read);
      setIsItem(guessItemColumns(read.label, subjects.label, items));
    } catch {
      alert(i18n.t("admin:users.bulk.badFile"));
    }
  };

  const save = () => {
    if (!sheet) return;
    const next = importSheet(sheet, isItem, items);
    if (next.badHead !== undefined) {
      alert(i18n.t("admin:seasons.subject.sheetBadHead", { name: next.badHead }));
      return;
    }
    // 파일을 읽기 전이나 빈 파일로는 저장하지 않는다(#2562): 지금 교과목이 모두 지워진다.
    if (!window.confirm(i18n.t("admin:seasons.subject.replaceConfirm", { n: next.subjects.data.length }))) return;
    onSave(next);
  };

  const kindOf = (head: string, i: number) =>
    !isItem[i] ? "admin:seasons.subject.one" : items.labels.includes(head.split("/").pop() ?? "") ? "admin:seasons.subject.item" : "admin:seasons.subject.itemNew";
  const ready = sheet !== null && sheet.data.length > 0 && isItem.some((one) => !one);

  return (
    <Popup setState={onClose} closeBtn contentScroll title={i18n.t("admin:seasons.subject.excel")} style={{ width: "100%", maxWidth: "880px" }}>
      <div className={style.formHead}>
        <PanelButton onClick={download}>{i18n.t("admin:seasons.subject.download")}</PanelButton>
        <PanelButton kind={sheet ? undefined : "primary"} onClick={() => fileInput.current?.click()}>
          {i18n.t(sheet ? "admin:users.bulk.changeFile" : "admin:users.bulk.chooseFile")}
        </PanelButton>
        {sheet && (
          <PanelButton kind="primary" disabled={!ready || busy} onClick={save}>
            {i18n.t("common:action.save")}
          </PanelButton>
        )}
        <input ref={fileInput} type="file" hidden accept=".xlsx" aria-label={i18n.t("admin:users.bulk.chooseFile")} onChange={onPick} />
      </div>
      <>
        {sheet && (
          <div className={style.frame}>
            <table className={style.table}>
              <thead>
                <tr>
                  {sheet.label.map((head, i) => (
                    <th key={i}>
                      {head}
                      <button
                        type="button"
                        className={style.kind}
                        aria-pressed={isItem[i]}
                        aria-label={`${head}: ${i18n.t(kindOf(head, i))}`}
                        onClick={() => setIsItem((prev) => prev.map((one, at) => (at === i ? !one : one)))}
                      >
                        {i18n.t(kindOf(head, i))}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sheet.data.map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, i) => (
                      <td key={i} className={isItem[i] && !cell ? style.blank : undefined}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </>
    </Popup>
  );
};

export default SubjectSheet;
