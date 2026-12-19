/**
 * 출석 내려받기 창: 학생별 합계표 또는 날짜별 전체 출석부를 엑셀·CSV로 받는다.
 * 휴대폰에서는 아래에서 올라오고, PC에서는 가운데 뜬다. 파일은 이 기기에서 바로 만든다.
 */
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

const KINDS: { value: TKind; title: string; desc: string }[] = [
  { value: "summary", title: "학생별 합계표", desc: "학생마다 출석·지각·조퇴·결석 횟수와 출석률" },
  { value: "dates", title: "날짜별 전체 출석부", desc: "학생 × 수업 날짜 표, 종이 출석부 모양" },
];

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
      `${props.classTitle || "수업"} 출석 ${kind === "summary" ? "합계" : "날짜별"} ${props.periodText}`
    );
    saveSheet(sheet, format, name);
    props.onClose();
  };

  return (
    <div className={sheetStyle.sheetLayer}>
      <button
        type="button"
        className={sheetStyle.sheetDim}
        aria-label="닫기"
        onClick={props.onClose}
      />
      <div className={sheetStyle.sheet} role="dialog" aria-modal="true" aria-label="출석 내려받기">
        <div className={sheetStyle.sheetHead}>
          <b>출석 내려받기</b>
          <button type="button" className={sheetStyle.sheetClose} aria-label="닫기" onClick={props.onClose}>
            ×
          </button>
        </div>

        <div className={sheetStyle.sheetLabel}>무엇을 받을까요</div>
        <div role="radiogroup" aria-label="받을 표">
          {KINDS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={kind === option.value}
              className={style.option}
              onClick={() => setKind(option.value)}
            >
              <span className={style.radio} />
              <span>
                <b>{option.title}</b>
                <small>{option.desc}</small>
              </span>
            </button>
          ))}
        </div>

        <div className={sheetStyle.sheetLabel}>기간</div>
        <AttendancePeriod value={props.period} onChange={props.onChangePeriod} wide />

        <div className={sheetStyle.sheetLabel}>파일</div>
        <div className={`${style.seg} ${style.wide}`} role="group" aria-label="파일 형식">
          <button type="button" aria-pressed={format === "xlsx"} onClick={() => setFormat("xlsx")}>
            엑셀
          </button>
          <button type="button" aria-pressed={format === "csv"} onClick={() => setFormat("csv")}>
            CSV
          </button>
        </div>

        {kind === "dates" && (
          <label className={style.check}>
            <input type="checkbox" checked={withNotes} onChange={(e) => setWithNotes(e.target.checked)} />
            사유·메모도 넣기
          </label>
        )}

        <button
          type="button"
          className={sheetStyle.sheetSave}
          disabled={!props.rows.length}
          onClick={onDownload}
        >
          {format === "xlsx" ? "엑셀 파일 받기" : "CSV 파일 받기"}
        </button>
        <div className={style.hint}>
          수업 {props.dates.length}번 · 학생 {props.rows.length}명
        </div>
      </div>
    </div>
  );
};

export default AttendanceDownload;
