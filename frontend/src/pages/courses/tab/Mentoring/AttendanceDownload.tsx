/**
 * 출석 내려받기 창: 학생별 합계표 또는 날짜별 전체 출석부를 엑셀·CSV로 받는다.
 * 휴대폰에서는 아래에서 올라오고, PC에서는 가운데 뜬다. 파일은 이 기기에서 바로 만든다.
 */
import i18n from "i18n";
import { useState } from "react";
import * as xlsx from "xlsx";
import {
  TSheet,
  TStudentSummary,
  buildDateSheet,
  buildSummarySheet,
  safeFileName,
  toCsv,
} from "utils/attendanceReport";
import AttendancePeriod, { TPeriodState } from "./AttendancePeriod";
import sheetStyle from "./attendance.module.scss";
import style from "./attendanceSummary.module.scss";

type Props = {
  classTitle: string;
  rows: TStudentSummary[];
  dates: string[];
  period: TPeriodState;
  periodText: string;
  onChangePeriod: (next: TPeriodState) => void;
  onClose: () => void;
};

type TKind = "summary" | "dates";
type TFormat = "xlsx" | "csv";

// 이름과 설명은 그릴 때 사전(courses:att.dl.kind.<kind>)에서 찾는다.
const KINDS: TKind[] = ["summary", "dates"];

const saveSheet = (sheet: TSheet, format: TFormat, name: string) => {
  if (format === "xlsx") {
    const wb = xlsx.utils.book_new();
    const ws = xlsx.utils.aoa_to_sheet(sheet.rows);
    ws["!cols"] = sheet.rows[0].map((_, index) => ({ wch: index === 2 ? 10 : index < 4 ? 6 : 12 }));
    xlsx.utils.book_append_sheet(wb, ws, sheet.title);
    xlsx.writeFile(wb, `${name}.xlsx`);
    return;
  }
  const blob = new Blob([toCsv(sheet)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}.csv`;
  link.click();
  URL.revokeObjectURL(url);
};

const AttendanceDownload = (props: Props) => {
  const [kind, setKind] = useState<TKind>("summary");
  const [format, setFormat] = useState<TFormat>("xlsx");
  const [withNotes, setWithNotes] = useState(true);

  const onDownload = () => {
    const sheet =
      kind === "summary"
        ? buildSummarySheet(props.rows)
        : buildDateSheet(props.rows, props.dates, withNotes);
    const name = safeFileName(
      i18n.t(kind === "summary" ? "courses:att.dl.fileSummary" : "courses:att.dl.fileDates", { title: props.classTitle || i18n.t("courses:c.course"), period: props.periodText })
    );
    saveSheet(sheet, format, name);
    props.onClose();
  };

  return (
    <div className={sheetStyle.sheetLayer}>
      <button
        type="button"
        className={sheetStyle.sheetDim}
        aria-label={i18n.t("courses:c.close")}
        onClick={props.onClose}
      />
      <div className={sheetStyle.sheet} role="dialog" aria-modal="true" aria-label={i18n.t("courses:att.dl.title")}>
        <div className={sheetStyle.sheetHead}>
          <b>{i18n.t("courses:att.dl.title")}</b>
          <button type="button" className={sheetStyle.sheetClose} aria-label={i18n.t("courses:c.close")} onClick={props.onClose}>
            ×
          </button>
        </div>

        <div className={sheetStyle.sheetLabel}>{i18n.t("courses:att.dl.what")}</div>
        <div role="radiogroup" aria-label={i18n.t("courses:att.dl.whichAria")}>
          {KINDS.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={kind === option}
              className={style.option}
              onClick={() => setKind(option)}
            >
              <span className={style.radio} />
              <span>
                <b>{i18n.t(`courses:att.dl.kind.${option}.title`)}</b>
                <small>{i18n.t(`courses:att.dl.kind.${option}.desc`)}</small>
              </span>
            </button>
          ))}
        </div>

        <div className={sheetStyle.sheetLabel}>{i18n.t("courses:att.dl.period")}</div>
        <AttendancePeriod value={props.period} onChange={props.onChangePeriod} wide />

        <div className={sheetStyle.sheetLabel}>{i18n.t("courses:att.dl.file")}</div>
        <div className={`${style.seg} ${style.wide}`} role="group" aria-label={i18n.t("courses:att.dl.formatAria")}>
          <button type="button" aria-pressed={format === "xlsx"} onClick={() => setFormat("xlsx")}>
            {i18n.t("courses:att.dl.excel")}
          </button>
          <button type="button" aria-pressed={format === "csv"} onClick={() => setFormat("csv")}>
            CSV
          </button>
        </div>

        {kind === "dates" && (
          <label className={style.check}>
            <input type="checkbox" checked={withNotes} onChange={(e) => setWithNotes(e.target.checked)} />
            {i18n.t("courses:att.dl.withNotes")}
          </label>
        )}

        <button
          type="button"
          className={sheetStyle.sheetSave}
          disabled={!props.rows.length}
          onClick={onDownload}
        >
          {format === "xlsx" ? i18n.t("courses:att.dl.getExcel") : i18n.t("courses:att.dl.getCsv")}
        </button>
        <div className={style.hint}>
          {i18n.t("courses:att.dl.count", { sessions: props.dates.length, students: props.rows.length })}
        </div>
      </div>
    </div>
  );
};

export default AttendanceDownload;
